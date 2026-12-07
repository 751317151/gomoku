package com.gomoku.server;

import com.gomoku.model.GameMessage;
import io.netty.buffer.ByteBuf;
import io.netty.channel.ChannelHandlerContext;
import io.netty.handler.codec.ByteToMessageDecoder;
import io.netty.handler.codec.CorruptedFrameException;

import java.nio.charset.CharacterCodingException;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.util.List;

/**
 * 二进制协议解码器：ByteBuf → GameMessage
 *
 * 帧格式：MAGIC(2) + VERSION(1) + TYPE(1) + PAYLOAD(variable)
 *
 * Payload 格式按 Type 不同：
 * - 简单消息（PING/LEAVE/GET_ROOMS/RESTART/SURRENDER）: 无 payload
 * - 带字符串的消息（JOIN/SPECTATE/RECONNECT/CHAT）: 字段按序写入
 * - 落子（MOVE）: row(1) + col(1) + [0x80 + fromRow(1) + fromCol(1)] + moveSeq(4)
 * WebSocket 路由使用 decodeFrame，完整消息必须恰好包含一条客户端请求。
 * decode 保留字节流测试/调用的半包等待语义，不用于跨 WebSocket 消息拼接。
 */
public class BinaryMessageDecoder extends ByteToMessageDecoder {

    @Override
    protected void decode(ChannelHandlerContext ctx, ByteBuf in, List<Object> out) {
        in.markReaderIndex();
        try {
            GameMessage msg = readMessage(in);
            ctx.channel().attr(GameProtocol.BINARY_MODE).set(Boolean.TRUE);
            out.add(msg);
        } catch (IndexOutOfBoundsException ex) {
            in.resetReaderIndex();
        }
    }

    void decodeFrame(ChannelHandlerContext ctx, ByteBuf in, List<Object> out) {
        final GameMessage msg;
        try {
            msg = readMessage(in);
        } catch (IndexOutOfBoundsException ex) {
            throw new CorruptedFrameException("Incomplete binary request", ex);
        }
        if (in.isReadable()) throw new CorruptedFrameException("Trailing binary request data");
        // Negotiate only after the entire WebSocket message is validated.
        ctx.channel().attr(GameProtocol.BINARY_MODE).set(Boolean.TRUE);
        out.add(msg);
    }

    private GameMessage readMessage(ByteBuf in) {
        if (in.readableBytes() < GameProtocol.HEADER_SIZE) throw new IndexOutOfBoundsException();
        short magic = in.readShort();
        if (magic != GameProtocol.MAGIC) {
            throw new CorruptedFrameException("Invalid binary protocol magic");
        }

        byte version = in.readByte();
        if (version != GameProtocol.VERSION) {
            throw new CorruptedFrameException("Unsupported binary protocol version");
        }
        byte typeCode = in.readByte();

        GameMessage.Type type = decodeType(typeCode);
        if (type == null) {
            throw new CorruptedFrameException("Unsupported binary client request type");
        }

        GameMessage msg = new GameMessage(type);

        switch (typeCode) {
            case GameProtocol.TYPE_PING:
            case GameProtocol.TYPE_GET_ROOMS:
            case GameProtocol.TYPE_LEAVE:
            case GameProtocol.TYPE_PASS:
            case GameProtocol.TYPE_END_TURN:
            case GameProtocol.TYPE_RESTART:
            case GameProtocol.TYPE_CANCEL_RESTART:
            case GameProtocol.TYPE_SURRENDER:
                // 无 payload
                break;

            case GameProtocol.TYPE_ADD_AI:
                // 可选 payload：难度（兼容旧版无 payload 帧）
                if (in.readableBytes() > 0) {
                    msg.setData(readNullableString(in));
                }
                // 可选：AI 套牌
                if (in.readableBytes() > 0) {
                    msg.setDeck(readNullableString(in));
                }
                break;

            case GameProtocol.TYPE_JOIN:
                msg.setPlayerName(readString(in));
                msg.setRoomId(readNullableString(in));
                // 可选：游戏类型（兼容旧版帧）
                if (in.readableBytes() > 0) {
                    msg.setGameType(readNullableString(in));
                }
                // 可选：套牌选择（再往后一个字段，兼容旧版帧）
                if (in.readableBytes() > 0) {
                    msg.setDeck(readNullableString(in));
                }
                // 可选：自定义套牌配比 JSON
                if (in.readableBytes() > 0) {
                    msg.setDeckCards(readNullableString(in));
                }
                if (in.readableBytes() > 0) msg.setCreateRoom(readFlag(in));
                if (in.readableBytes() > 0) msg.setPlayerCount(in.readUnsignedByte());
                if (in.readableBytes() > 0) msg.setEntryMode(readNullableString(in));
                break;

            case GameProtocol.TYPE_SPECTATE:
                msg.setPlayerName(readString(in));
                msg.setRoomId(readString(in));
                break;

            case GameProtocol.TYPE_MOVE:
                if (in.readableBytes() < 6) throw new IndexOutOfBoundsException();
                msg.setRow(in.readUnsignedByte());
                msg.setCol(in.readUnsignedByte());
                // 扩展 MOVE：row,col,0x80,fromRow,fromCol,seq。
                // 标记紧跟在 row/col 之后；带起点时 payload 为 9 字节，旧格式为 6 字节。
                // 先按标记判断帧长，完整到齐前不消费，避免半包被当旧格式读出错误序号。
                boolean withOrigin = (in.getByte(in.readerIndex()) & 0xFF) == 0x80;
                int payloadBytes = withOrigin ? 9 : 6;
                if (in.readableBytes() + 2 < payloadBytes) throw new IndexOutOfBoundsException();
                if (withOrigin) {
                    in.skipBytes(1);
                    msg.setFromRow(in.readByte());
                    msg.setFromCol(in.readByte());
                }
                msg.setMoveSeq(in.readInt());
                break;

            case GameProtocol.TYPE_CHAT:
                msg.setMessage(readString(in));
                break;

            case GameProtocol.TYPE_RECONNECT:
                msg.setSessionId(readString(in));
                break;

            default:
                throw new CorruptedFrameException("Unsupported binary client request type");
        }
        return msg;
    }

    private String readString(ByteBuf in) {
        if (in.readableBytes() < 2) throw new IndexOutOfBoundsException();
        int len = in.readUnsignedShort();
        if (in.readableBytes() < len) throw new IndexOutOfBoundsException();
        try {
            String value = StandardCharsets.UTF_8.newDecoder()
                    .onMalformedInput(CodingErrorAction.REPORT)
                    .onUnmappableCharacter(CodingErrorAction.REPORT)
                    .decode(in.nioBuffer(in.readerIndex(), len)).toString();
            in.skipBytes(len);
            return value;
        } catch (CharacterCodingException ex) {
            throw new CorruptedFrameException("Invalid binary UTF-8 string", ex);
        }
    }

    private String readNullableString(ByteBuf in) {
        return readFlag(in) ? readString(in) : null;
    }

    private boolean readFlag(ByteBuf in) {
        int flag = in.readUnsignedByte();
        if (flag > 1) throw new CorruptedFrameException("Invalid binary boolean flag");
        return flag == 1;
    }

    private GameMessage.Type decodeType(byte code) {
        switch (code) {
            case GameProtocol.TYPE_GET_ROOMS:   return GameMessage.Type.GET_ROOMS;
            case GameProtocol.TYPE_JOIN:        return GameMessage.Type.JOIN;
            case GameProtocol.TYPE_SPECTATE:    return GameMessage.Type.SPECTATE;
            case GameProtocol.TYPE_ADD_AI:      return GameMessage.Type.ADD_AI;
            case GameProtocol.TYPE_MOVE:        return GameMessage.Type.MOVE;
            case GameProtocol.TYPE_PASS:        return GameMessage.Type.PASS;
            case GameProtocol.TYPE_END_TURN:    return GameMessage.Type.END_TURN;
            case GameProtocol.TYPE_CHAT:        return GameMessage.Type.CHAT;
            case GameProtocol.TYPE_RESTART:     return GameMessage.Type.RESTART;
            case GameProtocol.TYPE_CANCEL_RESTART: return GameMessage.Type.CANCEL_RESTART;
            case GameProtocol.TYPE_LEAVE:       return GameMessage.Type.LEAVE;
            case GameProtocol.TYPE_RECONNECT:   return GameMessage.Type.RECONNECT;
            case GameProtocol.TYPE_SURRENDER:   return GameMessage.Type.SURRENDER;
            case GameProtocol.TYPE_PING:        return GameMessage.Type.PING;
            default: return null;
        }
    }
}

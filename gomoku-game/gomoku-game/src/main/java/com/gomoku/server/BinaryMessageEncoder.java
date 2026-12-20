package com.gomoku.server;

import com.gomoku.model.GameMessage;
import com.google.gson.Gson;
import io.netty.buffer.ByteBuf;
import io.netty.channel.ChannelHandler;
import io.netty.channel.ChannelHandlerContext;
import io.netty.handler.codec.MessageToMessageEncoder;
import io.netty.handler.codec.http.websocketx.BinaryWebSocketFrame;
import io.netty.handler.codec.http.websocketx.TextWebSocketFrame;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.nio.charset.StandardCharsets;
import java.util.List;

/**
 * 二进制协议编码器：已协商连接上的 JSON 文本 GameMessage → BinaryWebSocketFrame
 *
 * 在 Pipeline 中位于 GameServerHandler 之后，按连接协商状态编码支持的消息；
 * 新增/社交等尚未纳入二进制协议的消息原样保留 JSON 文本，兼容混合传输。
 */
@ChannelHandler.Sharable
public class BinaryMessageEncoder extends MessageToMessageEncoder<Object> {

    private static final Logger logger = LoggerFactory.getLogger(BinaryMessageEncoder.class);
    private static final Gson GSON = new Gson();

    @Override
    public boolean acceptOutboundMessage(Object msg) {
        return msg instanceof GameMessage || msg instanceof TextWebSocketFrame;
    }

    @Override
    protected void encode(ChannelHandlerContext ctx, Object message, List<Object> out) {
        if (message instanceof TextWebSocketFrame) {
            TextWebSocketFrame text = (TextWebSocketFrame) message;
            if (!Boolean.TRUE.equals(ctx.channel().attr(GameProtocol.BINARY_MODE).get())
                    || !text.isFinalFragment() || text.rsv() != 0) {
                out.add(text.retain());
                return;
            }

            final GameMessage decoded;
            try {
                decoded = GSON.fromJson(text.text(), GameMessage.class);
            } catch (RuntimeException ex) {
                logger.debug("保持非结构化 WebSocket 文本响应", ex);
                out.add(text.retain());
                return;
            }
            if (decoded == null || decoded.getType() == null || encodeType(decoded.getType()) == 0) {
                out.add(text.retain());
                return;
            }
            BinaryWebSocketFrame encoded = encodeGameMessage(ctx, decoded);
            out.add(encoded != null ? encoded : text.retain());
            return;
        }
        GameMessage msg = (GameMessage) message;
        BinaryWebSocketFrame encoded = encodeGameMessage(ctx, msg);
        out.add(encoded != null ? encoded : new TextWebSocketFrame(GSON.toJson(msg)));
    }

    private BinaryWebSocketFrame encodeGameMessage(ChannelHandlerContext ctx, GameMessage msg) {
        byte typeCode = msg.getType() == null ? 0 : encodeType(msg.getType());
        // PING is a client-direction v1 request. Its application-level ack is
        // intentionally JSON because the browser response codec only accepts
        // server-direction type codes (>= ROOM_LIST).
        if (msg.getType() == GameMessage.Type.PING) return null;
        if (typeCode == 0 || msg.getGuestToken() != null || msg.getActionVersion() != null
                || msg.getAction() != -1 || msg.getHandIndices() != null
                || msg.getTargetSide() != 0 || msg.getTargetIndex() != -1
                || (msg.getType() == GameMessage.Type.ERROR && msg.getRoomId() != null)) return null;
        ByteBuf buf = ctx.alloc().buffer();
        boolean transferred = false;
        try {
            writePayload(buf, msg, typeCode);
            BinaryWebSocketFrame frame = new BinaryWebSocketFrame(buf);
            transferred = true;
            return frame;
        } catch (StringTooLongException ex) {
            // The v1 length prefix is unsigned 16-bit. Preserve JSON rather
            // than truncating a room list, snapshot or multibyte string.
            return null;
        } finally {
            if (!transferred) buf.release();
        }
    }

    private void writePayload(ByteBuf buf, GameMessage msg, byte typeCode) {
        // Header
        buf.writeShort(GameProtocol.MAGIC);
        buf.writeByte(GameProtocol.VERSION);

        buf.writeByte(typeCode);

        // Payload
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
                writeNullableString(buf, msg.getData()); // 难度
                writeNullableString(buf, msg.getDeck()); // 套牌
                break;

            case GameProtocol.TYPE_JOIN:
                writeString(buf, msg.getPlayerName());
                writeNullableString(buf, msg.getRoomId());
                writeNullableString(buf, msg.getGameType());
                writeNullableString(buf, msg.getDeck());
                writeNullableString(buf, msg.getDeckCards());
                buf.writeBoolean(msg.isCreateRoom());
                buf.writeByte(msg.getPlayerCount());
                // 保持旧帧兼容：新增字段放在尾部；旧客户端不发则由服务端按 QUICK 处理
                writeNullableString(buf, msg.getEntryMode());
                break;

            case GameProtocol.TYPE_SPECTATE:
                writeString(buf, msg.getPlayerName());
                writeString(buf, msg.getRoomId());
                break;

            case GameProtocol.TYPE_MOVE:
                buf.writeByte(msg.getRow());
                buf.writeByte(msg.getCol());
                if (msg.getFromRow() >= 0 && msg.getFromCol() >= 0) {
                    buf.writeByte(0x80);
                    buf.writeByte(msg.getFromRow());
                    buf.writeByte(msg.getFromCol());
                }
                buf.writeInt(msg.getMoveSeq());
                break;

            case GameProtocol.TYPE_CHAT:
                writeString(buf, msg.getMessage());
                break;

            case GameProtocol.TYPE_RECONNECT:
                writeString(buf, msg.getSessionId());
                break;

            // 服务端消息
            case GameProtocol.TYPE_WAITING:
                writeNullableString(buf, msg.getRoomId());
                writeNullableString(buf, msg.getPlayerId());
                writeNullableString(buf, msg.getSessionId());
                writeNullableString(buf, msg.getMessage());
                writeNullableString(buf, msg.getGameType());
                break;

            case GameProtocol.TYPE_GAME_START:
                writeNullableString(buf, msg.getRoomId());
                writeNullableString(buf, msg.getPlayerId());
                buf.writeByte(msg.getStone());
                writeNullableString(buf, msg.getGameType());
                writeNullableString(buf, msg.getMessage());
                writeNullableString(buf, msg.getData());
                writeNullableString(buf, msg.getSessionId());
                break;

            case GameProtocol.TYPE_GAME_MOVE:
                writeNullableString(buf, msg.getRoomId());
                writeNullableString(buf, msg.getPlayerId());
                writeNullableString(buf, msg.getPlayerName());
                buf.writeByte(msg.getRow());
                buf.writeByte(msg.getCol());
                buf.writeByte(msg.getStone());
                buf.writeInt(msg.getMoveSeq());
                writeNullableString(buf, msg.getData());
                break;

            case GameProtocol.TYPE_GAME_OVER:
                writeNullableString(buf, msg.getRoomId());
                writeNullableString(buf, msg.getWinner());
                writeNullableString(buf, msg.getMessage());
                writeNullableString(buf, msg.getData());
                break;

            case GameProtocol.TYPE_GAME_CHAT:
                writeNullableString(buf, msg.getRoomId());
                writeNullableString(buf, msg.getPlayerId());
                writeNullableString(buf, msg.getPlayerName());
                writeNullableString(buf, msg.getMessage());
                break;

            case GameProtocol.TYPE_GAME_SYNC:
                writeNullableString(buf, msg.getRoomId());
                writeNullableString(buf, msg.getPlayerId());
                writeNullableString(buf, msg.getSessionId());
                buf.writeByte(msg.getStone());
                writeNullableString(buf, msg.getGameType());
                writeNullableString(buf, msg.getMessage());
                writeNullableString(buf, msg.getData());
                break;

            case GameProtocol.TYPE_TIMER_SYNC:
                writeNullableString(buf, msg.getRoomId());
                writeNullableString(buf, msg.getData());
                buf.writeInt(msg.getTimeLeft());
                buf.writeInt(msg.getTotalTimeLeft());
                break;

            case GameProtocol.TYPE_PLAYER_STATUS:
                writeNullableString(buf, msg.getRoomId());
                writeNullableString(buf, msg.getPlayerId());
                writeNullableString(buf, msg.getMessage());
                // 可选尾部：旧客户端仍按既有三个字段解析，新客户端读取公共连接快照。
                writeNullableString(buf, msg.getData());
                break;

            case GameProtocol.TYPE_ROOM_INFO:
            case GameProtocol.TYPE_ROOM_LIST:
                writeNullableString(buf, msg.getRoomId());
                writeNullableString(buf, msg.getData());
                break;

            case GameProtocol.TYPE_RESTART_REQ:
                writeNullableString(buf, msg.getRoomId());
                writeNullableString(buf, msg.getPlayerName());
                writeNullableString(buf, msg.getMessage());
                writeNullableString(buf, msg.getPlayerId());
                writeNullableString(buf, msg.getData());
                break;

            case GameProtocol.TYPE_ERROR:
                writeNullableString(buf, msg.getMessage());
                // 可选附加数据（落子被拒时回传服务端手数，供客户端校准 moveSeq）
                writeNullableString(buf, msg.getData());
                break;

            default:
                // 兜底：将整个 message JSON 作为 payload
                if (msg.getData() != null) {
                    writeString(buf, msg.getData());
                }
                break;
        }
    }

    private void writeString(ByteBuf buf, String str) {
        if (str == null) {
            buf.writeShort(0);
            return;
        }
        byte[] bytes = str.getBytes(StandardCharsets.UTF_8);
        if (bytes.length > GameProtocol.MAX_STRING_BYTES) throw new StringTooLongException();
        buf.writeShort(bytes.length);
        buf.writeBytes(bytes);
    }

    private static final class StringTooLongException extends RuntimeException {
        private static final long serialVersionUID = 1L;
    }

    private void writeNullableString(ByteBuf buf, String str) {
        if (str == null) {
            buf.writeByte(0);
        } else {
            buf.writeByte(1);
            writeString(buf, str);
        }
    }

    private byte encodeType(GameMessage.Type type) {
        switch (type) {
            case GET_ROOMS:       return GameProtocol.TYPE_GET_ROOMS;
            case JOIN:            return GameProtocol.TYPE_JOIN;
            case SPECTATE:        return GameProtocol.TYPE_SPECTATE;
            case ADD_AI:          return GameProtocol.TYPE_ADD_AI;
            case MOVE:            return GameProtocol.TYPE_MOVE;
            case PASS:            return GameProtocol.TYPE_PASS;
            case END_TURN:        return GameProtocol.TYPE_END_TURN;
            case CHAT:            return GameProtocol.TYPE_CHAT;
            case RESTART:         return GameProtocol.TYPE_RESTART;
            case CANCEL_RESTART:  return GameProtocol.TYPE_CANCEL_RESTART;
            case LEAVE:           return GameProtocol.TYPE_LEAVE;
            case RECONNECT:       return GameProtocol.TYPE_RECONNECT;
            case SURRENDER:       return GameProtocol.TYPE_SURRENDER;
            case PING:            return GameProtocol.TYPE_PING;
            case ROOM_LIST:       return GameProtocol.TYPE_ROOM_LIST;
            case ROOM_INFO:       return GameProtocol.TYPE_ROOM_INFO;
            case GAME_START:      return GameProtocol.TYPE_GAME_START;
            case GAME_SYNC:       return GameProtocol.TYPE_GAME_SYNC;
            case GAME_MOVE:       return GameProtocol.TYPE_GAME_MOVE;
            case GAME_OVER:       return GameProtocol.TYPE_GAME_OVER;
            case GAME_CHAT:       return GameProtocol.TYPE_GAME_CHAT;
            case WAITING:         return GameProtocol.TYPE_WAITING;
            case RESTART_REQUEST: return GameProtocol.TYPE_RESTART_REQ;
            case TIMER_SYNC:      return GameProtocol.TYPE_TIMER_SYNC;
            case PLAYER_STATUS:   return GameProtocol.TYPE_PLAYER_STATUS;
            case ERROR:           return GameProtocol.TYPE_ERROR;
            default:              return 0;
        }
    }
}

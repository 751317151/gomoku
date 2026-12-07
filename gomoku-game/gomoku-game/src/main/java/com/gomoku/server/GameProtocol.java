package com.gomoku.server;

import io.netty.util.AttributeKey;

/**
 * 自定义二进制协议常量定义
 *
 * 协议帧格式：
 * +----------+----------+----------+============+
 * | 魔数(2B) | 版本(1B) | 类型(1B) | Payload    |
 * | 0xCAFE   | 0x01     | see below| typed data |
 * +----------+----------+----------+============+
 *
 * Payload 对每种 Type 有不同结构，使用紧凑的二进制字段：
 * - 字符串: unsigned short(len) + bytes(utf8)，最多 65535 字节，超出回退 JSON
 * - int: 4 bytes (big-endian)
 * - byte: 1 byte
 *
 * 设计要点：
 * 1. 魔数用于快速识别协议类型（区分 JSON 文本帧和二进制帧）
 * 2. 入站只接受当前版本和客户端方向类型；每条完整 WebSocket 消息一条请求
 * 3. 类型码是固定常量，不依赖 GameMessage.Type 的枚举顺序
 * 4. 跟 JSON 协议共用 WebSocket 路径，按帧类型区分并按连接协商响应编码
 */
public final class GameProtocol {

    /** Set on a channel only after a valid binary request is decoded. */
    public static final AttributeKey<Boolean> BINARY_MODE =
            AttributeKey.valueOf("gomoku.binaryMode");

    private GameProtocol() {}

    // 魔数：二进制帧以 0xCAFE 开头，JSON 帧以 '{' (0x7B) 开头
    public static final short MAGIC = (short) 0xCAFE;
    public static final byte VERSION = 0x01;
    public static final int MAX_STRING_BYTES = 0xFFFF;

    // 类型码（紧凑 byte 值，映射到 GameMessage.Type）
    // 客户端 -> 服务端
    public static final byte TYPE_GET_ROOMS      = 1;
    public static final byte TYPE_JOIN           = 2;
    public static final byte TYPE_SPECTATE       = 3;
    public static final byte TYPE_ADD_AI         = 4;
    public static final byte TYPE_MOVE           = 5;
    public static final byte TYPE_PASS           = 12;  // 停一手（围棋）
    public static final byte TYPE_END_TURN       = 13;  // 结束回合（卡牌等）
    public static final byte TYPE_CHAT           = 6;
    public static final byte TYPE_RESTART        = 7;
    public static final byte TYPE_CANCEL_RESTART = 14;
    public static final byte TYPE_LEAVE          = 8;
    public static final byte TYPE_RECONNECT      = 9;
    public static final byte TYPE_SURRENDER      = 10;
    public static final byte TYPE_PING           = 11;

    // 服务端 -> 客户端
    public static final byte TYPE_ROOM_LIST      = 50;
    public static final byte TYPE_ROOM_INFO      = 51;
    public static final byte TYPE_GAME_START     = 52;
    public static final byte TYPE_GAME_SYNC      = 53;
    public static final byte TYPE_GAME_MOVE      = 54;
    public static final byte TYPE_GAME_OVER      = 55;
    public static final byte TYPE_GAME_CHAT      = 56;
    public static final byte TYPE_WAITING        = 57;
    public static final byte TYPE_RESTART_REQ    = 58;
    public static final byte TYPE_TIMER_SYNC     = 59;
    public static final byte TYPE_ERROR          = 60;
    public static final byte TYPE_PLAYER_STATUS  = 61;

    // 帧头部长度: magic(2) + version(1) + type(1) = 4 bytes
    public static final int HEADER_SIZE = 4;
}

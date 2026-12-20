"use strict";
const PROTOCOL_MAGIC = 0xCAFE;
const PROTOCOL_VERSION = 0x01;
const BIN_MOVE_FROM = 0x80;
const BIN_TYPE = {
    GET_ROOMS: 1, JOIN: 2, SPECTATE: 3, ADD_AI: 4, MOVE: 5,
    CHAT: 6, RESTART: 7, LEAVE: 8, RECONNECT: 9, SURRENDER: 10,
    PASS: 12, END_TURN: 13, CANCEL_RESTART: 14, PING: 11,
    ROOM_LIST: 50, ROOM_INFO: 51, GAME_START: 52, GAME_SYNC: 53,
    GAME_MOVE: 54, GAME_OVER: 55, GAME_CHAT: 56, WAITING: 57,
    RESTART_REQUEST: 58, TIMER_SYNC: 59, ERROR: 60, PLAYER_STATUS: 61
};
const BIN_TYPE_NAME = {};
Object.keys(BIN_TYPE).forEach(name => { BIN_TYPE_NAME[BIN_TYPE[name]] = name; });
function asText(value) { return typeof value === 'string' ? value : String(value ?? ''); }
function asNullableText(value) { return value == null ? value : asText(value); }
function asByte(value) { return Number(value); }
function encodeBinary(msg) {
    if (!msg || msg.guestToken != null || msg.actionVersion != null || msg.action !== undefined
        || msg.handIndices != null || msg.targetSide !== undefined || msg.targetIndex !== undefined
        || msg.type === 'END_TURN' || (msg.type === 'ADD_AI' && msg.roomId != null))
        return null;
    try {
        return encodeBinaryRequest(msg);
    }
    catch (error) {
        if (errorName(error) === 'RangeError')
            return null;
        throw error;
    }
}
function encodeBinaryRequest(msg) {
    const typeCode = BIN_TYPE[msg.type];
    if (!Number.isInteger(typeCode) || typeCode >= BIN_TYPE.ROOM_LIST)
        return null;
    const parts = [];
    const header = new ArrayBuffer(4), dataView = new DataView(header);
    dataView.setUint16(0, PROTOCOL_MAGIC);
    dataView.setUint8(2, PROTOCOL_VERSION);
    dataView.setUint8(3, typeCode);
    parts.push(new Uint8Array(header));
    switch (typeCode) {
        case BIN_TYPE.PING:
        case BIN_TYPE.GET_ROOMS:
        case BIN_TYPE.LEAVE:
        case BIN_TYPE.PASS:
        case BIN_TYPE.RESTART:
        case BIN_TYPE.CANCEL_RESTART:
        case BIN_TYPE.SURRENDER: break;
        case BIN_TYPE.JOIN:
            parts.push(encodeStr(asText(msg.playerName)));
            parts.push(encodeNullableStr(asNullableText(msg.roomId)));
            parts.push(encodeNullableStr(asNullableText(msg.gameType)));
            parts.push(encodeNullableStr(asNullableText(msg.deck)));
            parts.push(encodeNullableStr(asNullableText(msg.deckCards)));
            parts.push(new Uint8Array([msg.createRoom ? 1 : 0, asByte(msg.playerCount || 0)]));
            parts.push(encodeNullableStr(asNullableText(msg.entryMode)));
            break;
        case BIN_TYPE.SPECTATE:
            parts.push(encodeStr(asText(msg.playerName)));
            parts.push(encodeStr(asText(msg.roomId)));
            break;
        case BIN_TYPE.ADD_AI:
            parts.push(encodeNullableStr(asNullableText(msg.data)));
            parts.push(encodeNullableStr(asNullableText(msg.deck)));
            break;
        case BIN_TYPE.MOVE: {
            const from = Number.isInteger(msg.fromRow) && Number(msg.fromRow) >= 0 && Number.isInteger(msg.fromCol) && Number(msg.fromCol) >= 0;
            parts.push(new Uint8Array([asByte(msg.row), asByte(msg.col), ...(from ? [BIN_MOVE_FROM, asByte(msg.fromRow), asByte(msg.fromCol)] : [])]));
            const sequence = new ArrayBuffer(4);
            new DataView(sequence).setInt32(0, Number(msg.moveSeq) || 0);
            parts.push(new Uint8Array(sequence));
            break;
        }
        case BIN_TYPE.CHAT:
            parts.push(encodeStr(asText(msg.message)));
            break;
        case BIN_TYPE.RECONNECT:
            parts.push(encodeStr(asText(msg.sessionId)));
            break;
    }
    const totalLength = parts.reduce((total, part) => total + part.length, 0);
    if (totalLength > 65536)
        return null;
    const result = new Uint8Array(totalLength);
    let offset = 0;
    for (const part of parts) {
        result.set(part, offset);
        offset += part.length;
    }
    return result.buffer;
}
function encodeStr(value) {
    const bytes = new TextEncoder().encode(value);
    if (bytes.length > 0xffff)
        throw new RangeError('Binary string exceeds v1 UTF-8 length');
    const length = new ArrayBuffer(2);
    new DataView(length).setUint16(0, bytes.length);
    const result = new Uint8Array(2 + bytes.length);
    result.set(new Uint8Array(length), 0);
    result.set(bytes, 2);
    return result;
}
function encodeNullableStr(value) {
    if (value === null || value === undefined)
        return new Uint8Array([0]);
    const bytes = encodeStr(value), result = new Uint8Array(1 + bytes.length);
    result[0] = 1;
    result.set(bytes, 1);
    return result;
}
function decodeBinary(arrayBuffer) {
    try {
        return decodeBinaryResponse(arrayBuffer);
    }
    catch (error) {
        if (errorName(error) === 'RangeError' || errorName(error) === 'TypeError')
            return null;
        throw error;
    }
}
function errorName(error) {
    return typeof error === 'object' && error !== null && 'name' in error && typeof error.name === 'string'
        ? error.name : '';
}
function decodeBinaryResponse(arrayBuffer) {
    const data = new DataView(arrayBuffer);
    if (data.byteLength < 4)
        return null;
    if (data.getUint16(0) !== PROTOCOL_MAGIC || data.getUint8(2) !== PROTOCOL_VERSION)
        return null;
    const typeCode = data.getUint8(3), typeName = BIN_TYPE_NAME[typeCode];
    if (!typeName || typeCode < BIN_TYPE.ROOM_LIST)
        return null;
    const message = { type: typeName };
    let offset = 4;
    const readStr = () => { if (offset + 2 > data.byteLength)
        throw new RangeError('Missing binary string length'); const length = data.getUint16(offset); offset += 2; if (offset + length > data.byteLength)
        throw new RangeError('Truncated binary string'); const bytes = new Uint8Array(arrayBuffer, offset, length); offset += length; return new TextDecoder('utf-8', { fatal: true }).decode(bytes); };
    const readNullableStr = () => { if (offset + 1 > data.byteLength)
        throw new RangeError('Missing nullable string flag'); const flag = data.getUint8(offset++); if (flag === 0)
        return null; if (flag !== 1)
        throw new RangeError('Invalid nullable string flag'); return readStr(); };
    const readByte = () => data.getUint8(offset++);
    const readInt = () => { const value = data.getInt32(offset); offset += 4; return value; };
    switch (typeCode) {
        case BIN_TYPE.WAITING:
            message.roomId = readNullableStr();
            message.playerId = readNullableStr();
            message.sessionId = readNullableStr();
            message.message = readNullableStr();
            if (offset < data.byteLength)
                message.gameType = readNullableStr();
            break;
        case BIN_TYPE.GAME_START:
            message.roomId = readNullableStr();
            message.playerId = readNullableStr();
            message.stone = readByte();
            message.gameType = readNullableStr();
            message.message = readNullableStr();
            message.data = readNullableStr();
            if (offset < data.byteLength)
                message.sessionId = readNullableStr();
            break;
        case BIN_TYPE.GAME_MOVE:
            message.roomId = readNullableStr();
            message.playerId = readNullableStr();
            message.playerName = readNullableStr();
            message.row = readByte();
            message.col = readByte();
            message.stone = readByte();
            message.moveSeq = readInt();
            message.data = readNullableStr();
            break;
        case BIN_TYPE.GAME_OVER:
            message.roomId = readNullableStr();
            message.winner = readNullableStr();
            message.message = readNullableStr();
            message.data = readNullableStr();
            break;
        case BIN_TYPE.GAME_CHAT:
            message.roomId = readNullableStr();
            message.playerId = readNullableStr();
            message.playerName = readNullableStr();
            message.message = readNullableStr();
            break;
        case BIN_TYPE.GAME_SYNC:
            message.roomId = readNullableStr();
            message.playerId = readNullableStr();
            message.sessionId = readNullableStr();
            message.stone = readByte();
            message.gameType = readNullableStr();
            message.message = readNullableStr();
            message.data = readNullableStr();
            break;
        case BIN_TYPE.ROOM_INFO:
        case BIN_TYPE.ROOM_LIST:
            message.roomId = readNullableStr();
            message.data = readNullableStr();
            break;
        case BIN_TYPE.RESTART_REQUEST:
            message.roomId = readNullableStr();
            message.playerName = readNullableStr();
            message.message = readNullableStr();
            if (offset < data.byteLength)
                message.playerId = readNullableStr();
            if (offset < data.byteLength)
                message.data = readNullableStr();
            break;
        case BIN_TYPE.TIMER_SYNC:
            message.roomId = readNullableStr();
            message.data = readNullableStr();
            if (offset < data.byteLength) {
                message.timeLeft = readInt();
                message.totalTimeLeft = readInt();
            }
            break;
        case BIN_TYPE.PLAYER_STATUS:
            message.roomId = readNullableStr();
            message.playerId = readNullableStr();
            message.message = readNullableStr();
            if (offset < data.byteLength)
                message.data = readNullableStr();
            break;
        case BIN_TYPE.ERROR:
            message.message = readNullableStr();
            if (offset < data.byteLength)
                message.data = readNullableStr();
            break;
    }
    return offset === data.byteLength ? message : null;
}

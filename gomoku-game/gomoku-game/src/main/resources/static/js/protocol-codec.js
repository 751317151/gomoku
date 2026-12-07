/* Binary WebSocket codec; payload field order mirrors the server protocol. */
// ============================================================
// 二进制协议引擎
// ============================================================
const PROTOCOL_MAGIC = 0xCAFE;
const PROTOCOL_VERSION = 0x01;

// 类型码映射（与服务端 GameProtocol 对齐）
const BIN_TYPE = {
  GET_ROOMS: 1, JOIN: 2, SPECTATE: 3, ADD_AI: 4, MOVE: 5,
  CHAT: 6, RESTART: 7, LEAVE: 8, RECONNECT: 9, SURRENDER: 10,
  PASS: 12, END_TURN: 13, CANCEL_RESTART: 14, PING: 11,
  ROOM_LIST: 50, ROOM_INFO: 51, GAME_START: 52, GAME_SYNC: 53,
  GAME_MOVE: 54, GAME_OVER: 55, GAME_CHAT: 56, WAITING: 57,
  RESTART_REQUEST: 58, TIMER_SYNC: 59, ERROR: 60, PLAYER_STATUS: 61
};
// 多字节可选起点扩展：服务端旧解析器按字节数判断，带此值才读取 fromRow/fromCol。
const BIN_MOVE_FROM = 0x80;
const BIN_TYPE_NAME = {};
Object.keys(BIN_TYPE).forEach(k => BIN_TYPE_NAME[BIN_TYPE[k]] = k);

function encodeBinary(msg) {
  // v1 cannot represent credentials, optimistic concurrency or card targets.
  // Returning null lets send() preserve the complete request as JSON.
  if (!msg || msg.guestToken != null || msg.actionVersion != null
    || msg.action !== undefined || msg.handIndices != null
    || msg.targetSide !== undefined || msg.targetIndex !== undefined
    || msg.type === 'END_TURN' || (msg.type === 'ADD_AI' && msg.roomId != null)) return null;
  try {
    return encodeBinaryRequest(msg);
  } catch (error) {
    if (error?.name === 'RangeError') return null;
    throw error;
  }
}

function encodeBinaryRequest(msg) {
  const typeCode = BIN_TYPE[msg.type];
  if (!Number.isInteger(typeCode) || typeCode >= BIN_TYPE.ROOM_LIST) return null;

  const parts = [];
  // Header: magic(2) + version(1) + type(1)
  const header = new ArrayBuffer(4);
  const dv = new DataView(header);
  dv.setUint16(0, PROTOCOL_MAGIC);
  dv.setUint8(2, PROTOCOL_VERSION);
  dv.setUint8(3, typeCode);
  parts.push(new Uint8Array(header));

  // Payload by type
  switch (typeCode) {
    case BIN_TYPE.PING:
    case BIN_TYPE.GET_ROOMS:
    case BIN_TYPE.LEAVE:
    case BIN_TYPE.PASS:
    case BIN_TYPE.RESTART:
    case BIN_TYPE.CANCEL_RESTART:
    case BIN_TYPE.SURRENDER:
      break; // no payload
    case BIN_TYPE.JOIN:
      parts.push(encodeStr(msg.playerName || ''));
      parts.push(encodeNullableStr(msg.roomId));
      parts.push(encodeNullableStr(msg.gameType));
      parts.push(encodeNullableStr(msg.deck));
      parts.push(encodeNullableStr(msg.deckCards));
      parts.push(new Uint8Array([msg.createRoom ? 1 : 0, msg.playerCount || 0]));
      parts.push(encodeNullableStr(msg.entryMode));
      break;
    case BIN_TYPE.SPECTATE:
      parts.push(encodeStr(msg.playerName || ''));
      parts.push(encodeStr(msg.roomId || ''));
      break;
    case BIN_TYPE.ADD_AI:
      parts.push(encodeNullableStr(msg.data));
      parts.push(encodeNullableStr(msg.deck));
      break;
    case BIN_TYPE.MOVE:
      const from = Number.isInteger(msg.fromRow) && msg.fromRow >= 0
        && Number.isInteger(msg.fromCol) && msg.fromCol >= 0;
      parts.push(new Uint8Array([msg.row, msg.col, ...(from ? [BIN_MOVE_FROM, msg.fromRow, msg.fromCol] : [])]));
      const seqBuf = new ArrayBuffer(4);
      new DataView(seqBuf).setInt32(0, msg.moveSeq || 0);
      parts.push(new Uint8Array(seqBuf));
      break;
    case BIN_TYPE.CHAT:
      parts.push(encodeStr(msg.message || ''));
      break;
    case BIN_TYPE.RECONNECT:
      parts.push(encodeStr(msg.sessionId || ''));
      break;
  }

  // 合并
  let totalLen = 0;
  for (const p of parts) totalLen += p.length;
  if (totalLen > 65536) return null; // Netty's aggregate request size limit
  const result = new Uint8Array(totalLen);
  let offset = 0;
  for (const p of parts) { result.set(p, offset); offset += p.length; }
  return result.buffer;
}

function encodeStr(str) {
  const encoder = new TextEncoder();
  const bytes = encoder.encode(str);
  if (bytes.length > 0xffff) throw new RangeError('Binary string exceeds v1 UTF-8 length');
  const lenBuf = new ArrayBuffer(2);
  new DataView(lenBuf).setUint16(0, bytes.length);
  const result = new Uint8Array(2 + bytes.length);
  result.set(new Uint8Array(lenBuf), 0);
  result.set(bytes, 2);
  return result;
}

function encodeNullableStr(str) {
  if (str === null || str === undefined) return new Uint8Array([0]);
  const bytes = encodeStr(str);
  const result = new Uint8Array(1 + bytes.length);
  result[0] = 1;
  result.set(bytes, 1);
  return result;
}

function decodeBinary(arrayBuffer) {
  try {
    return decodeBinaryResponse(arrayBuffer);
  } catch (error) {
    if (error?.name === 'RangeError' || error?.name === 'TypeError') return null;
    throw error;
  }
}

function decodeBinaryResponse(arrayBuffer) {
  const data = new DataView(arrayBuffer);
  if (data.byteLength < 4) return null;
  const magic = data.getUint16(0);
  if (magic !== PROTOCOL_MAGIC) return null;
  const version = data.getUint8(2);
  if (version !== PROTOCOL_VERSION) return null;
  const typeCode = data.getUint8(3);
  const typeName = BIN_TYPE_NAME[typeCode];
  if (!typeName || typeCode < BIN_TYPE.ROOM_LIST) return null;

  const msg = { type: typeName };
  let offset = 4;

  function readStr() {
    if (offset + 2 > data.byteLength) throw new RangeError('Missing binary string length');
    const len = data.getUint16(offset); offset += 2;
    if (offset + len > data.byteLength) throw new RangeError('Truncated binary string');
    const bytes = new Uint8Array(arrayBuffer, offset, len);
    offset += len;
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  }
  function readNullableStr() {
    if (offset + 1 > data.byteLength) throw new RangeError('Missing nullable string flag');
    const flag = data.getUint8(offset); offset += 1;
    if (flag === 0) return null;
    if (flag !== 1) throw new RangeError('Invalid nullable string flag');
    return readStr();
  }
  function readByte() {
    const value = data.getUint8(offset); offset++; return value;
  }
  function readInt() {
    const value = data.getInt32(offset); offset += 4; return value;
  }

  switch (typeCode) {
    case BIN_TYPE.WAITING:
      msg.roomId = readNullableStr();
      msg.playerId = readNullableStr();
      msg.sessionId = readNullableStr();
      msg.message = readNullableStr();
      if (offset < data.byteLength) msg.gameType = readNullableStr();
      break;
    case BIN_TYPE.GAME_START:
      msg.roomId = readNullableStr();
      msg.playerId = readNullableStr();
      msg.stone = readByte();
      msg.gameType = readNullableStr();
      msg.message = readNullableStr();
      msg.data = readNullableStr();
      if (offset < data.byteLength) msg.sessionId = readNullableStr();
      break;
    case BIN_TYPE.GAME_MOVE:
      msg.roomId = readNullableStr();
      msg.playerId = readNullableStr();
      msg.playerName = readNullableStr();
      msg.row = readByte();
      msg.col = readByte();
      msg.stone = readByte();
      msg.moveSeq = readInt();
      msg.data = readNullableStr();
      break;
    case BIN_TYPE.GAME_OVER:
      msg.roomId = readNullableStr();
      msg.winner = readNullableStr();
      msg.message = readNullableStr();
      msg.data = readNullableStr();
      break;
    case BIN_TYPE.GAME_CHAT:
      msg.roomId = readNullableStr();
      msg.playerId = readNullableStr();
      msg.playerName = readNullableStr();
      msg.message = readNullableStr();
      break;
    case BIN_TYPE.GAME_SYNC:
      msg.roomId = readNullableStr();
      msg.playerId = readNullableStr();
      msg.sessionId = readNullableStr();
      msg.stone = readByte();
      msg.gameType = readNullableStr();
      msg.message = readNullableStr();
      msg.data = readNullableStr();
      break;
    case BIN_TYPE.ROOM_INFO:
    case BIN_TYPE.ROOM_LIST:
      msg.roomId = readNullableStr();
      msg.data = readNullableStr();
      break;
    case BIN_TYPE.RESTART_REQUEST:
      msg.roomId = readNullableStr();
      msg.playerName = readNullableStr();
      msg.message = readNullableStr();
      if (offset < data.byteLength) msg.playerId = readNullableStr();
      if (offset < data.byteLength) msg.data = readNullableStr();
      break;
    case BIN_TYPE.TIMER_SYNC:
      msg.roomId = readNullableStr();
      msg.data = readNullableStr();
      if (offset < data.byteLength) {
        msg.timeLeft = readInt();
        msg.totalTimeLeft = readInt();
      }
      break;
    case BIN_TYPE.PLAYER_STATUS:
      msg.roomId = readNullableStr();
      msg.playerId = readNullableStr();
      msg.message = readNullableStr();
      if (offset < data.byteLength) msg.data = readNullableStr();
      break;
    case BIN_TYPE.ERROR:
      msg.message = readNullableStr();
      // 可选附加数据（如落子被拒时服务端回传的当前手数）
      if (offset < data.byteLength) msg.data = readNullableStr();
      break;
  }
  return offset === data.byteLength ? msg : null;
}

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../../src/main/resources/static/js/protocol-codec.js', import.meta.url), 'utf8');
const sandbox = { ArrayBuffer, DataView, TextDecoder, TextEncoder, Uint8Array };
runInNewContext(source, sandbox, { filename: 'protocol-codec.js' });

let checks = 0;
function check(label, condition) {
  assert.ok(condition, label);
  checks++;
  console.log('[protocol-codec] PASS ' + label);
}
function equalBytes(actual, expected, label) {
  assert.deepEqual([...new Uint8Array(actual)], expected, label);
  checks++;
  console.log('[protocol-codec] PASS ' + label);
}
function equalMessage(actual, expected, label) {
  // The codec runs in a VM realm, so normalize its object prototype before
  // comparing the decoded wire fields with host-realm expectations.
  assert.deepEqual(JSON.parse(JSON.stringify(actual)), expected, label);
  checks++;
  console.log('[protocol-codec] PASS ' + label);
}
const u16 = value => [(value >>> 8) & 0xff, value & 0xff];
function str(value) {
  const data = [...new TextEncoder().encode(value)];
  return [...u16(data.length), ...data];
}
const nullable = value => value == null ? [0] : [1, ...str(value)];
function frame(type, payload = []) {
  const bytes = new Uint8Array(4 + payload.length);
  bytes.set([0xca, 0xfe, 1, type]);
  bytes.set(payload, 4);
  return bytes.buffer;
}

equalBytes(sandbox.encodeBinary({ type: 'PING' }), [0xca,0xfe,1,11], '空载荷请求保留 magic、版本与类型码');
const join = sandbox.encodeBinary({ type: 'JOIN', playerName: '小红', roomId: null, gameType: 'BATTLESHIP', deck: null,
  deckCards: null, createRoom: true, playerCount: 2, entryMode: 'PUBLIC' });
const joinPayload = [...str('小红'), ...nullable(null), ...nullable('BATTLESHIP'), ...nullable(null), ...nullable(null),
  1, 2, ...nullable('PUBLIC')];
equalBytes(join, [0xca,0xfe,1,2, ...joinPayload], 'JOIN 的 UTF-8、可空字段和扩展尾字段顺序稳定');
const move = sandbox.encodeBinary({ type: 'MOVE', row: 9, col: 3, fromRow: 4, fromCol: 5, moveSeq: 0x123456 });
equalBytes(move, [0xca,0xfe,1,5, 9,3,0x80,4,5, 0,0x12,0x34,0x56], 'MOVE 起点扩展与序号使用服务端约定字节序');
check('未知客户端消息安全返回 null', sandbox.encodeBinary({ type: 'NOT_A_MESSAGE' }) === null);

const roomsJson = JSON.stringify([{ roomId: 'R-1', gameType: 'BATTLESHIP' }]);
equalMessage(sandbox.decodeBinary(frame(50, [...nullable(null), ...nullable(roomsJson)])),
  { type: 'ROOM_LIST', roomId: null, data: roomsJson }, 'ROOM_LIST 响应和空房号正确解码');

const gameStartPayload = [...nullable('R-2'), ...nullable('P-1'), 2, ...nullable('BATTLESHIP'),
  ...nullable('开局'), ...nullable('{"phase":"DEPLOY"}'), ...nullable('session-1')];
equalMessage(sandbox.decodeBinary(frame(52, gameStartPayload)), {
  type: 'GAME_START', roomId: 'R-2', playerId: 'P-1', stone: 2, gameType: 'BATTLESHIP',
  message: '开局', data: '{"phase":"DEPLOY"}', sessionId: 'session-1'
}, 'GAME_START 保留新增 sessionId 扩展');

const gameMovePayload = [...nullable('R-2'), ...nullable('P-1'), ...nullable('小红'), 3, 4, 1,
  0,0,0,7, ...nullable('{"moveSeq":7}')];
equalMessage(sandbox.decodeBinary(frame(54, gameMovePayload)), {
  type: 'GAME_MOVE', roomId: 'R-2', playerId: 'P-1', playerName: '小红', row: 3, col: 4,
  stone: 1, moveSeq: 7, data: '{"moveSeq":7}'
}, 'GAME_MOVE 行动序号和状态尾字段解码');

const status = frame(61, [...nullable('R-2'), ...nullable('P-1'), ...nullable('离线'), ...nullable('{"grace":60}')]);
equalMessage(sandbox.decodeBinary(status), {
  type: 'PLAYER_STATUS', roomId: 'R-2', playerId: 'P-1', message: '离线', data: '{"grace":60}'
}, 'PLAYER_STATUS 可选快照尾字段解码');
const legacyStatus = sandbox.decodeBinary(frame(61, [...nullable('R-2'), ...nullable('P-1'), ...nullable('离线')]));
check('旧版 PLAYER_STATUS 不带扩展字段仍可解码', legacyStatus.data === undefined);

const restart = sandbox.decodeBinary(frame(58, [...nullable('R-2'), ...nullable('小红'), ...nullable('准备'),
  ...nullable('P-1'), ...nullable('{"ready":true}') ]));
equalMessage(restart, { type: 'RESTART_REQUEST', roomId: 'R-2', playerName: '小红', message: '准备',
  playerId: 'P-1', data: '{"ready":true}' }, 'RESTART_REQUEST 身份和准备状态尾字段解码');

check('短帧、错误 magic 与未知服务端类型均安全拒绝',
  sandbox.decodeBinary(new ArrayBuffer(3)) === null
  && sandbox.decodeBinary(new Uint8Array([0xca,0xfe,1,99]).buffer) === null
  && sandbox.decodeBinary(new Uint8Array([0,0,1,50]).buffer) === null
  && sandbox.decodeBinary(frame(99)) === null);

check('凭证、行动版本、手牌和目标字段强制保留 JSON', [
  { type: 'ADD_AI', data: '4', roomId: 'ROOM-ABC123' },
  { type: 'JOIN', guestToken: 'token' }, { type: 'RECONNECT', sessionId: 'session', guestToken: 'token' },
  { type: 'MOVE', actionVersion: 'round-2' }, { type: 'MOVE', handIndices: '0,2' },
  { type: 'MOVE', action: 0 }, { type: 'MOVE', targetSide: 2, targetIndex: 1 }, { type: 'END_TURN' },
  { type: 'ROOM_LIST' }, { type: 'toString' }
].every(message => sandbox.encodeBinary(message) === null));

for (const [label, value] of [['ASCII', 'x'.repeat(65535)], ['中文', '棋'.repeat(21845)], ['emoji', '🎲'.repeat(16383) + 'abc']]) {
  const encoded = sandbox.encodeStr(value);
  check(label + ' 的 65535 字节字符串长度不截断', new DataView(encoded.buffer).getUint16(0) === 65535);
  assert.throws(() => sandbox.encodeStr(value + 'a'), { name: 'RangeError' });
  check(label + ' 的超限请求降级 JSON', sandbox.encodeBinary({ type: 'CHAT', message: value + 'a' }) === null);
}
check('完整请求也受 64KB 限制而非只检查单个字段',
  sandbox.encodeBinary({ type: 'CHAT', message: 'x'.repeat(65530) }).byteLength === 65536
  && sandbox.encodeBinary({ type: 'CHAT', message: 'x'.repeat(65531) }) === null
  && sandbox.encodeBinary({ type: 'JOIN', playerName: 'x'.repeat(40000), roomId: 'x'.repeat(40000) }) === null);

const requiredResponses = [
  frame(50, [0, 0]), frame(51, [0, 0]),
  frame(52, [0, 0, 1, 0, 0, 0]), frame(53, [0, 0, 0, 1, 0, 0, 0]),
  frame(54, [0, 0, 0, 7, 7, 1, 0, 0, 0, 1, 0]), frame(55, [0, 0, 0, 0]),
  frame(56, [0, 0, 0, 0]), frame(57, [0, 0, 0, 0]),
  frame(58, [0, 0, 0]), frame(59, [0, 0]), frame(60, [0]), frame(61, [0, 0, 0])
];
check('所有服务端消息的必需字段截断均拒绝且不抛异常', requiredResponses.every(valid => {
  assert.ok(sandbox.decodeBinary(valid));
  for (let length = 0; length < valid.byteLength; length++) assert.equal(sandbox.decodeBinary(valid.slice(0, length)), null);
  return true;
}));
check('错误版本、反向请求、错误标记、UTF-8 与尾随字节均拒绝', [
  new Uint8Array([0xca, 0xfe, 2, 50, 0, 0]).buffer, frame(1), frame(50, [2, 0, 0]),
  frame(60, [1, 0, 1, 0xff]), frame(50, [0, 0, 42])
].every(value => sandbox.decodeBinary(value) === null));

equalMessage(sandbox.decodeBinary(frame(57, [0, 0, 0, 0, ...nullable('GOMOKU')])), {
  type: 'WAITING', roomId: null, playerId: null, sessionId: null, message: null, gameType: 'GOMOKU'
}, 'WAITING 可选玩法尾字段保留并兼容旧帧');
equalMessage(sandbox.decodeBinary(frame(59, [0, 0, 0, 0, 0, 30, 0, 0, 2, 88])), {
  type: 'TIMER_SYNC', roomId: null, data: null, timeLeft: 30, totalTimeLeft: 600
}, 'TIMER_SYNC 可选秒数尾字段保留并兼容旧帧');
console.log('[protocol-codec] ' + checks + ' checks passed');

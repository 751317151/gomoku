// Actual canvas GAME_MOVE handler regression, including real PASS encodings.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { Session } from 'node:inspector';
import { join, resolve } from 'node:path';
import { createContext, runInContext } from 'node:vm';

const source = readFileSync(new URL('../../src/main/resources/static/app.js', import.meta.url), 'utf8');
const catalog = readFileSync(new URL('../../src/main/resources/static/js/games.js', import.meta.url), 'utf8');
const start = source.indexOf('function handleGameMove(msg) {');
const end = source.indexOf('/** 本局结算时生效的限时活动', start);
const modStart = source.indexOf('function mod()');
const modEnd = source.indexOf('\n', modStart);
const viewStart = source.indexOf('function applyViewData(dataStr) {');
const viewEnd = source.indexOf('// 落子预览', viewStart);
assert.ok(start >= 0 && end > start && modStart >= 0 && modEnd > modStart && viewStart >= 0 && viewEnd > viewStart);
const handler = source.slice(start, end);
const filename = 'app.js:pass-move-count';
const context = createContext({ addEventListener() {} }); context.window = context;
runInContext(catalog, context);
runInContext(source.slice(modStart, modEnd), context);
runInContext(source.slice(viewStart, viewEnd), context);
const session = new Session(); session.connect();
const post = (method, params = {}) => new Promise((resolve, reject) => session.post(method, params, (error, result) => error ? reject(error) : resolve(result)));
await post('Profiler.enable'); await post('Profiler.startPreciseCoverage', { callCount: true, detailed: true });
runInContext(handler, context, { filename });
const cases = [];
function check(label, test) {
  try { test(); cases.push({ label, passed: true }); }
  catch (error) { cases.push({ label, passed: false, error: error.message }); }
}
const plain = value => JSON.parse(JSON.stringify(value));
function prepare(type, count = 0, seq = 0) {
  const node = { textContent: '手数: ' + count };
  const board = plain(context.GameModules[type].initialBoard());
  const before = plain(board);
  const calls = { draw: [], turn: [], chat: [], sound: 0, pulse: 0, connection: [] };
  Object.assign(context, { currentGameType: type, currentTurn: 1, moveCount: count, moveSeq: seq,
    board, players: { passing: { name: '过手玩家' } }, selectedFrom: { row: 1, col: 1 }, lastMove: [1, 1],
    rpgView: { stale: true }, timerData: { stale: true }, actionVersion: 1, roomId: 'pass-room',
    document: { getElementById(id) { assert.equal(id, 'move-count'); return node; } },
    drawBoard() { calls.draw.push({ count: context.moveCount, seq: context.moveSeq }); },
    updateTurnStatus() { calls.turn.push({ count: context.moveCount, seq: context.moveSeq }); },
    addChat(text, kind) { calls.chat.push({ text, kind }); },
    playStoneSound() { calls.sound++; },
    showStonePulse() { calls.pulse++; },
    updateConnectionState(state, roomId) { calls.connection.push({ state, roomId }); }
  });
  return { node, board, before, calls };
}
function message(count, seq, data = {}) {
  if (arguments.length === 0) { count = 1; seq = 1; }
  return { row: -2, col: -2, stone: 1, playerId: 'passing', playerName: '旧协议玩家', moveSeq: seq,
    data: JSON.stringify({ turn: 2, moveCount: count, effects: [],
      timers: { stepTime: 30, connectionState: { online: true } }, actionVersion: 3,
      view: { marker: 'updated', log: [] }, ...data }) };
}
function verify(state, count, seq, updates = 1) {
  assert.equal(context.moveCount, count, 'Displayed move count must use the authoritative count or one legacy increment');
  assert.equal(context.moveSeq, seq, 'The protocol sequence is synchronized independently');
  assert.equal(state.node.textContent, '手数: ' + count);
  assert.equal(context.lastMove, null, 'PASS clears the stone marker');
  assert.equal(context.selectedFrom, null, 'New action clears selection');
  assert.deepEqual(plain(context.board), state.before, 'PASS without effects leaves all board cells untouched');
  assert.equal(state.calls.sound, 0, 'A PASS never plays the stone sound');
  assert.equal(state.calls.pulse, 0, 'A PASS never triggers a landing effect');
  assert.equal(state.calls.draw.length, updates); assert.equal(state.calls.turn.length, updates);
  assert.deepEqual(state.calls.draw.at(-1), { count, seq });
  assert.deepEqual(state.calls.turn.at(-1), { count, seq });
}
const invalid = [undefined, null, -1, -0.5, 1.5, '4', true, {}, [], NaN, Infinity, Number.MAX_SAFE_INTEGER + 1];
for (const type of ['FLIGHT_CHESS', 'GO9']) {
  check(type + ': first genuine PASS uses 1 action and sequence 1, without placing a stone', () => {
    const state = prepare(type); context.handleGameMove(message()); verify(state, 1, 1);
    assert.equal(context.currentTurn, 2); assert.equal(context.timerData.stepTime, 30); assert.equal(context.actionVersion, 3);
    assert.equal(state.calls.connection.length, 1);
    assert.ok(state.calls.chat[0].text.includes(type === 'FLIGHT_CHESS' ? '跳过本回合' : '停一手'));
    if (type === 'FLIGHT_CHESS') assert.equal(context.rpgView.marker, 'updated');
  });
  check(type + ': repeated PASS snapshots retain the same authoritative action count', () => {
    const state = prepare(type, 3, 3);
    for (let update = 1; update <= 3; update++) { context.handleGameMove(message(4, 4)); verify(state, 4, 4, update); }
  });
  check(type + ': successive genuine PASS actions advance the displayed history', () => {
    const state = prepare(type);
    for (let update = 1; update <= 2; update++) { context.handleGameMove(message(update, update)); verify(state, update, update, update); }
  });
  for (const [label, count, seq, localCount, localSeq] of [
    ['zero resets an ahead UI', 0, 0, 9, 9],
    ['count and sequence are independently authoritative', 2, 56, 9, 4],
    ['count stays stable as sequence changes', 4, 56, 4, 55],
    ['safe integer upper edge', Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER, 0, 0]
  ]) check(type + ': field contract fixture: ' + label, () => {
    const state = prepare(type, localCount, localSeq); context.handleGameMove(message(count, seq)); verify(state, count, seq);
  });
  for (const [index, value] of invalid.entries()) {
    check(type + ': invalid or absent count fixture ' + index + ' uses one legacy increment', () => {
      const state = prepare(type, 9, 4); context.handleGameMove(message(value, 56)); verify(state, 10, 56);
    });
    check(type + ': invalid or absent sequence fixture ' + index + ' preserves the protocol sequence', () => {
      const state = prepare(type, 9, 4); context.handleGameMove(message(2, value)); verify(state, 2, 4);
    });
  }
  for (const payload of ['{', '2', null, JSON.stringify({ turn: 2 })]) {
    check(type + ': old/malformed payload fixture ' + String(payload) + ' counts an accepted PASS once', () => {
      const state = prepare(type, 9, 4); const msg = message(); msg.data = payload; delete msg.moveSeq;
      context.handleGameMove(msg); verify(state, 10, 4);
    });
  }
  check(type + ': unknown player uses the message name in PASS feedback', () => {
    const state = prepare(type); const msg = message(); msg.playerId = 'unknown'; context.handleGameMove(msg);
    verify(state, 1, 1); assert.ok(state.calls.chat[0].text.startsWith('旧协议玩家'));
  });
}
for (const type of ['GOMOKU', 'FLIGHT_CHESS']) {
  check(type + ': ordinary canvas action also honors count independently from sequence', () => {
    const state = prepare(type, 9, 4); const msg = message(2, 56); msg.row = 0; msg.col = 0;
    context.handleGameMove(msg); assert.equal(context.moveCount, 2); assert.equal(context.moveSeq, 56);
    assert.equal(state.node.textContent, '手数: 2'); assert.equal(state.calls.sound, 1);
  });
  check(type + ': ordinary legacy canvas action increments exactly once', () => {
    const state = prepare(type, 9, 4); const msg = message(undefined, undefined); msg.row = 0; msg.col = 0;
    context.handleGameMove(msg); assert.equal(context.moveCount, 10); assert.equal(context.moveSeq, 4);
    assert.equal(state.node.textContent, '手数: 10'); assert.equal(state.calls.sound, 1);
  });
}
const captured = await post('Profiler.takePreciseCoverage'); await post('Profiler.stopPreciseCoverage'); session.disconnect();
const script = captured.result.find(item => item.url === filename);
const fn = script.functions.find(item => item.functionName === 'handleGameMove');
const passStart = handler.indexOf('  // 停一手广播');
const passEnd = handler.indexOf('  // 跳棋的合法走法', passStart);
assert.ok(passStart >= 0 && passEnd > passStart);
let covered = 0;
for (let offset = passStart; offset < passEnd; offset++) {
  const range = fn.ranges.filter(range => range.startOffset <= offset && range.endOffset > offset)
    .sort((a, b) => (a.endOffset - a.startOffset) - (b.endOffset - b.startOffset))[0];
  if (range?.count > 0) covered++;
}
const hash = value => createHash('sha256').update(value).digest('hex').toUpperCase();
const report = { appSha256: hash(source), catalogSha256: hash(catalog), scriptSha256: hash(readFileSync(new URL(import.meta.url), 'utf8')),
  scope: 'Production canvas handler with actual catalog. First/successive PASS scenarios use real 1/2 history semantics; zero and divergent values are independent protocol field fixtures, not claimed real gameplay.',
  coverage: { scope: 'PASS through canvas sequence synchronization source span; not line or project coverage',
    coveredSourceUnits: covered, totalSourceUnits: passEnd - passStart, sourceUnitPercent: covered / (passEnd - passStart) * 100 },
  passed: cases.filter(item => item.passed).length, failed: cases.filter(item => !item.passed).length, cases };
const out = resolve(process.env.OUT_DIR || 'target/pass-move-count'); mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'result.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ passed: report.passed, failed: report.failed, coverage: report.coverage, failures: cases.filter(item => !item.passed).slice(0, 8) }, null, 2));
if (report.failed) process.exitCode = 1;

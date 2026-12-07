// Exercise the actual HTML GAME_MOVE path against the complete production game catalog.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { Session } from 'node:inspector';
import { join, resolve } from 'node:path';
import { createContext, runInContext } from 'node:vm';

const appSource = readFileSync(new URL('../../src/main/resources/static/app.js', import.meta.url), 'utf8');
const catalog = readFileSync(new URL('../../src/main/resources/static/js/games.js', import.meta.url), 'utf8');
const sha256 = text => createHash('sha256').update(text).digest('hex').toUpperCase();
const handlerStart = appSource.indexOf('function handleGameMove(msg) {');
const handlerEnd = appSource.indexOf('/** 本局结算时生效的限时活动', handlerStart);
const viewStart = appSource.indexOf('function applyViewData(dataStr) {');
const viewEnd = appSource.indexOf('// 落子预览', viewStart);
const modStart = appSource.indexOf('function mod()');
const modEnd = appSource.indexOf('\n', modStart);
assert.ok(handlerStart >= 0 && handlerEnd > handlerStart, 'Locate the actual production GAME_MOVE handler');
assert.ok(viewStart >= 0 && viewEnd > viewStart, 'Locate the actual production view decoder');
assert.ok(modStart >= 0 && modEnd > modStart, 'Locate the actual production module selector');
const handler = appSource.slice(handlerStart, handlerEnd);
const htmlStart = handler.indexOf('  if (m.html) {');
const htmlEnd = handler.indexOf('  // 停一手广播', htmlStart);
assert.ok(htmlStart >= 0 && htmlEnd > htmlStart, 'Locate the production HTML branch for scoped coverage');
const filename = 'app.js:handleGameMove-sequence';
const context = createContext({ addEventListener() {} });
context.window = context;
runInContext(catalog, context, { filename: 'games.js' });
const modules = context.GameModules;
const htmlTypes = Object.keys(modules).filter(type => modules[type].html);
assert.ok(htmlTypes.length >= 13, 'Exercise every actual HTML game in the current catalog');
runInContext(appSource.slice(modStart, modEnd), context, { filename: 'app.js:mod' });
runInContext(appSource.slice(viewStart, viewEnd), context, { filename: 'app.js:applyViewData' });

const session = new Session();
session.connect();
const post = (method, params = {}) => new Promise((done, fail) => {
  session.post(method, params, (error, result) => error ? fail(error) : done(result));
});
await post('Profiler.enable');
await post('Profiler.startPreciseCoverage', { callCount: true, detailed: true });
runInContext(handler, context, { filename });

const cases = [];
function check(label, test) {
  try { test(); cases.push({ label, passed: true }); }
  catch (error) { cases.push({ label, passed: false, error: error.message }); }
}
function prepare(type, count = 9, seq = 4) {
  const countNode = { textContent: '手数: ' + count };
  const calls = { turn: [], draw: [], connection: [] };
  const selected = {};
  const last = {};
  const board = new Proxy([], {
    get() { throw new Error('HTML GAME_MOVE must not read the canvas board'); },
    set() { throw new Error('HTML GAME_MOVE must not change the canvas board'); }
  });
  Object.assign(context, {
    currentGameType: type, moveCount: count, moveSeq: seq, currentTurn: 1,
    rpgView: { stale: true }, timerData: { stale: true }, actionVersion: 1, roomId: 'sequence-room',
    board, selectedFrom: selected, lastMove: last,
    document: { getElementById(id) {
      assert.equal(id, 'move-count', 'HTML handler touches only its counter DOM');
      return countNode;
    } },
    updateTurnStatus() { calls.turn.push({ count: context.moveCount, seq: context.moveSeq, turn: context.currentTurn }); },
    drawBoard() { calls.draw.push({ count: context.moveCount, seq: context.moveSeq, turn: context.currentTurn }); },
    updateConnectionState(state, roomId) { calls.connection.push({ state, roomId }); },
    playStoneSound() { throw new Error('HTML GAME_MOVE must not play a stone sound'); },
    addChat() { throw new Error('HTML GAME_MOVE must not enter canvas move logging'); }
  });
  return { countNode, calls, board, selected, last };
}
function message(count, seq) {
  return {
    row: -1, col: -1, moveSeq: seq,
    data: JSON.stringify({
      moveCount: count, turn: 2, view: { marker: 'fresh', players: ['one', 'two'], finished: true },
      timers: { stepTime: 30, connectionState: { one: 'ONLINE' } }, actionVersion: 7
    })
  };
}
function verify(state, expectedCount, expectedSeq, callCount = 1) {
  assert.equal(context.moveCount, expectedCount, 'The displayed count uses data.moveCount or the legacy increment, independently of moveSeq');
  assert.equal(context.moveSeq, expectedSeq, 'Only a valid authoritative sequence replaces the local protocol sequence');
  assert.equal(state.countNode.textContent, '手数: ' + expectedCount);
  assert.equal(context.currentTurn, 2, 'The actual view decoder synchronizes the turn');
  assert.equal(context.rpgView.marker, 'fresh', 'The actual view decoder replaces stale HTML game state');
  assert.equal(context.rpgView.finished, true);
  assert.equal(context.timerData.stepTime, 30);
  assert.equal(context.actionVersion, 7);
  assert.equal(state.calls.turn.length, callCount, 'Each broadcast refreshes turn state');
  assert.equal(state.calls.draw.length, callCount, 'Each broadcast redraws the HTML view');
  assert.equal(state.calls.connection.length, callCount);
  assert.deepEqual(JSON.parse(JSON.stringify(state.calls.connection.at(-1))), { state: { one: 'ONLINE' }, roomId: 'sequence-room' });
  assert.deepEqual(state.calls.turn.at(-1), { count: expectedCount, seq: expectedSeq, turn: 2 });
  assert.deepEqual(state.calls.draw.at(-1), { count: expectedCount, seq: expectedSeq, turn: 2 });
  assert.equal(context.board, state.board);
  assert.equal(context.selectedFrom, state.selected);
  assert.equal(context.lastMove, state.last);
}

for (const type of htmlTypes) {
  for (const [label, count, seq, localCount, localSeq] of [
    ['zero on initial state', 0, 0, 0, 0],
    ['zero resets an ahead local state', 0, 0, 9, 4],
    ['same count does not add a move', 4, 4, 4, 4],
    ['jump forward catches up to the server', 15, 20, 3, 3],
    ['lower count replaces ahead local state', 2, 2, 9, 9],
    ['independent field contract: move count differs from sequence', 2, 56, 9, 4],
    ['count stays unchanged while sequence advances', 4, 56, 4, 55],
    ['zero count is independent of a nonzero sequence', 0, 56, 9, 55],
    ['largest safe integers remain valid authoritative values', Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER, 9, 4]
  ]) {
    check(type + ': ' + label, () => {
      const state = prepare(type, localCount, localSeq);
      context.handleGameMove(message(count, seq));
      verify(state, count, seq);
    });
  }
  check(type + ': duplicate zero-count snapshots do not create ghost moves', () => {
    const state = prepare(type, 4, 4);
    for (let attempt = 1; attempt <= 3; attempt++) {
      context.handleGameMove(message(0, 0));
      verify(state, 0, 0, attempt);
    }
  });
  check(type + ': duplicate snapshots with changing sequence preserve authoritative count', () => {
    const state = prepare(type, 4, 4);
    for (let attempt = 1; attempt <= 3; attempt++) {
      context.handleGameMove(message(4, 55 + attempt));
      verify(state, 4, 55 + attempt, attempt);
    }
  });
  check(type + ': missing legacy fields increment without replacing the protocol sequence', () => {
    const state = prepare(type);
    const legacy = message();
    delete legacy.moveSeq;
    for (let attempt = 1; attempt <= 2; attempt++) {
      context.handleGameMove(legacy);
      verify(state, 9 + attempt, 4, attempt);
    }
  });
  const invalidValues = [
    ['undefined', undefined], ['null', null], ['negative', -1], ['negative fraction', -0.5],
    ['positive fraction', 1.5], ['numeric string', '6'], ['NaN', NaN],
    ['Infinity', Infinity], ['negative Infinity', -Infinity], ['boolean', true],
    ['object', {}], ['array', []], ['unsafe integer', Number.MAX_SAFE_INTEGER + 1]
  ];
  for (const [label, invalid] of invalidValues) {
    check(type + ': invalid count ' + label + ' uses legacy increment but still synchronizes a valid sequence', () => {
      const state = prepare(type);
      context.handleGameMove(message(invalid, 56));
      verify(state, 10, 56);
    });
    check(type + ': invalid sequence ' + label + ' preserves the protocol sequence but still synchronizes count', () => {
      const state = prepare(type);
      context.handleGameMove(message(2, invalid));
      verify(state, 2, 4);
    });
  }
  check(type + ': missing legacy count does not borrow an authoritative sequence as display count', () => {
    const state = prepare(type);
    context.handleGameMove(message(undefined, 56));
    verify(state, 10, 56);
  });
  check(type + ': valid zero sequence still synchronizes when the view payload is malformed', () => {
    const state = prepare(type);
    const oldView = context.rpgView;
    const oldTimers = context.timerData;
    context.handleGameMove({ row: -1, col: -1, moveSeq: 0, data: '{' });
    assert.equal(context.moveCount, 10, 'Invalid view data falls back to legacy count increment');
    assert.equal(context.moveSeq, 0);
    assert.equal(state.countNode.textContent, '手数: 10');
    assert.equal(context.currentTurn, 1);
    assert.equal(context.rpgView, oldView);
    assert.equal(context.timerData, oldTimers);
    assert.equal(state.calls.turn.length, 1);
    assert.equal(state.calls.draw.length, 1);
    assert.equal(state.calls.connection.length, 0);
  });
  for (const [label, payload] of [
    ['null view payload', null], ['missing turn', { moveCount: 3, view: { marker: 'fresh' } }],
    ['non-numeric turn', { moveCount: 3, turn: '2' }]
  ]) {
    check(type + ': ' + label + ' preserves the current turn', () => {
      const state = prepare(type);
      context.handleGameMove({ row: 0, col: 0, moveSeq: 3, data: JSON.stringify(payload) });
      const expectedCount = payload ? 3 : 10;
      assert.equal(context.moveCount, expectedCount);
      assert.equal(context.moveSeq, 3);
      assert.equal(state.countNode.textContent, '手数: ' + expectedCount);
      assert.equal(context.currentTurn, 1);
      assert.equal(state.calls.turn.length, 1);
      assert.equal(state.calls.draw.length, 1);
      assert.equal(state.calls.connection.length, 0);
    });
  }
}

const captured = await post('Profiler.takePreciseCoverage');
await post('Profiler.stopPreciseCoverage');
await post('Profiler.disable');
session.disconnect();
const script = captured.result.find(item => item.url === filename);
const coverageFunction = script?.functions.find(item => item.functionName === 'handleGameMove');
assert.ok(coverageFunction?.ranges.length, 'V8 reports coverage for the actual production handler');
const ranges = coverageFunction.ranges;
let coveredUnits = 0;
for (let offset = htmlStart; offset < htmlEnd; offset++) {
  const narrowest = ranges.filter(range => range.startOffset <= offset && range.endOffset > offset)
    .sort((a, b) => (a.endOffset - a.startOffset) - (b.endOffset - b.startOffset))[0];
  if (narrowest?.count > 0) coveredUnits++;
}
const coverage = {
  scope: 'Actual handleGameMove HTML branch source span only, using the most specific V8 block count; not line, whole-handler, or project coverage',
  sourceStartLine: appSource.slice(0, handlerStart + htmlStart).split('\n').length,
  sourceEndLine: appSource.slice(0, handlerStart + htmlEnd).split('\n').length,
  functionCalls: ranges[0].count, sourceUnits: htmlEnd - htmlStart, coveredSourceUnits: coveredUnits,
  sourceUnitPercent: coveredUnits / (htmlEnd - htmlStart) * 100, ranges
};
check('Actual production HTML branch reaches at least 80% scoped V8 source-span coverage', () => assert.ok(coverage.sourceUnitPercent >= 80));
const report = {
  source: 'Actual games.js catalog, mod(), applyViewData() and complete handleGameMove() evaluated by V8; no copied handler implementation',
  appSha256: sha256(appSource), catalogSha256: sha256(catalog), handlerSha256: sha256(handler),
  scriptSha256: sha256(readFileSync(new URL(import.meta.url), 'utf8')),
  catalogCount: Object.keys(modules).length, htmlCount: htmlTypes.length, htmlTypes, coverage,
  passed: cases.filter(item => item.passed).length, failed: cases.filter(item => !item.passed).length, cases
};
const out = resolve(process.env.OUT_DIR || 'target/game-move-sequence');
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'game-move-sequence.json'), JSON.stringify(report, null, 2));
writeFileSync(join(out, 'app-handler.js'), handler);
writeFileSync(join(out, 'smoke-game-move-sequence.mjs'), readFileSync(new URL(import.meta.url), 'utf8'));
console.log(JSON.stringify({ passed: report.passed, failed: report.failed, htmlCount: report.htmlCount, coverage, failures: cases.filter(item => !item.passed).slice(0, 12) }, null, 2));
if (report.failed) process.exitCode = 1;

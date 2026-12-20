// Exercise production replay functions and the real game catalog, without a server.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { Session } from 'node:inspector';
import { join, resolve } from 'node:path';
import { createContext, runInContext } from 'node:vm';

const source = readFileSync(process.env.APP_SOURCE || new URL('../../src/main/resources/static/app.js', import.meta.url), 'utf8');
const catalog = readFileSync(process.env.CATALOG_SOURCE || new URL('../../src/main/resources/static/js/games.js', import.meta.url), 'utf8');
const start = source.indexOf('function openRecordReplay(');
const end = source.indexOf('// 排行榜（分游戏页签）', start);
assert.ok(start > 0 && end > start, 'Locate complete production replay functions');
const functions = source.slice(start, end);
const filename = 'app.js:record-replay-empty';
const context = createContext({ addEventListener() {} }); context.window = context;
runInContext(catalog, context);
const draws = [];
for (const [type, module] of Object.entries(context.GameModules)) {
  if (!module.html) module.draw = (ctx, board, options) => draws.push({ type, board, options });
}
const session = new Session(); session.connect();
const post = (method, params = {}) => new Promise((resolve, reject) => session.post(method, params, (error, result) => error ? reject(error) : resolve(result)));
await post('Profiler.enable'); await post('Profiler.startPreciseCoverage', { callCount: true, detailed: true });
runInContext(functions, context, { filename });
const cases = [];
async function check(label, test) {
  try { await test(); cases.push({ label, passed: true }); }
  catch (error) { cases.push({ label, passed: false, error: error.message }); }
}
const plain = value => JSON.parse(JSON.stringify(value));
function prepare(record, { ok = true, missingNodes = false } = {}) {
  const alerts = [], timers = new Map(); let nextTimer = 0;
  const node = () => ({ style: {}, disabled: false, textContent: '', innerHTML: '', attributes: {}, getContext: () => ({}),
    setAttribute(name, value) { this.attributes[name] = String(value); },
    getAttribute(name) { return this.attributes[name] ?? null; },
    classList: { shown: false, add() { this.shown = true; }, remove() { this.shown = false; }, contains() { return this.shown; }, toggle(_name, value) { this.shown = Boolean(value); return this.shown; } } });
  const nodes = Object.fromEntries(['rm-share', 'rm-title', 'rm-sub', 'rm-canvas', 'rm-rpg-log', 'rm-battleship-replay', 'rm-bs-status', 'rm-bs-fleets', 'rm-bs-grid-1', 'rm-bs-grid-2', 'rm-bs-player-1', 'rm-bs-player-2', 'rm-bs-log', 'rm-doudizhu-replay', 'rm-ddz-status', 'rm-ddz-players', 'rm-ddz-table-label', 'rm-ddz-table-cards', 'rm-ddz-log', 'rm-uno-replay', 'rm-uno-status', 'rm-uno-players', 'rm-uno-table', 'rm-uno-table-label', 'rm-uno-log', 'rm-high-card-replay', 'rm-hc-status', 'rm-hc-players', 'rm-hc-round-label', 'rm-hc-cards', 'rm-hc-log', 'rm-dice-race-replay', 'rm-dr-status', 'rm-dr-players', 'rm-dr-round-label', 'rm-dr-rounds', 'rm-dr-log', 'rm-play-btn', 'rm-slider', 'rm-step-text', 'replay-modal'].map(id => [id, node()]));
  for (const id of ['rm-round-nav', 'rm-gem-auction-replay', 'rm-ga-lot', 'rm-ga-seats', 'rm-ga-log']) nodes[id] = node();
  for (const id of ['rm-content', 'rm-feedback', 'rm-message', 'rm-retry', 'rm-share-panel', 'rm-share-status', 'rm-share-url']) nodes[id] = node();
  Object.assign(nodes['replay-modal'], { open: false, showModal() { this.open = true; }, close() { this.open = false; } });
  const replayBox = node();
  const controls = [node(), nodes['rm-play-btn'], node(), nodes['rm-slider']];
  Object.assign(context, {
    rmMoves: [], rmEffects: [], rmInitialBoard: null, rmTerminalInactiveSides: null, rmGameType: 'GOMOKU',
    rmPlayerCount: 2, rmShareId: null, rmIndex: 0, rmTimer: null, rmPlaying: false, rmReplayEmpty: false, rmHighCardReplay: null, rmDiceRaceReplay: null, RM_SPEED: 350,
    document: { getElementById: id => missingNodes && id !== 'replay-modal' ? null : nodes[id], querySelectorAll: () => missingNodes ? [] : controls, querySelector: () => replayBox },
    rmLoad: null, rmReturnFocus: null, rmShareAttempt: 0, AbortController, AbortSignal,
    fetch: async () => ({ ok, json: async () => record }), alert: text => alerts.push(text),
    gameTypeLabel: type => type, formatStamp: () => '2026-12-07',
    escHtml: text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;'),
    deepCopyBoard: board => board.map(row => [...row]),
    doudizhuDisplayLabel: value => ({ 16: '小王', 17: '大王', 15: '2', 14: 'A', 13: 'K', 12: 'Q', 11: 'J' }[Number(value)] || String(value)),
    setInterval: callback => { const id = ++nextTimer; timers.set(id, callback); return id; },
    clearInterval: id => timers.delete(id), playStoneSound() {}
  });
  draws.length = 0;
  return { nodes, controls, alerts, timers };
}
async function open(id = 'test-record', type, frame) { await context.openRecordReplay(id, type, frame); }
function record(type = 'GOMOKU', moves = [], count = moves.length) {
  return { gameType: type, moveHistory: moves, moveCount: count, moveEffects: [], reason: '认输',
    participants: [{ name: '退出者', result: 'LOSE' }, { name: '胜方', result: 'WIN' }] };
}
for (const [type, module] of Object.entries(context.GameModules)) {
  await check(type + ': a complete zero-action archive opens with result and inactive controls', async () => {
    const rec = record(type); if (type === 'DOTS_BOXES') rec.terminalInactiveSides = [1];
    const state = prepare(rec); await open();
    assert.deepEqual(state.alerts, []);
    assert.equal(state.nodes['replay-modal'].classList.shown, true);
    assert.equal(state.nodes['rm-step-text'].textContent, '0/0');
    assert.match(state.nodes['rm-sub'].innerHTML, /首次行动前结束/);
    assert.match(state.nodes['rm-sub'].innerHTML, /退出者 LOSE.*胜方 WIN/);
    assert.ok(state.controls.every(control => control.disabled));
    assert.equal(state.nodes['rm-rpg-log'].style.display, 'none');
    if (!module.html) {
      assert.equal(state.nodes['rm-canvas'].style.display, '');
      assert.deepEqual(plain(draws.at(-1).board), plain(module.initialBoard()));
      if (type === 'DOTS_BOXES') assert.deepEqual(plain(draws.at(-1).options.terminalInactiveSides), [1]);
    }
    context.rmTogglePlay(); assert.equal(context.rmPlaying, false); assert.equal(state.timers.size, 0);
  });
}
for (const [label, history, count] of [
  ['missing', undefined, 0], ['omitted at storage limit', null, 601], ['null with zero count', null, 0],
  ['object', {}, 0], ['string', '', 0], ['empty with positive count', [], 1],
  ['empty with missing count', [], undefined], ['empty with string count', [], '0'],
  ['empty with negative count', [], -1], ['empty with null count', [], null]
]) {
  await check('Unavailable or inconsistent archive: ' + label, async () => {
    const state = prepare({ ...record(), moveHistory: history, moveCount: count });
    context.rmMoves = [[0, 0, 1]];
    await open(); assert.match(state.nodes['rm-message'].textContent, /棋谱未存档/);
    assert.equal(state.nodes['rm-content'].hidden, true);
    assert.equal(state.nodes['rm-retry'].hidden, true);
    assert.deepEqual(plain(context.rmMoves), [[0, 0, 1]], 'A failed open preserves the current replay');
  });
}
await check('Stored initial board is preserved for a zero-action random setup', async () => {
  const initial = context.GameModules.DARK_CHESS.initialBoard(); initial[0][0] = -1;
  prepare({ ...record('DARK_CHESS'), initialBoard: initial }); await open();
  assert.deepEqual(plain(draws.at(-1).board), plain(initial)); assert.notEqual(draws.at(-1).board, initial);
});
await check('Switching from zero to nonempty restores controls and normal board playback', async () => {
  const state = prepare(record()); await open();
  context.fetch = async () => ({ ok: true, json: async () => record('GOMOKU', [[0, 0, 1], [0, 1, 2]]) });
  await open(); assert.ok(state.controls.every(control => !control.disabled));
  assert.equal(state.nodes['rm-step-text'].textContent, '0/2');
  assert.doesNotMatch(state.nodes['rm-sub'].innerHTML, /首次行动前结束/);
  context.rmStep(1); assert.equal(draws.at(-1).board[0][0], 1);
  context.rmSeek(2); assert.equal(draws.at(-1).board[0][1], 2);
  context.rmTogglePlay(); assert.equal(context.rmIndex, 0); assert.equal(context.rmPlaying, true);
  const tick = [...state.timers.values()][0]; tick(); tick(); tick();
  assert.equal(context.rmIndex, 2); assert.equal(context.rmPlaying, false); assert.equal(state.timers.size, 0);
  context.rmTogglePlay(); context.closeRecordReplay();
  assert.equal(state.timers.size, 0); assert.equal(state.nodes['replay-modal'].classList.shown, false);
});
await check('Switching from a playing record to zero stops its timer', async () => {
  const state = prepare(record('GOMOKU', [[0, 0, 1]])); await open(); context.rmTogglePlay();
  assert.equal(state.timers.size, 1);
  context.fetch = async () => ({ ok: true, json: async () => record() }); await open();
  assert.equal(state.timers.size, 0); assert.equal(context.rmPlaying, false);
});
await check('Nonempty legacy records still open without an authoritative count', async () => {
  const state = prepare({ ...record('GOMOKU', [[0, 0, 1]]), moveCount: undefined, gameType: null });
  await open('legacy-id', 'GOMOKU'); assert.deepEqual(state.alerts, []); assert.equal(context.rmGameType, 'GOMOKU');
});
await check('Go archive applies a legal corner capture and clears the last-move marker on PASS', async () => {
  const rec = record('GO9', [[0, 1, 1], [0, 0, 2], [1, 0, 1], [-2, -2, 2], [-2, -2, 1]]);
  rec.moveEffects = [[], [], [[0, 0, 0]], [], []];
  prepare(rec); await open(); context.rmSeek(2);
  assert.equal(draws.at(-1).board[0][0], 2);
  context.rmSeek(3); assert.equal(draws.at(-1).board[0][0], 0);
  assert.deepEqual(plain(draws.at(-1).options.lastMove), [1, 0]);
  context.rmSeek(5); assert.equal(draws.at(-1).options.lastMove, null);
  assert.equal(draws.at(-1).board[0][0], 0);
  context.rmSeek(2); assert.equal(draws.at(-1).board[0][0], 2);
});
await check('Go archive PASS clears the preceding move marker without changing stones', async () => {
  prepare(record('GO9', [[0, 0, 1], [-2, -2, 2]])); await open(); context.rmSeek(2);
  assert.equal(draws.at(-1).board[0][0], 1); assert.equal(draws.at(-1).options.lastMove, null);
});
await check('Flight Chess archives preserve stacked identities across PASS and backward seek', async () => {
  const rec = record('FLIGHT_CHESS', [[1, 0, 0, 1, 6, 0, 0], [1, 1, 0, 1, 6, 0, 0],
    [2, -1, -1, -1, 2, 0, 0]]);
  rec.terminalInactiveSides = [2];
  prepare(rec); await open();
  assert.deepEqual(plain(draws.at(-1).options.replayPlayers).map(p => p.positions), [[0, 0, 0, 0], [0, 0, 0, 0]]);
  context.rmSeek(2);
  assert.deepEqual(plain(draws.at(-1).options.replayPlayers).map(p => p.positions), [[1, 1, 0, 0], [0, 0, 0, 0]]);
  assert.equal(draws.at(-1).options.terminalInactiveSides, null);
  context.rmSeek(3); assert.deepEqual(plain(draws.at(-1).options.terminalInactiveSides), [2]);
  assert.deepEqual(plain(draws.at(-1).options.replayPlayers[0].positions), [1, 1, 0, 0]);
  context.rmSeek(1); assert.deepEqual(plain(draws.at(-1).options.replayPlayers[0].positions), [1, 0, 0, 0]);
});
await check('Nonempty HTML reports, initial frame and escaped deck summaries still work', async () => {
  const rec = record('HIGH_CARD', [[1, 2, 1]]); rec.participants[0] = { name: '<玩家>', result: 'LOSE', eloChange: -3, ai: true, deckLabel: '快攻', deckSummary: '<配比>' };
  const state = prepare(rec); await open('bad/id');
  assert.equal(state.nodes['rm-rpg-log'].style.display, 'block'); assert.match(state.nodes['rm-rpg-log'].innerHTML, /暗选/);
  assert.equal(state.nodes['rm-step-text'].textContent, '1/1');
  assert.match(state.nodes['rm-sub'].innerHTML, /&lt;玩家>/); assert.match(state.nodes['rm-sub'].innerHTML, /&lt;配比>/);
  assert.equal(state.nodes['rm-share'].style.display, 'none');
  context.rmSeek(0); assert.match(state.nodes['rm-rpg-log'].innerHTML, /还没有可回放的行动/);
});
await check('High Card archive reveals only completed rounds and keeps hidden choices redacted', async () => {
  const rec = record('HIGH_CARD', [[1, -2, 1, -1], [2, -2, 1, -1]]);
  rec.highCardReplay = { initialHandCounts: [10, 10], rounds: [{ round: 1, points: 1, players: [
    { side: 1, active: true, card: 9, effectiveCard: 18, ace: true, points: 1 },
    { side: 2, active: true, card: 4, effectiveCard: 4, ace: false, points: 0 }
  ] }] };
  const state = prepare(rec); await open();
  assert.equal(state.nodes['rm-high-card-replay'].style.display, 'flex');
  assert.match(state.nodes['rm-hc-cards'].innerHTML, /9 ×2 = 18/);
  assert.doesNotMatch(state.nodes['rm-hc-log'].innerHTML, /暗选 9/);
  context.rmSeek(1);
  assert.match(state.nodes['rm-hc-cards'].innerHTML, /本轮所有暗选提交后才会揭晓/);
  assert.match(state.nodes['rm-hc-log'].innerHTML, /暗选（第 1 轮）/);
});
await check('High Card final forfeit preserves the last reveal and hides the unfinished choice', async () => {
  const rec = record('HIGH_CARD', [
    [1, -2, 1, -1], [2, -2, 1, -1],
    [1, -2, 2, -1], [2, -1, 2]
  ]);
  rec.highCardReplay = { initialHandCounts: [10, 10], rounds: [{ round: 1, points: 1, players: [
    { side: 1, active: true, card: 9, effectiveCard: 9, ace: false, points: 1 },
    { side: 2, active: true, card: 4, effectiveCard: 4, ace: false, points: 0 }
  ] }] };
  const state = prepare(rec); await open();
  context.rmSeek(rec.moveHistory.length);
  assert.match(state.nodes['rm-hc-status'].textContent, /终局 · 已揭晓 1 \/ 1 轮/);
  assert.match(state.nodes['rm-hc-cards'].innerHTML, /9/);
  assert.doesNotMatch(state.nodes['rm-hc-cards'].innerHTML, /8/);
});
await check('Dice Race archive separates hidden strategy, public rolls and settled decisions by frame', async () => {
  const rec = record('DICE_RACE', [
    [1, -2, 0, 0, 1, 0, 0, 0], [2, -2, 0, 0, 1, 0, 0, 0], [3, -2, 0, 0, 1, 0, 0, 0],
    [1, -2, 0, 0, 1, 0, 0, 0], [2, -2, 0, 0, 1, 0, 0, 0]
  ]);
  rec.participants = [
    { name: '甲', stone: 1, result: 'WIN' }, { name: '乙', stone: 2, result: 'LOSE' }, { name: '丙', stone: 3, result: 'LOSE' }
  ];
  rec.diceRaceReplay = { rounds: [{ round: 1, revealedAtMoveCount: 3,
    revealedPlayers: [
      { side: 1, active: true, choice: 1, firstDie: 4, secondDie: 5, pendingScore: 9, decision: -1, totalScore: 0, shieldAvailable: true },
      { side: 2, active: true, choice: 0, firstDie: 3, secondDie: 0, pendingScore: 3, decision: -1, totalScore: 0, shieldAvailable: true },
      { side: 3, active: true, choice: 0, firstDie: 2, secondDie: 0, pendingScore: 2, decision: -1, totalScore: 0, shieldAvailable: true }
    ], settledAtMoveCount: 5, settledPlayers: [
      { side: 1, active: true, choice: 1, firstDie: 4, secondDie: 5, pendingScore: 0, decision: 5, push: 1, roundScore: 9, totalScore: 9, streak: 1, shieldAvailable: false },
      { side: 2, active: true, choice: 0, firstDie: 3, secondDie: 0, pendingScore: 0, decision: 3, push: 0, roundScore: 3, totalScore: 3, streak: 1, shieldAvailable: true },
      { side: 3, active: true, choice: 0, firstDie: 2, secondDie: 0, pendingScore: 0, decision: 0, push: 0, roundScore: 2, totalScore: 2, streak: 1, shieldAvailable: true }
    ] }], terminalPlayers: [
      { side: 1, active: true, totalScore: 9, streak: 1, shieldAvailable: false },
      { side: 2, active: true, totalScore: 3, streak: 1, shieldAvailable: true },
      { side: 3, active: true, totalScore: 2, streak: 1, shieldAvailable: true }
    ] };
  const state = prepare(rec); await open();
  assert.equal(state.nodes['rm-dice-race-replay'].style.display, 'flex');
  assert.match(state.nodes['rm-dr-status'].textContent, /终局 · 已结算 1 \/ 1 轮/);
  assert.match(state.nodes['rm-dr-rounds'].innerHTML, /护盾加掷/);
  assert.match(state.nodes['rm-dr-rounds'].innerHTML, /总分 9/);
  context.rmSeek(4);
  assert.match(state.nodes['rm-dr-status'].textContent, /等待收分 \/ 加掷决定/);
  assert.match(state.nodes['rm-dr-rounds'].innerHTML, /冒险/);
  assert.doesNotMatch(state.nodes['rm-dr-rounds'].innerHTML, /护盾加掷/);
  assert.match(state.nodes['rm-dr-log'].innerHTML, /已提交收分 \/ 加掷决定/);
  context.rmSeek(2);
  assert.match(state.nodes['rm-dr-status'].textContent, /策略暗选中/);
  assert.match(state.nodes['rm-dr-rounds'].innerHTML, /策略尚未揭晓|提交策略/);
  assert.doesNotMatch(state.nodes['rm-dr-log'].innerHTML, /冒险|⚃|⚄/);
});
await check('Dice Race terminal forfeit keeps an unfinished revealed phase unscored', async () => {
  const rec = record('DICE_RACE', [[1,-2,0,0,1,0,0,0],[2,-2,0,0,1,0,0,0],[3,-2,0,0,1,0,0,0]]);
  rec.participants = [{ name: '甲', stone: 1, result: 'WIN' }, { name: '乙', stone: 2, result: 'LOSE' }, { name: '丙', stone: 3, result: 'LOSE' }];
  rec.diceRaceReplay = { rounds: [{ round: 1, revealedAtMoveCount: 3, revealedPlayers: [
    { side: 1, active: true, choice: 1, firstDie: 4, secondDie: 5, pendingScore: 9, decision: -1, totalScore: 0, shieldAvailable: true },
    { side: 2, active: false, choice: 0, firstDie: 3, secondDie: 0, pendingScore: 0, decision: -1, totalScore: 0, shieldAvailable: true },
    { side: 3, active: false, choice: 0, firstDie: 2, secondDie: 0, pendingScore: 0, decision: -1, totalScore: 0, shieldAvailable: true }
  ], settledAtMoveCount: -1, settledPlayers: null }], terminalPlayers: [
    { side: 1, active: true, choice: -1, decision: -1, totalScore: 0, shieldAvailable: true },
    { side: 2, active: false, choice: -1, decision: -1, totalScore: 0, shieldAvailable: true },
    { side: 3, active: false, choice: -1, decision: -1, totalScore: 0, shieldAvailable: true }
  ] };
  const state = prepare(rec); await open();
  assert.match(state.nodes['rm-dr-status'].textContent, /已揭晓骰点，但未结算/);
  assert.match(state.nodes['rm-dr-rounds'].innerHTML, /待收 9 分/);
  assert.doesNotMatch(state.nodes['rm-dr-rounds'].innerHTML, /护盾加掷|加掷 1/);
  assert.match(state.nodes['rm-dr-players'].innerHTML, /0/);
});
await check('Legacy Dice Race records without a phase snapshot keep the text report', async () => {
  const state = prepare(record('DICE_RACE', [[1, 0, 4, 10]])); await open();
  assert.equal(state.nodes['rm-dice-race-replay'].style.display, 'none');
  assert.equal(state.nodes['rm-rpg-log'].style.display, 'block');
  assert.match(state.nodes['rm-rpg-log'].innerHTML, /稳健/);
});
await check('Dice Race next hidden round keeps the last public dice while showing the current strategy phase', async () => {
  const rec = record('DICE_RACE', [[1,-2,0,0,1,0,0,0],[2,-2,0,0,1,0,0,0],
    [1,-2,0,0,2,0,0,0],[2,-2,0,0,2,0,0,0]]);
  const players = [{ side: 1, active: true, choice: 0, firstDie: 4, secondDie: 0,
    decision: -1, roundScore: 4, totalScore: 4, shieldAvailable: true },
  { side: 2, active: true, choice: 0, firstDie: 3, secondDie: 0,
    decision: -1, roundScore: 3, totalScore: 3, shieldAvailable: true }];
  rec.diceRaceReplay = { rounds: [{ round: 1, revealedAtMoveCount: 2, revealedPlayers: players,
    settledAtMoveCount: 2, settledPlayers: players }, { round: 2, revealedAtMoveCount: 4,
    revealedPlayers: players, settledAtMoveCount: 4, settledPlayers: players }] };
  const state = prepare(rec); await open(); context.rmSeek(3);
  assert.match(state.nodes['rm-dr-status'].textContent, /第 2 轮 · 策略暗选中/);
  assert.match(state.nodes['rm-dr-round-label'].textContent, /第 1 轮 · 得分结算/);
  assert.match(state.nodes['rm-dr-rounds'].innerHTML, /⚃/);
  assert.match(state.nodes['rm-dr-log'].innerHTML, /第 2 轮 · 已提交隐藏行动/);
  context.rmSeek(2);
  assert.match(state.nodes['rm-dr-status'].textContent, /第 1 轮 · 结算已公开/);
});
await check('Gem Auction cancelled private bids remain hidden after the last reveal', async () => {
  const state = prepare(record('GEM_AUCTION', [[1,7,3,23,3,1,0,3,0,0],
    [2,-2,0,30,0,2,1,0,0,0]])); await open();
  assert.match(state.nodes['rm-ga-log'].innerHTML, /出价 7/);
  assert.match(state.nodes['rm-ga-log'].innerHTML, /隐藏出价（第 2 轮，未揭晓）/);
  assert.doesNotMatch(state.nodes['rm-ga-log'].innerHTML, /出价 -2|弃拍/);
  assert.match(state.nodes['rm-ga-lot'].innerHTML, /终局 · 未揭晓/);
  assert.match(state.nodes['rm-ga-seats'].innerHTML, /出价已取消/);
});
await check('Gem Auction only changes the collection and balances at a shared reveal, including ties and passes', async () => {
  const rec = record('GEM_AUCTION', [[2,5,3,25,3,1,0,3,0,0],[1,5,3,25,3,1,0,3,0,0],
    [1,0,0,27,3,2,1,0,0,2],[2,0,0,27,3,2,1,0,0,2],
    [2,2,0,25,3,3,0,0,0,0],[1,7,10,20,13,3,0,7,3,0]]);
  rec.participants = [{stone:2, name:'乙'}, {stone:1, name:'甲<桌>'}];
  const { nodes } = prepare(rec); await open();
  assert.equal(nodes['rm-gem-auction-replay'].style.display, 'flex');
  assert.equal(nodes['rm-rpg-log'].style.display, 'none');
  assert.match(nodes['rm-round-nav'].innerHTML, /rmSeek\(6\)/);
  assert.match(nodes['rm-ga-seats'].innerHTML, /甲&lt;桌.*13 分.*组合 \+3.*红宝石 2 枚.*余 20 金币/);
  context.rmSeek(5);
  assert.match(nodes['rm-ga-seats'].innerHTML, /余 27 金币/);
  assert.doesNotMatch(nodes['rm-ga-log'].innerHTML, /出价 2|组合 \+3/);
  context.rmSeek(4);
  assert.match(nodes['rm-ga-lot'].innerHTML, /流拍/);
  assert.match(nodes['rm-ga-seats'].innerHTML, /回收 2 金币/);
  context.rmSeek(2);
  assert.match(nodes['rm-ga-lot'].innerHTML, /2 人并列中标/);
  assert.equal(nodes['rm-ga-seats'].innerHTML.match(/红宝石 1 枚/g).length, 2);
  context.rmSeek(1);
  assert.match(nodes['rm-ga-seats'].innerHTML, /已暗投/);
  assert.doesNotMatch(nodes['rm-ga-seats'].innerHTML + nodes['rm-ga-log'].innerHTML, /出价 5|中标|余 25|红宝石 1 枚/);
  context.rmSeek(0);
  assert.match(nodes['rm-ga-seats'].innerHTML, /余 30 金币/);
  assert.doesNotMatch(nodes['rm-ga-seats'].innerHTML, /已暗投/);
  context.fetch = async () => ({ ok: true, json: async () => record('GEM_AUCTION', [[1,0,3,30,3],[2,-2,0,30,0]]) });
  await open('legacy-gem');
  assert.equal(nodes['rm-gem-auction-replay'].style.display, 'none');
  assert.equal(nodes['rm-round-nav'].hidden, true);
  assert.match(nodes['rm-rpg-log'].innerHTML, /出价 0.*已提交隐藏出价（未揭晓）/);
  assert.doesNotMatch(nodes['rm-rpg-log'].innerHTML, /第 1 轮/);
  assert.equal(context.replayActionText('DICE_RACE', [2,-2,0,0]), '已提交隐藏行动');
});
await check('Card replay explains expanded cards and manual attack targets', async () => {
  const expanded = context.replayActionText('CARD', [1, 22, 3]);
  const attack = context.replayActionText('CARD', [2, 100, -1]);
  assert.match(expanded, /骷髅战士/);
  assert.match(attack, /敌方英雄/);
  assert.doesNotMatch(attack, /行动 100/);
});
await check('Doudizhu archive shows bidding, landlord role, remaining cards and table cards by frame', async () => {
  const rec = record('DOUDIZHU', [
    [1, 101, 1], [2, 102, 0], [3, 102, 0],
    [1, 200, 1, 14], [2, 100, 0], [3, 200, 1, 15]
  ]);
  rec.participants = [
    { name: '地主甲', stone: 1, result: 'WIN' },
    { name: '农民乙', stone: 2, result: 'LOSE' },
    { name: '农民丙', stone: 3, result: 'LOSE' }
  ];
  const state = prepare(rec); await open();
  assert.equal(state.nodes['rm-doudizhu-replay'].style.display, 'flex');
  assert.match(state.nodes['rm-ddz-status'].textContent, /终局/);
  assert.match(state.nodes['rm-ddz-players'].innerHTML, /地主甲/);
  assert.match(state.nodes['rm-ddz-players'].innerHTML, /19 张/);
  assert.match(state.nodes['rm-ddz-table-label'].textContent, /农民丙/);
  assert.match(state.nodes['rm-ddz-table-cards'].innerHTML, /2/);
  context.rmSeek(5);
  assert.match(state.nodes['rm-ddz-table-label'].textContent, /过牌/);
  assert.match(state.nodes['rm-ddz-table-cards'].innerHTML, /A/);
  context.rmSeek(1);
  assert.match(state.nodes['rm-ddz-status'].textContent, /叫分阶段/);
  assert.match(state.nodes['rm-ddz-table-label'].textContent, /叫 1 分/);
  assert.match(state.nodes['rm-ddz-log'].innerHTML, /叫 1 分地主/);
  assert.equal(state.nodes['rm-rpg-log'].style.display, 'none');
});
await check('UNO archive shows public hand counts, top card and action details by frame', async () => {
  const rec = record('UNO', [
    [1, 0, 7, 0, 2, 0], [1, 101, 0], [2, 100, 2], [2, 103, 1, 2],
    [3, 0, 13, 2, 0, 0]
  ]);
  rec.participants = [
    { name: '红方', stone: 1, result: 'WIN' },
    { name: '黄方', stone: 2, result: 'LOSE' },
    { name: '绿方', stone: 3, result: 'LOSE' }
  ];
  rec.unoReplay = { initialHandCounts: [7, 7, 7], initialTopColor: 0, initialTopValue: 3, initialActiveColor: 0, initialDirection: 1 };
  const state = prepare(rec); await open();
  assert.equal(state.nodes['rm-uno-replay'].style.display, 'flex');
  assert.match(state.nodes['rm-uno-status'].textContent, /终局/);
  assert.match(state.nodes['rm-uno-players'].innerHTML, /红方/);
  context.rmSeek(0);
  assert.match(state.nodes['rm-uno-players'].innerHTML, /7 张/);
  assert.match(state.nodes['rm-uno-table'].innerHTML, /红3/);
  context.rmSeek(2);
  assert.match(state.nodes['rm-uno-players'].innerHTML, /6 张/);
  assert.match(state.nodes['rm-uno-table-label'].textContent, /喊 UNO/);
  assert.match(state.nodes['rm-uno-log'].innerHTML, /换手/);
  context.rmSeek(5);
  assert.match(state.nodes['rm-uno-table'].innerHTML, /红万能/);
  assert.match(state.nodes['rm-uno-status'].textContent, /当前颜色 绿/);
  assert.equal(state.nodes['rm-rpg-log'].style.display, 'none');
});
await check('Battleship archive keeps deployments secret until terminal frame and restores fleet by seat', async () => {
  const rec = record('BATTLESHIP', [[1, 100, 0, 0, 1, 0], [2, 100, 0, 0, 2, 0],
    [1, 0, 0, 0, 2, 0, 1], [2, -1, 1]]);
  rec.participants = [{ name: '海燕', stone: 2, result: 'LOSE' }, { name: '蓝鲸', stone: 1, result: 'WIN' }];
  const state = prepare(rec); await open();
  assert.equal(context.rmPlayerNames[0], '蓝鲸'); assert.equal(context.rmPlayerNames[1], '海燕');
  assert.match(state.nodes['rm-bs-status'].textContent, /舰队已揭晓/);
  assert.equal((state.nodes['rm-bs-grid-1'].innerHTML.match(/has-ship/g) || []).length, 5);
  assert.equal((state.nodes['rm-bs-grid-2'].innerHTML.match(/has-ship/g) || []).length, 5);
  assert.match(state.nodes['rm-bs-grid-2'].innerHTML, /A1：命中 · 航母，已击沉/);
  context.rmSeek(2);
  assert.match(state.nodes['rm-bs-status'].textContent, /舰位仍保密/);
  assert.doesNotMatch(state.nodes['rm-bs-grid-1'].innerHTML + state.nodes['rm-bs-grid-2'].innerHTML, /has-ship/);
  assert.doesNotMatch(state.nodes['rm-bs-log'].innerHTML, /A1/);
  context.rmSeek(3);
  assert.match(state.nodes['rm-bs-grid-2'].innerHTML, /A1：命中/);
  assert.match(state.nodes['rm-bs-log'].innerHTML, /A1 · 命中/);
  assert.doesNotMatch(state.nodes['rm-bs-grid-1'].innerHTML + state.nodes['rm-bs-grid-2'].innerHTML, /has-ship/);
});
await check('HTTP errors show loading feedback', async () => {
  const state = prepare(null, { ok: false }); await open();
  assert.match(state.nodes['rm-message'].textContent, /无法加载/);
  assert.equal(state.nodes['rm-retry'].hidden, false);
});
await check('Expired archives are distinguished from retryable errors', async () => {
  const state = prepare(null);
  context.fetch = async () => ({ ok: false, status: 404 });
  await open();
  assert.match(state.nodes['rm-message'].textContent, /找不到该对局记录/);
  assert.equal(state.nodes['rm-retry'].hidden, true);
});
await check('Retry preserves the shared frame and clears loading feedback', async () => {
  const state = prepare(null, { ok: false }); await open('retry-id', 'GOMOKU', 1);
  context.fetch = async () => ({ ok: true, json: async () => record('GOMOKU', [[0, 0, 1], [0, 1, 2]]) });
  await context.retryRecordReplay();
  assert.equal(state.nodes['rm-content'].hidden, false);
  assert.equal(state.nodes['rm-feedback'].hidden, true);
  assert.equal(state.nodes['rm-step-text'].textContent, '1/2');
});
await check('Replacement and close abort pending requests and ignore late results', async () => {
  const state = prepare(null);
  const pending = [];
  context.fetch = (_url, { signal }) => new Promise(resolve => pending.push({ signal, resolve }));
  const first = open('first'), second = open('second');
  assert.equal(pending[0].signal.aborted, true);
  pending[0].resolve({ ok: true, json: async () => record() }); await first;
  assert.match(state.nodes['rm-message'].textContent, /正在加载/);
  context.closeRecordReplay();
  assert.equal(pending[1].signal.aborted, true);
  pending[1].resolve({ ok: true, json: async () => record() }); await second;
  assert.equal(state.nodes['replay-modal'].open, false);
  assert.equal(state.nodes['rm-content'].hidden, true);
});
await check('Share frame parser rejects invalid values and oversize frames clamp', async () => {
  for (const value of [null, '', '-1', '1.5', '1e2', '9007199254740992']) assert.equal(context.parseRecordReplayFrame(value), null);
  assert.equal(context.parseRecordReplayFrame('0'), 0);
  assert.equal(context.parseRecordReplayFrame('12'), 12);
  const state = prepare(record('GOMOKU', [[0, 0, 1], [0, 1, 2]]));
  await open('test-record', undefined, 12);
  assert.equal(state.nodes['rm-step-text'].textContent, '2/2');
});
await check('Optional replay nodes do not prevent opening an archive', async () => {
  const state = prepare(record(), { missingNodes: true }); await open(); assert.deepEqual(state.alerts, []);
  assert.equal(state.nodes['replay-modal'].classList.shown, true); context.rmTogglePlay(); context.closeRecordReplay();
});
const transportMoves = [[0, 0, 1], [0, 1, 2], [1, 0, 1]];
await check('Archive Play and Pause expose matching accessible action names', async () => {
  const state = prepare(record('GOMOKU', transportMoves)); await open();
  const button = state.nodes['rm-play-btn'];
  assert.equal(button.textContent, '▶'); assert.equal(button.getAttribute('aria-label'), '播放复盘');
  context.rmTogglePlay();
  assert.equal(button.textContent, '⏸'); assert.equal(button.getAttribute('aria-label'), '暂停复盘');
  context.rmTogglePlay();
  assert.equal(button.textContent, '▶'); assert.equal(button.getAttribute('aria-label'), '播放复盘');
  assert.equal(context.rmPlaying, false); assert.equal(state.timers.size, 0);
});
await check('Stepping during playback pauses on the selected frame and ignores its queued tick', async () => {
  const state = prepare(record('GOMOKU', transportMoves)); await open(); context.rmTogglePlay();
  const tick = [...state.timers.values()][0]; tick();
  context.rmStep(1);
  assert.equal(context.rmIndex, 2); assert.equal(context.rmPlaying, false); assert.equal(state.timers.size, 0);
  assert.equal(state.nodes['rm-step-text'].textContent, '2/3');
  assert.equal(draws.at(-1).board[0][1], 2); assert.equal(draws.at(-1).board[1][0], 0);
  const count = draws.length; tick();
  assert.equal(context.rmIndex, 2); assert.equal(draws.length, count);
});
await check('Seeking during playback pauses on the chosen frame and ignores its queued tick', async () => {
  const state = prepare(record('GOMOKU', transportMoves)); await open(); context.rmTogglePlay();
  const tick = [...state.timers.values()][0]; tick(); tick();
  context.rmSeek('1');
  assert.equal(context.rmIndex, 1); assert.equal(context.rmPlaying, false); assert.equal(state.timers.size, 0);
  assert.equal(state.nodes['rm-step-text'].textContent, '1/3');
  assert.equal(draws.at(-1).board[0][0], 1); assert.equal(draws.at(-1).board[0][1], 0);
  const count = draws.length; tick();
  assert.equal(context.rmIndex, 1); assert.equal(draws.length, count);
});
await check('Seek clamps to complete history bounds and truncates fractional input', async () => {
  const state = prepare(record('GOMOKU', transportMoves)); await open();
  context.rmSeek(99); assert.equal(context.rmIndex, 3); assert.equal(state.nodes['rm-step-text'].textContent, '3/3');
  context.rmSeek(-2); assert.equal(context.rmIndex, 0); assert.equal(state.nodes['rm-step-text'].textContent, '0/3');
  context.rmSeek('1.9'); assert.equal(context.rmIndex, 1); assert.equal(state.nodes['rm-step-text'].textContent, '1/3');
});
await check('Step accepts numeric strings without concatenation and clamps terminal bounds', async () => {
  const state = prepare(record('GOMOKU', transportMoves)); await open();
  context.rmStep('1'); assert.equal(context.rmIndex, 1);
  context.rmStep('1'); assert.equal(context.rmIndex, 2);
  context.rmStep(99); assert.equal(context.rmIndex, 3);
  context.rmStep(-99); assert.equal(context.rmIndex, 0);
  context.rmStep(1.9); assert.equal(context.rmIndex, 1);
  assert.equal(state.nodes['rm-step-text'].textContent, '1/3');
});
for (const method of ['rmStep', 'rmSeek']) {
  await check(method + ': invalid numeric input preserves the playing frame and timer', async () => {
    const state = prepare(record('GOMOKU', transportMoves)); await open(); context.rmTogglePlay();
    const timer = context.rmTimer, count = draws.length;
    for (const value of [NaN, Infinity, -Infinity, 'invalid', {}]) {
      context[method](value);
      assert.equal(context.rmIndex, 0); assert.equal(context.rmTimer, timer);
      assert.equal(context.rmPlaying, true); assert.equal(state.timers.size, 1); assert.equal(draws.length, count);
    }
  });
}
await check('Playback stops on the same tick that draws the terminal frame', async () => {
  const state = prepare(record('GOMOKU', [[0, 0, 1]])); await open(); context.rmTogglePlay();
  const tick = [...state.timers.values()][0]; tick();
  assert.equal(context.rmIndex, 1); assert.equal(state.nodes['rm-step-text'].textContent, '1/1');
  assert.equal(draws.at(-1).board[0][0], 1); assert.equal(context.rmPlaying, false);
  assert.equal(state.timers.size, 0); assert.equal(context.rmTimer, null);
  assert.equal(state.nodes['rm-play-btn'].getAttribute('aria-label'), '播放复盘');
  const count = draws.length; tick(); assert.equal(context.rmIndex, 1); assert.equal(draws.length, count);
});
await check('Play from the terminal frame rewinds to zero and resumes normal playback', async () => {
  const state = prepare(record('GOMOKU', transportMoves)); await open(); context.rmSeek(3); context.rmTogglePlay();
  assert.equal(context.rmIndex, 0); assert.equal(state.nodes['rm-step-text'].textContent, '0/3');
  assert.equal(draws.at(-1).board[0][0], 0); assert.equal(context.rmPlaying, true);
  const tick = [...state.timers.values()][0]; tick();
  assert.equal(context.rmIndex, 1); assert.equal(draws.at(-1).board[0][0], 1);
});
await check('An old paused timer cannot advance a replacement playback timer', async () => {
  const state = prepare(record('GOMOKU', transportMoves)); await open(); context.rmTogglePlay();
  const stale = [...state.timers.values()][0]; context.rmTogglePlay(); context.rmTogglePlay();
  const activeTimer = context.rmTimer, active = state.timers.get(activeTimer), count = draws.length;
  stale(); assert.equal(context.rmIndex, 0); assert.equal(context.rmTimer, activeTimer);
  assert.equal(context.rmPlaying, true); assert.equal(draws.length, count);
  active(); assert.equal(context.rmIndex, 1);
});
await check('Closing resets the play action and prevents closed controls or queued callbacks from drawing', async () => {
  const state = prepare(record('GOMOKU', transportMoves)); await open(); context.rmTogglePlay();
  const tick = [...state.timers.values()][0]; context.closeRecordReplay();
  assert.equal(context.rmPlaying, false); assert.equal(state.timers.size, 0);
  assert.equal(state.nodes['rm-play-btn'].textContent, '▶');
  assert.equal(state.nodes['rm-play-btn'].getAttribute('aria-label'), '播放复盘');
  const index = context.rmIndex, count = draws.length;
  tick(); context.rmStep(1); context.rmSeek(2); context.rmTogglePlay();
  assert.equal(context.rmIndex, index); assert.equal(draws.length, count);
  assert.equal(context.rmPlaying, false); assert.equal(state.timers.size, 0);
});
await check('Opening another archive ignores a queued callback from the preceding record', async () => {
  const state = prepare(record('GOMOKU', transportMoves)); await open(); context.rmTogglePlay();
  const stale = [...state.timers.values()][0];
  context.fetch = async () => ({ ok: true, json: async () => record('GOMOKU', [[2, 2, 1], [2, 3, 2]]) });
  await open('replacement-record');
  assert.equal(context.rmIndex, 0); assert.equal(context.rmPlaying, false); assert.equal(state.timers.size, 0);
  assert.equal(state.nodes['rm-play-btn'].getAttribute('aria-label'), '播放复盘');
  context.rmTogglePlay(); const timer = context.rmTimer, active = state.timers.get(timer), count = draws.length;
  stale(); assert.equal(context.rmIndex, 0); assert.equal(draws.length, count); assert.equal(context.rmTimer, timer);
  active(); assert.equal(context.rmIndex, 1); assert.equal(draws.at(-1).board[2][2], 1);
  assert.equal(draws.at(-1).board[0][0], 0);
});
await check('Zero-action archives remain at zero under all transport controls', async () => {
  const state = prepare(record()); await open();
  context.rmSeek(100); context.rmStep(1); context.rmTogglePlay();
  assert.equal(context.rmIndex, 0); assert.equal(state.nodes['rm-step-text'].textContent, '0/0');
  assert.equal(context.rmPlaying, false); assert.equal(state.timers.size, 0);
  assert.equal(state.nodes['rm-play-btn'].getAttribute('aria-label'), '播放复盘');
});
const captured = await post('Profiler.takePreciseCoverage'); await post('Profiler.stopPreciseCoverage'); session.disconnect();
const script = captured.result.find(item => item.url === filename);
const coverage = ['openRecordReplay', 'rmTogglePlay', 'rmStep', 'rmSeek',
  ...(typeof context.stopRecordReplayPlayback === 'function' ? ['stopRecordReplayPlayback'] : [])].map(name => {
  const fn = script.functions.find(item => item.functionName === name); const outer = fn.ranges[0]; let covered = 0;
  for (let offset = outer.startOffset; offset < outer.endOffset; offset++) {
    const range = script.functions.flatMap(item => item.ranges).filter(range => range.startOffset <= offset && range.endOffset > offset)
      .sort((a, b) => (a.endOffset - a.startOffset) - (b.endOffset - b.startOffset))[0];
    if (range?.count > 0) covered++;
  }
  return { name, coveredSourceUnits: covered, totalSourceUnits: outer.endOffset - outer.startOffset, sourceUnitPercent: covered / (outer.endOffset - outer.startOffset) * 100 };
});
await check('Changed production replay functions exceed 80% scoped V8 source-span coverage', () => { for (const item of coverage) assert.ok(item.sourceUnitPercent >= 80, JSON.stringify(item)); });
const hash = text => createHash('sha256').update(text).digest('hex').toUpperCase();
const report = { appSha256: hash(source), catalogSha256: hash(catalog), scriptSha256: hash(readFileSync(new URL(import.meta.url), 'utf8')),
  scope: 'Production functions and catalog; canvas draw is observed at the rendering boundary. V8 source-span coverage is not line or project coverage.',
  coverage, passed: cases.filter(c => c.passed).length, failed: cases.filter(c => !c.passed).length, cases };
const out = resolve(process.env.OUT_DIR || 'target/record-replay-empty'); mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'result.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2)); if (report.failed) process.exitCode = 1;

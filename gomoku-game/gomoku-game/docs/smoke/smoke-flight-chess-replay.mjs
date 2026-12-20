// Canvas-level regression for the actual Flight Chess renderer; no copied game logic.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { Session } from 'node:inspector';
import { join, resolve } from 'node:path';
import { runInNewContext } from 'node:vm';

const source = readFileSync(process.env.CATALOG_SOURCE || new URL('../../src/main/resources/static/js/games.js', import.meta.url), 'utf8');
const app = readFileSync(process.env.APP_SOURCE || new URL('../../src/main/resources/static/app.js', import.meta.url), 'utf8');
const context = { addEventListener() {}, keyboardCursor: null, updateBoardKeyboardStatus() {} }; context.window = context;
const session = new Session(); session.connect();
const post = (method, params = {}) => new Promise((resolve, reject) => session.post(method, params, (error, result) => error ? reject(error) : resolve(result)));
await post('Profiler.enable');
await post('Profiler.startPreciseCoverage', { callCount: true, detailed: true });
runInNewContext(source, context, { filename: 'games.js:flight-chess-replay' });
const game = context.GameModules.FLIGHT_CHESS;
const colors = ['#e74c3c', '#f1c40f', '#3498db', '#2ecc71'];
const cases = [];
function check(label, test) {
  try { test(); cases.push({ label, passed: true }); }
  catch (error) { cases.push({ label, passed: false, error: error.message }); }
}
function draw(board = game.initialBoard(), options = {}) {
  const text = [], pieces = [], rectangles = [];
  const ctx = {
    fillRect(...args) { rectangles.push({ color: this.fillStyle, args }); },
    strokeRect() {}, beginPath() {}, fill() {}, stroke() {},
    arc(x, y, radius) { pieces.push({ color: this.fillStyle, x, y, radius }); },
    fillText(value, x, y) { text.push({ value, x, y }); }
  };
  const before = JSON.stringify({ board, options });
  game.draw(ctx, board, options);
  assert.equal(JSON.stringify({ board, options }), before, 'Drawing must not mutate replay data');
  return { text: text.map(item => item.value), pieces, rectangles };
}
function sideCounts(result) { return colors.map(color => result.pieces.filter(piece => piece.color === color).length); }
for (const count of [2, 3, 4]) {
  check(count + '-seat zero-action replay draws only participating seats', () => {
    const result = draw(undefined, { playerCount: count, replaying: true });
    assert.deepEqual(sideCounts(result), colors.map((_, index) => index < count ? 4 : 0));
    assert.equal(result.text.filter(text => text === '起').length, count);
    assert.ok(result.text.includes('复盘'));
    assert.ok(!result.text.some(text => text.includes('等待对手')));
    assert.ok(!result.text.some(text => text.includes('退出')));
  });
}
check('Terminal inactive seat loses all base pieces while survivor keeps theirs', () => {
  const result = draw(undefined, { playerCount: 2, replaying: true, terminalInactiveSides: [2] });
  assert.deepEqual(sideCounts(result), [4, 0, 0, 0]);
  assert.ok(result.text.includes('黄方已退出'));
  assert.ok(!result.text.includes('红方已退出'));
});
check('Terminal metadata removes inactive pieces from the running track and center', () => {
  const board = game.initialBoard();
  board[1][13] = 0; board[0][8] = 20;
  board[1][12] = 0; board[7][7] = 21;
  const result = draw(board, { playerCount: 4, replaying: true, terminalInactiveSides: [2, 3, 4] });
  assert.deepEqual(sideCounts(result), [4, 0, 0, 0]);
  assert.deepEqual(result.text.filter(text => text.includes('退出')), ['黄方已退出', '蓝方已退出', '绿方已退出']);
});
check('Middle replay frame without terminal metadata preserves previous pieces', () => {
  const board = game.initialBoard(); board[1][13] = 0; board[0][8] = 20;
  const result = draw(board, { playerCount: 2, replaying: true, terminalInactiveSides: null });
  assert.deepEqual(sideCounts(result), [4, 4, 0, 0]);
  assert.ok(!result.text.some(text => text.includes('退出')));
});
check('Legacy replay without terminal metadata does not infer an exit', () => {
  const result = draw(undefined, { playerCount: 4, replaying: true });
  assert.deepEqual(sideCounts(result), [4, 4, 4, 4]);
  assert.ok(!result.text.some(text => text.includes('退出')));
});
check('Malformed terminal metadata is ignored without hiding valid participants', () => {
  for (const metadata of [undefined, null, '2', {}, [0, -1, 5, 2.5, '2', null, NaN]]) {
    const result = draw(undefined, { playerCount: 2, replaying: true, terminalInactiveSides: metadata });
    assert.deepEqual(sideCounts(result), [4, 4, 0, 0]);
    assert.ok(!result.text.some(text => text.includes('退出')));
  }
});
check('Duplicates and out-of-match seats produce one label per valid inactive seat', () => {
  const result = draw(undefined, { playerCount: 3, replaying: true, terminalInactiveSides: [2, 2, 4, -1] });
  assert.deepEqual(sideCounts(result), [4, 0, 4, 0]);
  assert.deepEqual(result.text.filter(text => text.includes('退出')), ['黄方已退出']);
});
check('Live eliminated view takes precedence over stale compatibility board', () => {
  const result = draw(undefined, { playerCount: 4, view: { playerCount: 2, over: true, turn: 1,
    players: [{ side: 1, eliminated: false, positions: [0, 0, 0, 0] },
      { side: 2, eliminated: true, positions: [] }] } });
  assert.deepEqual(sideCounts(result), [4, 0, 0, 0]);
  assert.ok(result.text.includes('本局结束'));
});
check('Live positions retain stacked pieces, hints, selected square and finish events', () => {
  const result = draw(undefined, { playerCount: 2, myStone: 1, currentTurn: 1, hint: true, selected: { row: 0, col: 1 },
    view: { playerCount: 2, turn: 1, dice: 6, phase: 'MOVE', lastFinishedPiece: 0,
      legalMoves: [{ fromRow: 0, fromCol: 1, toRow: 0, toCol: 7 }],
      players: [{ side: 1, positions: [1, 1, 57, 0] }, { side: 2, positions: [0, 0, 0, 0] }] } });
  assert.deepEqual(sideCounts(result), [4, 4, 0, 0]);
  const sameCell = result.pieces.filter(piece => piece.color === colors[0] && piece.y === 18);
  assert.equal(sameCell.length, 2);
  assert.notEqual(sameCell[0].x, sameCell[1].x);
  assert.ok(result.text.includes('选择棋子，再点高亮落点'));
  assert.ok(result.text.includes('第 1 枚棋子到达终点'));
});
check('Live phase prompts remain interactive instead of replay prompts', () => {
  for (const [phase, side, prompt] of [['SKIP', 1, '无棋可走 · 点击跳过'], ['SKIP', 2, '等待跳过'],
    ['ROLLING', 1, '等待掷骰'], ['MOVE', 2, '等待对手走子']]) {
    const result = draw(undefined, { playerCount: 2, myStone: side, view: { turn: 1, phase, lastJumpedFrom: 6, lastJumpedTo: 17 } });
    assert.ok(result.text.includes(prompt));
    assert.ok(result.text.includes('跳格 6 → 17'));
  }
});
const plain = value => JSON.parse(JSON.stringify(value));
const moves = [[1, 0, 0, 1, 6, 0, 0], [1, 1, 0, 1, 6, 0, 0],
  [1, 0, 1, 17, 5, 0, 0], [2, -1, -1, -1, 2, 0, 0]];
const initialEffects = [[1, 1, 10], [1, 2, 11], [2, 1, 12], [2, 2, 13],
  [1, 13, 20], [1, 12, 21], [2, 13, 22], [2, 12, 23]];
const stackedEffects = initialEffects.map(e => e[2] === 10 || e[2] === 11 ? [0, 0, e[2]] : [...e]);
function replay(history = moves, effects = [], index = history.length, count = 2) {
  const before = JSON.stringify({ history, effects });
  const result = game.replayPlayers(history, effects, index, count);
  assert.equal(JSON.stringify({ history, effects }), before, 'Reconstruction must not mutate archive data');
  return plain(result);
}
check('Historical takeoff stacks preserve both identities and all eight rendered pieces', () => {
  const players = replay(moves, [], 2);
  assert.deepEqual(players, [{ side: 1, positions: [1, 1, 0, 0] }, { side: 2, positions: [0, 0, 0, 0] }]);
  const result = draw(undefined, { playerCount: 2, replaying: true, replayPlayers: players });
  assert.deepEqual(sideCounts(result), [4, 4, 0, 0]);
  assert.equal(result.pieces.filter(p => p.color === colors[0] && p.y === 18 && p.x < 30).length, 2);
});
check('Moving one stacked piece leaves its partner at the original cell and does not jump twice', () => {
  const players = replay(moves, [], 3);
  assert.deepEqual(players[0].positions, [17, 1, 0, 0]);
  assert.deepEqual(replay()[0].positions, players[0].positions, 'PASS retains each identity');
});
check('All enemy pieces on a landing square return home, regardless of kickedSide', () => {
  const history = [[2, 0, 0, 15], [2, 1, 0, 15], [3, 0, 0, 15], [1, 0, 0, 15, 6, 0, 2]];
  const players = replay(history, [], 4, 3);
  assert.deepEqual(players.map(p => p.positions), [[15, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
});
check('Multiple pieces and seats can share the finish without capturing each other', () => {
  const history = [[1, 0, 56, 57], [1, 1, 56, 57], [2, 0, 56, 57]];
  const players = replay(history);
  assert.deepEqual(players.map(p => p.positions), [[57, 57, 0, 0], [57, 0, 0, 0]]);
  assert.deepEqual(sideCounts(draw(undefined, { playerCount: 2, replaying: true, replayPlayers: players })), [4, 4, 0, 0]);
});
check('Raw full effects recover overlapping pieces even when history starts from a seeded position', () => {
  const snapshot = stackedEffects.map(e => e[2] === 12 || e[2] === 13 ? [7, 7, e[2]] : [...e]);
  const players = replay([[1, 0, 56, 57]], [snapshot]);
  assert.deepEqual(players[0].positions, [1, 1, 57, 57]);
  assert.equal(snapshot.filter(e => e[0] === 0 && e[1] === 0).length, 2);
});
check('Full snapshots restore unrecorded departures, and later missing effects fall back to history', () => {
  const history = [[2, 0, 0, 15], [1, 0, 0, 1], [1, 1, 0, 1], [2, -1, -1, -1, 2]];
  const players = replay(history, [null, [[0, 14, 0], ...stackedEffects.map(e => e[2] === 11 ? [1, 2, 11] : e)]]);
  assert.deepEqual(players.map(p => p.positions), [[1, 1, 0, 0], [0, 0, 0, 0]]);
});
check('The latest valid snapshot wins while incomplete later snapshots only use subsequent moves', () => {
  const history = [[1, 0, 0, 1], [1, 1, 0, 1], [1, 0, 1, 17], [2, -1, -1, -1]];
  const earlier = initialEffects.map(e => e[2] === 10 ? [7, 7, 10] : e);
  const players = replay(history, [earlier, stackedEffects, [[7, 7, 11]]]);
  assert.deepEqual(players.map(p => p.positions), [[17, 1, 0, 0], [0, 0, 0, 0]]);
  assert.deepEqual(replay(history, [earlier, stackedEffects], 1)[0].positions, [57, 0, 0, 0]);
});
for (const [label, entries] of [
  ['missing ID', stackedEffects.slice(1)], ['duplicate ID', [...stackedEffects, stackedEffects[0]]],
  ['unknown seat', [...stackedEffects, [0, 14, 40]]], ['invalid piece', [...stackedEffects.slice(1), [0, 0, 14]]],
  ['wrong base', stackedEffects.map(e => e[2] === 12 ? [2, 2, 12] : e)],
  ['off track', stackedEffects.map(e => e[2] === 10 ? [5, 5, 10] : e)],
  ['invalid ID', [...stackedEffects, [0, 0, '10']]], ['malformed entry', [...stackedEffects, null]],
  ['non-array', {}]
]) check('Incomplete or malformed effects preserve history fallback: ' + label, () => {
  const snapshot = Array.isArray(entries) ? entries.map(e => e?.[2] === 11 ? [7, 7, 11] : e) : entries;
  assert.deepEqual(replay(moves, [null, snapshot], 2)[0].positions, [1, 1, 0, 0]);
});
check('Every track edge, each exclusive base and all four seats decode from full snapshots', () => {
  const snapshot = [...initialEffects, [13, 1, 30], [13, 2, 31], [12, 1, 32], [12, 2, 33],
    [13, 13, 40], [13, 12, 41], [12, 13, 42], [12, 12, 43]];
  for (const [row, col, pos] of [[0, 14, 15], [14, 14, 29], [14, 0, 43], [1, 0, 56]]) {
    const effects = snapshot.map(e => e[2] === 10 ? [row, col, 10] : e);
    const players = replay([[1, 0, 0, pos]], [effects], 1, 4);
    assert.equal(players[0].positions[0], pos);
    assert.deepEqual(players.slice(1).map(p => p.positions), Array.from({ length: 3 }, () => [0, 0, 0, 0]));
  }
});
check('Invalid history entries and bounds cannot create phantom participants or mutate the next reconstruction', () => {
  const history = [null, {}, [], [0, 0, 0, 1], [3, 0, 0, 1], [1, 4, 0, 1], [1, 0, 0, 58],
    [1, 0, 0, -1], ['1', 0, 0, 1], [1, 0.5, 0, 1], [1, 0, 0, 1.5], [1, 0, 0, 1]];
  assert.deepEqual(replay(history)[0].positions, [1, 0, 0, 0]);
  assert.deepEqual(replay(moves, null, -1)[0].positions, [0, 0, 0, 0]);
  assert.deepEqual(replay(moves, null, 999)[0].positions, [17, 1, 0, 0]);
  assert.deepEqual(replay(null, null, 0, null).map(p => p.positions), Array.from({ length: 4 }, () => [0, 0, 0, 0]));
  const players = replay(); players[0].positions[0] = 56;
  assert.equal(replay()[0].positions[0], 17);
});
check('Historical pieces respect terminal exits and ignore a leaked final live view', () => {
  const players = replay(moves, [], 2);
  const result = draw(undefined, { playerCount: 2, replaying: true, replayPlayers: players,
    terminalInactiveSides: [2], view: { playerCount: 4, dice: 6, lastFinishedPiece: 3,
      players: [{ side: 1, eliminated: true, positions: [57, 57, 57, 57] }] } });
  assert.deepEqual(sideCounts(result), [4, 0, 0, 0]);
  assert.ok(!result.text.some(t => t.includes('到达终点')));
  assert.equal(result.pieces.filter(p => p.color === colors[0] && p.y === 18).length, 2);
});
check('Live drawing ignores replay positions until playback is active', () => {
  const result = draw(undefined, { playerCount: 2, replayPlayers: replay(),
    view: { players: [{ side: 1, positions: [57, 57, 57, 57] }, { side: 2, positions: [0, 0, 0, 0] }] } });
  assert.equal(result.pieces.filter(p => p.color === colors[0] && p.y >= 228).length, 4);
});
const clickStart = app.indexOf('function tryMoveFromPixel(clientX, clientY) {');
const clickEnd = app.lastIndexOf('/**', app.indexOf('function tryDarkChessClick(', clickStart));
assert.ok(clickStart >= 0 && clickEnd > clickStart);
runInNewContext(app.slice(clickStart, clickEnd), context, { filename: 'app.js:flight-chess-click' });
function clickFixture(legalMoves, { scale = 1, phase = 'MOVE', over = false } = {}) {
  const calls = { sent: [], draws: 0 };
  Object.assign(context, { currentGameType: 'FLIGHT_CHESS', selectedFrom: null, rpgView: { legalMoves, phase, over },
    board: game.initialBoard(), keyboardCursor: null,
    canvas: { width: 462, height: 462, getBoundingClientRect: () => ({ left: 17, top: 23, width: 462 * scale, height: 462 * scale }) },
    mod: () => game, drawBoard() { calls.draws++; }, sendMove(...move) { calls.sent.push(move); } });
  return { calls, click(row, col) { context.tryMoveFromPixel(17 + (21 + col * 30) * scale, 23 + (21 + row * 30) * scale); } };
}
const takeoff = { fromRow: 1, fromCol: 2, toRow: 0, toCol: 0 };
const running = { fromRow: 0, fromCol: 0, toRow: 0, toCol: 6 };
check('A selected takeoff can land on an occupied friendly origin instead of reselecting it', () => {
  const f = clickFixture([takeoff, running]); f.click(1, 2); f.click(0, 0);
  assert.deepEqual(plain(context.keyboardCursor), { row: 0, col: 0 });
  assert.deepEqual(f.calls.sent, [[0, 0, 1, 2]]); assert.equal(context.selectedFrom, null);
});
check('A running piece can land on another friendly origin in scaled mobile coordinates', () => {
  const f = clickFixture([running, { fromRow: 0, fromCol: 6, toRow: 0, toCol: 12 }], { scale: .65 });
  f.click(0, 0); f.click(0, 6); assert.deepEqual(f.calls.sent, [[0, 6, 0, 0]]);
});
check('Other legal origins still change selection when they are not the chosen destination', () => {
  const f = clickFixture([takeoff, running]); f.click(0, 0); f.click(1, 2);
  assert.deepEqual(plain(context.selectedFrom), { row: 1, col: 2 }); assert.equal(f.calls.sent.length, 0);
});
check('A selected origin toggles off and invalid destinations clear selection without sending', () => {
  const f = clickFixture([takeoff]); f.click(1, 2); f.click(1, 2);
  assert.equal(context.selectedFrom, null); f.click(1, 2); f.click(5, 5);
  assert.equal(context.selectedFrom, null); assert.equal(f.calls.sent.length, 0);
});
check('Empty legal moves, PASS, finished games and out-of-board clicks never send moves', () => {
  for (const options of [{ phase: 'SKIP' }, { over: true }, {}]) {
    const f = clickFixture(options.phase || options.over ? [takeoff] : [], options);
    f.click(1, 2); f.click(0, 0); f.click(-1, -1); assert.equal(f.calls.sent.length, 0);
  }
  const f = clickFixture([takeoff]); f.click(5, 5); f.click(-1, 1);
  assert.equal(context.selectedFrom, null); assert.equal(f.calls.draws, 1);
  assert.deepEqual(plain(context.keyboardCursor), { row: 5, col: 5 });
  assert.equal(f.calls.sent.length, 0);
});
const captured = await post('Profiler.takePreciseCoverage');
await post('Profiler.stopPreciseCoverage'); session.disconnect();
const script = captured.result.find(item => item.url === 'games.js:flight-chess-replay');
const drawStart = source.indexOf('draw(ctx, board, opts) {', source.indexOf('const FLIGHT_CHESS = {'));
const fn = script.functions.find(item => item.functionName === 'draw' && item.ranges[0].startOffset === drawStart);
assert.ok(fn, 'Locate coverage for the production Flight Chess draw function');
const outer = fn.ranges[0]; let covered = 0;
for (let offset = outer.startOffset; offset < outer.endOffset; offset++) {
  const range = script.functions.flatMap(item => item.ranges).filter(range => range.startOffset <= offset && range.endOffset > offset)
    .sort((a, b) => (a.endOffset - a.startOffset) - (b.endOffset - b.startOffset))[0];
  if (range?.count > 0) covered++;
}
const coverage = { function: 'FLIGHT_CHESS.draw', coveredSourceUnits: covered, totalSourceUnits: outer.endOffset - outer.startOffset,
  sourceUnitPercent: covered / (outer.endOffset - outer.startOffset) * 100 };
check('Production renderer exceeds 80% scoped V8 source-span coverage', () => assert.ok(coverage.sourceUnitPercent >= 80, JSON.stringify(coverage)));
const replayFunction = script.functions.find(item => item.functionName === 'replayPlayers');
function spanCoverage(script, name, start, end) {
  let covered = 0;
  for (let offset = start; offset < end; offset++) {
    const range = script.functions.flatMap(item => item.ranges).filter(r => r.startOffset <= offset && r.endOffset > offset)
      .sort((a, b) => (a.endOffset - a.startOffset) - (b.endOffset - b.startOffset))[0];
    if (range?.count > 0) covered++;
  }
  return { function: name, coveredSourceUnits: covered, totalSourceUnits: end - start, sourceUnitPercent: covered / (end - start) * 100 };
}
const replayCoverage = replayFunction ? spanCoverage(script, 'FLIGHT_CHESS.replayPlayers',
  replayFunction.ranges[0].startOffset, replayFunction.ranges[0].endOffset) : null;
check('Production replay reconstruction exceeds 80% scoped V8 source-span coverage', () => assert.ok(replayCoverage?.sourceUnitPercent >= 80, JSON.stringify(replayCoverage)));
const clickScript = captured.result.find(item => item.url === 'app.js:flight-chess-click');
const clickSource = app.slice(clickStart, clickEnd);
const clickBranch = clickSource.indexOf("if (currentGameType === 'FLIGHT_CHESS') {");
const clickBranchEnd = clickSource.indexOf('  const rect = canvas.getBoundingClientRect();', clickSource.indexOf('    sendMove(', clickBranch));
const clickCoverage = spanCoverage(clickScript, 'tryMoveFromPixel Flight Chess branch', clickBranch, clickBranchEnd);
check('Production Flight Chess click branch exceeds 80% scoped V8 source-span coverage', () => assert.ok(clickCoverage.sourceUnitPercent >= 80, JSON.stringify(clickCoverage)));
const hash = value => createHash('sha256').update(value).digest('hex').toUpperCase();
const report = { sourceSha256: hash(source), appSha256: hash(app), scriptSha256: hash(readFileSync(new URL(import.meta.url), 'utf8')),
  scope: 'Actual catalog renderer with canvas calls observed; source-span coverage is not line or project coverage.',
  coverage, replayCoverage, clickCoverage, passed: cases.filter(item => item.passed).length, failed: cases.filter(item => !item.passed).length, cases };
const out = resolve(process.env.OUT_DIR || 'target/flight-chess-replay'); mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'result.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2)); if (report.failed) process.exitCode = 1;

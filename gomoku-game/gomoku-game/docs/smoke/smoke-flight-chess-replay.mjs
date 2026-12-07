// Canvas-level regression for the actual Flight Chess renderer; no copied game logic.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { Session } from 'node:inspector';
import { join, resolve } from 'node:path';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../../src/main/resources/static/js/games.js', import.meta.url), 'utf8');
const context = { addEventListener() {} }; context.window = context;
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
const hash = value => createHash('sha256').update(value).digest('hex').toUpperCase();
const report = { sourceSha256: hash(source), scriptSha256: hash(readFileSync(new URL(import.meta.url), 'utf8')),
  scope: 'Actual catalog renderer with canvas calls observed; source-span coverage is not line or project coverage.',
  coverage, passed: cases.filter(item => item.passed).length, failed: cases.filter(item => !item.passed).length, cases };
const out = resolve(process.env.OUT_DIR || 'target/flight-chess-replay'); mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'result.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2)); if (report.failed) process.exitCode = 1;

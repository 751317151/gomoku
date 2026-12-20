// Exercise actual module initialization: static game metadata must survive non-playing recovery.
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { Session } from 'node:inspector';
import { join, resolve } from 'node:path';
import { createContext, runInContext } from 'node:vm';

const appFile = new URL('../../src/main/resources/static/app.js', import.meta.url);
const catalogFile = new URL('../../src/main/resources/static/js/games.js', import.meta.url);
const source = readFileSync(appFile, 'utf8');
const catalog = readFileSync(catalogFile, 'utf8');
const start = source.indexOf('function mod()');
const end = source.indexOf('let useBinary =', start);
const keyboardStart = source.indexOf('function isBoardKeyboardCell(');
const keyboardEnd = source.indexOf('function moveBoardKeyboardCursor', keyboardStart);
assert.ok(start >= 0 && end > start && keyboardStart >= 0 && keyboardEnd > keyboardStart,
  'Locate the actual production module initialization and keyboard cursor helpers');
const production = source.slice(start, end) + source.slice(keyboardStart, keyboardEnd);
const filename = 'app.js:game-metadata';
const terminalMessage = '你获得胜利 · 对手超时判负';
const staleFooter = 'STALE: previous game description';
const context = createContext({ addEventListener() {}, keyboardCursor: null });
context.window = context;
runInContext(catalog, context, { filename: 'games.js' });
const modules = context.GameModules;
const types = Object.keys(modules);
assert.ok(types.length >= 24, 'Exercise the complete real catalog, including all current games');

const session = new Session();
session.connect();
const post = (method, params = {}) => new Promise((done, fail) => {
  session.post(method, params, (error, result) => error ? fail(error) : done(result));
});
await post('Profiler.enable');
await post('Profiler.startPreciseCoverage', { callCount: true, detailed: true });
runInContext(production, context, { filename });
runInContext('this.resetRpgView = function () { rpgView = { stale: true }; }; this.readRpgView = function () { return rpgView; };', context);

const cases = [];
function check(label, test) {
  try { test(); cases.push({ label, passed: true }); }
  catch (error) { cases.push({ label, passed: false, error: error.message }); }
}
function prepare(state, { missingFooter = false, missingPanels = false } = {}) {
  const nodes = new Map();
  for (const type of types) {
    if (modules[type].html && !missingPanels) {
      nodes.set(modules[type].panel || 'rpg-panel', { style: { display: 'stale' } });
    }
  }
  const footer = { textContent: staleFooter };
  Object.defineProperty(footer, 'innerHTML', { set() { throw new Error('Metadata must use textContent'); } });
  if (!missingFooter) nodes.set('board-footer', footer);
  const status = { textContent: terminalMessage };
  nodes.set('status-msg', status);
  const classes = new Set();
  const attributes = {};
  const canvas = { style: {}, width: 0, height: 0, tabIndex: -1,
    setAttribute(name, value) { attributes[name] = String(value); },
    removeAttribute(name) { delete attributes[name]; },
    getAttribute(name) { return attributes[name] || null; },
    parentElement: { classList: {
    toggle(name, enabled) { if (enabled) classes.add(name); else classes.delete(name); }
  } } };
  Object.assign(context, {
    currentGameType: 'GOMOKU', gameState: state, canvas, boardKeyboardStatus: { textContent: '' },
    document: { getElementById(id) { return nodes.get(id) || null; } },
    resetHighCardChoice() {}, resetBlackjackAction() {},
    updateTurnStatus() { throw new Error('Initializing metadata must not run turn-state effects'); },
    setStatusMsg() { throw new Error('Initializing metadata must not overwrite the terminal message'); },
    board: [['stale']], selectedFrom: {}, cardAttackFrom: {}, nimSelectedPile: 1, cardPendingTarget: {},
    bombCatChoice: {}, actionVersion: 99, replayInitialBoard: [['stale']], timerData: null,
    replayTimer: null, replayPlaying: false, replayMode: false, replayAvailable: false,
    replayMoves: [], replayEffects: [], replayTerminalInactiveSides: null, replayIndex: 0,
    savedBoard: null, savedReplayState: null
  });
  context.resetRpgView();
  return { nodes, footer, status, canvas, classes, state };
}
function verify(view, type, { missingFooter = false } = {}) {
  const module = modules[type];
  assert.equal(context.currentGameType, type);
  assert.equal(context.gameState, view.state, 'Preserve the protocol game state');
  assert.equal(view.status.textContent, terminalMessage, 'Preserve the terminal message');
  if (!missingFooter) assert.equal(view.footer.textContent, module.footer, 'Show the current game description without a turn update');
  assert.equal(view.canvas.style.display, module.html ? 'none' : '');
  assert.equal(view.canvas.tabIndex, module.keyboardGrid ? 0 : -1, 'Only canvas board games join the keyboard tab order');
  assert.equal(view.canvas.getAttribute('aria-describedby'), module.keyboardGrid ? 'board-keyboard-status' : null);
  assert.equal(view.classes.has('has-blackjack'), type === 'BLACKJACK');
  for (const [id, node] of view.nodes) {
    if (id === 'board-footer' || id === 'status-msg') continue;
    assert.equal(node.style.display, module.html && id === (module.panel || 'rpg-panel') ? 'flex' : 'none');
  }
  if (module.html) {
    assert.equal(context.board, null);
    assert.equal(context.readRpgView(), null);
  } else {
    assert.ok(Array.isArray(context.board));
    assert.ok(view.canvas.width > 0 && view.canvas.height > 0);
  }
  assert.equal(context.targetPlayers, module.defaultPlayers || 2);
  assert.equal(context.timerData.stepTime, module.stepTime);
  assert.equal(context.timerData.blackTotal, module.totalTime);
  assert.equal(context.timerData.whiteTotal, module.totalTime);
}

for (const type of types) {
  check(type + ': metadata and panel initialization in WAITING, PLAYING, SPECTATING and OVER', () => {
    for (const state of ['WAITING', 'PLAYING', 'SPECTATING', 'OVER']) {
      const view = prepare(state);
      context.initGameModule(type);
      verify(view, type);
    }
  });
}
check('Unknown or omitted game types fall back to the real GOMOKU metadata', () => {
  for (const type of ['UNKNOWN_GAME', undefined, null]) {
    const view = prepare('OVER');
    context.initGameModule(type);
    verify(view, 'GOMOKU');
  }
});
check('Missing footer DOM remains safe for every actual module', () => {
  for (const type of types) {
    const view = prepare('OVER', { missingFooter: true });
    context.initGameModule(type);
    verify(view, type, { missingFooter: true });
  }
});
check('Missing optional HTML panels do not block a terminal metadata refresh', () => {
  const view = prepare('OVER', { missingPanels: true });
  context.initGameModule('DOUDIZHU');
  verify(view, 'DOUDIZHU');
});
check('Consecutive HTML and canvas game switches replace stale metadata and panels', () => {
  const view = prepare('OVER');
  for (const type of [...types, ...types.toReversed()]) {
    context.initGameModule(type);
    verify(view, type);
  }
});

const captured = await post('Profiler.takePreciseCoverage');
await post('Profiler.stopPreciseCoverage');
await post('Profiler.disable');
session.disconnect();
const script = captured.result.find(item => item.url === filename);
const init = script?.functions.find(item => item.functionName === 'initGameModule');
assert.ok(init?.ranges.length, 'V8 reports coverage for the actual production initializer');
const blocks = init.ranges;
const coveredBlocks = blocks.filter(block => block.count > 0).length;
const coverage = {
  scope: 'Actual initGameModule function only; not whole-project coverage',
  sourceStartLine: source.slice(0, start + blocks[0].startOffset).split('\n').length,
  sourceEndLine: source.slice(0, start + blocks[0].endOffset).split('\n').length,
  functionCalls: blocks[0].count, blockRanges: blocks.length, coveredBlockRanges: coveredBlocks,
  blockPercent: coveredBlocks / blocks.length * 100, ranges: blocks
};
check('Actual production initializer reaches at least 80% V8 block coverage', () => assert.ok(coverage.blockPercent >= 80));
const report = {
  source: 'Actual games.js catalog and unmodified app.js initialization evaluated by V8; no copied implementation',
  appSha256: createHash('sha256').update(source).digest('hex').toUpperCase(),
  catalogSha256: createHash('sha256').update(catalog).digest('hex').toUpperCase(),
  catalogCount: types.length, states: ['WAITING', 'PLAYING', 'SPECTATING', 'OVER'],
  passed: cases.filter(item => item.passed).length, failed: cases.filter(item => !item.passed).length, coverage, cases
};
const out = resolve(process.env.OUT_DIR || 'target/game-metadata');
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'game-metadata.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ passed: report.passed, failed: report.failed, coverage, failures: cases.filter(item => !item.passed) }, null, 2));
if (report.failed) process.exitCode = 1;

// Actual room replay functions and catalog; all protocol/DOM/timer fixtures here
// are simulated. Real server gameplay and browser paths are verified separately.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { Session } from 'node:inspector';
import { join, resolve } from 'node:path';
import { createContext, runInContext } from 'node:vm';

const read = (environment, relative) => readFileSync(process.env[environment] || new URL(relative, import.meta.url), 'utf8');
const source = read('APP_SOURCE', '../../src/main/resources/static/app.js');
const catalog = read('CATALOG_SOURCE', '../../src/main/resources/static/js/games.js');
const html = read('HTML_SOURCE', '../../src/main/resources/static/index.html');
function slice(from, to) {
  const start = source.indexOf(from), end = source.indexOf(to, start);
  assert.ok(start >= 0 && end > start, 'Locate complete production section: ' + from);
  return source.slice(start, end);
}
const production = [slice('function deepCopyBoard(source) {', 'let cardAttackFrom ='),
  slice('let replayMode =', 'const RECONNECT_BASE_DELAY ='), slice('function mod()', 'let useBinary ='),
  slice('function boardKeyboardPoint(row, col, module) {', 'function drawBoard() {'),
  slice('function drawBoard() {', '// 回合制 RPG 面板渲染'),
  slice('function handleGameSync(msg) {', 'function handleGameStart(msg) {'),
  slice('function handleGameStart(msg) {', 'function showSurrenderBtn() {'),
  slice('function handleGameOver(msg) {', '/** 终局查询可能早于存档索引'),
  slice('function enterReplay() {', 'let rmMoves ='),
  slice('function replayActionText(type, mv) {', '/** 按 rmIndex 重建盘面')].join('\n');
const filename = 'app.js:room-replay';
const context = createContext({ addEventListener() {}, keyboardCursor: null }); context.window = context;
runInContext(catalog, context, { filename: 'games.js:room-replay' });
const modules = context.GameModules;
const canvasTypes = Object.keys(modules).filter(type => !modules[type].html);
const htmlTypes = Object.keys(modules).filter(type => modules[type].html);
assert.equal(canvasTypes.length, 11); assert.ok(htmlTypes.length >= 13);
const plain = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
let fixture;
const run = code => runInContext(code, context);
function setState(values) {
  context.__fixture = values;
  for (const name of Object.keys(values)) run(name + '=__fixture[' + JSON.stringify(name) + ']');
  delete context.__fixture;
}
const draws = [];
for (const [type, module] of Object.entries(modules)) {
  if (module.html) continue;
  const actual = module.draw;
  module.draw = function (ctx, board, options) {
    const frame = { type, board: plain(board), options: plain(options), text: [] };
    draws.push(frame); fixture.frame = frame;
    return actual.call(this, ctx, board, options);
  };
}
const session = new Session(); session.connect();
const post = (method, params = {}) => new Promise((done, fail) => session.post(method, params, (error, result) => error ? fail(error) : done(result)));
await post('Profiler.enable'); await post('Profiler.startPreciseCoverage', { callCount: true, detailed: true });
runInContext(production, context, { filename });

function element(tag = 'div', attributes = {}) {
  const classes = new Set();
  return { tagName: tag.toUpperCase(), attributes, style: {}, disabled: false, hidden: false,
    textContent: '', innerHTML: '', value: attributes.value || '', scrollTop: 0, children: [],
    classList: { add: value => classes.add(value), remove: value => classes.delete(value), contains: value => classes.has(value),
      toggle(value, active) { if (active) classes.add(value); else classes.delete(value); } },
    getAttribute(name) { return this.attributes[name] ?? null; },
    setAttribute(name, value) { this.attributes[name] = String(value); if (name === 'disabled') this.disabled = true; },
    removeAttribute(name) { delete this.attributes[name]; if (name === 'disabled') this.disabled = false; },
    append(...children) { this.children.push(...children); }, replaceChildren(...children) { this.children = children; },
    querySelectorAll(selector) { return select(this.children, selector); },
    querySelector(selector) { return this.querySelectorAll(selector)[0] || null; } };
}
function matches(node, selector) {
  const token = selector.trim().split(/\s+/).at(-1);
  const id = token.match(/#([\w-]+)/)?.[1];
  if (id && node.attributes.id !== id) return false;
  const tag = token.match(/^[a-z]+/i)?.[0];
  if (tag && node.tagName.toLowerCase() !== tag.toLowerCase()) return false;
  for (const [, name, value] of token.matchAll(/\[([\w-]+)(?:=["']([^"']*)["'])?\]/g)) {
    if (!(name in node.attributes) || (value !== undefined && node.attributes[name] !== value)) return false;
  }
  return true;
}
function select(nodes, selector) {
  const all = nodes.flatMap(node => [node, ...node.children.flatMap(child => [child, ...child.children])]);
  return [...new Set(all)].filter(node => selector.split(',').some(part => matches(node, part)));
}
function prepare(type = 'GOMOKU', { count = 2 } = {}) {
  const nodes = new Map();
  const get = id => { if (!nodes.has(id)) nodes.set(id, element('div', { id })); return nodes.get(id); };
  const markup = html.slice(html.indexOf('<div id="replay-bar"'), html.indexOf('<div id="restart-bar"'));
  const controls = [...markup.matchAll(/<(button|input|select)\b([^>]*)>/g)].map(([, tag, raw]) => {
    const attributes = Object.fromEntries([...raw.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, key, value]) => [key, value]));
    const node = element(tag, attributes); if (attributes.id) nodes.set(attributes.id, node); return node;
  });
  get('replay-bar').children = controls; get('replay-bar').style.display = 'none'; get('replay-speed').value = '1000';
  const timers = new Map(), cancelled = [], alerts = [], session = new Map(); let nextTimer = 0;
  fixture = { nodes, get, controls, timers, cancelled, alerts, frame: null, sounds: 0, renders: 0 };
  const ctx = new Proxy({}, { get(target, key) {
    if (key in target) return target[key];
    if (key === 'createLinearGradient' || key === 'createRadialGradient') return () => ({ addColorStop() {} });
    if (key === 'measureText') return text => ({ width: String(text).length * 8 });
    if (key === 'fillText') return text => fixture.frame?.text.push(String(text));
    return () => {};
  } });
  const canvas = get('board-canvas'); canvas.parentElement = element(); canvas.getContext = () => ctx; canvas.tabIndex = -1;
  const boardKeyboardStatus = get('board-keyboard-status');
  Object.assign(context, { canvas, ctx, boardKeyboardStatus,
    sessionStorage: { getItem: key => session.get(key) ?? null, setItem: (key, value) => session.set(key, String(value)) },
    document: { body: element('body'), getElementById: get, createElement: tag => element(tag), querySelectorAll: selector => select([...nodes.values()], selector) },
    requestAnimationFrame(callback) { callback(); return ++nextTimer; },
    setInterval(callback, delay) { const id = ++nextTimer; timers.set(id, { callback, delay }); return id; },
    clearInterval(id) { cancelled.push(id); timers.delete(id); }, setTimeout() { return ++nextTimer; }, clearTimeout() {},
    alert: text => alerts.push(text), resetHighCardChoice() {}, resetBlackjackAction() {}, updateCheckersDrawProgress() {},
    resetConnectionPresence() {}, showSurrenderBtn() {}, renderConnectionPresence() {}, applyRoomVisibility() {}, setStatusMsg() {},
    hideSettlementEntry() { get('gameover-overlay').classList.remove('show'); get('restart-bar').style.display = 'none'; },
    gameOverGuide: () => ({ text: 'Fixture result', tip: 'Fixture next action' }), gameOverReasonText: () => '',
    escHtml: value => String(value), playWinSound() {}, playLoseSound() {}, playStoneSound() { fixture.sounds++; },
    loadDailyProgress: async () => {}, refreshProgressForRewards: async () => {}, renderGameoverRewards() {},
    showPostgameSocial() {}, loadRecentPlayers() {}, questDigest: value => value, renderRpgPanel() { fixture.renders++; }
  });
  for (const name of ['updateConnectionState', 'updateRematchState', 'renderSpectatorLine', 'restoreChatHistory',
    'hideInviteLanding', 'hideReconnectUi', 'showGame', 'setStatus', 'updatePlayerPanel', 'updateTimerDisplay',
    'addChat', 'startMatchWait', 'syncWaitingRoom', 'stopMatchWait', 'clearSessionBackup', 'updateTurnStatus']) context[name] = () => {};
  for (const module of Object.values(modules)) if (module.render) context[module.render] = () => fixture.renders++;
  setState({ currentGameType: type, gameState: 'PLAYING', currentTurn: 1, myId: 'one', myStone: 1,
    players: { one: { id: 'one', stone: 1, name: 'One' }, two: { id: 'two', stone: 2, name: 'Two' } },
    board: null, lastMove: null, winLine: null, selectedFrom: null, rpgView: null, replayMode: false, replayMoves: [], replayEffects: [],
    replayInitialBoard: null, replayIndex: 0, replayPlaying: false, replayTimer: null, replaySpeed: 1000, savedBoard: null,
    replayAvailable: false, replayTerminalInactiveSides: null, savedReplayState: null,
    targetPlayers: count, timerData: null, actionVersion: null, bombCatChoice: null, cardAttackFrom: null,
    nimSelectedPile: null, cardPendingTarget: null, progressSnapshot: null, lastQuestStatus: null,
    currentRoomPrivate: false, currentRoomAiSeats: 0, lastGameOverEvent: null,
    roomId: 'ROOM-fixture', moveCount: 0, moveSeq: 0, inviteJoinPending: false, reconnectAttempts: 0 });
  context.initGameModule(type);
  setState({ targetPlayers: count, timerData: { stepTime: 17, blackTotal: 119, whiteTotal: 83 }, actionVersion: 'current-round' });
  draws.length = 0; return fixture;
}
function finish(history, extra = {}, envelope = {}) {
  if (arguments.length === 0) history = [];
  const data = { scores: [], ...extra }; if (history !== undefined) data.moveHistory = history;
  context.handleGameOver({ winner: 'one', message: 'Fixture complete game', ...envelope, data: JSON.stringify(data) });
}
const lastFrame = () => draws.at(-1);
const playControls = state => state.controls.filter(node => node.attributes.onclick !== 'exitReplay()');
const stepText = state => state.get('replay-step-text').textContent;
const ticks = (state, count = 1) => { for (let i = 0; i < count; i++) for (const timer of [...state.timers.values()]) timer.callback(); };
const cases = [];
function check(label, test) {
  try { test(); cases.push({ label, passed: true }); }
  catch (error) { cases.push({ label, passed: false, error: error.message }); }
}
check('Card replay explains end-turn actions and automatic attack counts', () => {
  assert.equal(run('replayActionText("CARD", [1, 101, 0])'), '结束回合');
  assert.equal(run('replayActionText("CARD", [1, 101, 2])'), '结束回合，随从自动攻击 2 次');
});

for (const type of canvasTypes) check(type + ': complete zero-action GAME_OVER opens 0/0 and restores terminal display', () => {
  const state = prepare(type), terminal = plain(run('board')); finish([]); context.enterReplay();
  assert.equal(state.get('replay-bar').style.display, 'block'); assert.equal(stepText(state), '0/0');
  assert.equal(lastFrame().options.replaying, true); assert.deepEqual(lastFrame().board, terminal);
  assert.ok(playControls(state).every(node => node.disabled));
  assert.equal(state.controls.find(node => node.attributes.onclick === 'exitReplay()').disabled, false);
  context.toggleReplayPlay(); context.replayStep(1); context.replaySeek(99);
  assert.equal(state.timers.size, 0); assert.equal(stepText(state), '0/0'); context.exitReplay();
  assert.deepEqual(lastFrame().board, terminal); assert.equal(lastFrame().options.finished, true);
  assert.equal(lastFrame().options.replaying, false); assert.equal(state.get('replay-bar').style.display, 'none');
});
for (const type of htmlTypes) check(type + ': HTML settlement never offers a canvas room replay', () => {
  const state = prepare(type);
  for (const history of [[[0, 0, 1]], []]) {
    finish(history); assert.equal(state.get('btn-enter-replay').style.display, 'none'); context.enterReplay();
    assert.equal(run('replayMode'), false); assert.equal(state.timers.size, 0);
    assert.equal(state.get('replay-bar').style.display, 'none'); assert.equal(draws.length, 0);
  }
});
check('Dark Chess preserves its stored initial layout on entry and every seek', () => {
  const state = prepare('DARK_CHESS'), initial = plain(modules.DARK_CHESS.initialBoard());
  initial[0][0] = -1; initial[0][1] = 7; const before = plain(initial);
  finish([[0, 2, 1]], { initialBoard: initial, moveEffects: [[[0, 2, -2]]] }); context.enterReplay();
  assert.deepEqual(lastFrame().board, initial); context.replaySeek(1);
  const advanced = plain(initial); advanced[0][2] = -2; assert.deepEqual(lastFrame().board, advanced);
  assert.equal(stepText(state), '1/1'); context.replaySeek(0); assert.deepEqual(lastFrame().board, initial); assert.deepEqual(initial, before);
});
for (const type of ['DOTS_BOXES', 'FLIGHT_CHESS']) check(type + ': four seats and historical rendering hide future exits until the terminal frame', () => {
  const state = prepare(type, { count: 4 });
  const view = { kind: type, playerCount: 4, over: true, turn: 1,
    players: [1, 2, 3, 4].map(side => ({ side, active: side === 1, eliminated: side !== 1, positions: [side === 1 ? 1 : 0, 0, 0, 0] })) };
  const moves = type === 'DOTS_BOXES' ? [[0, 1, 1], [1, 0, 2]] : [[1, -1, -1, -1, 2, 0, 0], [1, 0, 0, 1, 6, 0, 0]];
  finish(moves, { view, moveEffects: type === 'DOTS_BOXES' ? [[], []] : [[], [[1, 1, 0], [0, 0, 10]]] }); context.enterReplay();
  for (const index of [0, 1]) {
    context.replaySeek(index); const frame = lastFrame(); assert.equal(frame.options.playerCount, 4);
    assert.equal(frame.options.view, null); assert.ok(!frame.options.terminalInactiveSides?.length);
    assert.ok(!frame.text.some(text => text.includes('退出')));
  }
  context.replaySeek(2); assert.deepEqual(lastFrame().options.terminalInactiveSides, [2, 3, 4]);
  assert.equal(lastFrame().text.filter(text => text.includes('退出')).length, 3);
  context.exitReplay(); assert.equal(run('targetPlayers'), 4); assert.deepEqual(plain(run('rpgView')), view); assert.equal(state.timers.size, 0);
});
check('Exit restores board, last move, winning line and selection while preserving live timing and action version', () => {
  prepare(); const terminal = plain(run('board')); terminal[2][3] = 1;
  const snapshot = { board: terminal, lastMove: [2, 3], winLine: [[2, 3], [2, 4]], selectedFrom: { row: 2, col: 3 } };
  setState(snapshot); finish([[0, 0, 1], [0, 1, 2]]); context.enterReplay(); context.replaySeek(1);
  assert.equal(lastFrame().options.selected, null); context.exitReplay();
  for (const [key, value] of Object.entries(snapshot)) assert.deepEqual(plain(run(key)), value, key);
  assert.deepEqual(plain(run('timerData')), { stepTime: 17, blackTotal: 119, whiteTotal: 83 }); assert.equal(run('actionVersion'), 'current-round');
});
for (const history of [undefined, null, {}, 'invalid', 7]) check('A subsequent unavailable history clears the preceding room replay: ' + String(history), () => {
  const state = prepare(); finish([[0, 0, 1]]); context.enterReplay(); context.toggleReplayPlay(); finish(history);
  const terminal = plain(run('board')); context.enterReplay(); assert.equal(run('replayMode'), false);
  assert.equal(state.get('replay-bar').style.display, 'none'); assert.equal(state.timers.size, 0); assert.deepEqual(plain(run('board')), terminal);
});
check('A subsequent complete empty GAME_OVER replaces the preceding history with 0/0', () => {
  const state = prepare(); finish([[0, 0, 1]]); finish([]); context.enterReplay();
  assert.equal(stepText(state), '0/0'); assert.ok(playControls(state).every(node => node.disabled));
});
check('New game initialization clears history, hides replay and cancels playback', () => {
  const state = prepare(); finish([[0, 0, 1], [0, 1, 2]]); context.enterReplay(); context.toggleReplayPlay();
  assert.equal(state.timers.size, 1); context.initGameModule('REVERSI'); const initial = plain(run('board'));
  assert.equal(state.timers.size, 0); assert.equal(run('replayMode'), false); assert.equal(state.get('replay-bar').style.display, 'none');
  context.enterReplay(); assert.equal(run('replayMode'), false); assert.deepEqual(plain(run('board')), initial);
});
for (const stateName of ['LOBBY', 'WAITING', 'PLAYING', 'SPECTATING']) check(stateName + ': replay cannot mutate a room that has not ended', () => {
  const state = prepare(); finish([[0, 0, 1]]); setState({ gameState: stateName }); const before = plain(run('board'));
  context.enterReplay(); assert.equal(run('replayMode'), false); assert.equal(state.get('replay-bar').style.display, 'none');
  context.replaySeek(1); context.replayStep(1); context.toggleReplayPlay();
  assert.equal(run('replayMode'), false); assert.equal(state.timers.size, 0); assert.deepEqual(plain(run('board')), before);
  context.exitReplay(); assert.deepEqual(plain(run('board')), before);
});
check('Repeated enter and exit preserve the original terminal display', () => {
  const state = prepare(), terminal = plain(run('board')); terminal[2][3] = 1; setState({ board: terminal });
  finish([[0, 0, 1], [0, 1, 2]]); context.enterReplay(); context.replaySeek(1); context.enterReplay();
  assert.equal(stepText(state), '1/2'); context.exitReplay(); context.exitReplay(); assert.deepEqual(plain(run('board')), terminal); assert.equal(state.timers.size, 0);
});
check('Seek clamps endpoints and invalid values never corrupt replay state', () => {
  const state = prepare(); finish([[0, 0, 1], [0, 1, 2]]); context.enterReplay();
  context.replaySeek(-99); assert.equal(stepText(state), '0/2'); context.replaySeek(999); assert.equal(stepText(state), '2/2');
  context.replaySeek('1'); assert.equal(stepText(state), '1/2');
  for (const value of ['bad', undefined, null, NaN, Infinity, -Infinity, '1junk', 1.5]) {
    context.replaySeek(value); assert.match(stepText(state), /^[012]\/2$/); assert.ok(Number.isInteger(run('replayIndex')));
  }
});
check('Manual replay arrows move both directions and stop at the two endpoints', () => {
  const state = prepare(); finish([[0, 0, 1], [0, 1, 2]]); context.enterReplay();
  context.replayStep(-1); assert.equal(stepText(state), '0/2'); context.replayStep(1);
  assert.equal(stepText(state), '1/2'); assert.equal(lastFrame().board[0][0], 1);
  context.replayStep(-1); assert.equal(stepText(state), '0/2'); context.replayStep(99);
  assert.equal(stepText(state), '2/2'); context.replayStep(99); assert.equal(stepText(state), '2/2');
  context.replayStep(-99); assert.equal(stepText(state), '0/2'); assert.equal(state.timers.size, 0);
});
check('Playback advances, pauses, changes speed and cancels every previous interval', () => {
  const state = prepare(); finish([[0, 0, 1], [0, 1, 2]]); context.enterReplay(); assert.ok(playControls(state).every(node => !node.disabled));
  context.toggleReplayPlay(); assert.equal(state.timers.size, 1); ticks(state); assert.equal(stepText(state), '1/2');
  const first = [...state.timers.keys()][0]; state.get('replay-speed').value = '500'; context.changeReplaySpeed();
  assert.equal(state.timers.size, 1); assert.ok(!state.timers.has(first)); assert.ok(state.cancelled.includes(first));
  assert.equal([...state.timers.values()][0].delay, 500); ticks(state, 3); assert.equal(stepText(state), '2/2'); assert.equal(state.timers.size, 0);
  context.toggleReplayPlay(); assert.equal(stepText(state), '0/2'); context.toggleReplayPlay(); assert.equal(state.timers.size, 0);
  state.get('replay-speed').value = '250'; context.changeReplaySpeed(); assert.equal(state.timers.size, 0);
  context.toggleReplayPlay(); assert.equal([...state.timers.values()][0].delay, 250); context.exitReplay();
  assert.equal(state.timers.size, 0); assert.equal(state.get('replay-play-btn').textContent, '▶');
});

for (const [type, moves, effects, expected] of [
  ['GOMOKU', [[0, 0, 1], [0, 1, 2]], [[], []], [[0, 0, 1], [0, 1, 2]]],
  ['REVERSI', [[2, 3, 1]], [[[3, 3, 1]]], [[2, 3, 1], [3, 3, 1]]],
  ['GO9', [[0, 0, 1], [-2, -2, 2], [0, 1, 1]], [[], [], []], [[0, 0, 1], [0, 1, 1]]],
  ['XIANGQI', [[5, 0, 1]], [[[6, 0, 0], [5, 0, 7]]], [[6, 0, 0], [5, 0, 7]]],
  ['CHECKERS', [[4, 1, 1]], [[[5, 0, 0], [4, 1, 1]]], [[5, 0, 0], [4, 1, 1]]],
  ['JUNGLE', [[5, 0, 1]], [[[6, 0, 0], [5, 0, 1]]], [[6, 0, 0], [5, 0, 1]]],
  ['FLIGHT_CHESS', [[1, -1, -1, -1, 2, 0, 0], [1, 0, 0, 1, 6, 0, 0], [2, -1, -1, -1, 3, 0, 0]],
    [[], [[1, 1, 0], [0, 0, 10]], []], [[1, 1, 0], [0, 0, 10]]],
  ['DOTS_BOXES', [[0, 1, 1]], [[[1, 1, 1]]], [[0, 1, 1], [1, 1, 1]]],
  ['ULTIMATE_TTT', [[4, 4, 1]], [null], [[4, 4, 1]]],
  ['CONNECT4', [[5, 0, 1]], [], [[5, 0, 1]]]
]) check(type + ': replay applies protocol-shaped moves and effects', () => {
  const state = prepare(type); finish(moves, { moveEffects: effects }); context.enterReplay(); context.replaySeek(moves.length);
  for (const [row, col, value] of expected) assert.equal(lastFrame().board[row][col], value);
  assert.equal(stepText(state), moves.length + '/' + moves.length); context.replaySeek(0);
  assert.deepEqual(lastFrame().board, plain(modules[type].initialBoard()));
});
check('A regular Go PASS removes the preceding move highlight while retaining the historical board', () => {
  prepare('GO9'); finish([[0, 0, 1], [-2, -2, 2]]); context.enterReplay(); context.replaySeek(1);
  assert.deepEqual(lastFrame().options.lastMove, [0, 0]); context.replaySeek(2);
  assert.equal(lastFrame().board[0][0], 1); assert.equal(lastFrame().options.lastMove, null);
});
check('Go replay uses the catalog capture effects to remove the surrounded stone', () => {
  prepare('GO9');
  // A protocol-shaped legal capture: white (1,1) loses its last liberty at (2,1).
  const moves = [[0, 1, 1], [1, 1, 2], [1, 0, 1], [8, 8, 2], [1, 2, 1], [8, 7, 2], [2, 1, 1]];
  finish(moves, { moveEffects: [[], [], [], [], [], [], [[1, 1, 0]]] }); context.enterReplay();
  context.replaySeek(6); assert.equal(lastFrame().board[1][1], 2); context.replaySeek(7);
  assert.equal(lastFrame().board[1][1], 0); assert.equal(lastFrame().board[2][1], 1);
});
check('Flight Chess history retains its side/piece/progress encoding, including home position 57', () => {
  const state = prepare('FLIGHT_CHESS'); finish([[1, 0, 56, 57, 1, 1, 0]], { moveEffects: [[[0, 0, 0], [7, 7, 10]]] });
  context.enterReplay(); context.replaySeek(1); assert.equal(stepText(state), '1/1'); assert.equal(lastFrame().board[7][7], 10);
});
check('Room Flight Chess replay rebuilds individual stacks on seek and restores the live terminal view on exit', () => {
  prepare('FLIGHT_CHESS');
  const moves = [[1, 0, 0, 1, 6, 0, 0], [1, 1, 0, 1, 6, 0, 0], [2, -1, -1, -1, 2, 0, 0]];
  const live = { playerCount: 2, over: true, players: [{ side: 1, positions: [57, 57, 57, 57] },
    { side: 2, positions: [0, 0, 0, 0], eliminated: true }] };
  finish(moves, { view: live, terminalInactiveSides: [2] }); context.enterReplay();
  assert.deepEqual(lastFrame().options.replayPlayers.map(p => p.positions), [[0, 0, 0, 0], [0, 0, 0, 0]]);
  context.replaySeek(2);
  assert.deepEqual(lastFrame().options.replayPlayers.map(p => p.positions), [[1, 1, 0, 0], [0, 0, 0, 0]]);
  assert.equal(lastFrame().options.view, null); assert.equal(lastFrame().options.terminalInactiveSides, null);
  context.replaySeek(3); assert.deepEqual(lastFrame().options.terminalInactiveSides, [2]);
  assert.deepEqual(lastFrame().options.replayPlayers[0].positions, [1, 1, 0, 0]);
  context.replaySeek(1); assert.deepEqual(lastFrame().options.replayPlayers[0].positions, [1, 0, 0, 0]);
  context.exitReplay(); assert.equal(lastFrame().options.replayPlayers, null);
  assert.deepEqual(lastFrame().options.view.players, live.players);
});
for (const action of ['pause', 'speed', 'exit', 'initialize']) check('A cancelled playback callback cannot mutate the display after ' + action, () => {
  const state = prepare(); finish([[0, 0, 1], [0, 1, 2]]); context.enterReplay(); context.toggleReplayPlay();
  const old = [...state.timers.values()][0].callback;
  if (action === 'pause') context.toggleReplayPlay();
  if (action === 'speed') { state.get('replay-speed').value = '500'; context.changeReplaySpeed(); }
  if (action === 'exit') context.exitReplay();
  if (action === 'initialize') context.initGameModule('REVERSI');
  const before = { board: plain(run('board')), index: run('replayIndex'), draws: draws.length, sounds: state.sounds };
  old(); assert.deepEqual(plain(run('board')), before.board); assert.equal(run('replayIndex'), before.index);
  assert.equal(draws.length, before.draws); assert.equal(state.sounds, before.sounds);
});
check('GAME_SYNC without a gameType ends playback and shows the authoritative live board', () => {
  const state = prepare(); finish([[0, 0, 1], [0, 1, 2]]); context.enterReplay(); context.toggleReplayPlay();
  const old = [...state.timers.values()][0].callback, authoritative = plain(modules.GOMOKU.initialBoard()); authoritative[4][5] = 2;
  context.handleGameSync({ roomId: 'ROOM-new', playerId: 'one', stone: 1, data: JSON.stringify({ state: 'PLAYING',
    board: authoritative, moveCount: 7, moveSeq: 9, timers: { stepTime: 11 }, roomData: {
      targetPlayers: 2, actionVersion: 'synced-round', currentTurn: 2,
      players: [{ id: 'one', stone: 1, name: 'One' }, { id: 'two', stone: 2, name: 'Two' }] } }) });
  assert.equal(run('replayMode'), false); assert.equal(state.timers.size, 0); assert.equal(state.get('replay-bar').style.display, 'none');
  assert.deepEqual(lastFrame().board, authoritative); assert.equal(lastFrame().options.replaying, false);
  assert.equal(run('actionVersion'), 'synced-round'); const drawCount = draws.length; old();
  assert.deepEqual(plain(run('board')), authoritative); assert.equal(draws.length, drawCount);
});
check('Reversi auto-PASS effects use the real catalog without adding a frame or writing a negative row', () => {
  const state = prepare('REVERSI');
  // A legal near-end shape: white has no move after black captures (0,1),
  // so [-1,2,0] accompanies that action and black can capture (1,1) next.
  const initial = Array.from({ length: 8 }, () => Array(8).fill(1));
  initial[0][1] = initial[1][1] = initial[2][0] = 2; initial[0][2] = initial[1][2] = 0;
  const afterFirst = initial.map(row => [...row]); afterFirst[0][1] = afterFirst[0][2] = 1;
  assert.equal(modules.REVERSI.isLegal(initial, 0, 2, 1), true);
  assert.deepEqual(plain(modules.REVERSI.flipsFor(initial, 0, 2, 1)), [[0, 1]]);
  assert.deepEqual(plain(modules.REVERSI.legalMoves(afterFirst, 2)), []);
  assert.equal(modules.REVERSI.isLegal(afterFirst, 1, 2, 1), true);
  const terminal = initial.map(row => [...row]); terminal[0][1] = terminal[0][2] = terminal[1][1] = terminal[1][2] = 1;
  setState({ board: terminal });
  finish([[0, 2, 1], [1, 2, 1]], { initialBoard: initial,
    moveEffects: [[[0, 1, 1], [-1, 2, 0]], [[1, 1, 1]]] }); context.enterReplay();
  assert.equal(stepText(state), '0/2'); assert.equal(Number(state.get('replay-slider').max), 2);
  context.replayStep(1);
  assert.equal(stepText(state), '1/2'); assert.deepEqual(lastFrame().board, afterFirst);
  assert.equal(run('Object.hasOwn(board, "-1")'), false);
  context.replayStep(1); assert.equal(stepText(state), '2/2'); assert.deepEqual(lastFrame().board, terminal);
  context.replayStep(1); assert.equal(stepText(state), '2/2'); assert.equal(run('Object.hasOwn(board, "-1")'), false);
  context.replaySeek(1); assert.deepEqual(lastFrame().board, afterFirst); context.exitReplay();
  assert.deepEqual(lastFrame().board, terminal);
});
for (const explicitType of [false, true]) check('Complete GAME_START cancels active playback and starts a fresh game: gameType ' + (explicitType ? 'provided' : 'omitted'), () => {
  const state = prepare(); finish([[0, 0, 1], [0, 1, 2]]); context.enterReplay(); context.toggleReplayPlay(); ticks(state);
  const old = [...state.timers.values()][0].callback, type = explicitType ? 'REVERSI' : 'GOMOKU';
  setState({ moveCount: 9 }); state.get('move-count').textContent = '手数: 9';
  context.handleGameStart({ playerId: 'one', stone: 1, roomId: 'ROOM-next', sessionId: 'next-session',
    ...(explicitType ? { gameType: type } : {}), message: 'New opponent', data: JSON.stringify({ targetPlayers: 2,
      currentTurn: 2, actionVersion: 'next-round', players: [{ id: 'one', stone: 1, name: 'One' }, { id: 'two', stone: 2, name: 'Two' }] }) });
  assert.equal(run('gameState'), 'PLAYING'); assert.equal(run('currentGameType'), type);
  assert.equal(run('moveCount'), 0); assert.match(String(state.get('move-count').textContent), /[:：]\s*0\s*$/, 'GAME_START resets the displayed move count');
  assert.equal(run('replayMode'), false); assert.equal(state.timers.size, 0); assert.equal(state.get('replay-bar').style.display, 'none');
  assert.deepEqual(lastFrame().board, plain(modules[type].initialBoard())); assert.equal(lastFrame().options.replaying, false);
  assert.equal(lastFrame().options.lastMove, null); assert.equal(lastFrame().options.winLine, null); assert.equal(lastFrame().options.selected, null);
  assert.equal(run('actionVersion'), 'next-round'); assert.equal(run('timerData.stepTime'), modules[type].stepTime);
  assert.equal(context.sessionStorage.getItem('gomoku_session'), 'next-session');
  const before = { board: plain(run('board')), draws: draws.length, sounds: state.sounds }; old();
  assert.deepEqual(plain(run('board')), before.board); assert.equal(draws.length, before.draws); assert.equal(state.sounds, before.sounds);
  context.enterReplay(); assert.equal(run('replayMode'), false); context.exitReplay(); assert.deepEqual(plain(run('board')), before.board);
});
for (const empty of [false, true]) for (const explicitType of [false, true]) {
  check('FINISHED GAME_SYNC restores embedded GAME_OVER for room replay: ' + (empty ? 'zero' : 'one') + ' action, gameType ' + (explicitType ? 'provided' : 'omitted'), () => {
    const state = prepare('DARK_CHESS'); finish([[1, 0, 1]], { moveEffects: [[[1, 0, -1]]] }); context.enterReplay(); context.toggleReplayPlay();
    const old = [...state.timers.values()][0].callback;
    const initial = plain(modules.DARK_CHESS.initialBoard()); initial[0][0] = -1; initial[0][1] = 7;
    const history = empty ? [] : [[0, 2, 1]], effects = empty ? [] : [[[0, 2, -2]]], terminal = initial.map(row => [...row]);
    if (!empty) terminal[0][2] = -2;
    const embedded = { winner: 'one', message: 'Restored terminal result', data: JSON.stringify({ scores: [],
      moveHistory: history, moveEffects: effects, initialBoard: initial }) };
    context.handleGameSync({ roomId: 'ROOM-restored', playerId: 'one', stone: 1, sessionId: 'restored-session',
      ...(explicitType ? { gameType: 'DARK_CHESS' } : {}), data: JSON.stringify({ state: 'FINISHED', board: terminal,
        moveCount: history.length, moveSeq: history.length, timers: { stepTime: 13 }, gameOver: embedded,
        roomData: { targetPlayers: 2, currentTurn: 2, actionVersion: 'restored-round',
          players: [{ id: 'one', stone: 1, name: 'One' }, { id: 'two', stone: 2, name: 'Two' }] } }) });
    assert.equal(run('gameState'), 'OVER'); assert.equal(run('replayMode'), false); assert.equal(state.timers.size, 0);
    assert.equal(state.get('replay-bar').style.display, 'none'); assert.equal(state.get('gameover-overlay').classList.contains('show'), true);
    assert.deepEqual(lastFrame().board, terminal); const drawCount = draws.length; old();
    assert.deepEqual(plain(run('board')), terminal); assert.equal(draws.length, drawCount);
    context.enterReplay(); assert.equal(stepText(state), '0/' + history.length); assert.deepEqual(lastFrame().board, initial);
    assert.ok(playControls(state).every(node => node.disabled === empty)); context.replaySeek(history.length);
    assert.deepEqual(lastFrame().board, terminal); context.exitReplay(); assert.deepEqual(lastFrame().board, terminal);
    assert.equal(run('actionVersion'), 'restored-round'); assert.equal(run('timerData.stepTime'), 13);
    assert.equal(context.sessionStorage.getItem('gomoku_session'), 'restored-session');
  });
}
for (const history of [[null], [[0]], ['move'], [[0, 999, 1]], [[-9, 0, 1]], [[0, 0, '1']]]) {
  check('Malformed or out-of-board regular history cannot expose an unsafe replay: ' + JSON.stringify(history), () => {
    const state = prepare(); finish(history); const before = plain(run('board')); context.enterReplay();
    assert.equal(run('replayMode'), false); assert.equal(state.get('replay-bar').style.display, 'none'); assert.deepEqual(plain(run('board')), before);
  });
}
for (const effects of [null, {}, [null], [[null]], [[['x', 0, 1]]], [[[0, 999, 1]]], [[[-9, 0, 1]]]]) {
  check('Malformed effects never corrupt board dimensions or throw: ' + JSON.stringify(effects), () => {
    prepare('REVERSI'); finish([[2, 3, 1]], { moveEffects: effects }); context.enterReplay();
    if (run('replayMode')) context.replaySeek(1);
    const board = plain(run('board')); assert.equal(board.length, 8); assert.ok(board.every(row => row.length === 8));
    assert.ok(board.flat().every(value => Number.isInteger(value) && value >= 0 && value <= 2));
  });
}
for (const type of ['DOTS_BOXES', 'FLIGHT_CHESS']) check(type + ': zero-action terminal frame includes public inactive seats', () => {
  prepare(type, { count: 4 }); finish([], { view: { kind: type, playerCount: 4, over: true, turn: 1,
    players: [1, 2, 3, 4].map(side => ({ side, active: side === 1, eliminated: side !== 1, positions: [0, 0, 0, 0] })) } });
  context.enterReplay(); assert.deepEqual(lastFrame().options.terminalInactiveSides, [2, 3, 4]);
  assert.equal(lastFrame().text.filter(text => text.includes('退出')).length, 3);
});
check('Legacy replay without a public terminal view does not infer inactive seats', () => {
  prepare('FLIGHT_CHESS', { count: 4 });
  finish([], { view: { playerCount: 4, over: true, turn: 1, players: [{ side: 2, eliminated: true, positions: [] }] } });
  context.enterReplay(); context.exitReplay(); setState({ rpgView: null });
  finish([[1, -1, -1, -1, 2, 0, 0]]); context.enterReplay(); context.replaySeek(1);
  assert.ok(!lastFrame().options.terminalInactiveSides?.length); assert.ok(!lastFrame().text.some(text => text.includes('退出')));
});
for (const [identity, winner, extra] of [
  ['one', 'two', {}], ['one', 'draw', {}], ['SPECTATOR', 'two', { winningSides: [2] }],
  ['SPECTATOR', 'draw', {}], ['SPECTATOR', '', { decisiveNoWinner: true }],
  ['one', 'one', { drawingSides: [1] }]
]) check('Full settlement remains functional around replay: ' + identity + '/' + winner + '/' + JSON.stringify(extra), () => {
  const state = prepare(); setState({ myId: identity });
  finish([], { ...extra, winLine: [[0, 0]], scores: [{ name: '<One>', wins: 3, eloChange: 4 }, { name: 'Two', wins: 2, eloChange: -4 }] }, { winner });
  assert.equal(run('gameState'), 'OVER'); assert.equal(state.get('gameover-overlay').classList.contains('show'), true);
  assert.match(state.get('gameover-scores').innerHTML, /3/); context.enterReplay(); context.exitReplay();
  assert.deepEqual(plain(run('winLine')), [[0, 0]]);
});

const captured = await post('Profiler.takePreciseCoverage'); await post('Profiler.stopPreciseCoverage'); session.disconnect();
const script = captured.result.find(item => item.url === filename);
const coverage = ['initGameModule', 'drawBoard', 'handleGameStart', 'handleGameSync', 'handleGameOver', 'enterReplay', 'exitReplay', 'replayStep', 'replaySeek', 'replayDraw', 'toggleReplayPlay', 'changeReplaySpeed'].map(name => {
  const fn = script.functions.find(item => item.functionName === name); assert.ok(fn, name);
  const outer = fn.ranges[0]; let covered = 0; const ranges = script.functions.flatMap(item => item.ranges);
  for (let offset = outer.startOffset; offset < outer.endOffset; offset++) {
    const range = ranges.filter(item => item.startOffset <= offset && item.endOffset > offset).sort((a, b) => (a.endOffset - a.startOffset) - (b.endOffset - b.startOffset))[0];
    if (range?.count > 0) covered++;
  }
  return { name, coveredSourceUnits: covered, totalSourceUnits: outer.endOffset - outer.startOffset, sourceUnitPercent: covered / (outer.endOffset - outer.startOffset) * 100 };
});
const focused = coverage.filter(item => !['handleGameStart', 'handleGameSync', 'handleGameOver'].includes(item.name));
const sum = focused.reduce((total, item) => ({ covered: total.covered + item.coveredSourceUnits, all: total.all + item.totalSourceUnits }), { covered: 0, all: 0 });
check('Replay and dispatch exceed 80% scoped V8 source-span coverage', () => assert.ok(sum.covered / sum.all >= 0.8, JSON.stringify(focused)));
const hash = text => createHash('sha256').update(text).digest('hex').toUpperCase();
const report = { appSha256: hash(source), catalogSha256: hash(catalog), htmlSha256: hash(html), scriptSha256: hash(readFileSync(new URL(import.meta.url), 'utf8')),
  scope: 'Complete actual room replay, initialization, board dispatch, GAME_START, GAME_SYNC and GAME_OVER functions; actual catalog renderers. DOM/canvas/timers and protocol-shaped payloads are simulated. The replay aggregate covers the nine named initialization/dispatch/replay functions; full message handlers are reported separately. Scoped V8 source-span coverage is not line/project coverage or real server/browser gameplay evidence.',
  canvasTypes, htmlTypes, coverage, replaySourceUnitPercent: sum.covered / sum.all * 100,
  passed: cases.filter(item => item.passed).length, failed: cases.filter(item => !item.passed).length, cases };
const out = resolve(process.env.OUT_DIR || 'target/room-replay'); mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'result.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2)); if (report.failed) process.exitCode = 1;

function readPreference(key, fallback = null) {
  try { return localStorage.getItem(key) ?? fallback; } catch (_) { return fallback; }
}
function savePreference(key, value) { try { localStorage.setItem(key, value); } catch (_) {} }
let soundEnabled = readPreference('gomoku_sound', 'on') === 'on';
let guestToken = readPreference('gomoku_guest');
let authMode = 'guest';
let accountInfo = null;

let targetPlayers = 2;
function toggleSound() {
  soundEnabled = !soundEnabled; savePreference('gomoku_sound', soundEnabled ? 'on' : 'off');
  const button = document.getElementById('sound-toggle');
  button.textContent = '音效 ' + (soundEnabled ? '开' : '关');
  button.setAttribute('aria-pressed', String(soundEnabled));
}
function selectedPlayerCount(type = selectedGameType) {
  const module = GameModules[type];
  const select = document.getElementById('room-player-count');
  return module.maxPlayers > 2 ? Number(select.value || module.defaultPlayers) : 2;
}
function updatePlayerCountSelector() {
  const module = GameModules[selectedGameType];
  const select = document.getElementById('room-player-count');
  select.replaceChildren();
  for (let count = module.minPlayers || 2; count <= (module.maxPlayers || 2); count++) {
    const option = document.createElement('option'); option.value = count; option.textContent = count + ' 人';
    select.appendChild(option);
  }
  select.value = module.defaultPlayers || 2; select.disabled = (module.maxPlayers || 2) === 2;
}

// ============================================================
// 音效引擎
// ============================================================
const AudioCtx = window.AudioContext || window.webkitAudioContext;
let audioCtx = null;
function playSound(freq, duration, type) {
 if (!soundEnabled) return;
 try {
  if (!audioCtx) audioCtx = new AudioCtx();
  if (audioCtx.state === 'suspended') audioCtx.resume();
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type || 'sine';
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + duration);
 } catch(e) {}
}
function playStoneSound() { playSound(800, 0.08, 'sine'); playSound(1200, 0.05, 'sine'); }
function playWinSound() { playSound(523, 0.15, 'triangle'); setTimeout(()=>playSound(659, 0.15, 'triangle'), 150); setTimeout(()=>playSound(784, 0.3, 'triangle'), 300); }
function playLoseSound() { playSound(400, 0.2, 'sawtooth'); setTimeout(()=>playSound(300, 0.3, 'sawtooth'), 200); }

// ============================================================
// 游戏状态
// ============================================================
let ws = null;
let myId = null;
let myName = '';
let myStone = 0;   // 1=黑, 2=白
let roomId = '';
let gameState = 'LOBBY'; // LOBBY | WAITING | PLAYING | OVER | SPECTATING
let currentTurn = 1; // 1=黑/先手方, 2=白/后手方
let moveCount = 0;
let moveSeq = 0; // 落子序列号（防重复）
let actionVersion = null; // 服务端下发的当前对局/轮次或局面版本
let selectedGameType = 'GOMOKU';  // 大厅选中的游戏类型
let onboardingGameType = 'GOMOKU'; // 首次进入大厅时的入门玩法选择
let onboardingReturnFocus = null; // 关闭新手引导后恢复焦点
let currentGameType = 'GOMOKU';   // 当前所在房间的游戏类型
let selectedFrom = null;          // 象棋选中的起点 {row, col}
let keyboardCursor = null;        // 画布键盘交互的当前位置
/** 随机开局玩法的复盘初始盘面（暗棋等）；null 时使用模块自带 initialBoard() */
let replayInitialBoard = null;

/** 深拷贝二维盘面：复盘会反复在初始盘面上推演，不能直接改服务端快照。 */
function deepCopyBoard(source) {
  return Array.from(source || [], row => Array.from(row || []));
}
let cardAttackFrom = null;        // 卡牌：选中待攻击的己方随从下标
let cardDraftContextKey = '';
let nimSelectedPile = null;      // 取石子：选中待取子的堆号
let nimSelectionKey = '';
// 卡牌：已点选、但还需要指定目标的法术牌下标（null = 未处于选目标状态）
let cardPendingTarget = null;
// 炸弹猫：已点选、但还需要指定偷牌目标的手牌下标与局面版本
let bombCatChoice = null;
let board = [];                   // 当前棋盘（尺寸由 GameModule 决定）
let lastMove = null;
let winLine = null; // 获胜连线坐标 [[row,col],...]
let players = {};
// 房间座位连接快照只来自服务端；重连期限不改变行动计时或胜负。
let connectionState = null;
let connectionStateReceivedAt = 0;
let connectionPresenceTimer = null;
/** 最近一次房间数据里的再来一局状态（结算页展示准备名单与倒计时） */
let rematchState = null;
let rematchTimer = null;
/** 赛后社交卡：按当前局代次隔离异步名片请求，避免旧局关系串到下一局。 */
let postgameSocialVersion = 0;
let postgameSocialOpponents = [];
let postgameSocialProfiles = {};
const postgameSocialBusy = new Set();
let myWins = 0, myLosses = 0;
// 匹配体验：等待计时、同玩法等待提示与大厅玩法卡的人气标识
let latestMatchOverview = null;
let matchRoomIsPublic = false;
/** 最近一次公开匹配用的玩法：结算页「匹配下一局」沿用，避免回到大厅重选。 */
let lastMatchGameType = null;
/** 服务端下发的房间可见性：决定结算页能否直接回到公开匹配队列。 */
let currentRoomPrivate = false;
let currentRoomAiSeats = 0;
let matchOverviewDebounce = null;
// ============ 会话持久化：标签页内 + 关闭后恢复 ============
// sessionStorage 只覆盖当前标签页；关闭再打开时用它 + localStorage 备份找回座位。
// 服务端会话与席位保留 10 分钟，备份超过这个窗口就不值得再试。
const SESSION_BACKUP_KEY = 'gomoku_session_backup';
const SESSION_BACKUP_TTL_MS = 10 * 60 * 1000;
let mySessionId = null;
try { mySessionId = sessionStorage.getItem('gomoku_session'); } catch (_) {}
if (!mySessionId) {
  try {
    const raw = localStorage.getItem(SESSION_BACKUP_KEY);
    if (raw) {
      const backup = JSON.parse(raw);
      if (backup && backup.id && Date.now() - backup.ts <= SESSION_BACKUP_TTL_MS) mySessionId = backup.id;
      else localStorage.removeItem(SESSION_BACKUP_KEY);
    }
  } catch (_) {}
}
function clearSessionBackup() {
  try { localStorage.removeItem(SESSION_BACKUP_KEY); } catch (_) {}
}
function clearPersistedSession() {
  try { sessionStorage.removeItem('gomoku_session'); } catch (_) {}
  clearSessionBackup();
}
function backupSessionForRecovery() {
  // 只在页面即将关闭时写备份：多标签场景下「最后关闭的标签」决定恢复目标。
  try {
    if (!mySessionId || gameState === 'LOBBY') return;
    localStorage.setItem(SESSION_BACKUP_KEY, JSON.stringify({ id: mySessionId, ts: Date.now() }));
  } catch (_) {}
}
window.addEventListener('pagehide', backupSessionForRecovery);
window.addEventListener('beforeunload', backupSessionForRecovery);
/** 邀请链接里的房号，登录成功后自动加入 */
let pendingJoinCode = '';
let pendingInviteContext = null;
let inviteJoinPending = false;
let heartbeatTimer = null;
let heartbeatTimeoutTimer = null;
let heartbeatAwaiting = false;
let heartbeatAckAt = 0;
let reconnectTimer = null;
let reconnectAttempts = 0;

const MAX_RECONNECT = 8;
const HEARTBEAT_INTERVAL = 30000;
const HEARTBEAT_TIMEOUT_MS = 10000;

// 计时器状态
let timerData = { stepTime: 30, blackTotal: 300, whiteTotal: 300 };

// 回放状态
let replayMode = false;
let replayMoves = [];
let replayEffects = []; // 与 replayMoves 对齐的每手效果
let replayIndex = 0;
let replayPlaying = false;
let replayTimer = null;
let replaySpeed = 1000;
let savedBoard = null; // 回放前的棋盘快照
let savedReplayState = null; // 终局高亮与选择，退出复盘时一并恢复
let replayAvailable = false; // 明确收到完整数组，[] 也是一局有效棋谱
let replayTerminalInactiveSides = null;
const RECONNECT_BASE_DELAY = 500;  // 指数退避基础延迟 500ms
const RECONNECT_MAX_DELAY = 30000; // 最大延迟 30s

// 排行榜
let selectedLbType = 'GOMOKU';
// 最近对局的套牌筛选（仅卡牌页签有意义；空字符串 = 全部）
let selectedRecordDeck = '';

// 当前游戏模块
function mod() { return window.GameModules[currentGameType]; }

function stopReplayPlayback() {
  replayPlaying = false;
  if (replayTimer !== null) { clearInterval(replayTimer); replayTimer = null; }
  const button = document.getElementById('replay-play-btn');
  if (button) { button.textContent = '▶'; button.setAttribute('aria-label', '播放复盘'); }
}

/** 新局或权威同步替换整个回放，不把上一局的记录、快照或定时回调带过去。 */
function resetRoomReplay() {
  stopReplayPlayback();
  replayMode = false;
  replayAvailable = false;
  replayMoves = [];
  replayEffects = [];
  replayInitialBoard = null;
  replayTerminalInactiveSides = null;
  replayIndex = 0;
  savedBoard = null;
  savedReplayState = null;
  const bar = document.getElementById('replay-bar');
  if (bar) bar.style.display = 'none';
  const entry = document.getElementById('btn-enter-replay');
  if (entry) { entry.disabled = true; entry.title = '本局棋谱不可用'; }
}

/** GAME_OVER 总是带历史数组；缺失或损坏时清旧记录，不伪装成零行动局。 */
function loadRoomReplay(data) {
  resetRoomReplay();
  const m = mod(), history = data.moveHistory;
  if (m.html || !Array.isArray(history)) return;
  const integerRow = row => Array.isArray(row) && row.length >= 3 && row.every(Number.isSafeInteger);
  const cell = (row, col) => row >= 0 && row < m.rows && col >= 0 && col < m.cols;
  if (!history.every(move => integerRow(move) && (currentGameType === 'FLIGHT_CHESS'
    || (currentGameType === 'GO9' && move[0] === -2 && move[1] === -2) || cell(move[0], move[1])))) return;
  const effects = data.moveEffects == null ? [] : data.moveEffects;
  if (!Array.isArray(effects) || !effects.every(turn => turn == null || (Array.isArray(turn) && turn.every(effect =>
    integerRow(effect) && (cell(effect[0], effect[1]) || (currentGameType === 'REVERSI' && effect[0] === -1)))))) return;
  if (data.initialBoard != null && (!Array.isArray(data.initialBoard) || data.initialBoard.length !== m.rows
    || !data.initialBoard.every(row => Array.isArray(row) && row.length === m.cols && row.every(Number.isSafeInteger)))) return;
  replayMoves = history.map(move => [...move]);
  replayEffects = effects.map(turn => (turn || []).map(effect => [...effect]));
  replayInitialBoard = data.initialBoard ? deepCopyBoard(data.initialBoard) : null;
  const terminalPlayers = Array.isArray(data.view?.players) ? data.view.players : [];
  replayTerminalInactiveSides = [...new Set(terminalPlayers.filter(player => player &&
    (currentGameType === 'DOTS_BOXES' ? player.active === false
      : currentGameType === 'FLIGHT_CHESS' && player.eliminated === true))
    .map(player => player.side).filter(side => Number.isInteger(side) && side > 0 && side <= targetPlayers))];
  replayAvailable = true;
  const entry = document.getElementById('btn-enter-replay');
  if (entry) { entry.disabled = false; entry.title = ''; }
}

// 非棋盘玩法（RPG / 卡牌）的战斗状态快照，由服务端 view 字段驱动。
// 服务端已按观察者视角裁剪过（卡牌只给自己手牌），前端不做权限判断。
let rpgView = null;

/** 收集所有 html 型玩法声明的面板 id（去重，保持声明顺序） */
function htmlPanelIds() {
  const ids = [];
  Object.keys(GameModules).forEach(function (k) {
    const mm = GameModules[k];
    if (!mm || !mm.html) return;
    const id = mm.panel || 'rpg-panel';
    if (ids.indexOf(id) < 0) ids.push(id);
  });
  return ids;
}

function initGameModule(type) {
  resetRoomReplay();
  rpgView = null;
  resetHighCardChoice();
  resetBlackjackAction();
  bombCatChoice = null;
  actionVersion = null;
  currentGameType = GameModules[type] ? type : 'GOMOKU';
  canvas.parentElement.classList.toggle('has-blackjack', currentGameType === 'BLACKJACK');
  const m = mod();
  // 静态玩法说明随模块初始化刷新，终局重连不依赖回合状态更新。
  const footer = document.getElementById('board-footer');
  if (footer) footer.textContent = m.footer;
  const isHtml = !!m.html;
  targetPlayers = m.defaultPlayers || 2;
  keyboardCursor = !isHtml ? initialBoardKeyboardCursor(m) : null;
  canvas.tabIndex = keyboardCursor ? 0 : -1;
  if (keyboardCursor) {
    canvas.setAttribute('aria-label', m.name + '棋盘，使用方向键移动焦点，按 Enter 或空格选择当前位置。');
    canvas.setAttribute('aria-describedby', 'board-keyboard-status');
  } else {
    canvas.removeAttribute('aria-label');
    canvas.removeAttribute('aria-describedby');
    boardKeyboardStatus.textContent = '';
  }

  // 非棋盘玩法没有盘面：画布与 HTML 面板互斥显示。
  // 这里必须先切显示再设尺寸 —— 对 display:none 的元素取不到布局，
  // 尺寸会算成 0，之后所有绘制都会静默失效。
  canvas.style.display = isHtml ? 'none' : '';
  // 每种 html 型玩法有自己的面板 id（RPG → rpg-panel，卡牌 → card-panel …）。
  // 这里从 GameModules 反推全部面板 id，加新玩法时只需在模块里声明 panel，
  // 不用回头改这个函数。
  const panelId = isHtml ? (m.panel || 'rpg-panel') : null;
  htmlPanelIds().forEach(function (id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.style.display = (isHtml && id === panelId) ? 'flex' : 'none';
  });

  if (isHtml) {
    board = null;
    rpgView = null;
    selectedFrom = null;
    cardAttackFrom = null;
    cardDraftContextKey = '';
    nimSelectedPile = null;
    cardPendingTarget = null;
  } else {
    // 支持长方形棋盘（象棋/四子棋）
    canvas.width = m.canvasWidth ? m.canvasWidth() : m.canvasSize();
    canvas.height = m.canvasHeight ? m.canvasHeight() : m.canvasSize();
    board = m.initialBoard();
    selectedFrom = null;
  }
  timerData = { stepTime: m.stepTime, blackTotal: m.totalTime, whiteTotal: m.totalTime };
}

let useBinary = false; // 是否使用二进制协议（默认 JSON）
// ============================================================
// 棋盘画布（渲染分派到 GameModules）
// ============================================================
const canvas = document.getElementById('board-canvas');
const ctx = canvas.getContext('2d');
const boardKeyboardStatus = document.getElementById('board-keyboard-status');

function boardKeyboardPoint(row, col, module) {
  const m = module || mod();
  if (!m?.keyboardGrid || !Number.isInteger(row) || !Number.isInteger(col)
      || row < 0 || row >= m.rows || col < 0 || col >= m.cols
      || !Number.isFinite(m.cell) || !Number.isFinite(m.padding)) return null;
  const offset = m.keyboardGrid === 'cell' || m.keyboardGrid === 'column' || m.keyboardGrid === 'path' ? 0.5 : 0;
  const top = Number.isFinite(m.top) ? m.top : m.padding;
  return { x: m.padding + (col + offset) * m.cell, y: top + (row + offset) * m.cell };
}

function isBoardKeyboardCell(module, row, col) {
  if (module.keyboardGrid === 'edge') return typeof module.isEdge === 'function' && module.isEdge(row, col);
  if (module.keyboardGrid === 'path') return typeof module.isKeyboardCell === 'function' && module.isKeyboardCell(row, col);
  return true;
}

function initialBoardKeyboardCursor(module) {
  const m = module;
  if (!m?.keyboardGrid || !Number.isInteger(m.rows) || !Number.isInteger(m.cols)
      || m.rows < 1 || m.cols < 1) return null;
  const middleRow = Math.floor(m.rows / 2);
  const middleCol = Math.floor(m.cols / 2);
  if (m.keyboardGrid === 'column') return { row: m.rows - 1, col: middleCol };
  if (m.keyboardGrid !== 'edge' && m.keyboardGrid !== 'path') {
    return { row: middleRow, col: middleCol };
  }
  let best = null;
  let bestDistance = Infinity;
  for (let row = 0; row < m.rows; row++) for (let col = 0; col < m.cols; col++) {
    if (!isBoardKeyboardCell(m, row, col)) continue;
    const distance = Math.abs(row - middleRow) + Math.abs(col - middleCol);
    if (distance < bestDistance) {
      best = { row, col };
      bestDistance = distance;
    }
  }
  return best;
}

function moveBoardKeyboardCursor(key, module) {
  const m = module || mod();
  if (!keyboardCursor || !m?.keyboardGrid) return keyboardCursor;
  const direction = {
    ArrowLeft: { row: 0, col: -1, x: -1, y: 0 },
    ArrowRight: { row: 0, col: 1, x: 1, y: 0 },
    ArrowUp: { row: -1, col: 0, x: 0, y: -1 },
    ArrowDown: { row: 1, col: 0, x: 0, y: 1 }
  }[key];
  if (!direction) return keyboardCursor;

  if (m.keyboardGrid === 'column') {
    if (direction.col === 0) return keyboardCursor;
    return {
      row: keyboardCursor.row,
      col: Math.max(0, Math.min(m.cols - 1, keyboardCursor.col + direction.col))
    };
  }
  if (m.keyboardGrid !== 'edge' && m.keyboardGrid !== 'path') {
    return {
      row: Math.max(0, Math.min(m.rows - 1, keyboardCursor.row + direction.row)),
      col: Math.max(0, Math.min(m.cols - 1, keyboardCursor.col + direction.col))
    };
  }

  const from = boardKeyboardPoint(keyboardCursor.row, keyboardCursor.col, m);
  let best = null;
  let bestScore = Infinity;
  for (let row = 0; row < m.rows; row++) for (let col = 0; col < m.cols; col++) {
    if (!isBoardKeyboardCell(m, row, col)
        || (row === keyboardCursor.row && col === keyboardCursor.col)) continue;
    const point = boardKeyboardPoint(row, col, m);
    const dx = point.x - from.x;
    const dy = point.y - from.y;
    const forward = dx * direction.x + dy * direction.y;
    if (forward <= 0) continue;
    const perpendicular = Math.abs(dx * direction.y - dy * direction.x);
    const score = Math.hypot(dx, dy) + perpendicular * 0.25;
    if (score < bestScore) {
      best = { row, col };
      bestScore = score;
    }
  }
  return best || keyboardCursor;
}

function updateBoardKeyboardStatus() {
  if (!boardKeyboardStatus || !keyboardCursor) return;
  if (replayMode) {
    boardKeyboardStatus.textContent = '';
    return;
  }
  const m = mod();
  const { row, col } = keyboardCursor;
  if (m.keyboardGrid === 'column') {
    const text = m.name + '，第 ' + (col + 1) + ' 列。按 Enter 或空格将棋子落到该列底部空格。';
    if (boardKeyboardStatus.textContent !== text) boardKeyboardStatus.textContent = text;
    return;
  }
  const location = '第 ' + (row + 1) + ' 行，第 ' + (col + 1) + ' 列'
    + (m.keyboardGrid === 'edge' ? '的边' : m.keyboardGrid === 'path' ? '的飞行棋格' : '');
  const text = m.name + '，' + location + '。方向键移动，回车或空格选择。';
  if (boardKeyboardStatus.textContent !== text) boardKeyboardStatus.textContent = text;
}

function drawBoardKeyboardCursor(module) {
  const m = module || mod();
  if (!keyboardCursor || document.activeElement !== canvas || replayMode) return;
  const point = boardKeyboardPoint(keyboardCursor.row, keyboardCursor.col, m);
  if (!point) return;
  ctx.save();
  ctx.strokeStyle = '#fff0b4';
  ctx.lineWidth = Math.max(2, Math.min(4, m.cell * 0.055));
  ctx.shadowColor = 'rgba(0,0,0,0.9)';
  ctx.shadowBlur = 5;
  if (m.keyboardGrid === 'intersection') {
    ctx.beginPath();
    ctx.arc(point.x, point.y, m.cell * 0.47, 0, Math.PI * 2);
    ctx.stroke();
  } else if (m.keyboardGrid === 'edge') {
    ctx.beginPath();
    ctx.arc(point.x, point.y, m.cell * 0.27, 0, Math.PI * 2);
    ctx.stroke();
  } else if (m.keyboardGrid === 'column') {
    const top = Number.isFinite(m.top) ? m.top : m.padding;
    ctx.strokeRect(point.x - m.cell * 0.46, top + 2, m.cell * 0.92, m.rows * m.cell - 4);
  } else {
    const size = m.cell * 0.9;
    ctx.strokeRect(point.x - size / 2, point.y - size / 2, size, size);
  }
  ctx.restore();
}

let stonePulse = null;

function showStonePulse(game) {
  if (!lastMove || replayMode || gameState !== 'PLAYING'
      || (game !== GameModules.GOMOKU && game !== GameModules.GO9)
      || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const [row, col] = lastMove;
  const pulse = document.createElement('span');
  pulse.className = 'stone-pulse';
  pulse.setAttribute('aria-hidden', 'true');
  pulse.style.left = (game.padding + col * game.cell) * 100 / canvas.width + '%';
  pulse.style.top = (game.padding + row * game.cell) * 100 / canvas.height + '%';
  pulse.style.width = game.cell * 100 / canvas.width + '%';
  const clear = () => {
    pulse.remove();
    if (stonePulse?.element === pulse) stonePulse = null;
  };
  pulse.addEventListener('animationend', clear);
  pulse.addEventListener('animationcancel', clear);
  stonePulse = { element: pulse, move: lastMove, clear };
  canvas.after(pulse);
}

function drawBoard() {
  if (stonePulse && (stonePulse.move !== lastMove || replayMode || gameState !== 'PLAYING')) stonePulse.clear();
  const m = mod();
  // 非棋盘玩法走 HTML 面板，没有画布可画。
  // 模块用 render: 'renderCardPanel' 声明自己的渲染函数，
  // 这里按名字查全局函数，避免每加一个玩法就多一条 if 分支。
  if (m.html) {
    const fn = m.render ? window[m.render] : null;
    if (typeof fn === 'function') fn();
    else renderRpgPanel();
    return;
  }
  m.draw(ctx, board, {
    lastMove,
    winLine,
    myStone: replayMode ? 0 : myStone,
    currentTurn: replayMode ? 0 : currentTurn,
    playerCount: targetPlayers,
    selected: replayMode ? null : selectedFrom,
    replaying: replayMode,
    finished: gameState === 'OVER' && !replayMode,
    hint: gameState === 'PLAYING' && !replayMode,
    view: replayMode ? null : rpgView,
    replayPlayers: replayMode && m.replayPlayers ? m.replayPlayers(replayMoves, replayEffects, replayIndex, targetPlayers) : null,
    terminalInactiveSides: replayMode && replayIndex === replayMoves.length ? replayTerminalInactiveSides : null
  });
  updateBoardKeyboardStatus();
  drawBoardKeyboardCursor(m);
}

// ============================================================
// 回合制 RPG 面板渲染
// ============================================================
function rpgPanelFighterView(value) {
  return diceGemRecord(value) && diceGemInt(value.side, 1, 2) && typeof value.name === 'string'
    && diceGemInt(value.hp, 0, 1000) && diceGemInt(value.maxHp, 1, 1000)
    && value.hp <= value.maxHp && diceGemInt(value.mp, 0, 1000) && diceGemInt(value.maxMp, 1, 1000)
    && value.mp <= value.maxMp && diceGemInt(value.potions, 0, 100)
    && typeof value.shield === 'boolean' && diceGemInt(value.burn, 0, 100)
    && typeof value.alive === 'boolean';
}
function rpgPanelActionView(value) {
  return diceGemRecord(value) && diceGemInt(value.index, 0, 20)
    && typeof value.label === 'string' && typeof value.desc === 'string'
    && diceGemInt(value.mpCost, 0, 1000) && typeof value.available === 'boolean';
}
function rpgPanelView(value) {
  return diceGemRecord(value) && value.kind === 'RPG' && diceGemInt(value.turn, 1, 2)
    && typeof value.over === 'boolean'
    && (value.winner === null || value.winner === undefined || diceGemInt(value.winner, 1, 2))
    && diceGemInt(value.round, 1, 10000) && typeof value.suddenDeath === 'boolean'
    && Array.isArray(value.fighters) && value.fighters.length === 2
    && value.fighters.every(rpgPanelFighterView)
    && new Set(value.fighters.map(fighter => fighter.side)).size === 2
    && Array.isArray(value.actions) && value.actions.length > 0 && value.actions.length <= 20
    && value.actions.every(rpgPanelActionView)
    && new Set(value.actions.map(action => action.index)).size === value.actions.length
    && (value.log === undefined || (Array.isArray(value.log) && value.log.every(line => typeof line === 'string')));
}
function resetRpgPanel(message = '等待战斗状态…') {
  const round = document.getElementById('rpg-round');
  const actions = document.getElementById('rpg-actions');
  const log = document.getElementById('rpg-log');
  if (round) { round.className = 'rpg-round'; round.textContent = message; }
  [1, 2].forEach(side => {
    const fighter = document.getElementById('rpg-fighter-' + side);
    if (fighter) { fighter.className = 'rpg-fighter'; fighter.innerHTML = '<div class="rpg-name">等待中…</div>'; }
  });
  if (actions) actions.innerHTML = '';
  if (log) log.innerHTML = '';
}
function renderRpgPanel() {
  const roundEl = document.getElementById('rpg-round');
  const actionsEl = document.getElementById('rpg-actions');
  const logEl = document.getElementById('rpg-log');
  if (!roundEl || !actionsEl || !logEl) return;

  if (!rpgPanelView(rpgView)) { resetRpgPanel(); return; }
  const v = rpgView;
  const sides = mod().sides || [];

  v.fighters.forEach((f, i) => {
    const el = document.getElementById('rpg-fighter-' + (i + 1));
    if (!el) return;
    const hpPct = f.maxHp > 0 ? Math.max(0, Math.round(f.hp / f.maxHp * 100)) : 0;
    const mpPct = f.maxMp > 0 ? Math.max(0, Math.round(f.mp / f.maxMp * 100)) : 0;
    const isActive = !v.over && v.turn === f.side;
    const isMe = myStone === f.side;
    const iconCls = sides[f.side - 1] ? sides[f.side - 1].icon : 'red';

    // 状态徽标：防御/灼烧/药水，没有状态时这块留空占位（保持两卡等高）
    const chips = [];
    if (f.shield) chips.push('<span class="rpg-chip shield">防御中</span>');
    if (f.burn > 0) chips.push('<span class="rpg-chip burn">灼烧 ' + f.burn + '</span>');
    if (f.potions > 0) chips.push('<span class="rpg-chip potion">药水 ×' + f.potions + '</span>');

    el.className = 'rpg-fighter' + (isActive ? ' active' : '') + (f.alive ? '' : ' dead');
    el.innerHTML =
      '<div class="rpg-name"><span class="stone-icon ' + iconCls + '"></span>' +
        '<span style="overflow:hidden;text-overflow:ellipsis">' + escHtml(f.name) + '</span>' +
        (isMe ? '<span class="me">(你)</span>' : '') +
      '</div>' +
      '<div class="rpg-bar hp"><i style="width:' + hpPct + '%"></i></div>' +
      '<div class="rpg-bar-text"><span>HP ' + f.hp + '/' + f.maxHp + '</span><span>' + hpPct + '%</span></div>' +
      '<div class="rpg-bar mp"><i style="width:' + mpPct + '%"></i></div>' +
      '<div class="rpg-bar-text"><span>MP ' + f.mp + '/' + f.maxMp + '</span><span>' + mpPct + '%</span></div>' +
      '<div class="rpg-chips">' + chips.join('') + '</div>';
  });

  roundEl.className = 'rpg-round' + (v.suddenDeath ? ' sudden' : '');
  roundEl.textContent = '第 ' + v.round + ' 回合' + (v.suddenDeath ? ' · 决战阶段（伤害提升、治疗减半）' : '');

  // 只有轮到自己、且在比赛中才允许点技能；服务端仍会二次校验
  const canAct = gameState === 'PLAYING' && !v.over
    && currentTurn === myStone && myId !== 'SPECTATOR';
  actionsEl.innerHTML = (v.actions || []).map(function (a) {
    const disabled = !canAct || !a.available;
    const cost = a.mpCost > 0 ? '<span class="c">MP ' + a.mpCost + '</span>' : '';
    return '<button class="rpg-action" data-action="' + a.index + '"' + (disabled ? ' disabled' : '') + '>' +
      '<span class="t">' + escHtml(a.label) + '</span>' +
      '<span class="d">' + escHtml(a.desc) + '</span>' + cost +
      '</button>';
  }).join('');

  logEl.innerHTML = (v.log || []).map(function (line) {
    return '<div>' + escHtml(line) + '</div>';
  }).join('');
  logEl.scrollTop = logEl.scrollHeight;
}

/**
 * 攻击交互高亮。
 *
 * 两阶段：先点我方「本回合未攻击」的随从，再点目标（敌方随从或敌方英雄）。
 * 之所以不在渲染时直接绑定点击，是因为面板每次状态更新都会重建 DOM。
 */
function applyCardAttackHighlight(v, mine, foe, myTurn) {
  const hintEl = document.getElementById('card-attack-hint');
  const endBtn = document.getElementById('card-endturn');
  if (endBtn) endBtn.disabled = !myTurn;

  const myMinions = (mine && mine.board) || [];
  const foeMinions = (foe && foe.board) || [];
  // 可攻击判定以服务端 canAttack 为准（已含召唤失调/已攻击/是否存活）。
  // 前端不要自己重算 —— 规则一旦调整（如加冲锋），两边会不一致。
  const canAttackIdx = myMinions
    .map((m, i) => (m.canAttack === false ? -1 : i))
    .filter((i) => i >= 0);

  const myBoardEl = document.getElementById('card-board-' + myStone);
  const foeBoardEl = document.getElementById('card-board-' + (3 - myStone));
  if (!myBoardEl || !foeBoardEl) return;
  const pendingCard = cardPendingTarget === null
    ? null : (mine && (mine.hand || []).find(c => c.index === cardPendingTarget)) || null;
  const pendingBuff = pendingCard?.label === '鼓舞';
  const selectingOwnTarget = myTurn && cardPendingTarget !== null && pendingBuff;
  const selectingEnemyTarget = myTurn && (cardAttackFrom !== null
    || (cardPendingTarget !== null && !!pendingCard && !pendingBuff));

  // 自己的随从：可攻击的加高亮，已选中的加选中态
  [...myBoardEl.children].forEach((el, i) => {
    el.classList.toggle('attack-ready', myTurn && canAttackIdx.includes(i)
      && cardAttackFrom === null && cardPendingTarget === null);
    el.classList.toggle('targetable', cardAttackFrom === i || selectingOwnTarget);
  });

  // 敌方随从作为目标
  [...foeBoardEl.children].forEach(el => el.classList.toggle('targetable', selectingEnemyTarget));
  // 敌方英雄作为目标
  const foeHero = document.getElementById('card-hero-' + (3 - myStone));
  if (foeHero) foeHero.classList.toggle('targetable', selectingEnemyTarget);

  if (hintEl) {
    if (!myTurn) hintEl.textContent = '';
    else if (cardPendingTarget !== null) {
      const card = (mine && (mine.hand || []).find(c => c.index === cardPendingTarget)) || null;
      hintEl.textContent = (card && card.label === '鼓舞')
        ? '鼓舞：点一个己方随从强化'
        : '火球术：点敌方随从或英雄';
    }
    else if (cardAttackFrom !== null) hintEl.textContent = '已选随从 → 点敌方随从或英雄发起攻击';
    else if (canAttackIdx.length > 0) hintEl.textContent = '可点击己方随从发动攻击';
    else hintEl.textContent = '';
  }
}

// 技能栏用事件委托：每次渲染都重建按钮，逐个绑监听会漏
document.getElementById('rpg-actions').addEventListener('click', function (e) {
  const btn = e.target.closest ? e.target.closest('.rpg-action') : null;
  if (!btn || btn.disabled) return;
  const idx = parseInt(btn.dataset.action, 10);
  if (!isNaN(idx)) sendAction(idx);
});

// ============================================================
// 卡牌对战面板渲染
// ============================================================
// 服务端下发的 view 已按视角裁剪：只包含「我方手牌内容 + 双方公开信息」。
// 前端据此渲染，不需要也不应该再做任何权限判断。
function cardDraftContext(v, mine) {
  return JSON.stringify([
    roomId, myStone, gameState, currentTurn, actionVersion, moveSeq,
    (mine?.hand || []).map(card => [card.index, card.label, card.cost, card.needsTarget]),
    (v.players || []).map(player => [player.side, player.hp, player.mana,
      (player.board || []).map(minion => [minion.label, minion.atk, minion.hp, minion.canAttack, minion.taunt])])
  ]);
}
function clearCardDrafts() {
  cardAttackFrom = null;
  cardPendingTarget = null;
  cardDraftContextKey = '';
}
function cardBattleCardView(value, index) {
  return diceGemRecord(value) && value.index === index && diceGemInt(value.card, 0, 100000)
    && typeof value.label === 'string' && diceGemInt(value.cost, 0, 100)
    && diceGemInt(value.atk, 0, 1000) && diceGemInt(value.hp, 0, 1000)
    && typeof value.desc === 'string' && typeof value.minion === 'boolean'
    && typeof value.needsTarget === 'boolean' && typeof value.playable === 'boolean';
}
function cardBattleMinionView(value) {
  return diceGemRecord(value) && diceGemInt(value.card, 0, 100000)
    && typeof value.label === 'string' && diceGemInt(value.atk, 0, 1000)
    && diceGemInt(value.hp, 1, 1000) && typeof value.attacked === 'boolean'
    && ['taunt', 'divineShield', 'lifesteal', 'combo', 'comboActive', 'charge', 'battlecry', 'deathrattle', 'canAttack']
      .every(key => typeof value[key] === 'boolean');
}
function cardBattlePlayerView(value) {
  if (!diceGemRecord(value) || !diceGemInt(value.side, 1, 2) || typeof value.name !== 'string'
      || !diceGemInt(value.hp, 0, 1000) || !diceGemInt(value.maxHp, 1, 1000) || value.hp > value.maxHp
      // The first player turn intentionally starts at 3 mana while maxMana is 2.
      || !diceGemInt(value.mana, 0, 10) || !diceGemInt(value.maxMana, 0, 10)
      || !diceGemInt(value.handCount, 0, 30) || !diceGemInt(value.fatigue, 0, 100)
      || typeof value.deck !== 'string' || typeof value.deckLabel !== 'string'
      || !Array.isArray(value.board) || value.board.length > 30 || !value.board.every(cardBattleMinionView)) return false;
  return value.hand === undefined || (Array.isArray(value.hand) && value.hand.length === value.handCount
    && value.hand.every((card, index) => cardBattleCardView(card, index)));
}
function cardBattleView(value) {
  if (!diceGemRecord(value) || value.kind !== 'CARD' || !diceGemInt(value.turn, 1, 2)
      || typeof value.over !== 'boolean'
      || !(value.winner === undefined || value.winner === null || diceGemInt(value.winner, 1, 2))
      || !diceGemInt(value.deckLeft, 0, 30) || !Array.isArray(value.players)
      || value.players.length !== 2 || !value.players.every(cardBattlePlayerView)
      || new Set(value.players.map(player => player.side)).size !== 2
      || (value.log !== undefined && (!Array.isArray(value.log) || !value.log.every(line => typeof line === 'string')))) return false;
  const spectator = myId === 'SPECTATOR' || myStone <= 0;
  return value.players.every(player => {
    const hasHand = Object.prototype.hasOwnProperty.call(player, 'hand');
    return spectator ? !hasHand : player.side === myStone ? hasHand : !hasHand;
  }) && (spectator || value.players.some(player => player.side === myStone));
}
function resetCardPanel(message = '等待战斗状态…') {
  clearCardDrafts();
  const turn = document.getElementById('card-turn');
  if (turn) { turn.textContent = message; turn.className = 'card-turn'; }
  ['card-hero-1', 'card-hero-2', 'card-board-1', 'card-board-2', 'card-hand', 'card-log'].forEach(id => {
    const element = document.getElementById(id);
    if (element) element.innerHTML = '';
  });
  const hint = document.getElementById('card-attack-hint');
  if (hint) hint.textContent = '';
  const endTurn = document.getElementById('card-endturn');
  if (endTurn) endTurn.disabled = true;
}
function renderCardPanel() {
  const turnEl = document.getElementById('card-turn');
  const handEl = document.getElementById('card-hand');
  const logEl = document.getElementById('card-log');
  if (!turnEl || !handEl || !logEl) return;

  if (!cardBattleView(rpgView)) { resetCardPanel(); return; }
  const v = rpgView;
  // 观战者 myStone = 0，找不到"自己"这一方。
  // 服务端对观战视角（viewerSide=0）本就不下发任何 hand 内容 —— 这是正确的隐藏信息；
  // 但前端之前因此把整个手牌区渲染成空，观战者看不到场上其实有多少张牌。
  const isSpectator = myId === 'SPECTATOR' || myStone === 0;
  const mine = isSpectator ? null : v.players.find(function (p) { return p.side === myStone; });
  const foe = isSpectator ? null : v.players.find(function (p) { return p.side !== myStone; });
  const contextKey = cardDraftContext(v, mine);
  if (contextKey !== cardDraftContextKey) {
    cardAttackFrom = null;
    cardPendingTarget = null;
    cardDraftContextKey = contextKey;
  }
  const myTurn = gameState === 'PLAYING' && !v.over && currentTurn === myStone && myId !== 'SPECTATOR';

  renderCardHero('card-hero-1', v.players[0], v.turn === 1, myTurn);
  renderCardHero('card-hero-2', v.players[1], v.turn === 2, myTurn);

  document.getElementById('card-board-1').innerHTML = renderMinions(v.players[0], myTurn);
  document.getElementById('card-board-2').innerHTML = renderMinions(v.players[1], myTurn);
  turnEl.className = 'card-turn' + (myTurn ? ' my-turn' : '');
  turnEl.textContent = v.over ? '本局结束'
    : (myTurn ? '你的回合 · 选择一张牌打出' : '等待对手出牌…') + '（牌库剩余 ' + v.deckLeft + '）';

  // 观战者：没有手牌内容可看，改为展示双方手牌张数与牌库剩余（都是公开信息）
  if (isSpectator) {
    const p1 = v.players[0] || {};
    const p2 = v.players[1] || {};
    handEl.innerHTML =
      '<div class="card-spectator">' +
        '<div class="cs-item"><span class="cs-name">' + escHtml(p1.name || '红方') + '</span>' +
          '<span class="cs-stat">手牌 ' + (p1.handCount || 0) + ' 张</span></div>' +
        '<div class="cs-item"><span class="cs-name">' + escHtml(p2.name || '蓝方') + '</span>' +
          '<span class="cs-stat">手牌 ' + (p2.handCount || 0) + ' 张</span></div>' +
        '<div class="cs-note">观战中 · 看不到双方手牌内容</div>' +
      '</div>';

    // 回合提示：告诉观战者现在轮到谁
    const turnName = (v.players.find(p => p.side === v.turn) || {}).name || ('第 ' + v.turn + ' 方');
    turnEl.className = 'card-turn';
    turnEl.textContent = v.over ? '本局结束' : ('观战中 · 轮到 ' + turnName);

    if (logEl) {
      logEl.innerHTML = (v.log || []).map(function (line) {
        return '<div>' + escHtml(line) + '</div>';
      }).join('');
      logEl.scrollTop = logEl.scrollHeight;
    }
    // 观战者不参与高亮/选目标
    const hintEl = document.getElementById('card-attack-hint');
    if (hintEl) hintEl.textContent = '';
    const endBtn = document.getElementById('card-endturn');
    if (endBtn) endBtn.disabled = true;
    return;
  }

  // 手牌：只有自己的 view 才带 hand 字段
  const hand = (mine && mine.hand) || [];
  handEl.innerHTML = hand.map(function (c) {
    const disabled = !myTurn || !c.playable;
    const stats = c.minion
      ? '<span class="c-stats"><span class="a">' + c.atk + '</span>/<span class="h">' + c.hp + '</span></span>'
      : '';
    const pending = (cardPendingTarget === c.index) ? ' pending-target' : '';
    const targetHint = c.needsTarget ? '<span class="c-needs">需指定目标</span>' : '';
    return '<button type="button" class="card-item' + (disabled ? ' disabled' : '') + pending + '" data-hand="' + c.index
      + '" aria-pressed="' + String(cardPendingTarget === c.index) + '"' + (disabled ? ' disabled' : '') + '>' +
      '<span class="c-title"><span>' + escHtml(c.label) + '</span>' +
        '<span class="c-cost">' + c.cost + '</span></span>' +
      '<span class="c-desc">' + escHtml(c.desc) + '</span>' + stats + targetHint + '</button>';
  }).join('');

  logEl.innerHTML = (v.log || []).map(function (line) {
    return '<div>' + escHtml(line) + '</div>';
  }).join('');
  logEl.scrollTop = logEl.scrollHeight;

  // 随从/英雄的高亮必须在 innerHTML 重建之后才生效
  applyCardAttackHighlight(v, mine, foe, myTurn);
}

function renderCardHero(elId, p, isActive, myTurn) {
  const el = document.getElementById(elId);
  if (!el || !p) return;
  const isMe = p.side === myStone;
  const icon = (mod().sides[p.side - 1] || {}).icon || 'red';
  const dead = p.hp <= 0;
  const isSpectator = myId === 'SPECTATOR' || myStone <= 0;
  const mine = isSpectator ? null : rpgView.players.find(player => player.side === myStone);
  const pendingCard = cardPendingTarget === null ? null : mine?.hand?.find(card => card.index === cardPendingTarget);
  const canTarget = !!myTurn && !isSpectator && !isMe && !dead
    && (cardAttackFrom !== null || (pendingCard && pendingCard.label !== '鼓舞'));
  el.className = 'card-hero' + (isActive && !dead ? ' active' : '') + (dead ? ' dead' : '');
  el.innerHTML =
    '<span class="card-hero-name"><span class="stone-icon ' + icon + '"></span>' +
      '<span style="overflow:hidden;text-overflow:ellipsis">' + escHtml(p.name) + '</span>' +
      (isMe ? '<span class="me">(你)</span>' : '') + '</span>' +
    '<span class="card-hero-stats">' +
      '<span class="card-hp">♥ ' + p.hp + '/' + p.maxHp + '</span>' +
      '<span class="card-mana">◆ ' + p.mana + '/' + p.maxMana + '</span>' +
      '<span>手牌 ' + p.handCount + '</span>' +
    '</span>';
  el.type = 'button';
  el.disabled = !canTarget;
  el.setAttribute('aria-label', p.name + '，生命 ' + p.hp + ' / ' + p.maxHp + '，手牌 ' + p.handCount + ' 张'
    + (canTarget ? '，可选为攻击目标' : ''));
}

function renderMinions(p, myTurn) {
  if (!p || !p.board || p.board.length === 0) return '';
  const ownSide = p.side === myStone;
  const isSpectator = myId === 'SPECTATOR' || myStone <= 0;
  const mine = isSpectator ? null : rpgView.players.find(player => player.side === myStone);
  const pendingCard = cardPendingTarget === null ? null : mine?.hand?.find(card => card.index === cardPendingTarget);
  const pendingBuff = pendingCard?.label === '鼓舞';
  return p.board.map(function (m, index) {
    // 关键词徽标：嘲讽（盾）与召唤失调（沙漏）
    // 召唤失调在服务端由 canAttack 统一判断 —— 非冲锋随从召唤当回合不能攻击，
    // 这里显式标出来，否则玩家会以为「点了没反应」是 bug。
    let badges = '';
    if (m.divineShield) badges += '<span class="kw shield" title="圣盾：抵挡下一次伤害">圣</span>';
    if (m.taunt) badges += '<span class="kw taunt" title="嘲讽：对手必须先攻击它">盾</span>';
    if (m.charge) badges += '<span class="kw charge" title="冲锋：召唤当回合即可攻击">冲</span>';
    if (m.battlecry) badges += '<span class="kw battlecry" title="战吼：召唤时立即触发效果">吼</span>';
    if (m.deathrattle) badges += '<span class="kw deathrattle" title="亡语：死亡时触发效果">亡</span>';
    if (m.lifesteal) badges += '<span class="kw lifesteal" title="吸血：造成伤害时恢复等量生命">吸</span>';
    if (m.combo) {
      badges += '<span class="kw combo' + (m.comboActive ? ' active' : '')
        + '" title="连击：本回合已出过别的牌则 +2 攻击' + (m.comboActive ? '（已激活）' : '') + '">连</span>';
    }
    if (m.canAttack === false && !m.attacked) {
      badges += '<span class="kw sick" title="召唤失调：本回合刚上场，下回合才能攻击">哑</span>';
    }
    const cls = 'card-minion' + (m.taunt ? ' has-taunt' : '') + (m.divineShield ? ' has-shield' : '');
    const selectable = ownSide
      ? pendingCard ? pendingBuff : m.canAttack !== false
      : pendingCard ? !pendingBuff : cardAttackFrom !== null;
    const enabled = !!myTurn && !isSpectator && selectable;
    return '<button type="button" class="' + cls + '" data-card-minion="' + index + '"'
      + ' aria-label="' + escHtml(m.label) + '，攻击 ' + m.atk + '，生命 ' + m.hp + '"'
      + ' aria-pressed="' + String(ownSide && cardAttackFrom === index) + '"'
      + (enabled ? '' : ' disabled') + ' title="' + escHtml(m.label) + '">' +
      '<span class="n">' + escHtml(m.label) + '</span>' +
      '<span class="s"><span class="a">' + m.atk + '</span>/<span class="h">' + m.hp + '</span></span>' +
      badges +
    '</button>';
  }).join('');
}

// 棋盘 DOM 固定按服务端席位 1/2 排列，操作方向必须按 myStone 映射。
function cardPendingTargetSide() {
  if (cardPendingTarget === null || myStone <= 0 || !rpgView?.players) return 0;
  const me = rpgView.players.find(player => player.side === myStone);
  const card = me && (me.hand || []).find(item => item.index === cardPendingTarget);
  if (!card || !card.needsTarget) return 0;
  return card.label === '鼓舞' ? myStone : 3 - myStone;
}

function handleCardMinionClick(event, boardSide) {
  const element = event.target.closest ? event.target.closest('.card-minion') : null;
  if (!element || element.disabled || gameState !== 'PLAYING' || currentTurn !== myStone
      || myStone <= 0 || myId === 'SPECTATOR') return;
  const index = Number(element.dataset.cardMinion);
  if (!Number.isInteger(index) || index < 0) return;
  const targetSide = cardPendingTargetSide();
  if (cardPendingTarget !== null) {
    if (!targetSide || boardSide !== targetSide) return;
    const action = cardPendingTarget;
    cardPendingTarget = null;
    sendActionWithTarget(action, targetSide, index);
    drawBoard();
    return;
  }
  if (boardSide === myStone) {
    const mine = rpgView?.players?.find(player => player.side === myStone);
    const minion = mine?.board?.[index];
    if (!minion || minion.canAttack === false) return;
    cardAttackFrom = cardAttackFrom === index ? null : index;
    drawBoard();
    return;
  }
  if (boardSide === 3 - myStone && cardAttackFrom !== null) sendAttack(cardAttackFrom, index);
}

function handleCardHeroClick(targetSide) {
  if (gameState !== 'PLAYING' || currentTurn !== myStone || myStone <= 0
      || myId === 'SPECTATOR' || targetSide !== 3 - myStone) return;
  if (cardPendingTarget !== null) {
    if (cardPendingTargetSide() !== targetSide) return;
    const action = cardPendingTarget;
    cardPendingTarget = null;
    sendActionWithTarget(action, targetSide, -1);
    drawBoard();
    return;
  }
  if (cardAttackFrom !== null) sendAttack(cardAttackFrom, -1);
}

[1, 2].forEach(side => {
  document.getElementById('card-board-' + side).addEventListener('click', event => handleCardMinionClick(event, side));
  document.getElementById('card-hero-' + side).addEventListener('click', () => handleCardHeroClick(side));
});

/** 发送攻击指令：action 用 -2 标记，row=随从下标，col=目标下标 */
function sendAttack(minionIndex, targetIndex) {
  if (gameState !== 'PLAYING' || currentTurn !== myStone) return;
  cardAttackFrom = null;
  send({ type: 'MOVE', action: -2, row: minionIndex, col: targetIndex });
}

/** 结束回合：交出攻击并换手 */
function sendEndTurn() {
  if (gameState !== 'PLAYING' || currentTurn !== myStone || myId === 'SPECTATOR') return;
  cardAttackFrom = null;
  cardPendingTarget = null;
  send({ type: 'END_TURN' });
}

// 手牌点击 -> 按手牌下标出牌（与 RPG 技能栏同样的 action 通道）
document.getElementById('card-hand').addEventListener('click', function (e) {
  const item = e.target.closest ? e.target.closest('.card-item') : null;
  if (!item || item.disabled || item.classList.contains('disabled')) return;
  const idx = parseInt(item.dataset.hand, 10);
  if (isNaN(idx)) return;

  cardAttackFrom = null;
  const me = rpgView && rpgView.players.find(p => p.side === myStone);
  const card = me && (me.hand || []).find(c => c.index === idx);

  // 需要选目标的牌（火球/鼓舞）：先进入"点目标"模式，不立即发送。
  // 直接发出去会因为缺目标被服务端拒绝，玩家只会看到"没反应"。
  if (card && card.needsTarget) {
    cardPendingTarget = (cardPendingTarget === idx) ? null : idx;
    drawBoard();
    return;
  }

  cardPendingTarget = null;
  sendAction(idx);
});

/** 发送带目标的出牌指令 */
function sendActionWithTarget(actionIndex, targetSide, targetIndex) {
  if (gameState !== 'PLAYING' || currentTurn !== myStone || myId === 'SPECTATOR') return;
  send({ type: 'MOVE', action: actionIndex, targetSide: targetSide, targetIndex: targetIndex, moveSeq });
}

// ============================================================
// 取石子博弈面板
// ============================================================
function nimView(value) {
  return diceGemRecord(value) && value.kind === 'NIM'
    && diceGemInt(value.turn, 1, 2) && typeof value.over === 'boolean'
    && (value.winner === null || value.winner === undefined || diceGemInt(value.winner, 1, 2))
    && Array.isArray(value.piles) && value.piles.length === 3 && value.piles.every(pile => diceGemInt(pile, 0, 100))
    && diceGemInt(value.total, 0, 300) && value.total === value.piles.reduce((sum, pile) => sum + pile, 0)
    && diceGemInt(value.nimSum, 0, 1024)
    && diceGemInt(value.lastPile, -1, 2) && diceGemInt(value.lastRemoved, 0, 100)
    && Array.isArray(value.maxTake) && value.maxTake.length === 3
    && value.maxTake.every((count, index) => count === value.piles[index])
    && Array.isArray(value.players) && value.players.length === 2
    && value.players.every(player => diceGemRecord(player) && diceGemInt(player.side, 1, 2)
      && typeof player.name === 'string')
    && new Set(value.players.map(player => player.side)).size === 2
    && (value.log === undefined || (Array.isArray(value.log) && value.log.every(line => typeof line === 'string')));
}
function resetNimPanel(message = '等待棋局状态…') {
  nimSelectedPile = null;
  nimSelectionKey = '';
  const piles = document.getElementById('nim-piles');
  const turn = document.getElementById('nim-turn');
  const take = document.getElementById('nim-take-btns');
  const log = document.getElementById('nim-log');
  if (piles) piles.innerHTML = '';
  if (turn) turn.textContent = message;
  if (take) take.innerHTML = '<span style="color:#555;font-size:0.72rem">正在等待服务器同步</span>';
  if (log) log.innerHTML = '';
}
function renderNimPanel() {
  const pilesEl = document.getElementById('nim-piles');
  const turnEl = document.getElementById('nim-turn');
  const takeEl = document.getElementById('nim-take-btns');
  const logEl = document.getElementById('nim-log');
  if (!pilesEl || !turnEl || !takeEl || !logEl) return;

  if (!nimView(rpgView)) { resetNimPanel(); return; }
  const v = rpgView;
  const selectionKey = [roomId, myStone, actionVersion, moveSeq, v.piles.join(',')].join(':');
  if (selectionKey !== nimSelectionKey) {
    nimSelectedPile = null;
    nimSelectionKey = selectionKey;
  }
  const myTurn = gameState === 'PLAYING' && !v.over && currentTurn === myStone && myId !== 'SPECTATOR';
  const unoPending = v.unoPendingSide === myStone;
  const drawnPending = v.drawnPendingSide === myStone;
  // 三堆石子
  pilesEl.innerHTML = v.piles.map(function (n, i) {
    const selectable = myTurn && n > 0;
    const cls = 'nim-pile'
      + (selectable ? ' selectable' : '')
      + (nimSelectedPile === i ? ' selected' : '')
      + (n === 0 ? ' empty' : '');
    // 用小圆点表示剩余石子，超过 10 颗只显示数量
    const dots = n <= 10 ? '●'.repeat(n) : '●'.repeat(10) + '…';
    return '<div class="' + cls + '" data-pile="' + i + '">' +
      '<div class="nim-pile-label">第 ' + (i + 1) + ' 堆</div>' +
      '<div class="nim-count">' + n + '</div>' +
      '<div class="nim-stones">' + dots + '</div>' +
    '</div>';
  }).join('');

  // 观战者 myStone=0，myTurn 永远 false。原来会显示「等待对手取子…」，
  // 从观战者角度这句话没有意义（他没有「对手」）。改为点明轮到谁。
  const isSpectator = myId === 'SPECTATOR' || myStone === 0;
  turnEl.className = 'nim-turn' + (myTurn ? ' my-turn' : '');
  if (v.over) {
    turnEl.textContent = '本局结束';
  } else if (isSpectator) {
    const who = v.players && v.players.find(p => p.side === v.turn);
    turnEl.textContent = '观战中 · 轮到 ' + (who ? who.name : ('第 ' + v.turn + ' 方'))
      + '（剩余 ' + v.total + ' 颗）';
  } else {
    turnEl.textContent = myTurn
      ? '你的回合：选一堆，再选拿走的数量'
      : '等待对手取子…（剩余 ' + v.total + ' 颗）';
  }

  // 拿走数量按钮：选中某堆后，1..该堆数量
  if (isSpectator) {
    // 观战者不能取子，不要显示操作引导
    takeEl.innerHTML = '<span style="color:#555;font-size:0.72rem">观战中不可操作</span>';
  } else if (!myTurn || nimSelectedPile === null || nimSelectedPile < 0 || v.piles[nimSelectedPile] <= 0) {
    takeEl.innerHTML = '<span style="color:#555;font-size:0.72rem">先点一堆石子</span>';
  } else {
    const max = v.piles[nimSelectedPile];
    let html = '';
    for (let k = 1; k <= max; k++) {
      html += '<button class="nim-take" data-take="' + k + '">' + k + '</button>';
    }
    takeEl.innerHTML = html;
  }

  logEl.innerHTML = (v.log || []).map(function (line) {
    return '<div>' + escHtml(line) + '</div>';
  }).join('');
  logEl.scrollTop = logEl.scrollHeight;
}

// 点堆 -> 选中；点数量 -> 出招
document.getElementById('nim-piles').addEventListener('click', function (e) {
  const el = e.target.closest ? e.target.closest('.nim-pile') : null;
  if (!el || !el.classList.contains('selectable')) return;
  const idx = parseInt(el.dataset.pile, 10);
  if (isNaN(idx)) return;
  nimSelectedPile = (nimSelectedPile === idx) ? null : idx;
  drawBoard();
});

document.getElementById('nim-take-btns').addEventListener('click', function (e) {
  const btn = e.target.closest ? e.target.closest('.nim-take') : null;
  if (!btn || btn.disabled) return;
  const take = parseInt(btn.dataset.take, 10);
  if (isNaN(take) || nimSelectedPile === null) return;
  // 复用 MOVE 通道：row = 堆号，col = 拿走数量
  sendMove(nimSelectedPile, take);
  nimSelectedPile = null;
});

// ============================================================
// 答题对战面板
// ============================================================
function quizPlayerView(value) {
  if (!diceGemRecord(value) || !diceGemInt(value.side, 1, 2) || typeof value.name !== 'string'
      || !diceGemInt(value.score, 0, 1000000) || !diceGemInt(value.streak, 0, 100)
      || typeof value.answered !== 'boolean') return false;
  return value.choice === undefined || value.choice === null || diceGemInt(value.choice, 0, 3);
}
function quizView(value) {
  if (!diceGemRecord(value) || value.kind !== 'QUIZ' || !diceGemInt(value.turn, 1, 2)
      || typeof value.over !== 'boolean' || typeof value.revealed !== 'boolean'
      || !diceGemInt(value.round, 1, 8) || !diceGemInt(value.totalRounds, 1, 8)
      || !(value.winner === undefined || value.winner === null || diceGemInt(value.winner, 1, 2))
      || !(value.correctIndex === undefined || value.correctIndex === null || diceGemInt(value.correctIndex, 0, 3))
      || !Array.isArray(value.players) || value.players.length !== 2 || !value.players.every(quizPlayerView)
      || new Set(value.players.map(player => player.side)).size !== 2
      || (value.lastCorrect !== undefined && value.lastCorrect !== null && !diceGemInt(value.lastCorrect, 0, 3))
      || (value.lastChoices !== undefined && (!Array.isArray(value.lastChoices) || value.lastChoices.length !== 2
        || !value.lastChoices.every(choice => diceGemInt(choice, 0, 3))))
      || (value.log !== undefined && (!Array.isArray(value.log) || !value.log.every(line => typeof line === 'string')))) return false;
  if (value.question !== undefined) {
    if (!diceGemRecord(value.question) || typeof value.question.category !== 'string'
        || typeof value.question.text !== 'string' || value.question.text.length === 0
        || !Array.isArray(value.question.options) || value.question.options.length !== 4
        || !value.question.options.every(option => typeof option === 'string' && option.length > 0)) return false;
  } else if (!value.over) return false;
  if (value.revealed && !(diceGemInt(value.correctIndex, 0, 3) || (!value.question && value.over))) return false;
  if (!value.revealed) {
    if (value.correctIndex !== undefined && value.correctIndex !== null) return false;
    const viewerSide = myId === 'SPECTATOR' ? 0 : myStone;
    if (value.players.some(player => player.side !== viewerSide && player.choice !== undefined && player.choice !== null)) return false;
  }
  return true;
}
function resetQuizPanel(message = '等待答题状态…') {
  const progress = document.getElementById('quiz-progress');
  const score = document.getElementById('quiz-score');
  const question = document.getElementById('quiz-question');
  const options = document.getElementById('quiz-options');
  const status = document.getElementById('quiz-status');
  const log = document.getElementById('quiz-log');
  if (progress) progress.textContent = message;
  if (score) score.textContent = '';
  if (question) question.textContent = '正在等待服务器同步';
  if (options) options.innerHTML = '';
  if (status) { status.textContent = '正在等待服务器同步'; status.className = 'quiz-status'; }
  if (log) log.innerHTML = '';
}
function renderQuizPanel() {
  const progressEl = document.getElementById('quiz-progress');
  const scoreEl = document.getElementById('quiz-score');
  const qEl = document.getElementById('quiz-question');
  const optsEl = document.getElementById('quiz-options');
  const statusEl = document.getElementById('quiz-status');
  const logEl = document.getElementById('quiz-log');
  if (!progressEl || !scoreEl || !qEl || !optsEl || !statusEl || !logEl) return;
  if (!quizView(rpgView)) { resetQuizPanel(); return; }
  const v = rpgView;
  const mine = v.players.find(function (p) { return p.side === myStone; });
  const foe = v.players.find(function (p) { return p.side !== myStone; });

  // 题号 + 主题：主题让玩家知道「这局在考什么」，也避免同主题连出时显得重复
  const cat = (v.question && v.question.category) ? ' · ' + v.question.category : '';
  progressEl.textContent = '第 ' + v.round + ' / ' + v.totalRounds + ' 题' + cat;
  scoreEl.textContent = (v.players[0] ? v.players[0].score : 0) + ' 分'
    + (v.players[0] && v.players[0].streak ? ' · 连击 ' + v.players[0].streak : '')
    + '  :  ' + (v.players[1] ? v.players[1].score : 0) + ' 分'
    + (v.players[1] && v.players[1].streak ? ' · 连击 ' + v.players[1].streak : '');

  if (v.question) {
    qEl.textContent = v.question.text;
  } else {
    qEl.textContent = v.over ? '全部题目已答完' : '等待出题…';
  }

  const revealed = !!v.revealed;
  const myAnswered = !!(mine && mine.answered);
  const canAnswer = gameState === 'PLAYING' && !v.over && !myAnswered
    && myStone > 0 && myId !== 'SPECTATOR';

  const opts = (v.question && v.question.options) || [];
  const letters = ['A', 'B', 'C', 'D'];
  optsEl.innerHTML = opts.map(function (text, i) {
    let cls = 'quiz-opt';
    // 揭晓后：正确答案标绿；自己选错的标红；其余淡化
    if (revealed) {
      if (v.correctIndex === i) cls += ' correct';
      else if (mine && mine.choice === i) cls += ' wrong';
      else cls += ' dim';
    } else if (mine && mine.choice === i) {
      cls += ' mine';
    }
    const disabled = (!canAnswer) ? ' disabled' : '';
    return '<button class="' + cls + '" data-opt="' + i + '"' + disabled + '>' +
      '<span class="tag">' + letters[i] + '</span><span>' + escHtml(text) + '</span></button>';
  }).join('');

  // 当前题提交状态与上一题结果分开，下一题可立即作答。
  const isSpectator = myId === 'SPECTATOR' || myStone === 0;
  let status = '';
  if (isSpectator) {
    if (v.over) status = '本局结束';
    else if (revealed) {
      status = '已揭晓' + (v.correctIndex != null
        ? '（正确答案：' + letters[v.correctIndex] + '）' : '');
    } else {
      const pendingNames = v.players.filter(p => !p.answered).map(p => p.name);
      const answeredNames = v.players.filter(p => p.answered).map(p => p.name);
      status = answeredNames.length > 0
        ? ('观战中 · ' + answeredNames.join('、') + ' 已作答，等待 ' + pendingNames.join('、'))
        : ('观战中 · 双方同时作答');
    }
  } else if (v.over) status = '本局结束';
  else if (revealed) status = '已揭晓' + (v.correctIndex != null
    ? '（正确答案：' + letters[v.correctIndex] + '）' : '');
  else if (myAnswered) status = '你已作答，等待对手…';
  else if (canAnswer) status = foe && foe.answered ? '对手已作答，等你选择' : '请选择你的答案';
  else status = '等待中…';
  if (!v.over && v.lastCorrect != null) status += ' · 上一题答案：' + letters[v.lastCorrect];
  if (statusEl) {
    statusEl.textContent = status;
    statusEl.className = 'quiz-status' + (canAnswer ? ' my-turn' : '');
  }

  if (logEl) {
    logEl.innerHTML = (v.log || []).map(function (line) {
      return '<div>' + escHtml(line) + '</div>';
    }).join('');
    logEl.scrollTop = logEl.scrollHeight;
  }
}

// 骰子竞速的两个暗选窗口分别以服务端 legalActions 与 actionVersion 为准。
function diceGemRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
function diceGemInt(value, min = Number.MIN_SAFE_INTEGER, max = Number.MAX_SAFE_INTEGER) {
  return Number.isInteger(value) && value >= min && value <= max;
}
function diceGemNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}
function diceRacePlayerView(value) {
  if (!diceGemRecord(value) || !diceGemInt(value.side, 1, 8) || typeof value.name !== 'string'
      || !diceGemNumber(value.score) || typeof value.active !== 'boolean'
      || typeof value.answered !== 'boolean' || typeof value.shieldAvailable !== 'boolean') return false;
  const validDice = key => value[key] === undefined || (Array.isArray(value[key])
    && value[key].length <= 2 && value[key].every(face => diceGemInt(face, 0, 6)));
  return validDice('dice') && validDice('lastDice')
    && ['choice', 'decision', 'lastChoice', 'lastDecision', 'lastRoundScore', 'pendingScore', 'lastRoll', 'lastPush']
      .every(key => value[key] === undefined || diceGemNumber(value[key]));
}
function diceRaceView(value) {
  return diceGemRecord(value) && value.kind === 'DICE_RACE'
    && (value.phase === 'CHOOSE' || value.phase === 'PRESS' || value.phase === 'OVER')
    && diceGemInt(value.round, 1, 6) && diceGemInt(value.totalRounds, 1, 6)
    && typeof value.over === 'boolean' && Array.isArray(value.legalActions)
    && value.legalActions.every(action => diceGemInt(action, 0, 5))
    && Array.isArray(value.players) && value.players.length >= 2 && value.players.length <= 8
    && value.players.every(diceRacePlayerView)
    && (value.log === undefined || (Array.isArray(value.log) && value.log.every(line => typeof line === 'string')));
}
function resetDiceRacePanel(message = '等待竞速状态…') {
  const progress = document.getElementById('dice-progress');
  const score = document.getElementById('dice-score');
  const status = document.getElementById('dice-status');
  const phases = document.getElementById('dice-phases');
  const stakes = document.getElementById('dice-stakes');
  const choices = document.getElementById('dice-choices');
  const players = document.getElementById('dice-players');
  const log = document.getElementById('dice-log');
  if (progress) progress.textContent = message;
  if (score) score.textContent = '';
  if (status) status.textContent = '正在等待服务器同步';
  if (phases) phases.innerHTML = '';
  if (stakes) stakes.innerHTML = '';
  if (choices) choices.innerHTML = '';
  if (players) players.innerHTML = '';
  if (log) log.innerHTML = '';
}
function renderDiceRacePanel() {
  const progress = document.getElementById('dice-progress');
  const score = document.getElementById('dice-score');
  const status = document.getElementById('dice-status');
  const phases = document.getElementById('dice-phases');
  const stakes = document.getElementById('dice-stakes');
  const choicesEl = document.getElementById('dice-choices');
  const playersEl = document.getElementById('dice-players');
  const logEl = document.getElementById('dice-log');
  if (!progress || !score || !status || !phases || !stakes || !choicesEl || !playersEl || !logEl) return;
  if (!diceRaceView(rpgView)) { resetDiceRacePanel(); return; }
  const v = rpgView;
  const pressing = v.phase === 'PRESS';
  const spectator = myId === 'SPECTATOR' || myStone <= 0;
  progress.textContent = '第 ' + v.round + ' / ' + v.totalRounds + ' 轮';
  const me = v.players.find(p => p.side === myStone);
  const legal = v.legalActions || [];
  const waiting = gameState === 'PLAYING' && !v.over && !spectator && me && me.active && !me.answered;
  score.textContent = spectator ? '观战中' : me ? '你的总分 ' + me.score : '';
  phases.innerHTML = '<span class="' + (!pressing && !v.over ? 'is-current' : '')
    + '">01 暗选策略</span><span aria-hidden="true">→</span><span class="' + (pressing ? 'is-current' : '') + '">02 收分 / 加掷</span>';
  const diceFaces = values => (values || []).filter(value => value > 0).map(value =>
    '<span class="dice-face' + (value === 1 ? ' is-one' : '') + '" aria-label="' + value + ' 点">' + ['','⚀','⚁','⚂','⚃','⚄','⚅'][value] + '</span>').join('');
  stakes.innerHTML = pressing
    ? '<div><span class="dice-caption">首骰已揭晓</span><div class="dice-faces">' + (me ? diceFaces(me.dice) : '<b>等待冒险者决定</b>') + '</div></div>'
      + '<div class="dice-pot"><span>本轮待收</span><strong>' + (me?.pendingScore ?? '—') + '<small> 分</small></strong></div>'
      + '<p>加掷 1 颗：2–6 点加分，掷到 1 本轮归零。护盾可保住首骰分。</p>'
    : '<div><span class="dice-caption">' + (v.over ? '竞速结束' : '先选路线，再看时机') + '</span><strong class="dice-intro">'
      + (v.over ? '每一次取舍，都已计入总分' : '这一次，要稳稳拿下还是再搏一把？') + '</strong></div>'
      + '<p>' + (me ? me.shieldAvailable ? '护盾剩余 1 次 · 仅保护冒险成功后的加掷' : '护盾已用完 · 加掷需要承担全部风险' : '策略和加掷决定都在所有人提交后揭晓') + '</p>';
  status.textContent = v.over ? '六轮结束，查看最终排名' : spectator ? pressing ? '观战中 · 等待冒险者提交决定' : '观战中 · 等待玩家暗选策略'
    : waiting ? pressing ? '收下眼前分数，还是再掷一次？每轮最多加掷一次。' : '选择你的策略，所有人提交后一起掷骰'
    : pressing ? me?.choice === 1 && me?.pendingScore > 0 ? '你已决定，等待其他冒险者…' : '本轮无需再操作，等待冒险者决定…' : '你已选好策略，等待其他玩家…';
  const options = pressing
    ? [[3,'收分','保留首骰分，不再冒险'],[4,'加掷','再掷一颗，遇 1 本轮归零'],[5,'护盾加掷',me?.shieldAvailable ? '消耗唯一护盾，遇 1 仍保分' : '本局护盾已使用']]
    : [[0,'稳健','掷 1 颗，点数即得分'],[1,'冒险','掷 2 颗，成功可收分或加掷'],[2,'追击','落后 +3，领先或并列 -1']];
  choicesEl.innerHTML = options.map(([action,label,desc]) => {
    const selected = me && (pressing ? me.decision : me.choice) === action;
    return '<button class="dice-choice' + (selected ? ' mine' : '') + '" data-choice="' + action + '"'
      + (waiting && legal.includes(action) ? '' : ' disabled') + '><strong>' + label + '</strong><small>' + desc + '</small></button>';
  }).join('');
  const labels = ['稳健', '冒险', '追击'];
  playersEl.innerHTML = v.players.map(p => '<div class="dice-racer' + (p.side === myStone ? ' is-you' : '') + (!p.active ? ' is-out' : '') + '">'
    + '<div class="dice-racer-head"><b>' + escHtml(p.name) + (p.side === myStone ? '（你）' : '') + '</b><strong>' + p.score + '<small> 分</small></strong></div>'
    + '<div class="dice-racer-meta"><span>' + (!p.active ? '已退出' : pressing ? labels[p.choice] + ' · 待收 ' + p.pendingScore + ' 分'
      : p.lastRoundScore != null ? '第 ' + v.lastRound + ' 轮 +' + p.lastRoundScore : '准备出发') + '</span><span>' + (p.shieldAvailable ? '护盾 1' : '护盾已用') + '</span></div>'
    + (pressing ? '<div class="dice-racer-roll">' + diceFaces(p.dice) + '<em>' + (!p.active ? '离场' : p.answered ? '已决定 / 无需行动' : '思考中') + '</em></div>'
      : '<div class="dice-racer-roll">' + diceFaces(p.lastDice) + '<em>' + (v.over ? '已结算' : !p.active ? '离场' : p.answered ? '已选策略' : '选择中') + '</em></div>') + '</div>').join('');
  logEl.innerHTML = (v.log || []).map(line => '<div>' + escHtml(line) + '</div>').join('');
  logEl.scrollTop = logEl.scrollHeight;
}

function gemAuctionPlayerView(value) {
  if (!diceGemRecord(value) || !diceGemInt(value.side, 1, 8) || typeof value.name !== 'string'
      || !diceGemNumber(value.coins) || !diceGemNumber(value.gems) || !diceGemNumber(value.baseScore)
      || !diceGemNumber(value.bonusScore) || !diceGemNumber(value.bonusGain)
      || typeof value.active !== 'boolean' || typeof value.answered !== 'boolean'
      || !Array.isArray(value.collection) || value.collection.length !== 3
      || !value.collection.every(count => diceGemInt(count, 0, 100))) return false;
  return ['bid', 'lastBid', 'lastBonus', 'lastRecovered'].every(key => value[key] === undefined || diceGemNumber(value[key]))
    && ['lastWon'].every(key => value[key] === undefined || typeof value[key] === 'boolean');
}
function gemAuctionView(value) {
  return diceGemRecord(value) && value.kind === 'GEM_AUCTION'
    && diceGemInt(value.round, 1, 5) && diceGemInt(value.totalRounds, 1, 5)
    && diceGemInt(value.gemValue, 0, 100) && diceGemInt(value.color, 0, 2)
    && typeof value.colorName === 'string' && typeof value.over === 'boolean'
    && typeof value.revealed === 'boolean' && diceGemInt(value.lastRound, 0, 5)
    && Array.isArray(value.legalActions) && value.legalActions.every(action => diceGemInt(action, 0, 10))
    && Array.isArray(value.lots) && value.lots.length === 5 && value.lots.every(lot => diceGemRecord(lot)
      && diceGemInt(lot.round, 1, 5) && diceGemInt(lot.color, 0, 2) && typeof lot.name === 'string'
      && diceGemInt(lot.value, 0, 100))
    && Array.isArray(value.players) && value.players.length >= 2 && value.players.length <= 8
    && value.players.every(gemAuctionPlayerView)
    && (value.log === undefined || (Array.isArray(value.log) && value.log.every(line => typeof line === 'string')));
}
function resetGemAuctionPanel(message = '等待拍卖状态…') {
  const ids = ['gem-progress', 'gem-score', 'gem-status', 'gem-catalog', 'gem-lot', 'gem-bids', 'gem-players', 'gem-log'];
  const progress = document.getElementById('gem-progress');
  const status = document.getElementById('gem-status');
  if (progress) progress.textContent = message;
  ids.slice(1).forEach(id => { const element = document.getElementById(id); if (element) element.textContent = ''; });
  const bids = document.getElementById('gem-bids');
  if (bids) bids.innerHTML = '';
  if (status) status.textContent = '正在等待服务器同步';
}

function renderGemAuctionPanel() {
  const progress = document.getElementById('gem-progress'), score = document.getElementById('gem-score');
  const status = document.getElementById('gem-status'), bidsEl = document.getElementById('gem-bids');
  const catalogEl = document.getElementById('gem-catalog'), lotEl = document.getElementById('gem-lot');
  const playersEl = document.getElementById('gem-players'), logEl = document.getElementById('gem-log');
  if (!progress || !score || !status || !bidsEl || !catalogEl || !lotEl || !playersEl || !logEl) return;
  if (!gemAuctionView(rpgView)) { resetGemAuctionPanel(); return; }
  const v = rpgView, me = v.players.find(p => p.side === myStone);
  progress.textContent = '第 ' + v.round + ' / ' + v.totalRounds + ' 轮';
  const spectator = myId === 'SPECTATOR' || myStone <= 0;
  const waiting = gameState === 'PLAYING' && !v.over && !spectator && me && me.active && !me.answered;
  const names = ['红宝石','蓝宝石','祖母绿'], classes = ['ruby','sapphire','emerald'];
  const stone = color => '<span class="gem-stone ' + (classes[color] || 'ruby') + '" aria-hidden="true"></span>';
  score.textContent = me ? '你的预算 ' + me.coins + ' / 30 金币' : '观战中 · 出价揭晓后公开';
  catalogEl.innerHTML = v.lots.map(lot => '<li class="'
    + (lot.round < v.round || v.over ? 'is-past' : lot.round === v.round ? 'is-current' : '') + '"'
    + (lot.round === v.round && !v.over ? ' aria-current="step"' : '') + '><small>第 ' + lot.round + ' 轮</small>'
    + stone(lot.color) + '<b>' + names[lot.color] + '</b><span>' + lot.value + ' 分</span></li>').join('');
  lotEl.innerHTML = stone(v.color) + '<div><span class="gem-caption">'
    + (v.over ? '拍卖结束' : '当前拍品') + '</span><h2>' + names[v.color] + '</h2><p>基础 <b>' + v.gemValue
    + '</b> 分' + (!v.over && me ? ' · 你中标可另获 <b>+' + me.bonusGain + '</b> 组合分' : '') + '</p></div>';
  status.textContent = v.over ? '本局结束，排名已包含收藏奖励' : spectator ? '观战中 · 等待全部出价揭晓'
    : !me?.active ? '你已退出本局，其他玩家继续竞拍' : waiting ? '暗选你的出价；弃拍可回收金币，所有人提交后揭晓'
    : me.bid === 0 ? '你已选择弃拍，等待其他玩家揭晓…' : '你已提交出价 ' + me.bid + '，等待其他玩家揭晓…';
  bidsEl.innerHTML = Array.from({length: 11}, (_, i) => '<button class="dice-choice gem-bid'
    + (!v.revealed && me?.bid === i ? ' mine' : '') + (i === 0 ? ' gem-pass' : '') + '" data-bid="' + i + '"'
    + (waiting && (v.legalActions || []).includes(i) ? '' : ' disabled') + '><strong>' + (i === 0 ? '弃拍' : i)
    + '</strong><small>' + (i === 0 ? '回收 ' + Math.min(2,30-(me?.coins ?? 30)) + ' 金币' : '金币') + '</small></button>').join('');
  playersEl.innerHTML = v.players.map(p => '<article class="gem-collector' + (p.side === myStone ? ' is-you' : '') + (!p.active ? ' is-out' : '')
    + '"><div class="gem-collector-head"><b>' + escHtml(p.name) + (p.side === myStone ? '（你）' : '') + '</b><strong>'
    + p.gems + '<small> 分</small></strong></div><div class="gem-score-detail">基础 ' + p.baseScore + ' · 组合 +' + p.bonusScore
    + ' · ' + p.coins + ' 金币</div><div class="gem-inventory">' + names.map((name,color) => '<span>' + stone(color)
    + '<small>' + name + '</small><b>×' + (p.collection?.[color] || 0) + '</b></span>').join('') + '</div><p>'
    + (!p.active ? '已退出' : v.over ? '已结算' : p.answered ? '已提交' : '考虑出价中')
    + (p.lastBid != null ? ' · 上轮' + (p.lastBid === 0 ? '弃拍 / 回收 ' + p.lastRecovered : '出价 ' + p.lastBid + (p.lastWon ? ' / 中标' : ' / 未中标')) : '')
    + (p.lastBonus > 0 ? ' · 组合 +' + p.lastBonus : '') + '</p></article>').join('');
  logEl.innerHTML = (v.log || []).map(line => '<div>' + escHtml(line) + '</div>').join(''); logEl.scrollTop = logEl.scrollHeight;
}

const BOMB_CAT_CARD_TYPES = new Set(['DEFUSE', 'SKIP', 'ATTACK', 'SEE_FUTURE', 'SHUFFLE', 'FAVOR', 'BOMB']);
function bombCatCardView(value) {
  return diceGemRecord(value) && diceGemInt(value.index, 0, 100)
    && typeof value.type === 'string' && BOMB_CAT_CARD_TYPES.has(value.type)
    && typeof value.label === 'string' && typeof value.playable === 'boolean';
}
function bombCatPlayerView(value) {
  if (!diceGemRecord(value) || !diceGemInt(value.side, 1, 8) || typeof value.name !== 'string'
      || !diceGemInt(value.handCount, 0, 100) || typeof value.active !== 'boolean'
      || !diceGemInt(value.extraTurns, 0, 100)) return false;
  return value.hand === undefined || (Array.isArray(value.hand)
    && value.hand.length === value.handCount && value.hand.every(bombCatCardView));
}
function bombCatView(value) {
  return diceGemRecord(value) && value.kind === 'BOMB_CAT'
    && diceGemInt(value.turn, 1, 8) && typeof value.over === 'boolean'
    && (value.winner === null || value.winner === undefined || diceGemInt(value.winner, 1, 8))
    && typeof value.draw === 'boolean' && diceGemInt(value.deckCount, 0, 200)
    && diceGemInt(value.discardCount, 0, 200) && diceGemInt(value.playsLeft, 0, 3)
    && diceGemInt(value.maxPlaysPerTurn, 1, 10) && diceGemInt(value.pendingReinsertSide, 0, 8)
    && diceGemInt(value.peekForSide, 0, 8) && Array.isArray(value.peekCards)
    && value.peekCards.length <= 3 && value.peekCards.every(card => diceGemRecord(card)
      && typeof card.type === 'string' && BOMB_CAT_CARD_TYPES.has(card.type) && typeof card.label === 'string')
    && Array.isArray(value.players) && value.players.length >= 2 && value.players.length <= 8
    && value.players.every(bombCatPlayerView)
    && new Set(value.players.map(player => player.side)).size === value.players.length
    && (value.log === undefined || (Array.isArray(value.log) && value.log.every(line => typeof line === 'string')))
    && (!Array.isArray(value.players.find(player => player.side === myStone)?.hand)
      || value.players.find(player => player.side === myStone).hand.length
        === value.players.find(player => player.side === myStone).handCount);
}
function resetBombCatPanel(message = '等待开局…') {
  const turnEl = document.getElementById('bomb-cat-turn');
  const deckEl = document.getElementById('bomb-cat-deck-count');
  const specialEl = document.getElementById('bomb-cat-special');
  const playersEl = document.getElementById('bomb-cat-players');
  const handEl = document.getElementById('bomb-cat-hand');
  const hintEl = document.getElementById('bomb-cat-hint');
  const drawBtn = document.getElementById('bomb-cat-draw');
  const targetBtn = document.getElementById('bomb-cat-target');
  const targetChoiceEl = document.getElementById('bomb-cat-target-choice');
  const peekEl = document.getElementById('bomb-cat-peek');
  const logEl = document.getElementById('bomb-cat-log');
  bombCatChoice = null;
  if (turnEl) turnEl.textContent = message;
  if (deckEl) deckEl.textContent = '—';
  if (specialEl) { specialEl.hidden = true; specialEl.innerHTML = ''; }
  if (playersEl) playersEl.innerHTML = '';
  if (handEl) handEl.innerHTML = '';
  if (hintEl) hintEl.textContent = '正在等待服务器同步';
  if (drawBtn) drawBtn.disabled = true;
  if (targetBtn) { targetBtn.hidden = true; targetBtn.disabled = true; }
  if (targetChoiceEl) { targetChoiceEl.hidden = true; targetChoiceEl.innerHTML = ''; }
  if (peekEl) { peekEl.hidden = true; peekEl.innerHTML = ''; }
  if (logEl) logEl.innerHTML = '';
}
function renderBombCatPanel() {
  const turnEl = document.getElementById('bomb-cat-turn');
  const deckEl = document.getElementById('bomb-cat-deck-count');
  const specialEl = document.getElementById('bomb-cat-special');
  const playersEl = document.getElementById('bomb-cat-players');
  const handEl = document.getElementById('bomb-cat-hand');
  const hintEl = document.getElementById('bomb-cat-hint');
  const drawBtn = document.getElementById('bomb-cat-draw');
  const targetBtn = document.getElementById('bomb-cat-target');
  const targetChoiceEl = document.getElementById('bomb-cat-target-choice');
  const peekEl = document.getElementById('bomb-cat-peek');
  const logEl = document.getElementById('bomb-cat-log');
  if (!turnEl || !deckEl || !specialEl || !playersEl || !handEl || !hintEl || !drawBtn
      || !targetBtn || !targetChoiceEl || !peekEl || !logEl) return;
  if (!bombCatView(rpgView)) { resetBombCatPanel(); return; }
  const v = rpgView;
  const me = v.players.find(p => p.side === myStone);
  const current = v.players.find(p => p.side === v.turn);
  const myTurn = gameState === 'PLAYING' && !v.over && v.turn === myStone && myId !== 'SPECTATOR';
  const reinserting = v.pendingReinsertSide > 0;
  const iMustReinsert = reinserting && v.pendingReinsertSide === myStone;
  const noPlaysLeft = myTurn && Number(v.playsLeft || 0) <= 0;
  turnEl.textContent = v.over ? '对局结束'
    : reinserting ? (iMustReinsert ? '拆弹器生效：秘密选择炸弹位置' : '等待玩家秘密放回炸弹')
    : myTurn ? '你的回合 · 可连续出牌' : '轮到 ' + ((current && current.name) || '玩家');
  deckEl.textContent = v.deckCount + ' 张';
  specialEl.hidden = !reinserting;
  specialEl.innerHTML = reinserting
    ? (iMustReinsert
      ? '<strong>把炸弹放回哪里？</strong><div><button data-reinsert="110">牌库顶</button><button data-reinsert="111">牌库中间</button><button data-reinsert="112">牌库底部</button></div>'
      : '<strong>对手正在拆弹</strong><span>放回位置不会公开</span>')
    : '';
  playersEl.innerHTML = v.players.map(p =>
    '<div class="bomb-cat-player ' + (p.side === myStone ? 'is-you ' : '') + (p.active ? '' : 'is-out ') + (p.side === v.turn && !v.over ? 'is-turn' : '') + '">'
      + '<span>' + escHtml(p.name) + '</span><strong>' + p.handCount + '<small> 张</small></strong>'
      + '<em>' + (!p.active ? '已出局' : p.extraTurns > 0 ? '额外回合 ×' + p.extraTurns : p.side === v.turn && !v.over ? '行动中' : '等待') + '</em>'
    + '</div>'
  ).join('');
  const hand = (me && me.hand) || [];
  const choiceVersion = roomId + ':' + actionVersion + ':' + moveSeq;
  if (bombCatChoice && (!myTurn || bombCatChoice.version !== choiceVersion
      || !hand.some(c => c.index === bombCatChoice.index && c.type === 'FAVOR' && c.playable))) {
    bombCatChoice = null;
  }
  handEl.innerHTML = hand.map(c => {
    const isDefuse = c.type === 'DEFUSE';
    return '<button type="button" class="bomb-cat-card bomb-cat-' + c.type.toLowerCase()
      + (bombCatChoice?.index === c.index ? ' is-selected' : '') + '" data-bomb-index="' + c.index + '"'
      + (!c.playable || !myTurn || reinserting || v.over ? ' disabled' : '') + '>'
      + '<span>' + escHtml(bombCatGlyph(c.type)) + '</span><strong>' + escHtml(c.label) + '</strong>'
      + (isDefuse ? '<small>保护一次</small>' : '') + '</button>';
  }).join('');
  handEl.querySelectorAll('[data-bomb-index]').forEach(button => button.onclick = () => {
    const index = Number(button.dataset.bombIndex);
    const card = hand.find(c => c.index === index);
    if (!card || !card.playable || card.type === 'DEFUSE' || !myTurn || reinserting) return;
    if (card.type === 'FAVOR') {
      chooseBombCatTarget();
      return;
    }
    sendBombCatAction(index);
  });
  const peek = v.peekForSide === myStone ? (v.peekCards || []) : [];
  peekEl.hidden = !peek.length;
  peekEl.innerHTML = peek.length
    ? '<div><strong>你看到的牌库顶</strong><span>下一张</span></div><div class="bomb-cat-peek-cards">'
      + peek.map((c, index) => '<span class="bomb-cat-peek-card">' + (index + 1) + ' · ' + escHtml(c.label) + '</span>').join('')
      + '</div>'
    : '';
  hintEl.textContent = v.over ? '本局已结束'
    : iMustReinsert ? '先选择炸弹放回位置'
    : noPlaysLeft ? '本回合行动次数已用完，请抽一张结束回合'
    : myTurn ? '出牌后仍轮到你；抽牌才会结束回合'
    : '等待其他玩家行动';
  drawBtn.disabled = !myTurn || reinserting || v.over;
  targetBtn.hidden = !myTurn || reinserting || noPlaysLeft || !!bombCatChoice
    || !hand.some(c => c.type === 'FAVOR' && c.playable);
  if (targetChoiceEl) {
    targetChoiceEl.hidden = !bombCatChoice;
    targetChoiceEl.innerHTML = '';
    if (bombCatChoice) {
      const candidates = (v.players || []).filter(p => p.side !== myStone && p.active && p.handCount > 0);
      targetChoiceEl.innerHTML = '<p>选择一位仍在场、且有手牌的玩家偷取一张牌</p><div class="bomb-cat-target-options">'
        + candidates.map(p => '<button type="button" data-bomb-target="' + p.side + '">'
          + p.side + ' 号 · ' + escHtml(p.name) + ' · ' + p.handCount + ' 张</button>').join('')
        + '<button type="button" id="bomb-cat-cancel-target">取消</button></div>';
      const cancel = () => {
        const index = bombCatChoice?.index;
        bombCatChoice = null;
        renderBombCatPanel();
        handEl.querySelector('[data-bomb-index="' + index + '"]')?.focus({ preventScroll: true });
      };
      targetChoiceEl.querySelector('#bomb-cat-cancel-target')?.addEventListener('click', cancel);
      targetChoiceEl.onkeydown = event => {
        if (event.key === 'Escape') { event.preventDefault(); cancel(); }
      };
      targetChoiceEl.querySelectorAll('[data-bomb-target]').forEach(button => button.addEventListener('click', () => {
        if (!bombCatChoice || bombCatChoice.version !== roomId + ':' + actionVersion + ':' + moveSeq) {
          bombCatChoice = null;
          renderBombCatPanel();
          return;
        }
        submitBombCatFavor(bombCatChoice.index, Number(button.dataset.bombTarget));
      }));
      targetChoiceEl.querySelector('button')?.focus({ preventScroll: true });
      targetChoiceEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }
  logEl.innerHTML = (v.log || []).map(line => '<div>' + escHtml(line) + '</div>').join('');
  logEl.scrollTop = logEl.scrollHeight;
}

function bombCatGlyph(type) {
  return ({DEFUSE:'✚', SKIP:'⏭', ATTACK:'⚔', SEE_FUTURE:'🔮', SHUFFLE:'🔀', FAVOR:'🫳', BOMB:'💣'})[type] || '?';
}

// ============================================================
// 斗地主：叫地主 + 多选牌 + 出牌/过牌
// ============================================================
let doudizhuSelected = new Set();
let doudizhuSelectionKey = '';

function doudizhuDisplayLabel(value) {
  if (value === 16) return '小王';
  if (value === 17) return '大王';
  if (value === 15) return '2';
  if (value === 14) return 'A';
  if (value === 13) return 'K';
  if (value === 12) return 'Q';
  if (value === 11) return 'J';
  return String(value);
}

function doudizhuCardView(value, index) {
  return diceGemRecord(value) && value.index === index
    && diceGemInt(value.value, 3, 17) && typeof value.label === 'string';
}
function doudizhuPlayerView(value) {
  if (!diceGemRecord(value) || !diceGemInt(value.side, 1, 3) || typeof value.name !== 'string'
      || !diceGemInt(value.handCount, 0, 20) || typeof value.landlord !== 'boolean'
      || !diceGemInt(value.bid, 0, 3)) return false;
  return value.hand === undefined || (Array.isArray(value.hand) && value.hand.length === value.handCount
    && value.hand.every((card, index) => doudizhuCardView(card, index)));
}
function doudizhuView(value) {
  if (!diceGemRecord(value) || value.kind !== 'DOUDIZHU'
      || !diceGemInt(value.turn, 1, 3) || typeof value.over !== 'boolean'
      || !(value.winner === null || value.winner === undefined || diceGemInt(value.winner, 0, 3))
      || typeof value.bidding !== 'boolean' || !diceGemInt(value.landlord, 0, 3)
      || !diceGemInt(value.highestBid, 0, 3) || !diceGemInt(value.multiplier, 1, 1000000000)
      || !Array.isArray(value.lastPlay) || value.lastPlay.length > 20
      || !value.lastPlay.every(card => diceGemInt(card, 3, 17))
      || !(value.lastPlaySide === null || value.lastPlaySide === undefined || diceGemInt(value.lastPlaySide, 0, 3))
      || !(value.lastCombo === null || value.lastCombo === undefined || typeof value.lastCombo === 'string')
      || (value.availableBids !== undefined && (!Array.isArray(value.availableBids)
        || !value.availableBids.every(bid => diceGemInt(bid, 1, 3))))
      || (value.remainingByRank !== undefined && (!diceGemRecord(value.remainingByRank)
        || !Object.values(value.remainingByRank).every(count => diceGemInt(count, 0, 8))))
      || (value.bottom !== undefined && (!Array.isArray(value.bottom) || value.bottom.length > 3
        || !value.bottom.every(card => diceGemInt(card, 3, 17))))
      || !Array.isArray(value.players) || value.players.length !== 3
      || !value.players.every(doudizhuPlayerView)
      || new Set(value.players.map(player => player.side)).size !== 3
      || (value.hintIndices !== undefined && (!Array.isArray(value.hintIndices)
        || !value.hintIndices.every(index => diceGemInt(index, 0, 20))))
      || (value.hintPass !== undefined && typeof value.hintPass !== 'boolean')
      || (value.log !== undefined && (!Array.isArray(value.log) || !value.log.every(line => typeof line === 'string')))) return false;
  const me = myId === 'SPECTATOR' || myStone <= 0 ? undefined : value.players.find(player => player.side === myStone);
  const hints = Array.isArray(value.hintIndices) ? value.hintIndices : [];
  if (myStone > 0 && myId !== 'SPECTATOR'
      && (!me || !Array.isArray(me.hand) || hints.some(index => index >= me.hand.length))) return false;
  return true;
}
function resetDoudizhuPanel(message = '等待牌桌状态…') {
  doudizhuSelected = new Set();
  doudizhuSelectionKey = '';
  const ids = ['ddz-status', 'ddz-multiplier', 'ddz-bottom', 'ddz-counts', 'ddz-players',
    'ddz-table', 'ddz-hand', 'ddz-hint', 'ddz-log'];
  ids.forEach(id => { const element = document.getElementById(id); if (element) element.textContent = ''; });
  const status = document.getElementById('ddz-status');
  const multi = document.getElementById('ddz-multiplier');
  const bottom = document.getElementById('ddz-bottom');
  const table = document.getElementById('ddz-table');
  const hint = document.getElementById('ddz-hint');
  const bids = document.getElementById('ddz-bids');
  if (status) status.textContent = message;
  if (multi) multi.textContent = '×—';
  if (bottom) bottom.textContent = '等待服务端同步';
  if (table) table.innerHTML = '';
  if (hint) hint.textContent = '正在等待服务器同步';
  if (bids) { bids.hidden = true; bids.innerHTML = ''; }
  ['ddz-play', 'ddz-pass', 'ddz-hint-btn'].forEach(id => {
    const button = document.getElementById(id);
    if (button) button.disabled = true;
  });
}

function renderDoudizhuPanel() {
  const statusEl = document.getElementById('ddz-status');
  const multiEl = document.getElementById('ddz-multiplier');
  const bottomEl = document.getElementById('ddz-bottom');
  const countsEl = document.getElementById('ddz-counts');
  const playersEl = document.getElementById('ddz-players');
  const tableEl = document.getElementById('ddz-table');
  const handEl = document.getElementById('ddz-hand');
  const hintEl = document.getElementById('ddz-hint');
  const bidsEl = document.getElementById('ddz-bids');
  const playBtn = document.getElementById('ddz-play');
  const passBtn = document.getElementById('ddz-pass');
  const hintBtn = document.getElementById('ddz-hint-btn');
  const logEl = document.getElementById('ddz-log');
  if (!statusEl || !multiEl || !bottomEl || !playersEl || !tableEl || !handEl || !hintEl
      || !bidsEl || !playBtn || !passBtn || !hintBtn || !logEl) return;
  if (!doudizhuView(rpgView)) { resetDoudizhuPanel(); return; }
  const v = rpgView;
  const me = v.players.find(p => p.side === myStone);
  const current = v.players.find(p => p.side === v.turn);
  const myTurn = gameState === 'PLAYING' && !v.over && v.turn === myStone && myId !== 'SPECTATOR';
  const bidding = v.bidding === true;
  const hand = (me && me.hand) || [];
  const selectionKey = [roomId, myStone, actionVersion, moveSeq,
    hand.map(card => card.index + '.' + card.value).join(',')].join(':');
  if (selectionKey !== doudizhuSelectionKey) {
    doudizhuSelected = new Set();
    doudizhuSelectionKey = selectionKey;
  }
  statusEl.textContent = v.over ? '本局结束'
    : bidding ? (myTurn ? '轮到你叫地主' : '等待 ' + ((current && current.name) || '玩家') + ' 叫地主')
    : myTurn ? '你的回合' : '轮到 ' + ((current && current.name) || '玩家');
  multiEl.textContent = '×' + (v.multiplier || 1);
  const bottom = v.bottom || [];
  bottomEl.textContent = bottom.length
    ? '底牌：' + bottom.map(doudizhuDisplayLabel).join(' ')
    : '底牌将在叫地主结束后公开';
  if (countsEl) {
    const counts = v.remainingByRank || {};
    countsEl.innerHTML = Object.keys(counts)
      .filter(label => ['2', 'A', 'K', 'Q', 'J', '小王', '大王'].includes(label))
      .map(label => '<span class="' + (counts[label] === 0 ? 'is-gone' : '') + '">' + escHtml(label) + ' · ' + counts[label] + '</span>')
      .join('');
  }
  playersEl.innerHTML = v.players.map(p =>
    '<div class="doudizhu-player ' + (p.side === myStone ? 'is-you ' : '')
      + (p.side === v.turn && !v.over ? 'is-turn' : '') + '">'
      + '<span>' + escHtml(p.name) + (p.landlord ? ' · 地主' : ' · 农民') + '</span>'
      + '<strong>' + p.handCount + '<small> 张</small></strong>'
      + '<em>' + (p.bid ? '叫 ' + p.bid + ' 分' : (bidding ? '等待叫分' : '未叫')) + '</em>'
      + '</div>'
  ).join('');
  const table = v.lastPlay || [];
  tableEl.innerHTML = v.lastCombo
    ? '<span class="doudizhu-table-label">' + escHtml(v.lastCombo) + '</span>'
      + table.map(value => '<span class="doudizhu-card is-played"><strong>' + escHtml(doudizhuDisplayLabel(value)) + '</strong></span>').join('')
    : '<span class="doudizhu-table-label">自由出牌</span>';
  handEl.innerHTML = hand.map(c => {
    const selected = doudizhuSelected.has(c.index);
    const face = c.value === 16 ? '王' : c.value === 17 ? '大' : doudizhuDisplayLabel(c.value);
    return '<button class="doudizhu-card ' + (selected ? 'is-selected ' : '')
      + (c.value >= 16 ? 'is-red' : '') + '" data-ddz-index="' + c.index + '"'
      + (!myTurn || bidding || v.over ? ' disabled' : '') + '>'
      + '<strong>' + escHtml(face) + '</strong>'
      + (c.value === 16 ? '<small>小</small>' : c.value === 17 ? '<small>王</small>' : '') + '</button>';
  }).join('');
  handEl.querySelectorAll('[data-ddz-index]').forEach(button => button.onclick = () => {
    const index = Number(button.dataset.ddzIndex);
    if (doudizhuSelected.has(index)) doudizhuSelected.delete(index);
    else doudizhuSelected.add(index);
    renderDoudizhuPanel();
  });
  const bidOptions = bidding ? (v.availableBids || [1, 2, 3].filter(b => b > (v.highestBid || 0))) : [];
  bidsEl.hidden = !bidding || !myTurn;
  bidsEl.innerHTML = bidding && myTurn
    ? bidOptions.map(bid => '<button data-ddz-bid="' + bid + '">叫 ' + bid + ' 分</button>').join('')
      + '<button data-ddz-bid="102">不叫</button>'
    : '';
  bidsEl.querySelectorAll('[data-ddz-bid]').forEach(button => button.onclick = () => {
    send({ type: 'MOVE', action: Number(button.dataset.ddzBid), moveSeq });
  });
  hintEl.textContent = v.over ? '本局已结束'
    : bidding ? '选择叫分；三家都不叫会重新发牌'
    : myTurn ? (v.hintPass === true && v.lastCombo ? '建议不出：可点击“过牌”，也可自行选择合法牌'
      : v.lastCombo ? '选择能压过场上牌型的牌' : '自由出牌：选择任意合法牌型')
    : '等待其他玩家行动';
  if (playBtn) playBtn.disabled = !myTurn || bidding || doudizhuSelected.size === 0;
  if (passBtn) passBtn.disabled = !myTurn || bidding || !v.lastCombo;
  if (hintBtn) hintBtn.disabled = !myTurn || bidding || !(v.hintIndices || []).length;
  logEl.innerHTML = (v.log || []).map(line => '<div>' + escHtml(line) + '</div>').join('');
  logEl.scrollTop = logEl.scrollHeight;
}

function playDoudizhuSelection() {
  if (currentGameType !== 'DOUDIZHU' || gameState !== 'PLAYING' || myId === 'SPECTATOR') return;
  if (!doudizhuSelected.size) return;
  const indices = Array.from(doudizhuSelected).sort((a, b) => a - b);
  send({ type: 'MOVE', handIndices: indices.join(','), moveSeq });
  doudizhuSelected = new Set();
}

function passDoudizhu() {
  if (currentGameType !== 'DOUDIZHU' || gameState !== 'PLAYING' || myId === 'SPECTATOR') return;
  send({ type: 'MOVE', action: 100, moveSeq });
}

/** 提示只在本人视角存在；不自动出牌，只帮玩家选好推荐的手牌。 */
function hintDoudizhu() {
  const v = rpgView;
  const indices = v && Array.isArray(v.hintIndices) ? v.hintIndices : [];
  if (!indices.length) return;
  doudizhuSelected = new Set(indices);
  renderDoudizhuPanel();
}

function sendBombCatAction(action) {
  if (currentGameType !== 'BOMB_CAT' || gameState !== 'PLAYING' || myId === 'SPECTATOR') return;
  send({ type: 'MOVE', action, moveSeq });
}

function chooseBombCatTarget() {
  const v = rpgView;
  const me = v && v.players && v.players.find(p => p.side === myStone);
  if (!me || Number(v.playsLeft || 0) <= 0 || !(me.hand || []).some(c => c.type === 'FAVOR' && c.playable)) return;
  const candidates = (v.players || []).filter(p => p.side !== myStone && p.active && p.handCount > 0);
  if (!candidates.length) {
    setStatusMsg('没有可偷牌的玩家', 'waiting');
    return;
  }
  const index = me.hand.find(c => c.type === 'FAVOR' && c.playable).index;
  if (candidates.length === 1) {
    submitBombCatFavor(index, candidates[0].side);
    return;
  }
  bombCatChoice = { index, version: roomId + ':' + actionVersion + ':' + moveSeq };
  renderBombCatPanel();
}

function submitBombCatFavor(index, target) {
  const v = rpgView;
  const me = v && v.players && v.players.find(p => p.side === myStone);
  const candidate = v && (v.players || []).find(p => p.side === target && p.side !== myStone && p.active && p.handCount > 0);
  const card = me && (me.hand || []).find(c => c.index === index && c.type === 'FAVOR' && c.playable);
  if (currentGameType !== 'BOMB_CAT' || gameState !== 'PLAYING' || myId === 'SPECTATOR'
      || !candidate || !card || Number(v.playsLeft || 0) <= 0) return;
  bombCatChoice = null;
  send({ type: 'MOVE', action: index, targetSide: 2, targetIndex: target, moveSeq });
  renderBombCatPanel();
}

document.getElementById('bomb-cat-special').addEventListener('click', function (e) {
  const button = e.target.closest ? e.target.closest('[data-reinsert]') : null;
  if (!button) return;
  sendBombCatAction(Number(button.dataset.reinsert));
});

document.getElementById('gem-bids').addEventListener('click', function (e) {
  const btn = e.target.closest ? e.target.closest('.gem-bid') : null;
  if (!btn || btn.disabled) return;
  const bid = parseInt(btn.dataset.bid, 10); if (!isNaN(bid)) sendAction(bid);
});

document.getElementById('dice-choices').addEventListener('click', function (e) {
  const btn = e.target.closest ? e.target.closest('.dice-choice') : null;
  if (!btn || btn.disabled) return;
  const choice = parseInt(btn.dataset.choice, 10);
  if (!isNaN(choice)) sendAction(choice);
});

// 选项点击 -> 按选项下标提交（action 通道）
document.getElementById('quiz-options').addEventListener('click', function (e) {
  const btn = e.target.closest ? e.target.closest('.quiz-opt') : null;
  if (!btn || btn.disabled) return;
  const idx = parseInt(btn.dataset.opt, 10);
  if (!isNaN(idx)) sendAction(idx);
});

// 从消息 data 里提取非棋盘玩法的状态快照
function applyViewData(dataStr) {
  try {
    const data = JSON.parse(dataStr);
    if (data && data.view) rpgView = data.view;
    if (data && data.timers) {
      timerData = data.timers;
      if (data.timers.connectionState) updateConnectionState(data.timers.connectionState, roomId);
    }
    if (data && data.actionVersion) actionVersion = data.actionVersion;
    return data;
  } catch (e) {
    return null;
  }
}

// 落子预览
canvas.addEventListener('mousemove', function(e) {
  if (gameState !== 'PLAYING' || currentTurn !== myStone) return;
  // 暗棋没有落子预览；背面棋子点击就是翻子，避免鼠标移动把提示画成幽灵子。
  if (currentGameType === 'DARK_CHESS') return;
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  const mx = (e.clientX - rect.left) * scaleX;
  const my = (e.clientY - rect.top) * scaleY;
  const hit = mod().hitTest(mx, my, board);
  drawBoard();
  // 经 normalizeMove 换算成真实落点（四子棋会把任意格吸附到该列重力落点）
  const target = hit ? normalizeMove(hit) : null;
  if (target && mod().isLegal(board, target.row, target.col, myStone, rpgView)) {
    mod().drawGhost(ctx, target.row, target.col, myStone);
  }
});

canvas.addEventListener('mouseleave', drawBoard);

canvas.addEventListener('focus', function () {
  updateBoardKeyboardStatus();
  drawBoard();
});
canvas.addEventListener('blur', drawBoard);

canvas.addEventListener('keydown', function (e) {
  const m = mod();
  if (!m.keyboardGrid || !keyboardCursor || replayMode) return;
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
    e.preventDefault();
    const next = moveBoardKeyboardCursor(e.key, m);
    if (next.row === keyboardCursor.row && next.col === keyboardCursor.col) return;
    keyboardCursor = next;
    drawBoard();
    return;
  }
  if (e.key !== 'Enter' && e.key !== ' ') return;
  e.preventDefault();
  if (e.repeat || gameState !== 'PLAYING' || currentTurn !== myStone
      || myStone <= 0 || myId === 'SPECTATOR' || replayMode) return;
  const point = boardKeyboardPoint(keyboardCursor.row, keyboardCursor.col, m);
  if (!point) return;
  const rect = canvas.getBoundingClientRect();
  tryMoveFromPixel(
    rect.left + point.x * rect.width / canvas.width,
    rect.top + point.y * rect.height / canvas.height
  );
});

// Touch support for mobile — 区分点击和滑动
let touchStartX = 0, touchStartY = 0, touchMoved = false;

canvas.addEventListener('touchstart', function(e) {
  if (gameState !== 'PLAYING' || currentTurn !== myStone) return;
  const touch = e.touches[0];
  touchStartX = touch.clientX;
  touchStartY = touch.clientY;
  touchMoved = false;
}, { passive: true });

canvas.addEventListener('touchmove', function(e) {
  touchMoved = true;
}, { passive: true });

canvas.addEventListener('touchend', function(e) {
  if (gameState !== 'PLAYING' || currentTurn !== myStone) return;
  if (touchMoved) return; // 滑动不落子
  if (e.cancelable) e.preventDefault();
  const touch = e.changedTouches[0];
  tryMoveFromPixel(touch.clientX, touch.clientY);
}, { passive: false });

canvas.addEventListener('click', function(e) {
  if (gameState !== 'PLAYING' || currentTurn !== myStone) return;
  tryMoveFromPixel(e.clientX, e.clientY);
});

function tryMoveFromPixel(clientX, clientY) {
  // 非棋盘玩法不通过画布交互（面板按钮直接发行动）
  if (mod().html) return;
  const keyboardHit = mod().keyboardGrid
    ? mod().hitTest(
      (clientX - canvas.getBoundingClientRect().left) * (canvas.width / canvas.getBoundingClientRect().width),
      (clientY - canvas.getBoundingClientRect().top) * (canvas.height / canvas.getBoundingClientRect().height),
      board
    )
    : null;
  if (keyboardHit) {
    keyboardCursor = { row: keyboardHit.row, col: keyboardHit.col };
    updateBoardKeyboardStatus();
    drawBoard();
  }
  if (currentGameType === 'DARK_CHESS') {
    tryDarkChessClick(clientX, clientY);
    return;
  }
  if (currentGameType === 'FLIGHT_CHESS') {
    if (rpgView?.phase === 'SKIP' || rpgView?.over) return;
    const flight = GameModules.FLIGHT_CHESS;
    const rect = canvas.getBoundingClientRect();
    const hit = flight.hitTest(
      (clientX - rect.left) * (canvas.width / rect.width),
      (clientY - rect.top) * (canvas.height / rect.height)
    );
    if (!hit) return;
    const legal = Array.isArray(rpgView?.legalMoves) ? rpgView.legalMoves : [];
    // 合法落点可能同时是己方棋子的起点；先完成已选走子，才能正常叠子。
    const move = selectedFrom && legal.find(m => m.fromRow === selectedFrom.row && m.fromCol === selectedFrom.col
      && m.toRow === hit.row && m.toCol === hit.col);
    if (move) {
      sendMove(hit.row, hit.col, selectedFrom.row, selectedFrom.col);
      selectedFrom = null;
      drawBoard();
      return;
    }
    const ownMove = legal.find(m => m.fromRow === hit.row && m.fromCol === hit.col);
    if (ownMove && (!selectedFrom || selectedFrom.row !== hit.row || selectedFrom.col !== hit.col)) {
      selectedFrom = hit;
      drawBoard();
      return;
    }
    if (!selectedFrom) return;
    selectedFrom = null;
    drawBoard();
    return;
  }
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  const mx = (clientX - rect.left) * scaleX;
  const my = (clientY - rect.top) * scaleY;
  const hit = mod().hitTest(mx, my, board);
  if (!hit) return;

  // 走子类棋种：两阶段交互（先选己方棋子，再点目标点）
  if (mod().moveSelect) {
    const v = board[hit.row][hit.col];
    const isOwn = v !== 0 && Math.floor(v / 10) === myStone;
    if (isOwn) {
      selectedFrom = (selectedFrom && selectedFrom.row === hit.row && selectedFrom.col === hit.col)
        ? null : hit; // 点已选中的子 = 取消选择
      drawBoard();
      return;
    }
    if (!selectedFrom) return; // 未选子，点空处/对方棋子无效
    sendMove(hit.row, hit.col, selectedFrom.row, selectedFrom.col);
    selectedFrom = null;
    drawBoard();
    return;
  }

  // 统一换算真实落点：四子棋点该列任意格都吸附到重力落点
  const target = normalizeMove(hit);
  if (!target) return;
  if (!mod().isLegal(board, target.row, target.col, myStone, rpgView)) return;
  sendMove(target.row, target.col);
}

/**
 * 暗棋交互：点背面棋子 = 翻子；点己方明棋 = 选中；选中后点目标 = 走子。
 * 服务端下发的 legalFlips / legalMoves 是唯一权威，客户端不自行推断背面身份。
 */
function tryDarkChessClick(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const hit = GameModules.DARK_CHESS.hitTest(
    (clientX - rect.left) * (canvas.width / rect.width),
    (clientY - rect.top) * (canvas.height / rect.height)
  );
  if (!hit) return;
  const value = board[hit.row] ? board[hit.row][hit.col] : 0;
  const flips = Array.isArray(rpgView?.legalFlips) ? rpgView.legalFlips : [];
  const legal = Array.isArray(rpgView?.legalMoves) ? rpgView.legalMoves : [];

  if (value === 9) {
    const canFlip = flips.some(f => f.row === hit.row && f.col === hit.col);
    if (!canFlip) { selectedFrom = null; drawBoard(); return; }
    sendMove(hit.row, hit.col);
    selectedFrom = null;
    drawBoard();
    return;
  }

  if (value !== 0 && Math.floor(value / 10) === myStone) {
    selectedFrom = (selectedFrom && selectedFrom.row === hit.row && selectedFrom.col === hit.col)
      ? null : hit;
    drawBoard();
    return;
  }

  if (!selectedFrom) return;
  const move = legal.find(m => m.fromRow === selectedFrom.row && m.fromCol === selectedFrom.col
    && m.toRow === hit.row && m.toCol === hit.col);
  if (!move) {
    selectedFrom = null;
    drawBoard();
    return;
  }
  sendMove(hit.row, hit.col, selectedFrom.row, selectedFrom.col);
  selectedFrom = null;
  drawBoard();
}

// 把用户点击的格子换算成最终要提交的落点。
// 多数游戏「点哪就是哪」；四子棋受重力约束，点该列任意格都落到底部空位。
function normalizeMove(hit) {
  const m = mod();
  return m.normalizeMove ? m.normalizeMove(board, hit.row, hit.col) : hit;
}

// ============================================================
// WebSocket 通信
// ============================================================
// 自动检测 WebSocket 地址：
//   生产环境(nginx): wss://domain/ws 或 ws://domain/ws
//   本地开发:        ws://localhost:9001（直接连 Netty）
function getWsUrl() {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const wsPort = document.getElementById('ws-url').dataset.port || '9001';
  // HTTPS 页面必须通过反向代理的 /ws 走 WSS，避免混合内容被浏览器拦截。
  // 本地 localhost 的 HTTPS 调试也走 Caddy/Nginx，而不是直连明文 9001。
  if (location.protocol === 'https:') {
    return 'wss://' + location.host + '/ws';
  }
  // 页面端口 === WS 端口 → 直接连 Netty（本地或同端口部署）
  if (location.port === wsPort) {
    return proto + '//' + location.host;
  }
  // 本地 HTTP 开发 / Docker 直连（默认 HTTP 9000）：直接连 Netty 9001
  if (location.hostname === 'localhost' || location.hostname === '127.0.0.1'
      || location.port === '9000') {
    return proto + '//' + location.hostname + ':' + wsPort;
  }
  // HTTP 80 或其它端口：视为反向代理，同源 /ws 转发到 Netty
  return proto + '//' + location.host + '/ws';
}

async function joinGame(openingChallenge = false) {
  if (authMode !== 'guest') {
    if (!await authenticateAccount()) return;
  }
  const url = document.getElementById('ws-url').value.trim() || getWsUrl();
  myName = document.getElementById('player-name').value.trim() || '匿名玩家';

  savePreference('gomoku_name', myName);
  try {
    const response = await fetch('/api/guest', { method: 'POST', headers: guestToken ? { Authorization: 'Bearer ' + guestToken } : {} });
    if (!response.ok) throw new Error('身份服务不可用');
    const identity = await response.json();
    if (identity.token) { guestToken = identity.token; savePreference('gomoku_guest', guestToken); }
    connect(url, openingChallenge === true);
  } catch (_) { setStatusMsg('游客身份创建失败，请稍后重试', 'error'); document.getElementById('login-sub-status').textContent = '游客身份创建失败，请稍后重试'; }
}

function connect(url, openingChallenge = false) {
  if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
  const tokenAtConnect = guestToken;
  let socket;
  try {
    socket = new WebSocket(url);
  } catch (e) {
    alert('WebSocket 地址无效：' + url);
    return;
  }

  const previousSocket = ws;
  ws = socket;
  if (heartbeatTimer) { clearInterval(heartbeatTimer); heartbeatTimer = null; }
  if (heartbeatTimeoutTimer) { clearTimeout(heartbeatTimeoutTimer); heartbeatTimeoutTimer = null; }
  heartbeatAwaiting = false;
  if (previousSocket && previousSocket !== socket) previousSocket.close();
  socket.binaryType = 'arraybuffer'; // 支持接收二进制帧

  socket.onopen = () => {
    if (ws !== socket) return;
    hideReconnectUi();
    setStatus(true, '连接中...');

    // Start heartbeat
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    heartbeatTimer = setInterval(() => {
      sendHeartbeat();
    }, HEARTBEAT_INTERVAL);

    if (mySessionId) {
      send({ type: 'RECONNECT', sessionId: mySessionId });
    }
    // 大厅身份绑定：告诉服务端「我在大厅」——好友在线状态与实时推送（FRIEND_EVENT）都依赖它。
    // 带 guestToken 的消息走 JSON 路径；旧客户端不发这条也不受影响（服务端轮询兜底）。
    if (guestToken) send({ type: 'HALL_BIND', playerName: myName, guestToken });

    // 先发探测消息，等服务端确认后再进入（防止 IP 限流等场景）
    send({ type: 'GET_ROOMS' });
  };

  const dispatch = msg => {
    if (ws !== socket) return;
    // HTTP 可能先换发凭证，旧连接随后才收到旧 token 的失效消息。
    // 这种情况下只重建连接，不能把刚取得的新凭证一并清掉。
    if (msg.type === 'ERROR' && msg.data === 'AUTH_EXPIRED'
        && tokenAtConnect && guestToken && tokenAtConnect !== guestToken) {
      socket.close();
      return;
    }
    handleMessage(msg, openingChallenge);
    if (msg.type === 'ROOM_LIST') openingChallenge = false;
  };

  socket.onmessage = (e) => {
    if (ws !== socket) return;
    try {
      let msg;
      if (typeof e.data === 'string') {
        // JSON 协议
        msg = JSON.parse(e.data);
      } else if (e.data instanceof ArrayBuffer) {
        // 二进制协议
        msg = decodeBinary(e.data);
        if (!msg) return;
      } else if (e.data instanceof Blob) {
        // Blob 模式（某些浏览器）
        e.data.arrayBuffer().then(buf => {
          if (ws !== socket) return;
          const decoded = decodeBinary(buf);
          if (decoded) dispatch(decoded);
        });
        return;
      } else {
        return;
      }
      dispatch(msg);
    } catch(err) {
      console.error('消息解析失败', err);
    }
  };

  socket.onclose = () => {
    if (ws !== socket) return;
    cancelWaitingActions();
    resetHighCardChoice();
    resetBlackjackAction();
    if (currentGameType === 'HIGH_CARD') renderHighCardPanel();
    if (currentGameType === 'BLACKJACK') renderBlackjackPanel();
    setStatus(false, '已断开');
    if (heartbeatTimer) { clearInterval(heartbeatTimer); heartbeatTimer = null; }
    if (heartbeatTimeoutTimer) { clearTimeout(heartbeatTimeoutTimer); heartbeatTimeoutTimer = null; }
    heartbeatAwaiting = false;

    // 浏览器明确离线时先暂停重试，等待 online / 页面回到前台后再立即恢复；
    // 否则移动端切网会在断网期间白白耗尽退避次数。
    if (isBrowserOffline()) {
      showOfflinePaused();
      return;
    }

    // 指数退避重连：delay = min(BASE * 2^attempt, MAX_DELAY) + jitter
    // 对局中（mySessionId）与「只在大厅」（有 guestToken）都要重连：
    // 此前只有对局中会重连，纯大厅用户一掉线就被踢回登录页，等再点进来好友都下线了。
    if ((mySessionId || guestToken) && reconnectAttempts < MAX_RECONNECT) {
      reconnectAttempts++;
      const exponentialDelay = Math.min(
        RECONNECT_BASE_DELAY * Math.pow(2, reconnectAttempts - 1),
        RECONNECT_MAX_DELAY
      );
      // 加随机抖动 ±20%，避免雷群效应
      const jitter = exponentialDelay * (0.8 + Math.random() * 0.4);
      const delay = Math.round(jitter);
      setReconnectUi('连接断开，' + (delay / 1000).toFixed(1) + '秒后重连 (' + reconnectAttempts + '/' + MAX_RECONNECT + ')...', false);
      console.log(`[重连] 指数退避: attempt=${reconnectAttempts}, delay=${delay}ms`);
      const retry = () => {
        if (ws !== socket) return;
        if (isBrowserOffline()) { reconnectTimer = null; showOfflinePaused(); return; }
        if (accountTokenUpdatePending) { reconnectTimer = setTimeout(retry, 100); return; }
        reconnectTimer = null;
        const url = document.getElementById('ws-url').value.trim() || getWsUrl();
        connect(url);
      };
      reconnectTimer = setTimeout(retry, delay);
    } else if (guestToken || mySessionId) {
      // 短暂的代理/网络故障不应把在线玩家强制踢回登录页。
      // 保留当前房间会话和棋盘，提供可访问的人工重试入口。
      setReconnectUi('自动重连次数已达上限，当前对局仍已保留。', true);
      setStatus(false, '连接已断开，可继续重试');
    } else {
      hideReconnectUi();
      gameState = 'LOBBY';
      showLogin();
    }
  };

  socket.onerror = () => {
    if (ws !== socket) return;
    setStatus(false, '连接失败');
  };
}

/**
 * 应用层心跳：WebSocket 的 readyState 可能在半开连接上仍为 OPEN，
 * 所以必须等待服务端回执，不能只依赖 onclose。
 */
function sendHeartbeat() {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  if (heartbeatAwaiting) {
    setReconnectUi('连接无响应，正在重连…', false);
    ws.close();
    return;
  }
  heartbeatAwaiting = true;
  send({ type: 'PING' });
  if (heartbeatTimeoutTimer) clearTimeout(heartbeatTimeoutTimer);
  heartbeatTimeoutTimer = setTimeout(() => {
    heartbeatTimeoutTimer = null;
    if (!heartbeatAwaiting || !ws || ws.readyState !== WebSocket.OPEN) return;
    setReconnectUi('连接无响应，正在重连…', false);
    ws.close();
  }, HEARTBEAT_TIMEOUT_MS);
}

function setReconnectUi(message, showRetry) {
  const bar = document.getElementById('reconnect-bar');
  const text = document.getElementById('reconnect-message');
  const retry = document.getElementById('reconnect-retry');
  if (!bar) return;
  if (text) text.textContent = message;
  else bar.textContent = message;
  if (retry) retry.hidden = !showRetry;
  bar.classList.add('show');
}

function hideReconnectUi() {
  const bar = document.getElementById('reconnect-bar');
  const retry = document.getElementById('reconnect-retry');
  if (retry) retry.hidden = true;
  if (bar) bar.classList.remove('show');
}

function hasRecoverableSession() {
  return !!(guestToken || mySessionId);
}

function isBrowserOffline() {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

function showOfflinePaused() {
  setReconnectUi('网络已断开，恢复后将自动重连。', false);
  setStatus(false, '网络已断开');
}

/** 网络恢复或页面重新可见时，不必等待下一次退避计时，立即尝试回到原席位。 */
function resumeConnectionIfNeeded(trigger) {
  if (!hasRecoverableSession()) return;
  if (isBrowserOffline()) { showOfflinePaused(); return; }
  if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
    hideReconnectUi();
    setStatus(true, '已连接');
    return;
  }
  console.log('[重连] ' + trigger + '，立即尝试恢复连接');
  retryConnection();
}

window.addEventListener('online', () => resumeConnectionIfNeeded('网络恢复'));
window.addEventListener('offline', () => {
  if (!hasRecoverableSession()) return;
  if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
  showOfflinePaused();
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') resumeConnectionIfNeeded('页面回到前台');
});

function retryConnection() {
  if (!hasRecoverableSession()) return;
  if (isBrowserOffline()) { showOfflinePaused(); return; }
  if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) return;
  if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
  reconnectAttempts = 0;
  const url = document.getElementById('ws-url').value.trim() || getWsUrl();
  setReconnectUi('正在重新连接…', false);
  connect(url);
}

function showLogin() {
  updateCheckersDrawProgress();
  hideReconnectUi();
  resetConnectionPresence();
  document.getElementById('login-screen').style.display = 'flex';
  document.getElementById('lobby-screen').style.display = 'none';
  document.getElementById('game-screen').style.display = 'none';
}

function showLobby() {
  resetHighCardChoice();
  resetBlackjackAction();
  resetConnectionPresence();
  document.getElementById('login-screen').style.display = 'none';
  document.getElementById('lobby-screen').style.display = 'block';
  document.getElementById('game-screen').style.display = 'none';
  closeRules();
  gameState = 'LOBBY';
  updateCheckersDrawProgress();
  buildGameSelector();
  updateRematchState(null);
  stopMatchWait(true);
  // 回到大厅时立刻刷新战绩（刚打完的那局应该马上出现在列表里）
  loadMyStats(true);
  loadDailyProgress();
  loadPlayerProgress();
  loadOnlineStats();
  loadRecentGames(true);
  loadLeaderboard(true);
  loadFriends();
  loadRecentPlayers();
  loadMatchOverview();
  loadRecommendations();
  loadAnnouncements();
  loadEvents();
}

function showGame() {
  document.getElementById('login-screen').style.display = 'none';
  document.getElementById('lobby-screen').style.display = 'none';
  document.getElementById('game-screen').style.display = 'grid';
  renderConnectionPresence();
  closeRules();
  hideInviteLanding();
  document.getElementById('chat-messages').innerHTML = '<div class="chat-msg system">' + gameChatWelcome() + '</div>';
  drawBoard();
  // 好友面板位于大厅下方；切屏后从顶部展示棋盘，避免沿用大厅滚动位置而落到聊天区。
  window.scrollTo(0, 0);
}

function gameChatName() {
  const name = (typeof mod === 'function' && mod()?.name) || '棋战大厅';
  return /对战$/.test(name) ? name : name + '对战';
}

function gameChatWelcome() {
  return '欢迎来到' + gameChatName() + '！';
}

function refreshRooms() {
  // 优先用 HTTP API，WebSocket 作为降级
  setRoomListMeta('正在刷新房间…', true);
  fetch('/api/rooms')
    .then(r => {
      if (!r.ok) throw new Error('room list request failed');
      return r.text();
    })
    .then(jsonStr => {
      const msg = { type: 'ROOM_LIST', data: jsonStr };
      handleRoomList(msg);
    })
    .catch(() => {
      if (!ws || ws.readyState !== WebSocket.OPEN) {
        setRoomListMeta('暂时无法刷新 · 点击重试', false);
        return;
      }
      setRoomListMeta('正在通过实时连接获取…', true);
      send({ type: 'GET_ROOMS' });
    });
}

function setRoomListMeta(text, busy) {
  const summary = document.getElementById('room-list-summary');
  const container = document.getElementById('room-list-container');
  if (summary) summary.textContent = text || '';
  if (container) container.setAttribute('aria-busy', String(!!busy));
  ['room-list-refresh', 'room-list-refresh-inline'].forEach(id => {
    const button = document.getElementById(id);
    if (button) button.disabled = !!busy;
  });
}

// ============ 运营公告（大厅横幅） ============

const ANNOUNCE_DISMISS_KEY = 'gomokuDismissedAnnouncements';
let lastActiveAnnouncements = [];

function dismissedAnnouncementIds() {
  try {
    const raw = JSON.parse(localStorage.getItem(ANNOUNCE_DISMISS_KEY) || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch (_) {
    return [];
  }
}

function announceLevelMeta(level) {
  return ({
    important: { label: '重要', cls: 'important' },
    maintenance: { label: '维护', cls: 'maintenance' }
  })[level] || { label: '公告', cls: 'info' };
}

function loadAnnouncements() {
  fetch('/api/announcements')
    .then(r => r.ok ? r.json() : null)
    .then(body => { if (body) renderAnnouncements(body.announcements || []); })
    .catch(() => { /* 公告加载失败不阻塞大厅 */ });
}

function renderAnnouncements(list) {
  lastActiveAnnouncements = list;
  const board = document.getElementById('announce-board');
  if (!board) return;
  const dismissed = dismissedAnnouncementIds();
  const visible = list.filter(a => dismissed.indexOf(a.id) === -1);
  if (!visible.length) {
    board.style.display = 'none';
    board.innerHTML = '';
    return;
  }
  board.style.display = 'flex';
  board.innerHTML = visible.map(a => {
    const meta = announceLevelMeta(a.level);
    return '<div class="announce-item announce-' + meta.cls + '" data-announce-id="' + escHtml(a.id) + '">'
      + '<span class="announce-level">' + meta.label + '</span>'
      + '<div class="announce-content">'
      + '<div class="announce-title">' + escHtml(a.title) + '</div>'
      + '<div class="announce-body">' + escHtml(a.body) + '</div>'
      + '</div>'
      + '<button class="announce-close" title="关闭公告" aria-label="关闭公告"'
      + ' onclick="dismissAnnouncement(\'' + escHtml(a.id) + '\')">×</button>'
      + '</div>';
  }).join('');
}

/** 关闭公告：按 id 记住，刷新页面也不再骚扰；之后管理员重新上线的同 id 公告仍保持关闭 */
function dismissAnnouncement(id) {
  const ids = dismissedAnnouncementIds().filter(x => x !== id);
  ids.push(id);
  try { localStorage.setItem(ANNOUNCE_DISMISS_KEY, JSON.stringify(ids.slice(-100))); } catch (_) {}
  renderAnnouncements(lastActiveAnnouncements);
}

// ============ 限时活动（大厅加成提示） ============

let lastActiveEvents = [];

function loadEvents() {
  fetch('/api/events')
    .then(r => r.ok ? r.json() : null)
    .then(body => { if (body) renderEvents(body.events || [], body.serverTime || Date.now()); })
    .catch(() => { /* 活动加载失败不阻塞大厅 */ });
}

/** 用服务端时间算剩余时长，避免各端时钟不一致把「还剩 2 天」显示成「已结束」 */
function eventRemainingText(endsAt, serverTime) {
  const ms = endsAt - serverTime;
  if (ms <= 0) return '即将结束';
  const minutes = Math.floor(ms / 60000);
  if (minutes < 60) return '剩 ' + Math.max(1, minutes) + ' 分钟';
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return '剩 ' + hours + ' 小时';
  return '剩 ' + Math.floor(hours / 24) + ' 天';
}

function renderEvents(list, serverTime) {
  lastActiveEvents = list;
  const strip = document.getElementById('event-strip');
  if (!strip) return;
  if (!list.length) {
    strip.style.display = 'none';
    strip.innerHTML = '';
    return;
  }
  strip.style.display = 'flex';
  strip.innerHTML = list.map(e =>
    '<span class="event-chip" data-event-id="' + escHtml(e.id) + '">'
    + '⚡ ' + escHtml(e.gameLabel || '全部玩法') + ' 经验 +' + (e.xpPercent || 0) + '%'
    + '<small>' + escHtml(eventRemainingText(e.endsAt, serverTime)) + '</small></span>'
  ).join('');
}

/**
 * 快速匹配：优先进入同玩法、同人数的公开等待房间；没有就自动开一间公开房。
 * createRoom=false 是关键 —— true 会强制私有房，永远匹配不到人。
 */
// ============ PWA：安装入口与离线外壳 ============
let deferredInstallPrompt = null;

function installPwa() {
  if (!deferredInstallPrompt) return;
  const prompt = deferredInstallPrompt;
  deferredInstallPrompt = null;
  prompt.prompt();
  prompt.userChoice.finally(() => {
    const btn = document.getElementById('pwa-install');
    if (btn) btn.style.display = 'none';
  });
}

window.addEventListener('beforeinstallprompt', function (e) {
  e.preventDefault();
  deferredInstallPrompt = e;
  const btn = document.getElementById('pwa-install');
  if (btn) btn.style.display = '';
});

window.addEventListener('appinstalled', function () {
  const btn = document.getElementById('pwa-install');
  if (btn) btn.style.display = 'none';
});

if ('serviceWorker' in navigator
    && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('/sw.js').catch(function () {});
  });
}

function showOnboarding() {
  // 首次入厅的延迟回调可能晚于账号弹窗打开；此时先让用户完成安全操作。
  // 不标记已读，避免账号弹窗导致用户永久错过首次引导。
  if (document.querySelector('.account-security-modal.show')) return;
  const active = document.activeElement;
  onboardingReturnFocus = active && active !== document.body ? active : null;
  const preferred = ['GOMOKU', 'CONNECT4', 'REVERSI'].includes(selectedGameType) ? selectedGameType : 'GOMOKU';
  selectOnboardingGame(preferred);
  const el = document.getElementById('onboard-overlay');
  if (el) {
    el.classList.add('show');
    requestAnimationFrame(function () {
      el.querySelector('[data-onboard-game].selected')?.focus({ preventScroll: true });
    });
  }
}

/** 新手引导只推荐三款规则短、反馈快的玩法；选择不会改变大厅当前筛选。 */
function selectOnboardingGame(type) {
  if (!['GOMOKU', 'CONNECT4', 'REVERSI'].includes(type) || !GameModules[type]) return;
  onboardingGameType = type;
  document.querySelectorAll('[data-onboard-game]').forEach(function (button) {
    const selected = button.dataset.onboardGame === type;
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', selected ? 'true' : 'false');
  });
}

function dismissOnboarding() {
  const el = document.getElementById('onboard-overlay');
  if (el) el.classList.remove('show');
  savePreference('gomoku_onboarded', '1');
  const target = onboardingReturnFocus;
  onboardingReturnFocus = null;
  if (target && document.contains(target) && typeof target.focus === 'function') target.focus({ preventScroll: true });
}

function trapOnboardingFocus(event) {
  if (event.key !== 'Tab') return false;
  const overlay = document.getElementById('onboard-overlay');
  if (!overlay?.classList.contains('show')) return false;
  const focusable = Array.from(overlay.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'))
    .filter(function (node) { return node.getClientRects().length > 0; });
  if (!focusable.length) return false;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  const active = document.activeElement;
  if (!overlay.contains(active)) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus({ preventScroll: true });
    return true;
  }
  if (event.shiftKey && active === first) {
    event.preventDefault();
    last.focus({ preventScroll: true });
    return true;
  }
  if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus({ preventScroll: true });
    return true;
  }
  return false;
}

function startOnboardingSolo() {
  dismissOnboarding();
  startSoloGame(onboardingGameType || 'GOMOKU');
}

function maybeShowOnboarding() {
  if (readPreference('gomoku_onboarded', '')) return;
  setTimeout(showOnboarding, 600);
}

function quickMatch(entryMode) {
  matchRoomIsPublic = true;
  currentRoomPrivate = false;
  send({ type: 'JOIN', playerName: myName, gameType: selectedGameType, createRoom: false,
    playerCount: selectedPlayerCount(), entryMode: entryMode || 'QUICK' });
  initGameModule(selectedGameType);
  lastMatchGameType = selectedGameType;
  showGame();
  setStatusMsg('正在匹配同玩法的在线玩家…', 'waiting');
}

/** 推荐卡的一键匹配：选择服务端建议的玩法并立刻进入公开匹配。 */
function quickMatchRecommended(type) {
  if (!GameModules[type]) return;
  selectedGameType = type;
  resetGameLibraryFilters();
  updatePlayerCountSelector();
  quickMatch('RECOMMENDED');
}

/** 结算页直接沿用刚才的公开匹配玩法，省掉返回大厅重选的折返。 */
function quickMatchNext() {
  if (gameState !== 'OVER' && gameState !== 'WAITING') return;
  matchRoomIsPublic = true;
  currentRoomPrivate = false;
  const type = lastMatchGameType || selectedGameType;
  // LEAVE 先清空旧席位，随后 JOIN 才能进入队列；后端按连接顺序处理两条消息。
  send({ type: 'LEAVE' });
  send({ type: 'JOIN', playerName: myName, gameType: type, createRoom: false,
    playerCount: selectedPlayerCount(type), entryMode: 'QUICK' });
  clearSessionBackup();
  roomId = null;
  players = {};
  myStone = 0;
  currentTurn = 1;
  winLine = null;
  updateRematchState(null);
  hideSettlementEntry();
  initGameModule(type);
  showGame();
  setStatusMsg('正在匹配同玩法的在线玩家…', 'waiting');
}

function createRoom() {
  // createRoom=true：强制新建私有房间，不把我匹配进别人的等待房间。
  // 之前这里只是普通 JOIN，点「创建房间」有可能直接坐进陌生人的房间。
  matchRoomIsPublic = false;
  currentRoomPrivate = true;
  send({ type: 'JOIN', playerName: myName, gameType: selectedGameType, createRoom: true, playerCount: selectedPlayerCount(), entryMode: 'PRIVATE' });
  initGameModule(selectedGameType);
  showGame();
}

/**
 * 匹配总览：大厅玩法卡显示「N 人等待 / N 桌进行中」的数据来源。
 * 只读接口，不维护排队状态；快速匹配仍由服务端 JOIN 原子完成。
 */
function loadMatchOverview() {
  fetch('/api/match/overview')
    .then(r => r.json())
    .then(o => {
      latestMatchOverview = o;
      updateGameActivityBadges();
    })
    .catch(() => {});
}

/** 服务端可解释的「下一局」推荐；只读，不改变匹配状态。 */
function loadRecommendations() {
  const headers = guestToken ? { Authorization: 'Bearer ' + guestToken } : {};
  fetch('/api/recommendations?limit=3', { headers })
    .then(r => r.ok ? r.json() : null)
    .then(body => { if (body) renderRecommendations(body.recommendations || []); })
    .catch(() => {});
}

function renderRecommendations(rows) {
  const el = document.getElementById('recommendation-strip');
  if (!el) return;
  el.hidden = !rows.length;
  if (!rows.length) { el.innerHTML = ''; return; }
  el.innerHTML = '<div class="recommendation-head"><strong>下一局玩什么</strong>'
    + '<span>按当前等待、你的体验与最近热度推荐</span></div>'
    + '<div class="recommendation-list">' + rows.map(row => {
      const module = GameModules[row.gameType] || {};
      return '<div class="recommendation-card" data-recommend="' + escHtml(row.gameType) + '" role="group" tabindex="0" aria-keyshortcuts="Enter Space" aria-label="推荐' + escHtml(row.name || row.gameType) + '：' + escHtml(row.reason || '推荐玩法') + '">'
        + '<strong>' + escHtml(module.icon || '🎮') + ' ' + escHtml(row.name || row.gameType) + '</strong>'
        + '<small>' + escHtml(row.reason || '推荐玩法') + '</small>'
        + '<button type="button" class="recommendation-select" data-recommend-select="'
        + escHtml(row.gameType) + '" aria-label="选择' + escHtml(row.name || row.gameType) + '玩法">选择玩法</button>'
        + '<button type="button" class="recommendation-play" data-recommend-play="'
        + escHtml(row.gameType) + '">立即匹配</button>'
        + '</div>';
    }).join('') + '</div>';
  el.querySelectorAll('.recommendation-card').forEach(card => {
    card.onclick = function (event) {
      if (event.target.closest('[data-recommend-play], [data-recommend-select]')) return;
      selectRecommendedGame(card.dataset.recommend);
    };
    card.onkeydown = function (event) {
      if (event.target.closest('[data-recommend-play], [data-recommend-select]')) return;
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      selectRecommendedGame(card.dataset.recommend);
    };
  });
  el.querySelectorAll('[data-recommend-select]').forEach(button => {
    button.onclick = function (event) {
      event.stopPropagation();
      selectRecommendedGame(button.dataset.recommendSelect);
    };
  });
  el.querySelectorAll('[data-recommend-play]').forEach(button => {
    button.onclick = function (event) {
      event.stopPropagation();
      quickMatchRecommended(button.dataset.recommendPlay);
    };
  });
}

function selectRecommendedGame(type) {
  if (!Object.prototype.hasOwnProperty.call(GameModules, type)) return;
  selectedGameType = type;
  resetGameLibraryFilters();
  updatePlayerCountSelector();
  refreshRooms();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function scheduleMatchOverview() {
  if (matchOverviewDebounce) return;
  matchOverviewDebounce = setTimeout(function () {
    matchOverviewDebounce = null;
    loadMatchOverview();
  }, 250);
}

function gameActivityText(type) {
  const g = latestMatchOverview && (latestMatchOverview.games || [])
    .find(x => x.gameType === type);
  if (!g) return '';
  if ((g.waitingPlayers || 0) > 0) return '⚡ ' + g.waitingPlayers + ' 人等待';
  if ((g.playingRooms || 0) > 0) return '▶ ' + g.playingRooms + ' 桌进行中';
  return '';
}

function updateGameActivityBadges() {
  document.querySelectorAll('#game-selector [data-activity]').forEach(el => {
    const text = gameActivityText(el.dataset.activity);
    el.textContent = text;
    el.style.display = text ? '' : 'none';
  });
  renderMatchWaitHint();
}

/** 房号归一化：允许「1cbf9a」「ROOM-1cbf9a」「 1CBF9A 」 */
function normalizeRoomCode(raw) {
  const s = String(raw || '').trim().toUpperCase();
  if (!s) return '';
  return s.startsWith('ROOM-') ? s : 'ROOM-' + s;
}

/** 大厅「加入房间」：按房号进好友的房间 */
function joinByCode() {
  const input = document.getElementById('join-code');
  const code = normalizeRoomCode(input && input.value);
  if (!code) {
    setStatusMsg('请输入房间号', 'error');
    return;
  }
  doJoinByCode(code);
}

/** 按归一化后的房号加入（邀请链接也会走这里） */
function doJoinByCode(code) {
  inviteJoinPending = !!(pendingInviteContext && pendingInviteContext.code === code);
  matchRoomIsPublic = false;
  currentRoomPrivate = true;
  send({ type: 'JOIN', playerName: myName, gameType: selectedGameType, roomId: code, entryMode: 'CODE' });
  initGameModule(selectedGameType);
  showGame();
}

/** 剪贴板不可用时的兜底（http 非 localhost / 旧浏览器） */
function fallbackCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  const previousFocus = document.activeElement;
  const parent = document.querySelector('dialog[open]') || document.body;
  parent.appendChild(ta);
  ta.select();
  let copied = false;
  try { copied = document.execCommand('copy') === true; } catch (e) {}
  ta.remove();
  if (previousFocus && previousFocus.isConnected) previousFocus.focus({ preventScroll: true });
  return copied;
}

function joinSpecificRoom(id, gameType) {
  matchRoomIsPublic = false;
  currentRoomPrivate = true;
  send({ type: 'JOIN', playerName: myName, roomId: id, gameType: gameType || selectedGameType, entryMode: 'CODE' });
  initGameModule(gameType || selectedGameType);
  showGame();
}

function spectateRoom(id, gameType) {
  send({ type: 'SPECTATE', playerName: myName, roomId: id });
  initGameModule(gameType || selectedGameType);
  showGame();
}

function leaveRoom() {
  stopMatchWait(true);
  resetConnectionPresence();
  if (replayMode) exitReplay();
  send({ type: 'LEAVE' });
  clearSessionBackup();
  // 重置前端状态
  initGameModule(selectedGameType);
  players = {};
  moveCount = 0;
  lastMove = null;
  myStone = 0;
  currentTurn = 1;
  winLine = null;
  gameState = 'LOBBY';
  updateRematchState(null);
  hideSettlementEntry();
  document.getElementById('move-count').textContent = '落子数: 0';
  // 回到大厅后隐藏邀请入口（房间已离开）
  const inviteBtnLeave = document.getElementById('invite-btn');
  if (inviteBtnLeave) inviteBtnLeave.style.display = 'none';
  showLobby();
  drawBoard();
}

function addAI() {
  const sel = document.getElementById('ai-difficulty');
  const difficulty = sel ? sel.value : '4';
  if (gameState === 'WAITING' && myId !== 'SPECTATOR') send({ type: 'ADD_AI', roomId, data: difficulty });
}

function send(obj) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  if (['JOIN', 'RECONNECT'].includes(obj.type) && guestToken) obj.guestToken = guestToken;
  if (actionVersion && ['MOVE', 'PASS', 'END_TURN'].includes(obj.type)) obj.actionVersion = actionVersion;
  if (useBinary && !obj.actionVersion && !obj.guestToken && obj.action === undefined && obj.type !== 'END_TURN') {
    const binary = encodeBinary(obj);
    if (binary) {
      ws.send(binary);
      return;
    }
    // 二进制编码失败，降级到 JSON
  }
  ws.send(JSON.stringify(obj));
}

function sendMove(row, col, fromRow, fromCol) {
  moveSeq++;
  const msg = { type: 'MOVE', row, col, moveSeq };
  if (fromRow !== undefined && fromRow >= 0) {
    msg.fromRow = fromRow;
    msg.fromCol = fromCol;
  }
  send(msg);
}

// 非棋盘玩法：按行动序号出招（RPG 技能栏按下标发送）
function sendAction(actionIndex) {
  if (gameState !== 'PLAYING' || myStone <= 0 || myId === 'SPECTATOR') return;
  if (currentGameType === 'QUIZ' || currentGameType === 'HIGH_CARD' || currentGameType === 'DICE_RACE'
      || currentGameType === 'GEM_AUCTION') {
    const mine = rpgView?.players?.find(p => p.side === myStone);
    if (!mine || mine.answered || mine.active === false || rpgView.over) return;
  } else if (currentTurn !== myStone) return;
  send({ type: 'MOVE', action: actionIndex, moveSeq });
}

function sendUnoCatch() {
  if (gameState !== 'PLAYING' || myStone <= 0 || myId === 'SPECTATOR') return;
  if (currentGameType !== 'UNO' || !rpgView || !rpgView.unoCatchable || rpgView.unoPendingSide === myStone) return;
  send({ type: 'MOVE', action: 103, moveSeq });
}

function sendPass() {
  if (gameState !== 'PLAYING' || currentTurn !== myStone) return;
  if (currentGameType === 'FLIGHT_CHESS' && !(rpgView?.canSkip === true)) return;
  send({ type: 'PASS' });
}

const CHAT_SEND_INTERVAL_MS = 1000;
let lastChatSentAt = 0;
let chatStatusTimer = null;
let chatRequestSequence = 0;
const pendingRoomChats = new Map();
const pendingDirectChats = new Map();

function nextChatRequestId() {
  do {
    chatRequestSequence = chatRequestSequence >= 2147483647 ? 1 : chatRequestSequence + 1;
  } while (pendingRoomChats.has(chatRequestSequence) || pendingDirectChats.has(chatRequestSequence));
  return chatRequestSequence;
}

function rememberPendingChat(pending, onTimeout) {
  pending.timer = setTimeout(() => {
    if (!pendingRoomChats.delete(pending.id) && !pendingDirectChats.delete(pending.id)) return;
    onTimeout();
  }, 12000);
}

function finishPendingChat(map, id) {
  const pending = map.get(id);
  if (!pending) return null;
  clearTimeout(pending.timer);
  map.delete(id);
  return pending;
}

function handleChatRequestError(msg) {
  if (msg.data !== 'CHAT_REQUEST') return false;
  const id = Number(msg.action);
  if (!Number.isSafeInteger(id) || id <= 0) return false;
  if (finishPendingChat(pendingRoomChats, id)) {
    setChatStatus(msg.message || '消息未发送，请重试');
    return true;
  }
  if (finishPendingChat(pendingDirectChats, id)) {
    setDmStatus(msg.message || '私聊消息未发送，请重试');
    return true;
  }
  return false;
}

function setChatStatus(text) {
  const status = document.getElementById('chat-status');
  if (!status) return;
  if (chatStatusTimer) clearTimeout(chatStatusTimer);
  status.textContent = text;
  status.hidden = !text;
  chatStatusTimer = text ? setTimeout(() => {
    status.textContent = '';
    status.hidden = true;
    chatStatusTimer = null;
  }, 3000) : null;
}

function sendRoomChatMessage(text, clearInputOnAck = false) {
  const message = String(text || '').trim();
  if (!message) return false;
  if (!ws || ws.readyState !== WebSocket.OPEN) {
    setChatStatus('连接已断开，消息暂未发送');
    return false;
  }
  if (lastChatSentAt && Date.now() - lastChatSentAt < CHAT_SEND_INTERVAL_MS) {
    setChatStatus('发送间隔需 1 秒，请稍后重试');
    return false;
  }
  const id = nextChatRequestId();
  const pending = { id, message, clearInputOnAck, timer: null };
  pendingRoomChats.set(id, pending);
  rememberPendingChat(pending, () => setChatStatus('消息确认超时，内容仍保留，请重试'));
  send({ type: 'CHAT', action: id, message });
  lastChatSentAt = Date.now();
  setChatStatus('发送中…');
  return true;
}

function sendQuickChat(text) {
  if (!['PLAYING', 'WAITING', 'OVER'].includes(gameState)) return;
  if (myId === 'SPECTATOR') return;
  sendRoomChatMessage(text);
}

/** 大厅实时人气：在线人数与对局数，让玩家判断现在是否有人一起玩 */
function loadOnlineStats() {
  fetch('/api/stats')
    .then(r => r.json())
    .then(s => {
      const el = document.getElementById('online-count');
      if (!el) return;
      const players = Number(s.totalPlayers || 0);
      const playing = Number(s.playingRooms || 0);
      el.textContent = '在线 ' + players + ' · 对局 ' + playing;
    })
    .catch(() => {});
}

function sendChat() {
  const input = document.getElementById('chat-input');
  if (!input) return;
  const msg = input.value.trim();
  if (!msg) return;
  sendRoomChatMessage(msg, true);
}

function surrender() {
  if (gameState !== 'PLAYING' || myId === 'SPECTATOR') return;
  showConfirm('确定要认输吗？', function() { send({ type: 'SURRENDER' }); });
}

let confirmReturnFocus = null;
let activeConfirmCleanup = null;

function showConfirm(message, onOk) {
  var dlg = document.getElementById('confirm-dialog');
  var wasOpen = dlg.classList.contains('show');
  var returnFocus = wasOpen ? confirmReturnFocus : document.activeElement;
  if (activeConfirmCleanup) activeConfirmCleanup(false);
  confirmReturnFocus = returnFocus;
  document.getElementById('confirm-msg').textContent = message;
  var cancelBtn = document.getElementById('confirm-cancel');
  // 如果没有 onOk，说明是纯提示，只显示确定按钮
  cancelBtn.style.display = onOk ? 'inline-block' : 'none';
  dlg.classList.add('show');
  var okBtn = document.getElementById('confirm-ok');
  okBtn.textContent = onOk ? '确定' : '知道了';
  function cleanup(restoreFocus) {
    dlg.classList.remove('show');
    okBtn.removeEventListener('click', onOkHandler);
    cancelBtn.removeEventListener('click', onCancel);
    if (activeConfirmCleanup === cleanup) activeConfirmCleanup = null;
    if (restoreFocus !== false) {
      var target = confirmReturnFocus;
      confirmReturnFocus = null;
      if (target && document.contains(target) && typeof target.focus === 'function') {
        target.focus({ preventScroll: true });
      }
    }
  }
  function onOkHandler() { cleanup(); if (onOk) onOk(); }
  function onCancel() { cleanup(); }
  activeConfirmCleanup = cleanup;
  okBtn.addEventListener('click', onOkHandler);
  cancelBtn.addEventListener('click', onCancel);
  (onOk ? cancelBtn : okBtn).focus({ preventScroll: true });
}

function trapConfirmFocus(event) {
  const modal = document.getElementById('confirm-dialog');
  if (!modal?.classList.contains('show')) return false;
  const ok = document.getElementById('confirm-ok');
  const cancel = document.getElementById('confirm-cancel');
  const cancelVisible = cancel && window.getComputedStyle(cancel).display !== 'none';
  if (event.key === 'Escape') {
    event.preventDefault();
    (cancelVisible ? cancel : ok)?.click();
    return true;
  }
  if (event.key !== 'Tab') return false;
  const focusable = [ok, cancelVisible ? cancel : null].filter(button => button && !button.disabled);
  if (!focusable.length) {
    event.preventDefault();
    return true;
  }
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  const active = document.activeElement;
  if (event.shiftKey && (!modal.contains(active) || active === first)) {
    event.preventDefault();
    last.focus({ preventScroll: true });
    return true;
  }
  if (!event.shiftKey && (!modal.contains(active) || active === last)) {
    event.preventDefault();
    first.focus({ preventScroll: true });
    return true;
  }
  return false;
}

function dismissOverlay() {
  hideSettlementEntry();
  // 关闭结算浮层后，底部仍要保留重开进度和两个出口。
  const bar = document.getElementById('restart-bar');
  if (bar && myId !== 'SPECTATOR') bar.style.display = 'flex';
  renderRematchState();
  document.getElementById('board-canvas')?.focus({ preventScroll: true });
}

function requestRestart() {
  if (myId === 'SPECTATOR') return;

  if (gameState === 'OVER') {
    if (rematchState && rematchState.canRematch === false) return;
    if (rematchState && rematchState.readyPlayerIds && rematchState.readyPlayerIds.includes(myId)) {
      send({ type: 'CANCEL_RESTART' });
    } else {
      send({ type: 'RESTART' });
    }
  } else if (gameState === 'WAITING') {
    initGameModule(currentGameType);
    moveCount = 0;
    lastMove = null;
    winLine = null;
    document.getElementById('move-count').textContent = '落子数: 0';
    drawBoard();
  }
}

/** 服务端下发的再来一局状态：准备名单、真人数量与截止时间。 */
function updateRematchState(value) {
  rematchState = value || null;
  renderRematchState();
}

function rematchNameOf(playerId) {
  const p = players && players[playerId];
  return p && p.name ? p.name : '玩家';
}

function renderRematchState() {
  const gameoverBtn = document.getElementById('gameover-restart');
  const barBtn = document.getElementById('restart-bar-restart');
  const readyList = rematchState && Array.isArray(rematchState.readyPlayerIds)
    ? rematchState.readyPlayerIds : [];
  const waitingList = rematchState && Array.isArray(rematchState.waitingPlayerIds)
    ? rematchState.waitingPlayerIds : [];
  const canRematch = !rematchState || rematchState.canRematch !== false;
  const unavailable = !canRematch;
  const iAmReady = canRematch && !!myId && readyList.includes(myId);
  const pending = !!(rematchState && rematchState.pending);
  const humans = (rematchState && rematchState.humanPlayers) || 0;
  const waitingForOthers = !iAmReady && waitingList.length > 0 && readyList.length > 0;

  [gameoverBtn, barBtn].forEach(function (btn) {
    if (!btn) return;
    btn.disabled = unavailable;
    btn.textContent = unavailable ? '人数不足，无法重开'
      : iAmReady ? '撤回准备' : waitingForOthers ? '接受再来一局' : '再来一局';
    btn.setAttribute('aria-pressed', iAmReady ? 'true' : 'false');
  });

  if (rematchTimer) { clearInterval(rematchTimer); rematchTimer = null; }
  ['rematch-status', 'restart-rematch-status'].forEach(function (id) {
    const status = document.getElementById(id);
    if (!status) return;
    status.className = 'rematch-status' + (id === 'restart-rematch-status' ? ' rematch-status-bar' : '')
      + (pending ? ' pending' : '') + (unavailable ? ' unavailable' : '');
    status.replaceChildren();
    if (!pending && !unavailable) {
      status.hidden = true;
      return;
    }
    status.hidden = false;
    const title = document.createElement('div');
    title.className = 'rematch-title';
    title.textContent = unavailable ? '无法在本房间开始新一局'
      : iAmReady ? '已准备，等待其他人确认' : '有人想再来一局';
    const detail = document.createElement('div');
    detail.className = 'rematch-detail';
    if (unavailable) {
      detail.textContent = '有玩家已离开；返回大厅后可重新匹配。';
      status.append(title, detail);
      return;
    }
    detail.textContent = '已准备 ' + readyList.length + '/' + humans
      + (waitingList.length ? ' · 等待 ' + waitingList.map(rematchNameOf).join('、') : '');
    const countdown = document.createElement('div');
    countdown.className = 'rematch-countdown';
    countdown.dataset.statusId = id;
    status.append(title, detail, countdown);
  });
  if (pending) startRematchCountdown();
}

function startRematchCountdown() {
  if (rematchTimer) { clearInterval(rematchTimer); rematchTimer = null; }
  const tick = function () {
    const elements = document.querySelectorAll('.rematch-countdown');
    if (!elements.length || !rematchState || !rematchState.expiresAt) return;
    const seconds = Math.max(0, Math.ceil((Number(rematchState.expiresAt) - Date.now()) / 1000));
    const text = seconds > 0
      ? '倒计时 ' + Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
      : '已超时，可重新发起';
    elements.forEach(function (el) { el.textContent = text; });
    if (seconds <= 0) {
      if (rematchTimer) { clearInterval(rematchTimer); rematchTimer = null; }
    }
  };
  tick();
  rematchTimer = setInterval(tick, 1000);
}

// ============================================================
// 大厅：游戏选择
// ============================================================
// Selector, search and favorites are provided by js/lobby-games.js.

// ============================================================
// 玩法规则：大厅卡片与对局内共用；内容来自 GameModules[type].rules
// ============================================================
let rulesGameType = null;
let rulesReturnFocus = null;
let rulesOpen = false;

/** 打开规则弹层；大厅与对局都可用，同一份模块元数据保证不会出现两套教程。 */
function openRules(type) {
  const game = GameModules[type];
  const modal = document.getElementById('rules-modal');
  if (!game || !modal) return;
  const rules = game.rules || {};
  const steps = rules.steps || [];
  rulesGameType = type;
  rulesReturnFocus = document.activeElement;
  rulesOpen = true;

  document.getElementById('rules-title').textContent = game.name + (game.icon ? ' ' + game.icon : '');
  document.getElementById('rules-sub').textContent = game.footer || '';
  document.getElementById('rules-body').innerHTML =
    '<div class="rules-goal"><span class="rules-label">目标</span><p>' + escHtml(rules.goal || '—') + '</p></div>'
    + '<div class="rules-section"><span class="rules-label">怎么玩</span><ol class="rules-steps">'
    + steps.map(s => '<li>' + escHtml(s) + '</li>').join('')
    + '</ol></div>'
    + ((rules.tips && rules.tips.length)
      ? '<div class="rules-section"><span class="rules-label">小提示</span><ul class="rules-tips">'
        + rules.tips.map(s => '<li>' + escHtml(s) + '</li>').join('') + '</ul></div>'
      : '');
  const minutes = Math.round((game.totalTime || 300) / 60);
  const minPlayers = game.minPlayers || 2;
  const maxPlayers = game.maxPlayers || 2;
  document.getElementById('rules-meta').textContent = '每步 ' + (game.stepTime || 30) + ' 秒 · 每方约 '
    + minutes + ' 分钟 · ' + (minPlayers === maxPlayers ? maxPlayers : minPlayers + '–' + maxPlayers) + ' 人';
  // 对局中已经坐在房间里：隐藏「人机练习」，避免把当前对局跳出到新房间的误导入口。
  const soloBtn = document.getElementById('rules-solo');
  const inGame = typeof gameState !== 'undefined' && ['WAITING', 'PLAYING', 'OVER'].includes(gameState);
  soloBtn.style.display = inGame ? 'none' : 'inline-block';
  if (inGame) document.getElementById('rules-meta').textContent += ' · 当前对局进行中';
  modal.classList.add('show');
  document.body.classList.add('modal-open');
  const closeBtn = document.getElementById('rules-close');
  if (closeBtn) closeBtn.focus({ preventScroll: true });
}

/** 对局内「查看玩法规则」：读取当前房间玩法，而不是大厅选中项。 */
function openRulesFromGame() {
  openRules(currentGameType || selectedGameType || 'GOMOKU');
}

/** 从规则弹层直接开始人机练习：关掉弹层后走正常难度选择流程。 */
function startSoloFromRules() {
  const type = rulesGameType;
  closeRules();
  if (type) startSoloGame(type);
}

function closeRules() {
  const modal = document.getElementById('rules-modal');
  if (modal) modal.classList.remove('show');
  document.body.classList.remove('modal-open');
  rulesGameType = null;
  if (rulesOpen && rulesReturnFocus && typeof rulesReturnFocus.focus === 'function') {
    const target = rulesReturnFocus;
    // 触发元素可能位于重绘后的卡片中；不存在时焦点回到 body，不强行聚焦已移除节点。
    if (document.contains(target)) target.focus({ preventScroll: true });
  }
  rulesOpen = false;
  rulesReturnFocus = null;
}

/** 玩法规则是模态对话框；键盘焦点须留在弹层内，并跳过隐藏的人机入口。 */
function trapRulesFocus(e) {
  if (e.key !== 'Tab') return false;
  const modal = document.getElementById('rules-modal');
  if (!modal?.classList.contains('show')) return false;

  const focusable = Array.from(modal.querySelectorAll(
    'a[href], area[href], button, input:not([type="hidden"]), select, textarea, [tabindex]'))
    .filter(el => el.tabIndex >= 0 && !el.disabled && !el.hidden && !el.closest('[hidden]'))
    .filter(el => {
      const style = window.getComputedStyle(el);
      return style.display !== 'none' && style.visibility !== 'hidden';
    });
  if (!focusable.length) {
    e.preventDefault();
    return true;
  }

  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  const active = document.activeElement;
  if (e.shiftKey && (!modal.contains(active) || active === first)) {
    e.preventDefault();
    last.focus({ preventScroll: true });
    return true;
  }
  if (!e.shiftKey && (!modal.contains(active) || active === last)) {
    e.preventDefault();
    first.focus({ preventScroll: true });
    return true;
  }
  return false;
}

// Esc 关闭；点遮罩关闭；移动端底部按钮仍可操作，不锁滚动。
document.addEventListener('keydown', function (e) {
  if (document.getElementById('replay-modal')?.open) return;
  if (trapConfirmFocus(e)) return;
  if (trapGameoverFocus(e)) return;
  if (trapAchievementFocus(e)) return;
  if (trapDmFocus(e)) return;
  if (trapReportFocus(e)) return;
  if (trapAccountModalFocus(e)) return;
  if (trapAdminFocus(e)) return;
  if (trapDifficultyFocus(e)) return;
  if (trapProfileFocus(e)) return;
  if (trapMyReportsFocus(e)) return;
  if (trapRulesFocus(e)) return;
  if (e.key === 'Tab' && trapOnboardingFocus(e)) return;
  if (e.key === 'Escape') {
    const accountModal = document.getElementById('account-security-modal');
    const rotationPanel = document.getElementById('recovery-rotate-panel');
    if (accountModal?.classList.contains('show') && rotationPanel && !rotationPanel.hidden) {
      e.preventDefault();
      cancelRecoveryRotation();
      return;
    }
  }
  if (e.key !== 'Escape') return;
  if (document.getElementById('onboard-overlay')?.classList.contains('show')) {
    e.preventDefault();
    dismissOnboarding();
    return;
  }
  if (document.getElementById('rules-modal')?.classList.contains('show')) {
    closeRules();
    return;
  }
  if (document.getElementById('profile-modal')?.classList.contains('show')) closePlayerProfile();
});
document.getElementById('rules-modal')?.addEventListener('click', function (e) {
  if (e.target === e.currentTarget) closeRules();
});
document.getElementById('achv-modal')?.addEventListener('click', function (e) {
  if (e.target === e.currentTarget) closeAchievementWall();
});
document.getElementById('dm-modal')?.addEventListener('click', function (e) {
  if (e.target === e.currentTarget) closeDm();
});
document.getElementById('report-modal')?.addEventListener('click', function (e) {
  if (e.target === e.currentTarget) closeReport();
});
document.getElementById('admin-modal')?.addEventListener('click', function (e) {
  if (e.target === e.currentTarget) closeAdmin();
});
document.getElementById('profile-modal')?.addEventListener('click', function (e) {
  if (e.target === e.currentTarget) closePlayerProfile();
});
document.getElementById('onboard-overlay')?.addEventListener('click', function (e) {
  if (e.target === e.currentTarget) dismissOnboarding();
});

/**
 * 单机模式：建房 + 立刻加入电脑，一步开局。
 *
 * 服务端本来就有 ADD_AI，但之前要玩家手动点两次（快速开始 → 添加电脑）。
 * 这里把「选难度」也一起收进来，默认中等。
 */
/** 大厅头部的「人机对战」：用当前选中的玩法直接开局 */
function startSoloQuick() {
  startSoloGame(selectedGameType || 'GOMOKU');
}

function startSoloGame(type) {
  // 先用界面内弹层选「难度」（卡牌再选套牌），再开局。
  askSoloDifficulty(type, function (difficulty, deck, deckCards) {
    selectedGameType = type;
    matchRoomIsPublic = false;
    currentRoomPrivate = true;
    initGameModule(type);
    showGame();
    setStatusMsg('正在准备人机对战…', 'waiting');
    addChat('人机对战：正在创建房间…' + (deck ? '（套牌：' + deckLabel(deck) + '）' : ''), 'system');

    // JOIN 里带 deck：套牌必须开局前定下来（服务端建库时读取）。
    const joinMsg = { type: 'JOIN', playerName: myName, gameType: type, createRoom: true, playerCount: selectedPlayerCount(type), entryMode: 'AI' };
    if (deck) joinMsg.deck = deck;
    // 自定义套牌：把配比 JSON 一起带上（服务端会独立校验）
    if (deckCards) joinMsg.deckCards = JSON.stringify(deckCards);
    send(joinMsg);
    setTimeout(function () {
      const aiMsg = { type: 'ADD_AI', data: String(difficulty) };
      // AI 也给它一套套牌，否则永远均衡，风格对抗就没了
      if (deck) aiMsg.deck = counterDeck(deck);
      const count = selectedPlayerCount(type) - 1;
      for (let i = 0; i < count; i++) setTimeout(() => send(aiMsg), i * 350);
    }, 500);
  });
}

// ============================================================
// 自定义套牌编辑器
// ============================================================
// 卡牌清单必须与服务端 Card 枚举保持一致：名字（枚举名）用于传输，
// 中文名/费用用于展示。服务端会用「枚举名」反查校验，写错会被拒。
const DECK_CARDS = [
  { key: 'FOOTMAN',     label: '步兵',     cost: 1, atk: 1, hp: 2, desc: '1/2' },
  { key: 'ARCHER',      label: '弓箭手',   cost: 2, atk: 2, hp: 1, desc: '2/1 冲锋' },
  { key: 'KNIGHT',      label: '骑士',     cost: 3, atk: 3, hp: 3, desc: '3/3' },
  { key: 'GUARDIAN',    label: '守卫',     cost: 4, atk: 2, hp: 5, desc: '2/5 嘲讽' },
  { key: 'DRAGON',      label: '幼龙',     cost: 6, atk: 6, hp: 5, desc: '6/5' },
  { key: 'FIREBALL',    label: '火球术',   cost: 3, atk: 0, hp: 0, desc: '造成 4 点伤害' },
  { key: 'HEAL',        label: '治疗术',   cost: 2, atk: 0, hp: 0, desc: '恢复 5 点生命' },
  { key: 'CLEAVE',      label: '横扫',     cost: 5, atk: 0, hp: 0, desc: '敌方随从各 3 伤' },
  { key: 'BUFF',        label: '鼓舞',     cost: 2, atk: 0, hp: 0, desc: '一个随从 +2/+2' },
  { key: 'BERSERKER',   label: '狂战士',   cost: 4, atk: 4, hp: 3, desc: '4/3 战吼 2 伤' },
  { key: 'BONE_DRAGON', label: '骨龙',     cost: 5, atk: 4, hp: 4, desc: '4/4 亡语 3 伤' },
  { key: 'SHIELD_GUARD',label: '圣盾卫兵', cost: 4, atk: 3, hp: 2, desc: '3/2 圣盾嘲讽' },
  { key: 'SKELETON',    label: '骷髅',     cost: 3, atk: 2, hp: 2, desc: '2/2 亡语召唤' },
  { key: 'VAMPIRE',      label: '吸血鬼',   cost: 4, atk: 3, hp: 4, desc: '3/4 吸血' },
  { key: 'VAMPIRE_LORD', label: '血族领主', cost: 7, atk: 6, hp: 6, desc: '6/6 吸血' },
  { key: 'SWORDSMAN',    label: '剑客',     cost: 3, atk: 2, hp: 4, desc: '2/4 连击 +2 攻' },
  { key: 'ASSASSIN',     label: '刺客',     cost: 5, atk: 3, hp: 3, desc: '3/3 连击 冲锋' },
  { key: 'SHIELD_BEARER',label: '持盾者',   cost: 2, atk: 1, hp: 4, desc: '1/4 嘲讽' },
  { key: 'WAR_TITAN',    label: '战争泰坦', cost: 8, atk: 9, hp: 9, desc: '9/9 圣盾嘲讽' },
  { key: 'NECROMANCER',  label: '死灵法师', cost: 6, atk: 5, hp: 5, desc: '5/5 亡语召唤 3/3' },
  { key: 'BLOOD_QUEEN',  label: '血皇后',   cost: 7, atk: 5, hp: 6, desc: '5/6 吸血连击' },
];
const MAX_COPIES = 6;
const DECK_SIZE = 30;

let deckDraft = {}; // { FOOTMAN: 6, ... }

// ============================================================
// 套牌本地保存
// ============================================================
// 用 localStorage 记住玩家上次配的套牌：每次打开编辑器都从空白开始，
// 等于让玩家重复劳动一遍（30 次点击），体验很差。
const DECK_STORAGE_KEY = 'gomoku_custom_deck_v1';

/**
 * 读取上次保存的配比。
 *
 * 必须做**结构校验**：localStorage 是用户可编辑的，也可能残留旧版本格式。
 * 读到一个坏数据就让整个编辑器崩掉（或开局被服务端拒）是不可接受的，
 * 所以任何异常/unrecognized 字段都直接当作"没有保存过"。
 */
function loadSavedDeck() {
  try {
    const raw = localStorage.getItem(DECK_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};

    const known = new Set(DECK_CARDS.map(c => c.key));
    const result = {};
    let total = 0;
    for (const [key, val] of Object.entries(parsed)) {
      if (!known.has(key)) continue;                 // 忽略未知卡（旧版本残留）
      const n = Math.floor(Number(val));
      if (!Number.isFinite(n) || n <= 0) continue;    // 忽略非法数量
      const capped = Math.min(n, MAX_COPIES);         // 夹到单卡上限
      if (total + capped > DECK_SIZE) break;          // 夹到总数上限
      result[key] = capped;
      total += capped;
    }
    return result;
  } catch (e) {
    return {}; // 坏数据一律当作没存过
  }
}

/** 保存配比（空配比则清除记录） */
function saveDeck(draft) {
  try {
    const total = Object.values(draft || {}).reduce((a, b) => a + b, 0);
    if (total <= 0) {
      localStorage.removeItem(DECK_STORAGE_KEY);
      return;
    }
    localStorage.setItem(DECK_STORAGE_KEY, JSON.stringify(draft));
  } catch (e) {
    // 隐私模式/配额满：保存失败不影响本局，静默忽略
  }
}

/** 渲染编辑器（首次打开或计数变化时调用） */
function renderDeckEditor() {
  const grid = document.getElementById('de-cards');
  const countEl = document.getElementById('de-count');
  const startBtn = document.getElementById('de-start');
  if (!grid) return;

  let total = 0;
  Object.values(deckDraft).forEach(n => { total += n; });

  grid.innerHTML = DECK_CARDS.map(c => {
    const n = deckDraft[c.key] || 0;
    return `<div class="de-card${n > 0 ? ' in-deck' : ''}" data-key="${c.key}">
      <div class="de-top">
        <span class="de-name">${escHtml(c.label)}</span>
        <span class="de-n${n === 0 ? ' zero' : ''}">${n}</span>
      </div>
      <div class="de-meta">${c.cost} 费 · ${escHtml(c.desc)}</div>
    </div>`;
  }).join('');

  if (countEl) {
    countEl.textContent = total + ' / ' + DECK_SIZE;
    countEl.className = 'de-count' + (total === DECK_SIZE ? ' full' : (total > DECK_SIZE ? ' over' : ''));
  }
  // 只有正好 30 张才允许开始
  if (startBtn) startBtn.disabled = total !== DECK_SIZE;
}

/** 只更新某张卡的计数显示（避免整格重建吞掉快速点击） */
function updateDeckCard(key) {
  const el = document.querySelector(`.de-card[data-key="${key}"]`);
  if (!el) return;
  const n = deckDraft[key] || 0;
  el.classList.toggle('in-deck', n > 0);
  const nEl = el.querySelector('.de-n');
  if (nEl) {
    nEl.textContent = n;
    nEl.classList.toggle('zero', n === 0);
  }
}

/** 更新总数与开始按钮可用性 */
function updateDeckCounter() {
  const countEl = document.getElementById('de-count');
  const startBtn = document.getElementById('de-start');
  let total = 0;
  Object.values(deckDraft).forEach(n => { total += n; });
  if (countEl) {
    countEl.textContent = total + ' / ' + DECK_SIZE;
    countEl.className = 'de-count' + (total === DECK_SIZE ? ' full' : (total > DECK_SIZE ? ' over' : ''));
  }
  if (startBtn) startBtn.disabled = total !== DECK_SIZE;
}

/** 绑定编辑器交互（只绑一次） */
function bindDeckEditor(onStart) {
  const grid = document.getElementById('de-cards');
  const resetBtn = document.getElementById('de-reset');
  const startBtn = document.getElementById('de-start');
  if (!grid || grid.dataset.bound === '1') return;
  grid.dataset.bound = '1';

  // 左键 +1，右键 -1（比加减两个按钮省空间，移动端长按也能用）
  grid.addEventListener('click', function (e) {
    const el = e.target.closest ? e.target.closest('.de-card') : null;
    if (!el) return;
    const key = el.dataset.key;
    const cur = deckDraft[key] || 0;
    let total = 0;
    Object.values(deckDraft).forEach(n => { total += n; });
    if (cur >= MAX_COPIES) return;      // 单卡上限
    if (total >= DECK_SIZE) return;     // 总数上限
    deckDraft[key] = cur + 1;
    // 只更新这卡的计数与总数，不重建整个网格。
    // 之前是整格重建：快速连点会命中已被替换的旧节点，点击被吞掉
    // （实测连点 6 次只加上了 1 次）。
    updateDeckCard(key);
    updateDeckCounter();
    saveDeck(deckDraft);
  });

  grid.addEventListener('contextmenu', function (e) {
    const el = e.target.closest ? e.target.closest('.de-card') : null;
    if (!el) return;
    e.preventDefault();
    const key = el.dataset.key;
    const cur = deckDraft[key] || 0;
    if (cur <= 0) return;
    if (cur === 1) delete deckDraft[key];
    else deckDraft[key] = cur - 1;
    updateDeckCard(key);
    updateDeckCounter();
    saveDeck(deckDraft);
  });

  if (resetBtn) resetBtn.onclick = function () {
    deckDraft = {};
    saveDeck(deckDraft); // 清空时一并删掉本地记录，避免下次又恢复回来
    renderDeckEditor();
  };

  if (startBtn) startBtn.onclick = function () {
    let total = 0;
    Object.values(deckDraft).forEach(n => { total += n; });
    if (total !== DECK_SIZE) return;
    onStart(deckDraft);
  };
}

/** 套牌名 → 中文标签 */
function deckLabel(deck) {
  return ({ BALANCED: '均衡', AGGRO: '快攻', CONTROL: '控制' })[deck] || deck;
}

/**
 * 给 AI 选一套与玩家不同的风格：
 * 快攻对控制、控制对快攻，让每局的对抗关系是明确的。
 */
function counterDeck(myDeck) {
  if (myDeck === 'AGGRO') return 'CONTROL';
  if (myDeck === 'CONTROL') return 'AGGRO';
  return 'AGGRO';
}

/**
 * 单机开局前的配置弹层：先选难度，卡牌玩法再选套牌。
 *
 * 回调签名 (difficulty, deck)；非卡牌玩法的 deck 为 null。
 * 交互：点难度项 = 选中；卡牌玩法会展开套牌区，点套牌即开局；
 * 非卡牌玩法点难度即直接开局（不额外多一步）。
 */
function askSoloDifficulty(type, onConfirm) {
  const dlg = document.getElementById('difficulty-dialog');
  if (!dlg) {
    onConfirm(4, null);
    return;
  }

  const isCard = type === 'CARD';
  const nameEl = document.getElementById('difficulty-game');
  const mod = GameModules[type];
  if (nameEl && mod) nameEl.textContent = mod.name;

  const deckSection = document.getElementById('deck-section');
  const diffOpts = [...dlg.querySelectorAll('.difficulty-opt')];
  const deckOpts = [...dlg.querySelectorAll('.deck-opt')];

  let chosenDiff = 4;
  let chosenDeck = 'BALANCED';
  let customDeckPayload = null;

  function setPressed(buttons, selected) {
    buttons.forEach(button => button.setAttribute('aria-pressed', String(button === selected)));
  }

  function cleanup(restoreFocus = true) {
    dlg.classList.remove('show');
    document.body.classList.remove('modal-open');
    dlg.onclick = null;
    diffOpts.forEach(function (b) { b.onclick = null; b.classList.remove('selected'); });
    deckOpts.forEach(function (b) { b.onclick = null; });
    if (deckSection) deckSection.style.display = 'none';
    const editorEl2 = document.getElementById('deck-editor');
    if (editorEl2) editorEl2.style.display = 'none';
    const cancelEl = document.getElementById('difficulty-cancel');
    if (cancelEl) cancelEl.onclick = null;
    if (restoreFocus) {
      const target = difficultyReturnFocus;
      difficultyReturnFocus = null;
      if (target && document.contains(target) && target.getClientRects().length && typeof target.focus === 'function') {
        target.focus({ preventScroll: true });
      }
    } else {
      difficultyReturnFocus = null;
    }
  }

  function finish() {
    const deck = isCard ? chosenDeck : null;
    const cards = (deck === 'CUSTOM') ? customDeckPayload : null;
    cleanup(false);
    onConfirm(chosenDiff, deck, cards);
  }

  const editorEl = document.getElementById('deck-editor');

  // 套牌项：预组选中即开局；「自定义」展开编辑器
  deckOpts.forEach(function (b) {
    b.classList.toggle('selected', b.dataset.deck === 'BALANCED');
    b.setAttribute('aria-pressed', String(b.dataset.deck === 'BALANCED'));
    b.onclick = function () {
      const picked = b.dataset.deck || 'BALANCED';
      if (picked === 'CUSTOM') {
        deckOpts.forEach(function (x) { x.classList.toggle('selected', x === b); });
        setPressed(deckOpts, b);
        if (editorEl) editorEl.style.display = 'block';
        // 恢复上次保存的配比：让玩家从"上次那套"继续改，
        // 而不是每次重新点 30 下（原来直接清空，重复劳动很明显）。
        deckDraft = loadSavedDeck();
        bindDeckEditor(function (draft) {
          chosenDeck = 'CUSTOM';
          customDeckPayload = Object.assign({}, draft);
          finish();
        });
        renderDeckEditor();
        return;
      }
      if (editorEl) editorEl.style.display = 'none';
      chosenDeck = picked;
      setPressed(deckOpts, b);
      finish();
    };
  });

  diffOpts.forEach(function (b) {
    b.classList.toggle('selected', Number(b.dataset.diff) === 4);
    b.setAttribute('aria-pressed', String(Number(b.dataset.diff) === 4));
    b.onclick = function () {
      chosenDiff = Number(b.dataset.diff) || 4;
      diffOpts.forEach(function (x) { x.classList.toggle('selected', x === b); });
      setPressed(diffOpts, b);
      if (isCard) {
        // 卡牌还要选套牌，展开第二步
        if (deckSection) deckSection.style.display = 'block';
      } else {
        finish();
      }
    };
  });

  if (deckSection) deckSection.style.display = 'none';

  const cancelEl = document.getElementById('difficulty-cancel');
  if (cancelEl) cancelEl.onclick = cleanup;
  dlg.onclick = function (e) { if (e.target === dlg) cleanup(); };

  if (!dlg.classList.contains('show')) difficultyReturnFocus = document.activeElement;
  dlg.classList.add('show');
  document.body.classList.add('modal-open');
  dlg.querySelector('.difficulty-opt.selected')?.focus({ preventScroll: true });
}

// ============================================================
// 消息处理
// ============================================================
function handleMessage(msg, openingChallenge = false) {
  switch (msg.type) {
    case 'PING':
      heartbeatAwaiting = false;
      heartbeatAckAt = Date.now();
      if (heartbeatTimeoutTimer) { clearTimeout(heartbeatTimeoutTimer); heartbeatTimeoutTimer = null; }
      break;

    case 'ROOM_LIST':
      // 收到 ROOM_LIST 说明连接已恢复：无论此前停在登录页还是大厅，都复位重连计数
      reconnectAttempts = 0;
      hideReconnectUi();
      setStatus(true, '已连接');
      // 首次收到 ROOM_LIST 说明连接合法，正式进入大厅
      if (document.getElementById('login-screen').style.display !== 'none') {
        document.getElementById('login-screen').style.display = 'none';
        showLobby();
        updatePlayerCountSelector();
        loadLeaderboard();
        if (openingChallenge && !pendingJoinCode) startSoloGame('GOMOKU');
        else maybeShowOnboarding();
        // 邀请链接（/?room=CODE）：登录成功后直接进房，不用再点一次
        if (pendingJoinCode) {
          const code = pendingJoinCode;
          pendingJoinCode = '';
          doJoinByCode(code);
        }
      }
      handleRoomList(msg);
      break;

    case 'ROOM_INFO':
      handleRoomInfo(msg);
      break;

    case 'WAITING':
      handleWaiting(msg);
      break;

    case 'GAME_START':
      handleGameStart(msg);
      break;

    case 'GAME_SYNC':
      handleGameSync(msg);
      break;

    case 'GAME_MOVE':
      handleGameMove(msg);
      break;

    case 'GAME_OVER':
      handleGameOver(msg);
      break;

    case 'GAME_CHAT':
      handleGameChat(msg);
      break;

    case 'PLAYER_STATUS':
      // 玩家断线/重连通知（不重置棋盘）
      if (msg.roomId && msg.roomId !== roomId) break;
      try {
        if (msg.data) updateConnectionState(JSON.parse(msg.data), msg.roomId || roomId);
      } catch (_) { }
      if (msg.message) {
        addChat(msg.message, 'system');
        // 新协议使用持续连接提示，保留当前回合的操作指引；旧协议仍显示文字通知。
        if (!msg.data) setStatusMsg(msg.message, 'waiting');
      }
      break;

    case 'RESTART_REQUEST':
      // 多人局不能只弹一次「对手请求」：先点的人看不到后来者，
      // 也无法在结算浮层里确认进度。服务端把准备名单与截止时间放在 data 里，
      // 这里统一渲染成持续状态；老服务端没有 data 时仍按旧提示处理。
      try {
        const payload = msg.data ? JSON.parse(msg.data) : null;
        if (payload) updateRematchState(payload);
      } catch (_) { }
      if (msg.message) addChat(msg.message, 'system');
      break;

    case 'TIMER_SYNC':
      handleTimerSync(msg);
      break;

    case 'FRIEND_EVENT':
      // 好友事件实时提醒（上线/下线/收到申请/申请通过）；旧前端无此分支会静默忽略
      handleFriendEvent(msg);
      break;

    case 'DIRECT_MSG':
      handleDirectMsg(msg);
      break;

    case 'ERROR':
      if (msg.data === 'ADD_AI_REJECTED') {
        if (gameState === 'WAITING' && (!msg.roomId || msg.roomId === roomId)) finishAiFill(msg.message);
        break;
      }
      // 从邀请链接自动进房期间，任何加入错误都必须退出空白对局页；认证失效仍走账号恢复流程。
      if (inviteJoinPending && msg.data !== 'AUTH_EXPIRED' && msg.data !== 'SESSION_REVOKED') {
        inviteJoinPending = false;
        pendingInviteContext = null;
        hideInviteLanding();
        showLobby();
        const message = /加入房间|房间号|房间可能|已开局|已满/.test(msg.message || '')
          ? '邀请房间已失效，已返回大厅'
          : (msg.message || '邀请加入失败，已返回大厅');
        showConfirm(message, null);
        break;
      }
      if (msg.data === 'AUTH_EXPIRED') {
        expireAccountSession(msg.message);
        break;
      }
      // 当前设备改密的 HTTP 响应会携新 token；保留 session 以恢复原座位。
      if (msg.data === 'SESSION_REVOKED') {
        setStatusMsg(msg.message || '登录凭证已更新，正在重新连接…', 'waiting');
        break;
      }
      if (handleChatRequestError(msg)) break;
      // Silently handle reconnect failure — clear stale session
      if (msg.message && msg.message.includes('重连')) {
        mySessionId = null;
        clearPersistedSession();
        break;
      }
      // IP 限流：停止重连，留在登录页
      if (msg.message && msg.message.includes('连接数超限')) {
        reconnectAttempts = MAX_RECONNECT; // 阻止指数退避重连
        showConfirm(msg.message, null);
        showLogin();
        break;
      }
      // 私聊未送达（对方不在线/非好友/过长）：状态栏内联提示，不弹模态打断
      if (msg.message && msg.message.includes('私聊')) {
        setStatusMsg(msg.message, 'error');
        break;
      }
      // 举报相关错误：回填到举报弹窗里，方便直接改了再提交
      if (msg.message && /举报|电脑玩家|被封禁|禁言/.test(msg.message)) {
        const hint = document.getElementById('report-hint');
        if (hint && document.getElementById('report-modal').classList.contains('show')) {
          hint.textContent = msg.message;
        } else {
          setStatusMsg(msg.message, 'error');
        }
        break;
      }
      // 落子被拒：用服务端回传的真实手数校准本地 moveSeq
      // （否则本地序号一旦超前，后续每一步都会被服务端判为 seq 不匹配而永久失败）
      handleHighCardError(msg);
      handleBlackjackError();
      if (msg.message === '无效落子' && msg.data !== null && msg.data !== undefined) {
        const serverSeq = parseInt(msg.data, 10);
        if (!isNaN(serverSeq)) moveSeq = serverSeq;
        if (currentGameType === 'BATTLESHIP' && typeof resetBattleshipPendingPlacement === 'function') {
          resetBattleshipPendingPlacement();
        }
        setStatusMsg('该落子无效，已同步手数，请重试', 'opponent-turn');
        break;
      }
      showConfirm(msg.message || '未知错误', null);
      if (msg.message === '房间内玩家已全部离开，房间解散' || msg.message.includes('失败') || msg.message.includes('不存在') || msg.message.includes('已满')) {
        showLobby();
      }
      break;
  }
}

function handleWaiting(msg) {
  resetConnectionPresence();
  gameState = 'WAITING';
  updateCheckersDrawProgress();
  if (inviteJoinPending) {
    inviteJoinPending = false;
    pendingInviteContext = null;
    hideInviteLanding();
  }
  if (msg.playerId) myId = msg.playerId;
  const waitingType = msg.gameType || currentGameType;
  const waitingCapacity = waitingType === currentGameType ? targetPlayers : null;
      if (msg.sessionId) {
        mySessionId = msg.sessionId;
        sessionStorage.setItem('gomoku_session', mySessionId); clearSessionBackup();
      }
      // 重置棋盘画面和游戏状态，但保留 players（由 ROOM_INFO 更新）

  // 等待中把房号显示出来，并给一个复制入口 —— 这是「邀请好友」的唯一时机
  if (msg.roomId) {
    roomId = msg.roomId;
    const ridEl = document.getElementById('room-id');
    if (ridEl) ridEl.textContent = '房号: ' + roomId.replace(/^ROOM-/, '');
  }
  const inviteBtn = document.getElementById('invite-btn');
  if (inviteBtn) inviteBtn.style.display = '';

  initGameModule(waitingType);
  if (waitingCapacity) targetPlayers = waitingCapacity;
  moveCount = 0;
  lastMove = null;
  winLine = null;
  hideSettlementEntry();
  document.getElementById('move-count').textContent = '落子数: 0';
  showSurrenderBtn();
  let wMsg = msg.message;
  if (!wMsg) {
    wMsg = (myId === 'SPECTATOR') ? '等待玩家加入...' : '等待对手加入...';
  }
  if (gameState === 'WAITING' && roomId && myId !== 'SPECTATOR') {
    wMsg += '（房号 ' + roomId.replace(/^ROOM-/, '') + '，点「邀请好友」分享）';
  }
  setStatusMsg(wMsg, 'waiting');
  addChat(wMsg, 'system');
  updatePlayerPanel();
  drawBoard();
  if (myId === 'SPECTATOR') stopMatchWait(true);
  else startMatchWait();
}

function handleRoomInfo(msg) {
  if (msg.roomId) {
    roomId = msg.roomId;
    document.getElementById('room-id').textContent = '房号: ' + roomId.replace(/^ROOM-/, '');
  }
  try {
    const data = JSON.parse(msg.data);
    if (data.gameType && GameModules[data.gameType]) {
      if (data.gameType !== currentGameType) initGameModule(data.gameType);
    }
    targetPlayers = data.targetPlayers || targetPlayers;
    applyRoomVisibility(data);
    if (data.actionVersion) actionVersion = data.actionVersion;
    if (data.view) rpgView = data.view;
    players = {};
    if (data.players && Array.isArray(data.players)) {
      data.players.forEach(p => { players[p.id] = p; });
    }
    updateConnectionState(data.connectionState || null, roomId);
    updateRematchState(data.rematch);
    renderSpectatorLine(data.spectatorCount, data.spectators);
    restoreChatHistory(data.chatHistory);

    updatePlayerPanel();
    syncWaitingRoom(msg.roomId);
  } catch(e) {
    console.error('handleRoomInfo error', e);
  }
}

function handleRoomList(msg) {
  if (gameState === 'LOBBY') scheduleMatchOverview();
  const container = document.getElementById('room-list-container');
  try {
    const list = JSON.parse(msg.data);
    // 只显示当前选中游戏类型的房间
    const filtered = (Array.isArray(list) ? list : [])
      .filter(r => r && (!r.gameType || r.gameType === selectedGameType));
    const waitingCount = filtered.filter(r => r.state === 'WAITING').length;
    const playingCount = filtered.filter(r => r.state === 'PLAYING').length;
    const finishedCount = filtered.filter(r => r.state === 'FINISHED').length;
    const joinableCount = filtered.filter(r => r.state === 'WAITING'
      && Number(r.playerCount || 0) < Number(r.targetPlayers || 2)).length;
    const roomName = GameModules[selectedGameType]?.name || selectedGameType;
    const summary = filtered.length
      ? roomName + ' · ' + filtered.length + ' 个房间 · 可加入 ' + joinableCount
        + (waitingCount ? ' · 等待中 ' + waitingCount : '')
        + (playingCount ? ' · 对战中 ' + playingCount : '')
        + (finishedCount ? ' · 已结束 ' + finishedCount : '')
      : roomName + ' · 暂无开放房间';
    setRoomListMeta(summary, false);
    container.innerHTML = '';
    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'room-list-empty';
      const icon = document.createElement('div');
      icon.className = 'room-list-empty-icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = '♟';
      const title = document.createElement('strong');
      title.textContent = '还没有人公开开桌';
      const detail = document.createElement('p');
      detail.textContent = '你可以先开一桌，或者直接进入匹配队列。满员后会自动开始。';
      const actions = document.createElement('div');
      actions.className = 'room-list-empty-actions';
      const matchButton = document.createElement('button');
      matchButton.type = 'button';
      matchButton.className = 'btn-match';
      matchButton.textContent = '快速匹配';
      matchButton.onclick = () => quickMatch();
      const createButton = document.createElement('button');
      createButton.type = 'button';
      createButton.className = 'btn-outline';
      createButton.textContent = '创建私人房';
      createButton.onclick = () => createRoom();
      actions.append(matchButton, createButton);
      empty.append(icon, title, detail, actions);
      container.appendChild(empty);
      return;
    }

    filtered.forEach(r => {
      const isWaiting = r.state === 'WAITING';
      const isPlaying = r.state === 'PLAYING';
      const isFinished = r.state === 'FINISHED';
      const isFull = r.playerCount >= (r.targetPlayers || 2);
      // 三种状态要分开：之前只判 PLAYING/其他，FINISHED 被显示成「等待中」，
      // 于是大厅里会出现「等待中 · 人数 2/2」这种自相矛盾的房间。
      const stateClass = isFinished ? 'state-finished' : (isPlaying ? 'state-playing' : 'state-waiting');
      const stateText = isFinished ? '已结束' : (isPlaying ? '对战中' : '等待中');
      const gameName = GameModules[r.gameType] ? GameModules[r.gameType].name : (r.gameType || '五子棋');
      const roster = Array.isArray(r.players) ? r.players : [];

      const card = document.createElement('div');
      card.className = 'room-card';
      card.setAttribute('role', 'group');
      card.setAttribute('aria-label', gameName + '房间 ' + String(r.roomId || '') + '，' + stateText
        + '，' + Number(r.playerCount || 0) + '/' + Number(r.targetPlayers || 2) + ' 人');

      const header = document.createElement('div');
      header.className = 'room-card-header';

      const idSpan = document.createElement('span');
      idSpan.className = 'room-card-id';
      idSpan.textContent = r.roomId;

      const stateSpan = document.createElement('span');
      stateSpan.className = 'room-card-state ' + stateClass;
      stateSpan.textContent = stateText;

      header.appendChild(idSpan);
      header.appendChild(stateSpan);

      // 队伍徽标：只显示队伍短码，不暴露成员身份或其它队伍信息
      if (Array.isArray(r.partyIds) && r.partyIds.length) {
        const partySpan = document.createElement('span');
        partySpan.className = 'room-card-party';
        partySpan.textContent = '队伍 ' + r.partyIds
          .map(id => String(id).replace(/^PTY-/, '')).join(' / ');
        header.appendChild(partySpan);
      }

      const info = document.createElement('div');
      info.className = 'room-card-info';

      const countDiv = document.createElement('div');
      countDiv.style.cssText = 'font-size:0.75rem;margin-top:4px;';
      countDiv.textContent = gameName + ' | 人数: ' + Number(r.playerCount || 0) + '/' + (r.targetPlayers || 2) + ' | 观众: ' + Number(r.spectatorCount || 0);

      const playerDiv = document.createElement('div');
      playerDiv.textContent = '玩家: ' + (roster.length > 0 ? roster.join(' vs ') : '空房间');

      info.appendChild(playerDiv);
      info.appendChild(countDiv);

      const actions = document.createElement('div');
      actions.className = 'room-card-actions';

      // 只有真正的等待房能加入：FINISHED 也不可（服务端会拒绝，按钮不该先撒谎）
      if (isWaiting && !isFull) {
        const joinBtn = document.createElement('button');
        joinBtn.type = 'button';
        joinBtn.className = 'btn-outline';
        joinBtn.textContent = '加入';
        const rid = r.roomId;
        const rtype = r.gameType;
        joinBtn.onclick = function() { joinSpecificRoom(rid, rtype); };
        actions.appendChild(joinBtn);
      }

      const specBtn = document.createElement('button');
      specBtn.type = 'button';
      specBtn.className = 'btn-outline';
      specBtn.style.cssText = 'border-color:#555;color:#ccc;';
      specBtn.textContent = '观战';
      const rid2 = r.roomId;
      const rtype2 = r.gameType;
      specBtn.onclick = function() { spectateRoom(rid2, rtype2); };
      actions.appendChild(specBtn);

      card.appendChild(header);
      card.appendChild(info);
      card.appendChild(actions);
      container.appendChild(card);
    });
  } catch(e) {
    console.error(e);
  }
}

function handleGameSync(msg) {
  resetConnectionPresence();
  roomId = msg.roomId;
  if (msg.gameType) initGameModule(msg.gameType); else { resetRoomReplay(); rpgView = null; }
  lastMove = null;
  winLine = null;
  selectedFrom = null;
  let restoredResult = null;
  if (msg.sessionId) {
    mySessionId = msg.sessionId;
    sessionStorage.setItem('gomoku_session', mySessionId); clearSessionBackup();
  }

  // 区分观战和断线重连
  if (msg.playerId && msg.stone) {
    myId = msg.playerId;
    myStone = msg.stone;
    if (msg.sessionId) {
      mySessionId = msg.sessionId;
      sessionStorage.setItem('gomoku_session', mySessionId); clearSessionBackup();
    }
  } else {
    gameState = 'SPECTATING';
    myId = 'SPECTATOR';
    myStone = 0;
  }

  try {
    const data = JSON.parse(msg.data);

    if (myId !== 'SPECTATOR') gameState = data.state === 'PLAYING' ? 'PLAYING' : data.state === 'FINISHED' ? 'OVER' : 'WAITING';
    // 恢复玩家信息
    players = {};
    targetPlayers = data.roomData.targetPlayers || targetPlayers;
    applyRoomVisibility(data.roomData);
    actionVersion = data.roomData.actionVersion || null;
    data.roomData.players.forEach(p => { players[p.id] = p; });
    updateConnectionState(data.roomData.connectionState || data.timers?.connectionState || null, roomId);
    updateRematchState(data.roomData.rematch);
    currentTurn = data.roomData.currentTurn;
    renderSpectatorLine(data.roomData.spectatorCount, data.roomData.spectators);
    restoreChatHistory(data.roomData.chatHistory);

    // 非棋盘玩法没有盘面，view 才是真正的状态来源
    if (data.roomData.view) rpgView = data.roomData.view;
    if (data.view) rpgView = data.view;
    // 暗棋：view 里带 legalFlips / legalMoves，重连后必须恢复提示
    if (data.gameType === 'DARK_CHESS' && data.view) rpgView = data.view;

    // 恢复棋盘（RPG 这类玩法 board 为 null，不能直接解引用）
    board = data.board || (mod().html ? null : mod().initialBoard());
    restoredResult = data.gameOver || null;
    if (data.timers) {
      timerData = data.timers;
    }

    // 重新计算 moveCount
    moveCount = 0;
    if (board) {
      for(let r=0; r<board.length; r++) {
          for(let c=0; c<board[r].length; c++) {
              if(board[r][c] !== 0) moveCount++;
          }
      }
    }
    if (Number.isInteger(data.moveCount)) moveCount = data.moveCount;
    moveSeq = Number.isInteger(data.moveSeq) ? data.moveSeq : moveCount;
  } catch(e) {}
  // GAME_SYNC also acknowledges rejected versioned actions. Keep a legal
  // deployment preview, but release its submit lock so the player can retry.
  if (currentGameType === 'BATTLESHIP' && typeof resetBattleshipPendingPlacement === 'function') {
    resetBattleshipPendingPlacement();
  }
  updateCheckersDrawProgress();

  document.getElementById('room-id').textContent = '房号: ' + roomId.replace(/^ROOM-/, '') + (myId === 'SPECTATOR' ? ' (观战中)' : '');
  document.getElementById('move-count').textContent = '落子数: ' + moveCount;
  if (inviteJoinPending) {
    inviteJoinPending = false;
    pendingInviteContext = null;
    hideInviteLanding();
  }
  hideSettlementEntry();

  // 重连成功：隐藏登录页
  reconnectAttempts = 0;
  hideReconnectUi();
  document.getElementById('login-screen').style.display = 'none';
  showGame();
  setStatus(true, '已连接');

  updatePlayerPanel();
  updateTimerDisplay();
  showSurrenderBtn();
  setStatusMsg(myId === 'SPECTATOR' ? '观战中' : (msg.message || '已同步局面'), 'waiting');
  drawBoard();

  addChat(`系统：${msg.message}`, 'system');
  if (gameState === 'WAITING' && myId !== 'SPECTATOR') {
    startMatchWait();
    syncWaitingRoom(roomId);
  } else stopMatchWait(true);
  if (restoredResult) handleGameOver(restoredResult);
}

function handleGameStart(msg) {
  resetConnectionPresence();
  if (inviteJoinPending) {
    inviteJoinPending = false;
    pendingInviteContext = null;
    hideInviteLanding();
  }
  myId = msg.playerId;
  myStone = msg.stone;
  updateRematchState(null);
  if (msg.sessionId) { mySessionId = msg.sessionId; sessionStorage.setItem('gomoku_session', mySessionId); clearSessionBackup(); }
  roomId = msg.roomId;
  // 开局后不再需要邀请入口
  const inviteBtnStart = document.getElementById('invite-btn');
  if (inviteBtnStart) inviteBtnStart.style.display = 'none';
  if (msg.gameType) initGameModule(msg.gameType); else initGameModule(currentGameType);
  gameState = 'PLAYING';
  lastGameOverEvent = null;
  stopMatchWait(true);
  currentTurn = 1; // 先手方（黑）
  moveCount = 0;
  document.getElementById('move-count').textContent = '手数: 0';
  moveSeq = 0;
  lastMove = null;
  winLine = null;

  // 解析房间数据
  try {
    const data = JSON.parse(msg.data);
    targetPlayers = data.targetPlayers || targetPlayers;
    applyRoomVisibility(data);
    actionVersion = data.actionVersion || null;
    players = {};
    data.players.forEach(p => { players[p.id] = p; });
    updateConnectionState(data.connectionState || null, roomId);
    currentTurn = data.currentTurn;
    renderSpectatorLine(data.spectatorCount, data.spectators);
    restoreChatHistory(data.chatHistory);
    // 非棋盘玩法：开局就带上完整战斗状态，面板不用等第一手才出内容
    if (data.view) rpgView = data.view;
    // 暗棋开局需要 legalFlips 才能标记哪些暗子可以翻
    if (msg.gameType === 'DARK_CHESS' && data.view) rpgView = data.view;
  } catch(e) {}

  document.getElementById('room-id').textContent = '房号: ' + roomId.replace(/^ROOM-/, '');
  hideSettlementEntry();
  document.getElementById('replay-bar').style.display = 'none';
  replayMode = false;

  // 组队由服务端直接下发 GAME_START，不经过客户端 JOIN；此时队员仍在大厅。
  // 先显示对局区域，再渲染座位与棋盘；已有对局页面保留聊天记录。
  if (document.getElementById('game-screen').style.display === 'none') showGame();
  updatePlayerPanel();
  updateTurnStatus();
  showSurrenderBtn();
  drawBoard();

  const sideLabel = mod().sides?.[(myStone || 1) - 1]?.label || '座位 ' + myStone;
  addChat(`游戏开始！你执${sideLabel}方，对手：${msg.message}`, 'system');

}

function showSurrenderBtn() {
  var surrenderRow = document.getElementById('surrender-row');
  if (surrenderRow) {
    surrenderRow.style.display = (gameState === 'PLAYING' && myId && myId !== 'SPECTATOR') ? 'block' : 'none';
  }
}

function handleGameMove(msg) {
  const m = mod();
  const r = msg.row, c = msg.col;

  // 多人棋盘离场广播只改变座位与行动方，没有新画边/落子，不能按负坐标写盘面。
  if (!m.html && r === -1 && c === -1) {
    const data = applyViewData(msg.data);
    if (typeof data?.turn === 'number') currentTurn = data.turn;
    if (data?.effects?.length) m.applyEffects(board, data.effects);
    if (typeof msg.moveSeq === 'number' && msg.moveSeq >= 0) moveCount = moveSeq = msg.moveSeq;
    selectedFrom = null;
    document.getElementById('move-count').textContent = '手数: ' + moveCount;
    updateTurnStatus();
    drawBoard();
    return;
  }

  // 非棋盘玩法（RPG）：盘面在 view 里，不碰 board，也不做落子音效
  if (m.html) {
    const data = applyViewData(msg.data);
    if (data && typeof data.turn === 'number') currentTurn = data.turn;
    // 手数与协议序号独立同步；退出等状态刷新不一定新增一手。
    if (Number.isSafeInteger(data?.moveCount) && data.moveCount >= 0) moveCount = data.moveCount;
    else moveCount++;
    if (Number.isSafeInteger(msg.moveSeq) && msg.moveSeq >= 0) moveSeq = msg.moveSeq;
    document.getElementById('move-count').textContent = '手数: ' + moveCount;
    updateTurnStatus();
    drawBoard();
    return;
  }

  // 停一手广播（围棋 PASS：row === -2）
  if (r === -2) {
    const passer = players[msg.playerId];
    addChat((passer ? passer.name : msg.playerName || '对手')
      + (currentGameType === 'FLIGHT_CHESS' ? ' 跳过本回合' : ' 停一手'), 'system');
    lastMove = null;
  } else if (m.usePieceValues) {
    // 棋子移动类游戏（象棋）：盘面由 effects 权威更新（清起点 + 落终点）
    lastMove = [r, c];
  } else {
    board[r][c] = msg.stone;
    lastMove = [r, c];
  }
  // 新一手开始后清掉上一手遗留的选中格；否则被吃掉/移走的起点仍会显示选框。
  selectedFrom = null;

  // 解析轮次 + 效果（提子/翻转/棋子移动/自动停一手）
  let moveData = null;
  try {
    const data = JSON.parse(msg.data);
    moveData = data;
    currentTurn = data.turn;
    if (data.timers) {
      timerData = data.timers;
      if (data.timers.connectionState) updateConnectionState(data.timers.connectionState, roomId);
    }
    if (data.actionVersion) actionVersion = data.actionVersion;
    if (data.effects && data.effects.length) {
      const autoPassSide = m.applyEffects(board, data.effects);
      if (autoPassSide) {
        const sideName = mod().sides ? mod().sides[autoPassSide - 1].label + '方' : (autoPassSide === 1 ? '黑方' : '白方');
        addChat(sideName + '无合法落子，自动停一手', 'system');
      }
    }
  } catch(e) {
    // 兼容旧协议：data 为纯数字轮次
    currentTurn = parseInt(msg.data) || (msg.stone === 1 ? 2 : 1);
  }

  // PASS 也是真实行动；用权威手数校准跳过、重发和普通走子。
  if (Number.isSafeInteger(moveData?.moveCount) && moveData.moveCount >= 0) moveCount = moveData.moveCount;
  else moveCount++; // 兼容不带手数的旧消息

  // 同步 moveSeq：服务端是唯一权威，无论大小都以它为准。
  // 若只在「服务端更大」时同步，一旦本地序号超前（丢过响应/重发过消息），
  // 后续每一步都会被判 seq 不匹配而永久失败。
  if (Number.isSafeInteger(msg.moveSeq) && msg.moveSeq >= 0) {
    moveSeq = msg.moveSeq;
  }

  // 跳棋的合法走法与强制吃子信息随 MOVE 一起下发；保留给画布高亮。
  if ((currentGameType === 'CHECKERS' || currentGameType === 'JUNGLE'
      || currentGameType === 'DARK_CHESS'
      || currentGameType === 'FLIGHT_CHESS'
      || currentGameType === 'ULTIMATE_TTT' || currentGameType === 'DOTS_BOXES') && moveData && moveData.view) rpgView = moveData.view;

    // 暗棋翻子会把新棋子身份放进 effects；走子/吃子也要同步最新公开盘面。
    // 服务端 MOVE 目前只带坐标与 effects，三阶段吃子需要清目标/落终点，
    // applyEffects 已按顺序处理。此处只补聊天日志。
  if (currentGameType === 'DARK_CHESS' && moveData?.view?.log) {
    const lastText = moveData.view.log[moveData.view.log.length - 1];
    if (lastText) addChat(lastText, 'system');
  }

  if (currentGameType === 'FLIGHT_CHESS' && moveData?.view) {
    const lastText = Array.isArray(moveData.view.log) && moveData.view.log.length
      ? moveData.view.log[moveData.view.log.length - 1] : '';
    if (lastText) addChat(lastText, 'system');
  }

  document.getElementById('move-count').textContent = '手数: ' + moveCount;
  updateTurnStatus();
  drawBoard();
  if (r !== -2) {
    playStoneSound();
    showStonePulse(m);
  }
}

/** 本局结算时生效的限时活动（由 GAME_OVER 下发，用于在结算页解释额外经验） */
let lastGameOverEvent = null;

/**
 * 每种玩法的结算解释：胜负结果仍由服务端权威判定，这里只根据结果给出规则相关的原因和下一步提示。
 * 不把随机胜负包装成操作技巧，也不把特定终局条件说成所有对局都适用。
 */
const GAME_OVER_GUIDES = {
  GOMOKU: {
    win: '先连成五子，抢到第一条无法被同时封堵的线路。',
    lose: '对手先连成五子；下一次留意活三和两条同时进攻的线路。',
    draw: '棋盘已经下满，双方都没能连成五子。',
    tip: '尝试从边线和斜线制造双重威胁，同时优先封堵对手的活三。'
  },
  REVERSI: {
    win: '终局时你的棋子更多。',
    lose: '终局时对手的棋子更多；前期吃子多不等于最终领先。',
    draw: '黑白双方最终棋子数相同。',
    tip: '先看角、边和稳定子；不要为了眼前的一两枚子让对手占角。'
  },
  GO9: {
    win: '数子后你的地盘更多。',
    lose: '数子后对手的地盘更多；官子阶段的小目数也会决定结果。',
    draw: '双方数子结果相同。',
    tip: '先抢大场，再处理官子；局部吃亏时可以用弃子换取外势。'
  },
  XIANGQI: {
    win: '你将死了对手的将帅。',
    lose: '你的将帅被将死；下一次先检查自己的王前防线。',
    draw: '对局以和棋结束。',
    tip: '让车、马、炮互相保护，进攻前先确认将帅没有被抽将。'
  },
  CHECKERS: {
    win: '你吃光了对手的棋子，或让对手无子可走。',
    lose: '你的棋子被吃光或无子可走；注意强制吃子的连跳路线。',
    draw: '双方在这局没有分出胜负。',
    tip: '优先保住能升王的兵，并避免把棋子停在对面的连吃路线上。'
  },
  JUNGLE: {
    win: '你进入对方兽穴，或吃光、困住了对手。',
    lose: '对手先进入兽穴，或让你的棋子无路可走；下一次注意鼠与陷阱。',
    draw: '连续 120 个半回合无吃子，本局判和。',
    tip: '用鼠守住河流跳点，低战力棋子先探陷阱；高战力棋子不要把自己送进对方兽穴口。'
  },
  DARK_CHESS: {
    win: '你吃光了对方棋子，或让对手无子可翻、无子可走。',
    lose: '对手吃光了你的棋子或让你无路可走；下一次优先翻靠近己方的暗子，别把大子送到炮口。',
    draw: '连续 120 个半回合没有吃子也没有翻子，本局判和。',
    tip: '暗棋的核心是信息差：先翻自己的半场，用兵试探，炮留到中盘做致命一击。'
  },
  FLIGHT_CHESS: {
    win: '你先把 4 枚棋子全部送进了中心终点。',
    lose: '对手先完成了 4 枚棋子；下一次更早起飞并保护接近终点的棋子。',
    draw: '本局没有产生胜者。',
    tip: '优先起飞扩大场上棋子数，快到终点时计算点数，避免超出后停在对手的射程内。'
  },
  CONNECT4: {
    win: '你先连成了四子。',
    lose: '对手先连成四子；注意竖直、横线和斜线同时出现的威胁。',
    draw: '棋盘下满，双方都没能连成四子。',
    tip: '中路能通向更多线路；优先制造上、中、下三层的双重威胁。'
  },
  ULTIMATE_TTT: {
    win: '你赢下了大盘中三个连线的小盘。',
    lose: '对手先赢下三个连线小盘；局部三连之外，还要看下一手会被送去哪里。',
    draw: '九个小盘全部封闭，双方都没有完成大盘连线。',
    tip: '落子前先看目的小盘是否会让对手立即获胜；关键时刻宁可放弃一个小盘，也要保住大盘防线。'
  },
  DOTS_BOXES: {
    win: '你占有的方格最多，总分包含所有连续围格。',
    lose: '对手占格更多；避免留下第三条边，特别留意后半盘的长链。',
    draw: '最高占格数相同，本局平局。',
    tip: '画边前先看是否会送出第三条边；围成一格还能继续，连续围格往往决定胜负。'
  },
  RPG: {
    win: '对手生命值先归零，或终局时你的生命值更高。',
    lose: '你的生命值先归零，或终局时低于对手。',
    draw: '双方同归于尽，或达到回合上限时生命值相同。',
    tip: '观察对手血量和技能节奏，在保命与输出之间留出一次反转机会。'
  },
  CARD: {
    win: '对手生命归零，或在回合上限时你的生命更高。',
    lose: '你的生命归零，或在回合上限时低于对手。',
    draw: '双方同归于尽，或剩余生命相同。',
    tip: '留意法力曲线与场面交换；保留解场和直接伤害牌处理关键回合。'
  },
  NIM: {
    win: '你拿走了最后一颗石子。',
    lose: '对手拿走了最后一颗石子；试着把局面留给对手的必败态。',
    draw: '对局在限定手数内没有分出胜负。',
    tip: '把每堆石子数量做异或；能留下异或和为 0 的局面就占主动。'
  },
  QUIZ: {
    win: '你的答题得分高于对手。',
    lose: '你的答题得分低于对手；连对和答对速度都会影响比分。',
    draw: '双方最终得分相同。',
    tip: '不确定时先排除明显错误项；把握大的题再争速度。'
  },
  DICE_RACE: {
    win: '你的累计总分最高。',
    lose: '你的累计总分没有领先；每轮的选择会改变最终得分。',
    draw: '最高总分出现并列。',
    tip: '冒险成功后也可以收分；把一次护盾留给高分加掷或决胜轮，避免一次爆掉丢掉领先。'
  },
  GEM_AUCTION: {
    win: '五轮拍卖后你的宝石分最高。',
    lose: '你的宝石分没有领先；暗投时既要考虑收益，也要计算剩余金币。',
    draw: '最高宝石分出现并列。',
    tip: '先看拍品图录与双方收藏：补齐三色可多得 8 分，不值得争抢时弃拍回收金币。'
  },
  LIARS_DICE: {
    win: '你保住了骰子，成为最后留场的玩家。',
    lose: '你已失去全部骰子；每次开盅都要结合自己的骰面和全桌数量判断。',
    draw: '本局未产生唯一留场者。',
    tip: '1 点不是万能；自己的同点骰越少，对高数量叫注越该谨慎。上一轮的骰子在新一轮已全部重摇。'
  },
  BATTLESHIP: {
    win: '你先击沉了对方全部五艘舰船。',
    lose: '你的五艘舰船全部被击沉；下一局尝试混合横竖方向布舰。',
    draw: '本局没有分出胜负。',
    tip: '命中后优先排查上下左右相邻格，再根据连续命中判断舰身方向。'
  },
  BLACKJACK: {
    win: '本席战胜庄家；起手黑杰克优先于普通 21 点。',
    lose: '本席输给庄家，或因爆牌、离场判负。',
    draw: '你与庄家同点，且没有一方凭天然黑杰克优先获胜。',
    tip: '先看庄家明牌与自己的软硬点数，再决定要牌或停牌。'
  },
  HIGH_CARD: {
    win: '五轮结束后你的累计得分最高。',
    lose: '你的累计得分没有领先；大牌和王牌的使用轮次很关键。',
    draw: '最高得分出现并列。',
    tip: '决胜轮分数翻倍；前面的轮次可以留牌，关键时刻再使用王牌。'
  },
  UNO: {
    win: '你先清空手牌。',
    lose: '对手先清空手牌；保留可应对颜色变化的牌会更稳。',
    draw: '对局在限定手数内没有分出胜负。',
    tip: '剩一张时先喊 UNO；万能牌留到卡手或改变颜色时再用。'
  },
  BOMB_CAT: {
    win: '你存活到了最后。',
    lose: '你在抽到炸弹时没有拆弹器，或对手更早耗尽了你的机会。',
    draw: '牌库和弃牌堆耗尽，本局没有产生唯一胜者。',
    tip: '把预知留给高风险阶段，用攻击让下家承受额外抽牌；拆弹器放在牌库里时也无法保护你。'
  },
  DOUDIZHU: {
    win: '你所在的一方先出完了手牌。',
    lose: '对方先出完手牌；检查是否在农民配合时压了队友。',
    draw: '对局达到行动上限，本局判为平局。',
    tip: '农民不要压队友的牌；炸弹与火箭会让倍数翻倍，留到关键回合再用。'
  }
};

/** 房间数据是可见性的唯一来源；本地按钮标记只覆盖发出 JOIN 到首条服务端消息之间的空窗。 */
function applyRoomVisibility(data) {
  if (!data) return;
  if (typeof data.privateRoom === 'boolean') {
    currentRoomPrivate = data.privateRoom;
    matchRoomIsPublic = !data.privateRoom;
  }
  if (Number.isInteger(data.aiSeats)) currentRoomAiSeats = Math.max(0, data.aiSeats);
}

/**
 * 结算原因文案：服务端 finishReason 优先，旧服务端回退到原有胜负文案。
 * 认输/超时/断线/离场都不能被说成「对手先连成五子」。
 */
function gameOverReasonText(finishReason, outcome, forfeited = false) {
  const reason = String(finishReason || '').toUpperCase();
  const texts = {
    SURRENDER: { self: '你主动认输了本局。', other: '有玩家认输' },
    TIMEOUT: { self: '你因超时被判负，本局结束。', other: '有玩家超时' },
    DISCONNECT: { self: '你掉线后未在宽限期内重连，本局判负。', other: '有玩家掉线且未在宽限期内重连' },
    LEFT: { self: '你提前离开房间，本局判负。', other: '有玩家提前离开房间' }
  };
  if (texts[reason]) {
    if (forfeited) return texts[reason].self;
    return texts[reason].other + (outcome === 'win' ? '，你获得了本局胜利。' : '，本局结束。');
  }
  if (reason === 'DRAW') return '本局未能分出胜负，判为平局。';
  return '';
}

/** 离开结算态时同步收起所有结算入口，避免旧按钮停留在新等待页。 */
function hideSettlementEntry() {
  document.getElementById('gameover-overlay').classList.remove('show');
  document.body.classList.remove('modal-open');
  document.getElementById('restart-bar').style.display = 'none';
  // 旧局的社交关系不能跟到下一局：先让所有在途请求失效，再收起卡片。
  postgameSocialVersion++;
  postgameSocialOpponents = [];
  postgameSocialProfiles = {};
  postgameSocialBusy.clear();
  const social = document.getElementById('gameover-social');
  if (social) social.hidden = true;
  const socialList = document.getElementById('gameover-social-list');
  if (socialList) socialList.innerHTML = '';
  const socialStatus = document.getElementById('gameover-social-status');
  if (socialStatus) { socialStatus.hidden = true; socialStatus.textContent = ''; socialStatus.classList.remove('error'); }
  const overlayNext = document.getElementById('gameover-nextmatch');
  const barNext = document.getElementById('restart-bar-nextmatch');
  if (overlayNext) overlayNext.style.display = 'none';
  if (barNext) barNext.style.display = 'none';
}

function gameoverFocusableElements() {
  const overlay = document.getElementById('gameover-overlay');
  if (!overlay) return [];
  return [...overlay.querySelectorAll('button, input, select, textarea, [tabindex]:not([tabindex="-1"])')]
    .filter(element => !element.disabled && !element.hidden && element.getClientRects().length > 0);
}

function trapGameoverFocus(event) {
  const overlay = document.getElementById('gameover-overlay');
  if (!overlay?.classList.contains('show')) return false;
  if (event.key === 'Escape') {
    event.preventDefault();
    dismissOverlay();
    return true;
  }
  if (event.key !== 'Tab') return false;
  const focusable = gameoverFocusableElements();
  if (!focusable.length) {
    event.preventDefault();
    return true;
  }
  const first = focusable[0];
  const last = focusable.at(-1);
  const active = document.activeElement;
  if (event.shiftKey && (!overlay.contains(active) || active === first)) {
    event.preventDefault();
    last.focus({ preventScroll: true });
    return true;
  }
  if (!event.shiftKey && (!overlay.contains(active) || active === last)) {
    event.preventDefault();
    first.focus({ preventScroll: true });
    return true;
  }
  return false;
}

function gameOverGuide(type, outcome) {
  const guide = GAME_OVER_GUIDES[String(type || '').toUpperCase()] || {
    win: '你赢得了本局。',
    lose: '你在本局落败。',
    draw: '本局以平局结束。',
    tip: '查看玩法规则，结合本局过程再开始下一局。'
  };
  return { text: guide[outcome] || '', tip: guide.tip || '' };
}

function handleGameOver(msg) {
  if (replayMode) exitReplay();
  gameState = 'OVER';
  updateCheckersDrawProgress();
  resetConnectionPresence();
  showSurrenderBtn();
  const overlay = document.getElementById('gameover-overlay');
  if (!overlay.classList.contains('show')) gameoverReturnFocus = document.activeElement;
  const result = document.getElementById('gameover-result');
  const sub = document.getElementById('gameover-sub');
  const scores = document.getElementById('gameover-scores');
  const insight = document.getElementById('gameover-insight');
  const nextMatchBtn = document.getElementById('gameover-nextmatch');
  const barNextMatchBtn = document.getElementById('restart-bar-nextmatch');

  // 复盘按钮只对棋盘玩法有意义：RPG 没有盘面，文字战报在「最近对局」里看
  const enterReplayBtn = document.getElementById('btn-enter-replay');
  if (enterReplayBtn) enterReplayBtn.style.display = mod().html ? 'none' : '';

  const isSpectator = myId === 'SPECTATOR';
  let overData = {};
  try {
    const parsed = JSON.parse(msg.data || '{}');
    if (parsed && typeof parsed === 'object') overData = parsed;
  } catch (_) {}
  loadRoomReplay(overData);
  if (['BATTLESHIP', 'BLACKJACK', 'DOTS_BOXES', 'FLIGHT_CHESS'].includes(currentGameType) && overData.view) {
    rpgView = overData.view;
    drawBoard();
  }
  applyRoomVisibility(overData);
  lastGameOverEvent = overData.event || null;
  const winningSides = overData.winningSides || [];
  const drawingSides = overData.drawingSides || [];
  const blackjackResult = currentGameType === 'BLACKJACK' ? overData.view?.players?.find(p => p.side === myStone)?.result : undefined;
  const isPush = drawingSides.includes(myStone);
  const decisiveNoWinner = overData.decisiveNoWinner === true;
  const isDraw = typeof blackjackResult === 'number' ? blackjackResult === 0
    : isPush || (msg.winner === 'draw' && winningSides.length === 0 && !decisiveNoWinner);
  const isWin = !isPush && (msg.winner === myId || winningSides.includes(myStone));

  // 解析附加数据（分数 + 获胜连线 + ELO + 对局记录）
  let winLineData = null;
  let eloChange = 0;
  try {
    const data = overData;
    winLineData = data.winLine || null;
    eloChange = data.eloChange || 0;
    // 分数（含 ELO）
    let scoresHtml = '';
    (data.scores || []).forEach(p => {
      const changeStr = p.eloChange ? (p.eloChange > 0 ? `+${p.eloChange}` : `${p.eloChange}`) : '';
      scoresHtml += `<div class="score-item">
        <div class="score-num">${p.wins}</div>
        <div class="score-label">${escHtml(p.name.substring(0,6))} 胜${changeStr ? ' <span style="color:' + (p.eloChange>0?'#4caf50':'#f44336') + '">' + changeStr + '</span>' : ''}</div>
      </div>`;
    });
    scores.innerHTML = scoresHtml;
  } catch(e) { scores.innerHTML = ''; }

  // 高亮获胜连线
  if (winLineData) {
    winLine = winLineData;
    drawBoard();
  }

  if (isSpectator) {
    result.className = 'gameover-result ' + (isDraw ? 'draw' : 'win');
    if (isDraw) {
      result.textContent = '平  局';
      setStatusMsg('游戏结束：平局', 'draw');
    } else if (decisiveNoWinner) {
      result.textContent = '庄家获胜';
      setStatusMsg('游戏结束：庄家获胜', 'lose');
    } else {
      const winnerName = Object.values(players).filter(p => winningSides.includes(p.stone)).map(p => p.name).join('、') || players[msg.winner]?.name || '玩家';
      result.textContent = winnerName + ' 获胜';
      setStatusMsg('游戏结束：' + winnerName + ' 获胜', 'win');
    }
  } else {
    result.className = 'gameover-result ' + (isDraw ? 'draw' : isWin ? 'win' : 'lose');
    result.textContent = isDraw ? '平  局' : isWin ? '胜  利' : '失  败';
    setStatusMsg(isDraw ? '平局' : isWin ? '你赢了！' : '你输了', isDraw ? 'draw' : isWin ? 'win' : 'lose');
  }

  sub.textContent = msg.message || '';

  const outcome = isDraw ? 'draw' : isWin ? 'win' : 'lose';
  const guide = gameOverGuide(currentGameType, outcome);
  // 退出名单可能累计多轮淘汰；只有唯一退出者才可归因本次原因，避免误指先前被淘汰的人。
  const reasonText = gameOverReasonText(overData.finishReason, outcome,
    outcome === 'lose' && Array.isArray(overData.forfeitedPlayerIds)
      && overData.forfeitedPlayerIds.length === 1 && overData.forfeitedPlayerIds[0] === myId);
  if (insight) {
    insight.hidden = isSpectator || !guide.text;
    insight.replaceChildren();
    if (!isSpectator && guide.text) {
      const label = document.createElement('span');
      label.className = 'gameover-insight-label';
      // 玩法名放在标签里：认输/超时等原因会替换正文，但玩家仍知道这是哪套规则的复盘。
      label.textContent = (mod().name || '本局') + ' · 本局解释';
      const text = document.createElement('span');
      text.className = 'gameover-insight-text';
      // 正常终局给规则解释；认输/超时等非规则终局只说明真实原因，
      // 不能把「对手先连成五子」这类胜负模板句套到主动认输上。
      text.textContent = reasonText || guide.text;
      const tip = document.createElement('span');
      tip.className = 'gameover-insight-tip';
      tip.textContent = '下次可以：' + guide.tip;
      insight.append(label, text, tip);
    }
  }

  const profileBtn = document.getElementById('gameover-profile');
  if (profileBtn) {
    const hasOpponent = !isSpectator && Object.values(players).some(p => p && p.id !== myId && !p.ai && p.friendCode);
    profileBtn.style.display = hasOpponent ? 'inline-block' : 'none';
  }

  // 只有通过公开快速匹配进入的房间才提供「匹配下一局」；私人房、约战和人机房保持原有出口。
  const canQuickMatchNext = !isSpectator && !currentRoomPrivate && currentRoomAiSeats === 0;
  if (nextMatchBtn) nextMatchBtn.style.display = canQuickMatchNext ? 'inline-block' : 'none';
  if (barNextMatchBtn) barNextMatchBtn.style.display = canQuickMatchNext ? 'inline-block' : 'none';

  // 按钮控制：overlay 中有 btn-review 和 btn-restart 两个
  const restartBtn = overlay.querySelector('#gameover-restart');
  const reviewBtn = overlay.querySelector('.btn-review');
  if (isSpectator) {
    // 观战者：只显示"查看棋盘"，隐藏"再来一局"
    if (reviewBtn) reviewBtn.style.display = 'inline-block';
    if (restartBtn) restartBtn.style.display = 'none';
  } else {
    // 对战者：两个都显示
    if (reviewBtn) reviewBtn.style.display = 'inline-block';
    if (restartBtn) restartBtn.style.display = 'inline-block';
  }

  // 游戏结束音效
  if (!isSpectator) {
    if (isDraw) {} else if (isWin) playWinSound(); else playLoseSound();
  }

  // 非棋盘玩法（RPG/卡牌）的 HTML 面板不会随终局自动刷新，
  // 否则会一直停在「你的回合、请出牌」，看起来像还能继续操作。
  // 重画一次，让回合提示与手牌可用性跟着 gameState=OVER 一起失效。
  if (mod().html) drawBoard();

  overlay.classList.add('show');
  document.body.classList.add('modal-open');
  requestAnimationFrame(() => setTimeout(() => gameoverFocusableElements()[0]?.focus({ preventScroll: true }), 0));
  overlay.scrollTop = 0;
  const content = document.getElementById('gameover-content');
  if (content) content.scrollTop = 0;

  // 结算成长反馈：先记下终局前的快照，等成长与任务都刷新后再对比，
  // 让玩家在结算页直接看到「这一局得到了什么」，而不是自己去翻面板。
  const beforeProgress = progressSnapshot;
  const beforeQuests = lastQuestStatus ? questDigest(lastQuestStatus) : null;
  Promise.all([loadDailyProgress(), refreshProgressForRewards(beforeProgress, 2)]).then(function () {
    renderGameoverRewards(beforeProgress, beforeQuests);
  });
  // 赛后社交：用当前座位里的公开好友码补全关系，减少「打开名片再申请」的步骤。
  showPostgameSocial();
  // 终局后刷新「最近同玩」：让玩家能在结算页直接打开刚才对手的名片。
  setTimeout(loadRecentPlayers, 300);
}

/** 终局查询可能早于存档索引（服务端已先存档再广播，这里再兜一层），没看到经验就短暂重试 */
function refreshProgressForRewards(before, attemptsLeft) {
  return loadPlayerProgress().then(function () {
    const gained = before && progressSnapshot && progressSnapshot.xp > before.xp;
    if (!gained && before && attemptsLeft > 0) {
      return new Promise(function (resolve) { setTimeout(resolve, 250); })
        .then(function () { return refreshProgressForRewards(before, attemptsLeft - 1); });
    }
  });
}

function renderGameoverRewards(beforeProgress, beforeQuests) {
  const box = document.getElementById('gameover-rewards');
  if (!box) return;
  box.innerHTML = '';
  if (!guestToken || myId === 'SPECTATOR') return;

  const chips = [];
  const after = progressSnapshot;
  if (beforeProgress && after && after.xp > beforeProgress.xp) {
    chips.push('<span class="reward-chip">本局 +' + (after.xp - beforeProgress.xp) + ' 经验</span>');
    if (lastGameOverEvent && lastGameOverEvent.xpPercent > 0) {
      chips.push('<span class="reward-chip reward-event">活动「' + escHtml(lastGameOverEvent.title || '限时活动')
        + '」+' + lastGameOverEvent.xpPercent + '% 经验</span>');
    }
    if (after.level > beforeProgress.level) {
      chips.push('<span class="reward-chip reward-levelup">升级 Lv.' + after.level + ' · ' + escHtml(after.title) + '</span>');
    }
    const beforeIds = {};
    beforeProgress.unlocked.forEach(a => { beforeIds[a.id] = true; });
    const fresh = after.unlocked.filter(a => !beforeIds[a.id]);
    fresh.slice(0, 2).forEach(a => chips.push(
      '<span class="reward-chip reward-achievement">解锁成就「' + escHtml(a.name) + '」</span>'));
    if (fresh.length > 2) {
      chips.push('<span class="reward-chip reward-achievement">另有 ' + (fresh.length - 2) + ' 项成就达成</span>');
    }
  }
  const quests = lastQuestStatus;
  if (beforeQuests && quests) {
    if ((quests.claimableXp || 0) > beforeQuests.claimableXp) {
      chips.push('<span class="reward-chip reward-quest">每日任务可领取 +'
        + ((quests.claimableXp || 0) - beforeQuests.claimableXp) + ' 经验</span>');
    } else if ((quests.todayGames || 0) > beforeQuests.todayGames) {
      chips.push('<span class="reward-chip reward-quest">每日任务 ' + Math.min(quests.todayGames, 3) + '/3 局</span>');
    }
  }
  box.innerHTML = chips.join('');
}

function handleGameChat(msg) {
  const requestId = Number(msg.action);
  const pending = msg.playerId === myId && Number.isSafeInteger(requestId) && requestId > 0
    ? finishPendingChat(pendingRoomChats, requestId) : null;
  if (pending) {
    const input = document.getElementById('chat-input');
    if (pending.clearInputOnAck && input && input.value.trim() === pending.message) input.value = '';
    if (pendingRoomChats.size === 0) setChatStatus('');
  }
  // 举报确认走的是房间内 GAME_CHAT 通道，先让举报弹窗给出反馈
  if (/举报/.test(msg.message || '')) handleReportFeedback(msg);
  // 离线私聊回执：提示已保存，并标记该条为「待送达」而不是发送失败
  if (/离线消息/.test(msg.message || '')) {
    if (dmOpenId) setDmStatus(msg.message);
    else setStatusMsg(msg.message, 'waiting');
    return;
  }
  const isMe = msg.playerId === myId;
  addChat(msg.message, isMe ? 'me' : 'other', msg.playerName, isMe);
}

// ============================================================
// 玩家名片：座位/好友/排行榜共用；只按公开好友码查询
// ============================================================
let myFriendCode = '';
let profileRequest = 0;
let profileCode = '';
let profileReturnFocus = null;

function profileFocusableElements() {
  const modal = document.getElementById('profile-modal');
  if (!modal) return [];
  return [...modal.querySelectorAll(
    'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'
  )].filter(element => !element.closest('[hidden]') && element.getClientRects().length > 0
      && getComputedStyle(element).visibility !== 'hidden');
}

function trapProfileFocus(event) {
  const modal = document.getElementById('profile-modal');
  if (!modal?.classList.contains('show')) return false;
  if (event.key === 'Escape') {
    event.preventDefault();
    closePlayerProfile();
    return true;
  }
  if (event.key !== 'Tab') return false;
  const focusable = profileFocusableElements();
  if (!focusable.length) {
    event.preventDefault();
    document.querySelector('.profile-close')?.focus({ preventScroll: true });
    return true;
  }
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  const activeIndex = focusable.indexOf(document.activeElement);
  if (activeIndex < 0) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus({ preventScroll: true });
  } else if (event.shiftKey && activeIndex === 0) {
    event.preventDefault();
    last.focus({ preventScroll: true });
  } else if (!event.shiftKey && activeIndex === focusable.length - 1) {
    event.preventDefault();
    first.focus({ preventScroll: true });
  }
  return true;
}

/** 座位卡上的名片按钮：电脑与没有好友码的旧服务端不渲染。 */
function seatProfileButton(player) {
  if (!player || player.ai || !player.friendCode) return null;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'seat-profile-btn';
  button.title = player.id === myId ? '我的名片' : '查看玩家名片';
  button.textContent = '名片';
  button.addEventListener('click', () => openPlayerProfile(player.friendCode));
  return button;
}

function openPlayerProfile(code) {
  const normalized = String(code || '').trim().toUpperCase();
  if (!/^[A-HJ-NP-Z2-9]{8}$/.test(normalized)) { setStatusMsg('名片编码无效', 'error'); return; }
  profileCode = normalized;
  const modal = document.getElementById('profile-modal');
  if (!modal) return;
  if (!modal.classList.contains('show')) {
    const active = document.activeElement;
    profileReturnFocus = active && active !== document.body ? active : null;
  }
  modal.classList.add('show');
  document.body.classList.add('modal-open');
  document.getElementById('profile-name').textContent = '玩家名片';
  document.getElementById('profile-sub').textContent = '加载中…';
  document.getElementById('profile-online').hidden = true;
  document.getElementById('profile-avatar').textContent = '…';
  document.getElementById('profile-body').dataset.playerId = '';
  document.getElementById('profile-body').innerHTML = '<div class="profile-loading">正在读取公开战绩…</div>';
  document.querySelector('.profile-close')?.focus({ preventScroll: true });
  loadPlayerProfile(normalized);
}

/** 打开自己的名片；尚未加载好友面板时先取一次好友码。 */
function openMyProfile() {
  if (myFriendCode) { openPlayerProfile(myFriendCode); return; }
  if (!guestToken) { setStatusMsg('请先进入大厅', 'error'); return; }
  fetch('/api/friends', { headers: { Authorization: 'Bearer ' + guestToken } })
    .then(r => r.ok ? r.json() : Promise.reject(new Error('unauthorized')))
    .then(data => {
      myFriendCode = (data.me && data.me.code) || '';
      if (!myFriendCode) throw new Error('尚未生成好友码');
      openPlayerProfile(myFriendCode);
    })
    .catch(() => setStatusMsg('名片暂不可用，请稍后重试', 'error'));
}
function closePlayerProfile() {
  const modal = document.getElementById('profile-modal');
  if (modal) modal.classList.remove('show');
  document.body.classList.remove('modal-open');
  profileRequest++;
  const returnFocus = profileReturnFocus;
  profileReturnFocus = null;
  if (returnFocus && document.contains(returnFocus) && !returnFocus.disabled
      && returnFocus.getClientRects().length > 0 && typeof returnFocus.focus === 'function') {
    returnFocus.focus({ preventScroll: true });
    // Pointer activation on mobile browsers can apply the close button's native
    // focus after its click handler. Restore after that default action, unless
    // another flow (for example opening chat) has already moved focus elsewhere.
    requestAnimationFrame(() => {
      const closeButton = modal?.querySelector('.profile-close');
      if ((document.activeElement === closeButton || document.activeElement === document.body)
          && document.contains(returnFocus) && !returnFocus.disabled
          && returnFocus.getClientRects().length > 0) {
        returnFocus.focus({ preventScroll: true });
      }
    });
  }
}

function loadPlayerProfile(code) {
  if (!guestToken) return;
  const request = ++profileRequest;
  fetch('/api/players/' + encodeURIComponent(code), { headers: { Authorization: 'Bearer ' + guestToken } })
    .then(async r => {
      const body = await r.json().catch(() => null);
      if (!r.ok) throw new Error((body && body.message) || '名片加载失败');
      return body;
    })
    .then(profile => {
      if (request !== profileRequest || code !== profileCode) return;
      renderPlayerProfile(profile);
    })
    .catch(error => {
      if (request !== profileRequest) return;
      document.getElementById('profile-sub').textContent = '名片加载失败';
      document.getElementById('profile-body').innerHTML = '<div class="profile-empty">' + escHtml(error.message || '稍后重试') + '</div>';
    });
}

/** 名片只展示公开统计；relationship 决定是否出现私聊/约战/加好友等动作。 */
function renderPlayerProfile(p) {
  const name = p.name || '玩家';
  document.getElementById('profile-name').textContent = name;
  document.getElementById('profile-avatar').textContent = String(name).slice(0, 1).toUpperCase();
  document.getElementById('profile-sub').textContent = '好友码 ' + (p.code || profileCode)
    + (p.relationship === 'self' ? ' · 这是你' : p.relationship === 'friend' ? ' · 好友' : '');
  const online = document.getElementById('profile-online');
  online.hidden = p.relationship === 'none' || p.online !== true;
  online.textContent = p.roomId ? '对局中' : '在线';

  const season = p.season || {};
  const h2h = p.headToHead;
  const recent = p.recentGames || [];
  const achievements = p.achievements || [];
  const relationship = p.relationship || 'none';
  const actions = [];
  if (relationship === 'none') {
    actions.push('<button class="btn-outline profile-action" onclick="profileAddFriend()">加好友</button>');
  } else if (relationship === 'incoming') {
    actions.push('<button class="btn-match profile-action" onclick="profileRespondRequest(\'accept\')">同意好友申请</button>');
    actions.push('<button class="btn-outline profile-action" onclick="profileRespondRequest(\'decline\')">拒绝</button>');
  } else if (relationship === 'outgoing') {
    actions.push('<button class="btn-outline profile-action" onclick="profileCancelRequest()">撤回申请</button>');
  } else if (relationship === 'friend') {
    actions.push('<button class="btn-outline profile-action" onclick="closePlayerProfile(); openFriendChat(\'' + escHtml(p.id || '') + '\')">私聊</button>');
    if (p.online && !p.roomId) actions.push('<button class="btn-match profile-action" onclick="closePlayerProfile(); challengeFriend(\'' + escHtml(p.id || '') + '\')">约战</button>');
    if (p.roomId && p.joinable) actions.push('<button class="btn-outline profile-action" onclick="closePlayerProfile(); joinFriendRoom(\'' + escHtml(p.roomId) + '\',\'' + escHtml(p.gameType || '') + '\')">加入房间</button>');
  }

  const seasonLine = season.tier
    ? '<span class="profile-season-tier">' + escHtml(season.tier) + '</span> ' + (season.points || 0) + ' 分'
    : '本赛季尚未计分' + ((season.games || 0) > 0 ? ' · ' + season.games + ' 局真人' : '');
  const h2hHtml = h2h
    ? '<div class="profile-section"><div class="profile-section-title">与你交手</div><div class="profile-h2h">'
      + '<span><b>' + (h2h.games || 0) + '</b> 场</span><span class="h2h-win">你胜 ' + (h2h.wins || 0) + '</span>'
      + '<span>平 ' + (h2h.draws || 0) + '</span><span class="h2h-lose">你负 ' + (h2h.losses || 0) + '</span></div></div>'
    : '';
  const recentHtml = recent.length
    ? recent.map(g => {
        const result = g.result === 'WIN' ? '胜' : g.result === 'LOSE' ? '负' : '平';
        return '<div class="profile-game-row"><span class="profile-game-result ' + (g.result === 'WIN' ? 'win' : g.result === 'LOSE' ? 'lose' : 'draw') + '">' + result + '</span>'
          + '<span class="profile-game-main"><b>' + escHtml(g.gameLabel || g.gameType || '对局') + '</b>'
          + '<small>' + escHtml((g.opponents || []).join(' vs ') || '—') + '</small></span>'
          + '<span class="profile-game-time">' + escHtml(formatStamp(g.endedAt)) + '</span></div>';
      }).join('')
    : '<div class="profile-empty">还没有完成的对局</div>';
  const badgeHtml = achievements.length
    ? achievements.map(a => '<span class="profile-badge" title="' + escHtml(a.desc || '') + '">★ ' + escHtml(a.name || '') + '</span>').join('')
    : '<span class="profile-empty-inline">还没有解锁成就</span>';

  const bodyEl = document.getElementById('profile-body');
  bodyEl.dataset.playerId = p.id || '';
  bodyEl.innerHTML =
    '<div class="profile-stats">'
    + '<div><b>Lv.' + (p.level || 1) + '</b><span>' + escHtml(p.title || '新手') + '</span></div>'
    + '<div><b>' + (p.totalGames || 0) + '</b><span>对局</span></div>'
    + '<div><b>' + (p.winRate || 0) + '%</b><span>胜率</span></div>'
    + '<div><b>' + (p.gameTypes || 0) + '</b><span>玩法</span></div>'
    + '</div>'
    + '<div class="profile-meta"><span>赛季 ' + seasonLine + '</span><span>成就 ' + (p.achievementsUnlocked || 0) + '/' + (p.achievementsTotal || 0) + '</span></div>'
    + '<div class="profile-level"><div class="profile-level-fill" style="width:' + Math.max(0, Math.min(100, p.levelProgress || 0)) + '%"></div></div>'
    + h2hHtml
    + '<div class="profile-section"><div class="profile-section-title">代表成就</div><div class="profile-badges">' + badgeHtml + '</div></div>'
    + '<div class="profile-section"><div class="profile-section-title">最近对局</div><div class="profile-games">' + recentHtml + '</div></div>'
    + (actions.length ? '<div class="profile-actions">' + actions.join('') + '</div>' : '');
}

function profileAddFriend() {
  if (!profileCode) return;
  fetch('/api/friends/requests', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + guestToken },
    body: JSON.stringify({ target: profileCode })
  })
    .then(async r => {
      const body = await r.json().catch(() => null);
      if (!r.ok) throw new Error((body && body.message) || '申请失败');
      setStatusMsg('好友申请已发送', 'waiting');
      loadPlayerProfile(profileCode);
      loadFriends();
    })
    .catch(e => setStatusMsg(e.message || '申请失败', 'error'));
}

function profileRespondRequest(action) {
  const profile = document.getElementById('profile-body');
  const id = profile ? profile.dataset.playerId : '';
  if (!id) { setStatusMsg('请刷新好友列表后再试', 'error'); return; }
  fetch('/api/friends/requests/' + encodeURIComponent(id) + '/' + (action === 'decline' ? 'decline' : 'accept'), {
    method: 'POST', headers: { Authorization: 'Bearer ' + guestToken }
  })
    .then(async r => {
      const body = await r.json().catch(() => null);
      if (!r.ok) throw new Error((body && body.message) || '操作失败');
      setStatusMsg(action === 'accept' ? '已添加好友' : '已拒绝申请', action === 'accept' ? 'win' : 'waiting');
      loadFriends();
      loadPlayerProfile(profileCode);
    })
    .catch(e => setStatusMsg(e.message || '操作失败', 'error'));
}

function profileCancelRequest() {
  const profile = document.getElementById('profile-body');
  const id = profile ? profile.dataset.playerId : '';
  if (!id) { setStatusMsg('请刷新好友列表后再试', 'error'); return; }
  fetch('/api/friends/requests/' + encodeURIComponent(id), {
    method: 'DELETE', headers: { Authorization: 'Bearer ' + guestToken }
  })
    .then(async r => {
      const body = await r.json().catch(() => null);
      if (!r.ok) throw new Error((body && body.message) || '撤回失败');
      setStatusMsg('已撤回申请', 'waiting');
      loadFriends();
      loadPlayerProfile(profileCode);
    })
    .catch(e => setStatusMsg(e.message || '撤回失败', 'error'));
}

/** 赛后社交：从本局座位取真人对手，异步补全名片关系；失败不阻断结算主流程。 */
function showPostgameSocial() {
  const panel = document.getElementById('gameover-social');
  const list = document.getElementById('gameover-social-list');
  if (!panel || !list) return;
  const version = ++postgameSocialVersion;
  postgameSocialProfiles = {};
  postgameSocialBusy.clear();
  const status = document.getElementById('gameover-social-status');
  if (status) { status.hidden = true; status.textContent = ''; status.classList.remove('error'); }

  postgameSocialOpponents = Object.values(players)
    .filter(p => p && p.id !== myId && !p.ai && p.friendCode)
    .sort((a, b) => (a.stone || 0) - (b.stone || 0));
  if (myId === 'SPECTATOR' || !postgameSocialOpponents.length) {
    panel.hidden = true;
    list.innerHTML = '';
    return;
  }
  panel.hidden = false;
  renderPostgameSocial();

  // 名片接口是关系的唯一权威来源；座位上的好友码只用于定位，不能据此推断已是好友。
  postgameSocialOpponents.forEach(opponent => {
    const code = opponent.friendCode;
    fetch('/api/players/' + encodeURIComponent(code), {
      headers: { Authorization: 'Bearer ' + guestToken }, cache: 'no-store'
    })
      .then(async response => {
        const body = await response.json().catch(() => null);
        if (!response.ok) throw new Error((body && body.message) || '名片加载失败');
        return body;
      })
      .then(profile => {
        if (version !== postgameSocialVersion) return;
        postgameSocialProfiles[opponent.id] = profile;
        renderPostgameSocial();
      })
      .catch(() => {
        if (version !== postgameSocialVersion) return;
        postgameSocialProfiles[opponent.id] = { unavailable: true };
        renderPostgameSocial();
      });
  });
}

/** 好友事件到达时刷新结算卡关系；保留当前操作状态与提示，不重新开一轮骨架。 */
function refreshPostgameSocialRelations() {
  const panel = document.getElementById('gameover-social');
  if (!panel || panel.hidden || !postgameSocialOpponents.length || !guestToken) return;
  const version = postgameSocialVersion;
  postgameSocialOpponents.forEach(opponent => {
    fetch('/api/players/' + encodeURIComponent(opponent.friendCode), {
      headers: { Authorization: 'Bearer ' + guestToken }, cache: 'no-store'
    })
      .then(r => r.ok ? r.json() : null)
      .then(profile => {
        if (version !== postgameSocialVersion || !profile) return;
        postgameSocialProfiles[opponent.id] = profile;
        renderPostgameSocial();
      })
      .catch(() => {});
  });
}

function postgameSocialName(opponent) {
  const profile = postgameSocialProfiles[opponent.id];
  return (profile && profile.name) || opponent.name || '对手';
}

function postgameSocialRelation(profile) {
  if (!profile || profile.unavailable) return { label: '关系加载失败', action: 'retry', className: 'unknown' };
  if (profile.relationship === 'friend') return { label: '已是好友', action: 'profile', className: 'friend' };
  if (profile.relationship === 'incoming') return { label: '对方申请加你', action: 'accept', className: 'incoming' };
  if (profile.relationship === 'outgoing') return { label: '申请已发送', action: 'profile', className: 'outgoing' };
  if (profile.relationship === 'self') return { label: '这是你', action: '', className: 'self' };
  return { label: '本局新对手', action: 'add', className: 'stranger' };
}

function postgameDuelState(identityId) {
  const now = Date.now() + duelClockOffset;
  const incoming = (duelData.incoming || []).find(invite => invite.fromId === identityId && inviteIsLive(invite, now));
  const outgoing = (duelData.outgoing || []).find(invite => invite.toId === identityId && inviteIsLive(invite, now));
  return { incoming, outgoing };
}

function postgameDuelAvailable(profile) {
  return gameState === 'OVER' && targetPlayers === 2 && !!profile && !!profile.id && profile.relationship === 'friend'
    && profile.online === true && profile.roomState === 'FINISHED'
    && profile.roomId === roomId;
}

function postgameDuelGameType() {
  const candidates = [currentGameType, selectedGameType, duelGameType, 'GOMOKU'];
  return candidates.find(type => {
    const game = GameModules[type];
    return game && (game.minPlayers || 2) <= 2 && (game.maxPlayers || 2) >= 2;
  }) || null;
}

function postgameDuelButton(action, label, value, disabled, primary) {
  const handlers = { invite: 'postgameStartDuel', accept: 'postgameAcceptDuel',
    decline: 'postgameDeclineDuel', cancel: 'postgameCancelDuel' };
  const handler = handlers[action];
  if (!handler) return '';
  const argument = JSON.stringify(value).replace(/"/g, '&quot;');
  const classes = (primary ? 'btn-match' : 'btn-outline') + ' gameover-social-action gameover-duel-action';
  return '<button type="button" class="' + classes + '" data-postgame-duel="' + action
    + '" onclick="' + handler + '(' + argument + ')"' + (disabled ? ' disabled' : '') + '>'
    + escHtml(label) + '</button>';
}

function renderPostgameDuelActions(profile, playerId) {
  if (!postgameDuelAvailable(profile)) return '';
  const state = postgameDuelState(profile.id);
  const busy = duelActions.size > 0;
  if (state.incoming) {
    const accepting = duelActions.has('postgame-accept:' + state.incoming.id);
    return postgameDuelButton('accept', accepting ? '正在开局…' : '接受约战', state.incoming.id, busy, true)
      + postgameDuelButton('decline', '拒绝', state.incoming.id, busy, false);
  }
  if (state.outgoing) {
    const cancelling = duelActions.has('postgame-cancel:' + state.outgoing.id);
    return '<span class="gameover-duel-wait">' + (cancelling ? '正在撤回…' : '等待应战') + '</span>'
      + postgameDuelButton('cancel', '撤回约战', state.outgoing.id, busy, false);
  }
  const gameType = postgameDuelGameType();
  if (!gameType) return '';
  const inviting = duelActions.has('postgame-invite:' + profile.id);
  return postgameDuelButton('invite', inviting ? '正在发送…' : '约战下一局', playerId, busy, true);
}

function renderPostgameSocial() {
  const list = document.getElementById('gameover-social-list');
  if (!list) return;
  list.innerHTML = postgameSocialOpponents.map(opponent => {
    const profile = postgameSocialProfiles[opponent.id];
    const relation = postgameSocialRelation(profile);
    // 请求尚未返回时给骨架文案，避免把「加载中」误写成「第一次交手」。
    if (!profile) {
      return '<div class="gameover-social-row" data-player-id="' + escHtml(opponent.id) + '">'
        + '<div class="gameover-social-main"><strong>' + escHtml(postgameSocialName(opponent)) + '</strong>'
        + '<small>正在读取你们的关系与交手记录…</small></div>'
        + '<span class="gameover-social-relation">加载中</span>'
        + '<button type="button" class="btn-outline gameover-social-action" disabled>请稍候</button></div>';
    }
    const h2h = profile && profile.headToHead;
    const record = h2h && h2h.games
      ? '交手 ' + h2h.games + ' 场 · ' + (h2h.wins || 0) + ' 胜 ' + (h2h.draws || 0) + ' 平 ' + (h2h.losses || 0) + ' 负'
      : '这是你们第一次交手';
    const busy = postgameSocialBusy.has(opponent.id);
    let action = '';
    if (relation.action === 'add') {
      action = '<button type="button" class="btn-match gameover-social-action" onclick="postgameAddFriend(' + JSON.stringify(opponent.id).replace(/"/g, '&quot;') + ')"'
        + (busy ? ' disabled' : '') + '>' + (busy ? '发送中…' : '加好友') + '</button>';
    } else if (relation.action === 'accept') {
      action = '<button type="button" class="btn-match gameover-social-action" onclick="postgameAcceptFriend(' + JSON.stringify(opponent.id).replace(/"/g, '&quot;') + ')"'
        + (busy ? ' disabled' : '') + '>' + (busy ? '处理中…' : '同意好友') + '</button>';
    } else if (relation.action === 'retry') {
      action = '<button type="button" class="btn-outline gameover-social-action" onclick="showPostgameSocial()">重试</button>';
    } else {
      action = '<button type="button" class="btn-outline gameover-social-action" onclick="openPlayerProfile(\'' + escHtml(opponent.friendCode) + '\')">查看名片</button>';
    }
    return '<div class="gameover-social-row" data-player-id="' + escHtml(opponent.id) + '">'
      + '<div class="gameover-social-main"><strong>' + escHtml(postgameSocialName(opponent)) + '</strong>'
      + '<small>' + escHtml(record) + '</small></div>'
      + '<span class="gameover-social-relation ' + relation.className + '">' + escHtml(relation.label) + '</span>'
      + '<div class="gameover-social-actions">' + action + renderPostgameDuelActions(profile, opponent.id) + '</div></div>';
  }).join('');
}

function postgameStartDuel(playerId) {
  const profile = postgameSocialProfiles[playerId];
  if (!guestToken || !postgameDuelAvailable(profile) || duelActions.size) return;
  const gameType = postgameDuelGameType();
  if (!gameType) { setPostgameSocialStatus('当前玩法不支持双人约战', true); return; }
  performDuelAction('postgame-invite:' + profile.id, '/api/duels', 'POST', { target: profile.id, gameType });
}

function postgameAcceptDuel(inviteId) { respondDuel(inviteId, 'accept'); }
function postgameDeclineDuel(inviteId) { respondDuel(inviteId, 'decline'); }
function postgameCancelDuel(inviteId) { respondDuel(inviteId, 'cancel'); }

function setPostgameSocialStatus(text, isError) {
  const status = document.getElementById('gameover-social-status');
  if (!status) return;
  status.hidden = !text;
  status.textContent = text || '';
  status.classList.toggle('error', Boolean(isError));
}

function postgameFriendAction(playerId, path, successText) {
  if (!playerId || postgameSocialBusy.has(playerId)) return;
  const version = postgameSocialVersion;
  postgameSocialBusy.add(playerId);
  renderPostgameSocial();
  fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + guestToken }
  })
    .then(async response => {
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error((body && body.message) || '操作失败');
      if (version !== postgameSocialVersion) return;
      setPostgameSocialStatus(successText, false);
      loadFriends();
      const opponent = postgameSocialOpponents.find(p => p.id === playerId);
      if (!opponent) return;
      return fetch('/api/players/' + encodeURIComponent(opponent.friendCode), {
        headers: { Authorization: 'Bearer ' + guestToken }, cache: 'no-store'
      }).then(r => r.ok ? r.json() : null).then(profile => {
        if (version !== postgameSocialVersion || !profile) return;
        postgameSocialProfiles[playerId] = profile;
      });
    })
    .catch(error => {
      if (version === postgameSocialVersion) setPostgameSocialStatus(error.message || '操作失败', true);
    })
    .finally(() => {
      if (version !== postgameSocialVersion) return;
      postgameSocialBusy.delete(playerId);
      renderPostgameSocial();
    });
}

function postgameAddFriend(playerId) {
  const opponent = postgameSocialOpponents.find(p => p.id === playerId);
  if (!opponent) return;
  if (!guestToken || postgameSocialBusy.has(playerId)) return;
  const version = postgameSocialVersion;
  postgameSocialBusy.add(playerId);
  renderPostgameSocial();
  fetch('/api/friends/requests', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + guestToken },
    body: JSON.stringify({ target: opponent.friendCode })
  })
    .then(async response => {
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error((body && body.message) || '申请失败');
      if (version !== postgameSocialVersion) return;
      setPostgameSocialStatus('好友申请已发送，等对方同意后就能直接约战', false);
      loadFriends();
      return fetch('/api/players/' + encodeURIComponent(opponent.friendCode), {
        headers: { Authorization: 'Bearer ' + guestToken }, cache: 'no-store'
      }).then(r => r.ok ? r.json() : null).then(profile => {
        if (version !== postgameSocialVersion || !profile) return;
        postgameSocialProfiles[playerId] = profile;
      });
    })
    .catch(error => {
      if (version === postgameSocialVersion) setPostgameSocialStatus(error.message || '申请失败', true);
    })
    .finally(() => {
      if (version !== postgameSocialVersion) return;
      postgameSocialBusy.delete(playerId);
      renderPostgameSocial();
    });
}

function postgameAcceptFriend(playerId) {
  const opponent = postgameSocialOpponents.find(p => p.id === playerId);
  const profile = postgameSocialProfiles[playerId];
  if (!opponent) return;
  // 座位的 id 是玩家 id；好友申请的路径参数是身份 id，必须用名片返回的 id。
  if (!profile || !profile.id) {
    setPostgameSocialStatus('申请状态已更新，正在刷新…', false);
    refreshPostgameSocialRelations();
    return;
  }
  postgameFriendAction(playerId, '/api/friends/requests/' + encodeURIComponent(profile.id) + '/accept', '已添加好友');
}

/** 结算页的「对手名片」：只对双人真人局显示。 */
function openOpponentProfile() {
  const opponents = Object.values(players).filter(p => p && p.id !== myId && !p.ai && p.friendCode);
  if (!opponents.length) { setStatusMsg('本局没有可查看的真人对手', 'error'); return; }
  openPlayerProfile(opponents[0].friendCode);
}
// ============================================================
// UI 更新
// ============================================================
function updatePlayerPanel() {
  const container = document.getElementById('player-seats');
  if (!container) return;
  container.innerHTML = '';
  const seated = Object.values(players);
  for (let side = 1; side <= targetPlayers; side++) {
    const player = seated.find(p => p.stone === side) || seated.filter(p => !p.stone)[side - 1];
    const slot = document.createElement('div');
    slot.id = side === 1 ? 'player-black' : side === 2 ? 'player-white' : 'player-seat-' + side;
    const label = (mod().sides || [])[side - 1]?.label || '座位 ' + side;
    if (player) {
      const total = timerData.seatTotals?.[side - 1] ?? mod().totalTime;
      const card = document.createElement('div'); card.className = 'player-card';
      card.dataset.playerId = player.id; card.dataset.side = String(side);
      const top = document.createElement('div'); top.className = 'player-card-top';
      const number = document.createElement('span'); number.className = 'seat-number'; number.textContent = String(side);
      const name = document.createElement('div'); name.className = 'player-name' + (player.id === myId ? ' you' : '');
      name.textContent = String(player.name || '玩家') + (player.id === myId ? '（你）' : '');
      const timer = document.createElement('span'); timer.className = 'timer-display'; timer.id = 'timer-' + side; timer.textContent = formatTime(total);
      top.append(number, name, timer);
      const stats = document.createElement('div'); stats.className = 'player-stats';
      if (player.partyId) {
        const party = document.createElement('span'); party.className = 'seat-party';
        party.title = '队伍 ' + String(player.partyId); party.textContent = String(player.partyId).replace(/^PTY-/, '队 '); stats.appendChild(party);
      }
      stats.appendChild(document.createTextNode(String(label) + ' · 胜 ' + (player.wins || 0)));
      if (player.tier) { const tier = document.createElement('span'); tier.className = 'seat-tier'; tier.textContent = player.tier; stats.append(' · ', tier); }
      if (targetPlayers === 2) stats.append(' · ELO ' + (player.elo || 1200));
      const profile = seatProfileButton(player); if (profile) stats.appendChild(profile);
      const presence = document.createElement('span'); presence.className = 'seat-presence'; presence.hidden = true;
      const turn = document.createElement('div'); turn.id = 'turn-' + side; turn.style.display = 'none';
      const badge = document.createElement('span'); badge.className = 'turn-badge'; badge.textContent = '● 行动中';
      const step = document.createElement('span'); step.id = 'step-timer-' + side; step.className = 'timer-display'; step.textContent = timerData.stepTime + 's';
      turn.append(badge, step); card.append(top, stats, presence, turn); slot.appendChild(card);
    } else {
      const waiting = document.createElement('div'); waiting.className = 'waiting-slot'; waiting.textContent = String(label) + ' · 等待玩家'; slot.appendChild(waiting);
      if (gameState === 'WAITING' && myId !== 'SPECTATOR') {
        const button = document.createElement('button'); button.className = 'btn-outline add-ai-seat';
        button.textContent = '添加电脑'; button.onclick = addAI; waiting.appendChild(button);
      }
    }
    container.appendChild(slot);
  }
  if (gameState === 'PLAYING') updateTurnStatus();
  else updateTimerDisplay();
  renderConnectionPresence();
}

/** 使用服务端时间 + 单调经过时间，避免设备时钟不准或重复快照延长宽限。 */
function connectionServerTime() {
  return connectionState ? connectionState.serverTime + Math.max(0, performance.now() - connectionStateReceivedAt) : 0;
}

function updateConnectionState(snapshot, snapshotRoomId) {
  if (!snapshot) { resetConnectionPresence(); return; }
  if (snapshotRoomId !== roomId || !Number.isFinite(snapshot.serverTime) || !Array.isArray(snapshot.seats)) return;
  if (connectionState?.roomId === snapshotRoomId && snapshot.serverTime < connectionState.sourceTime) return;
  const estimatedNow = connectionState?.roomId === snapshotRoomId ? connectionServerTime() : 0;
  connectionState = {
    roomId: snapshotRoomId,
    sourceTime: snapshot.serverTime,
    serverTime: Math.max(snapshot.serverTime, estimatedNow),
    seats: snapshot.seats.filter(seat => seat && typeof seat.playerId === 'string'
      && Number.isInteger(seat.side) && seat.side > 0 && typeof seat.connected === 'boolean').map(seat => ({
        playerId: seat.playerId, side: seat.side, connected: seat.connected,
        reconnectDeadline: !seat.connected && Number.isFinite(seat.reconnectDeadline) && seat.reconnectDeadline > 0
          ? seat.reconnectDeadline : null
      }))
  };
  connectionStateReceivedAt = performance.now();
  renderConnectionPresence();
}

function resetConnectionPresence() {
  if (connectionPresenceTimer) clearInterval(connectionPresenceTimer);
  connectionPresenceTimer = null;
  connectionState = null;
  connectionStateReceivedAt = 0;
  renderConnectionPresence();
}

function renderConnectionPresence() {
  const notice = document.getElementById('connection-presence');
  if (!notice) return;
  const visible = gameState !== 'LOBBY' && !replayMode
    && document.getElementById('game-screen').style.display !== 'none';
  const seats = connectionState?.roomId === roomId ? connectionState.seats : [];
  const now = connectionServerTime();
  const offline = [];
  const activeRound = gameState === 'PLAYING' || gameState === 'SPECTATING';
  document.querySelectorAll('#player-seats .player-card[data-player-id]').forEach(card => {
    const seat = seats.find(s => s.playerId === card.dataset.playerId && String(s.side) === card.dataset.side);
    const disconnected = !!seat && !seat.connected;
    card.classList.toggle('is-offline', disconnected);
    card.dataset.connectionState = seat ? disconnected ? 'offline' : 'online' : 'unknown';
    const badge = card.querySelector('.seat-presence');
    if (!badge) return;
    const remaining = disconnected && activeRound && seat.reconnectDeadline
      ? Math.max(0, Math.ceil((seat.reconnectDeadline - now) / 1000)) : null;
    badge.hidden = !disconnected;
    badge.textContent = !disconnected ? '' : remaining === null ? '离线'
      : remaining > 0 ? '离线 · 重连 ' + remaining + '秒' : '离线 · 待裁定';
    if (disconnected) offline.push({ seat, remaining, name: players[seat.playerId]?.name || '第 ' + seat.side + ' 席' });
  });
  const show = visible && gameState !== 'OVER' && offline.length > 0;
  notice.hidden = !show;
  const title = notice.querySelector('.connection-presence-title');
  const list = notice.querySelector('.connection-presence-seats');
  const hint = notice.querySelector('.connection-presence-hint');
  const titleText = show ? offline.length + ' 位玩家暂时离线' : '';
  if (title.textContent !== titleText) title.textContent = titleText;
  if (show) {
    offline.forEach((entry, i) => {
      let row = list.children[i];
      if (!row) {
        row = document.createElement('li');
        row.appendChild(document.createElement('span')).className = 'presence-player';
        row.appendChild(document.createElement('span')).className = 'presence-deadline';
        list.appendChild(row);
      }
      row.firstElementChild.textContent = '第 ' + entry.seat.side + ' 席 · ' + entry.name;
      row.lastElementChild.textContent = entry.remaining === null ? '等待重新连接'
        : entry.remaining > 0 ? '重连剩余 ' + entry.remaining + ' 秒' : '期限已到，等待服务端确认';
    });
    while (list.children.length > offline.length) list.lastElementChild.remove();
    hint.textContent = offline.some(entry => entry.remaining !== null)
      ? '行动计时与总用时继续，可能提前判负；最终结果以服务端为准。'
      : '连接恢复后会自动更新席位状态。';
  } else {
    list.textContent = '';
    hint.textContent = '';
  }
  const ticking = show && offline.some(entry => entry.remaining !== null && entry.remaining > 0);
  if (ticking && !connectionPresenceTimer) connectionPresenceTimer = setInterval(renderConnectionPresence, 1000);
  else if (!ticking && connectionPresenceTimer) {
    clearInterval(connectionPresenceTimer);
    connectionPresenceTimer = null;
  }
}

function updateCheckersDrawProgress() {
  const el = document.getElementById('checkers-draw-progress');
  if (!el) return;
  const quietTurns = rpgView?.quietTurns;
  const drawAfterQuietTurns = rpgView?.drawAfterQuietTurns;
  const valid = currentGameType === 'CHECKERS' && (gameState === 'PLAYING' || gameState === 'SPECTATING')
    && Number.isInteger(quietTurns) && quietTurns >= 0
    && Number.isInteger(drawAfterQuietTurns) && drawAfterQuietTurns > 0;
  if (!valid) {
    el.hidden = true;
    el.textContent = '';
    return;
  }
  el.textContent = '无进展计数 ' + Math.min(quietTurns, drawAfterQuietTurns) + ' / ' + drawAfterQuietTurns
    + ' 个半回合 · 吃子或升王后归零';
  el.hidden = false;
}

function updateTurnStatus() {
  updateCheckersDrawProgress();
  // 显示/隐藏认输按钮
  var surrenderRow = document.getElementById('surrender-row');
  if (surrenderRow) {
    surrenderRow.style.display = (gameState === 'PLAYING' && myId && myId !== 'SPECTATOR') ? 'block' : 'none';
  }
  // 停一手按钮：仅围棋且轮到自己
  var passBtn = document.getElementById('pass-btn');
  if (passBtn) {
    const flightCanSkip = currentGameType === 'FLIGHT_CHESS' && rpgView?.phase === 'SKIP'
      && rpgView?.canSkip === true;
    const canPass = currentGameType === 'GO9' || flightCanSkip;
    passBtn.textContent = currentGameType === 'FLIGHT_CHESS' ? '跳过本回合' : '停一手';
    passBtn.style.display = (canPass && gameState === 'PLAYING'
      && currentTurn === myStone && myId !== 'SPECTATOR') ? 'inline-block' : 'none';
  }
  // 隐藏所有 turn badge
  Array.from({ length: targetPlayers }, (_, i) => i + 1).forEach(s => {
    const el = document.getElementById('turn-' + s);
    if (el) el.style.display = 'none';
  });

  const simultaneous = currentGameType === 'HIGH_CARD' || currentGameType === 'QUIZ' || currentGameType === 'DICE_RACE' || currentGameType === 'GEM_AUCTION';
  const pendingSides = simultaneous && rpgView?.players
    ? rpgView.players.filter(p => p.active !== false && !p.answered).map(p => p.side)
    : [currentTurn];
  const isMyTurn = pendingSides.includes(myStone);
  const ultimateRegion = currentGameType === 'ULTIMATE_TTT' && rpgView?.kind === 'ULTIMATE_TTT'
    ? rpgView.nextBoard < 0 ? '可任选尚未封闭的小盘' : '请在「' + mod().regions[rpgView.nextBoard] + '」小盘落子'
    : null;
  pendingSides.forEach(side => {
    const turnEl = document.getElementById('turn-' + side);
    if (turnEl) turnEl.style.display = 'block';
  });

  if (isMyTurn) {
    const flightPhase = currentGameType === 'FLIGHT_CHESS' ? rpgView?.phase : null;
    const hint = simultaneous ? '同时选择中 · 提交后停止计时'
      : currentGameType === 'GO9' ? '你的回合（点击落子或停一手）'
      : currentGameType === 'LIARS_DICE' ? '你的回合 · 选择叫注或开盅质疑'
      : ultimateRegion ? '你的回合 · ' + ultimateRegion
      : currentGameType === 'DOTS_BOXES' ? (rpgView?.continued ? '围成 ' + rpgView.lastCaptured + ' 格，继续画边！' : '你的回合，点击两点之间的空边')
      : flightPhase === 'SKIP' ? '掷出 ' + (rpgView?.dice || '—') + ' 点，无棋可走，请点「跳过本回合」'
      : flightPhase === 'MOVE' ? '掷出 ' + (rpgView?.dice || '—') + ' 点，选择要点亮的棋子，再点目标格'
      : mod().moveSelect ? '你的回合（先点己方棋子，再点目标点）'
      : mod().html ? '你的回合，选择一个行动' : '你的回合，请落子';
    setStatusMsg(hint, 'your-turn');
    if (!mod().html) canvas.style.cursor = flightPhase === 'SKIP' ? 'default' : 'crosshair';
  } else {
    const flightTurn = currentGameType === 'FLIGHT_CHESS' && rpgView?.players
      ? rpgView.players.find(p => p.side === currentTurn) : null;
    setStatusMsg(simultaneous
      ? myId === 'SPECTATOR' ? '观战中 · 等待玩家提交' : '已提交或已退出，等待其他玩家'
      : currentGameType === 'LIARS_DICE' ? (myId === 'SPECTATOR' ? '观战中 · ' : rpgView?.players?.find(p => p.side === myStone)?.active === false ? '你已离场 · ' : '') + '等待第 ' + currentTurn + ' 席叫注或开盅'
      : ultimateRegion ? (myId === 'SPECTATOR' ? '观战中 · ' : '等待对方 · ') + ultimateRegion
      : currentGameType === 'DOTS_BOXES' ? (myId === 'SPECTATOR' ? '观战中 · ' : '等待 · ') + '第 ' + currentTurn + ' 号画边'
      : flightTurn ? '等待 ' + flightTurn.name + ' 掷骰或走子...' : '等待对方行棋...', 'opponent-turn');
    if (!mod().html) canvas.style.cursor = 'not-allowed';
  }
  updateTimerDisplay();
}

/**
 * 渲染观战者行。
 *
 * 原来只有「观众数: N」—— 玩家看不到是谁在看，观战者也互相不可见。
 * 现在把昵称一并显示；人数多时只列前几位，避免把侧栏挤爆。
 */
function renderSpectatorLine(count, names) {
  const el = document.getElementById('spectator-count');
  if (!el) return;
  const n = count || 0;
  if (n === 0) {
    el.textContent = '观众: 0';
    el.title = '';
    return;
  }
  const list = Array.isArray(names) ? names : [];
  const shown = list.slice(0, 4).map(escHtml).join('、');
  const more = list.length > 4 ? ' 等 ' + list.length + ' 人' : '';
  el.textContent = '观众: ' + n + (shown ? '（' + shown + more + '）' : '');
  // 完整名单放 tooltip，避免侧栏过长
  el.title = list.join('、');
}

function setStatusMsg(text, cls) {
  const el = document.getElementById('status-msg');
  el.textContent = text;
  el.className = 'status-area ' + (cls || 'waiting');
}

function setStatus(connected, text) {
  document.getElementById('status-dot').className = 'status-dot' + (connected ? ' connected' : '');
  document.getElementById('status-text').textContent = text;
}

function addChat(text, type, name, isMe) {
  const container = document.getElementById('chat-messages');
  const div = document.createElement('div');

  if (type === 'system') {
    div.className = 'chat-msg system';
    div.textContent = String(text ?? '');
  } else {
    div.className = 'chat-msg';
    // 名称和消息都来自服务端/历史快照，使用 DOM 文本节点而不是 innerHTML，
    // 防止昵称中的标签或属性内容进入房间聊天 DOM。
    const nameSpan = document.createElement('span');
    nameSpan.className = 'msg-name ' + (type === 'me' ? 'me' : 'other');
    nameSpan.textContent = String(name || '玩家') + '：';
    div.appendChild(nameSpan);
    div.appendChild(document.createTextNode(String(text ?? '')));
  }

  container.appendChild(div);
  container.scrollTop = container.scrollHeight;
}

/** 服务端快照中的短聊天上下文：重连/观战恢复最近消息，仍由当前房间隔离。 */
function restoreChatHistory(history) {
  const container = document.getElementById('chat-messages');
  if (!container || !Array.isArray(history)) return;
  container.replaceChildren();
  const welcome = document.createElement('div');
  welcome.className = 'chat-msg system';
  welcome.textContent = gameChatWelcome();
  container.appendChild(welcome);
  history.forEach(entry => {
    if (!entry || typeof entry.message !== 'string') return;
    const mine = entry.playerId && entry.playerId === myId;
    addChat(entry.message, mine ? 'me' : 'other', entry.playerName || '玩家', mine);
  });
}

function escHtml(str) {
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

// ============================================================
// 计时器
// ============================================================
function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m + ':' + (s < 10 ? '0' : '') + s;
}

function getTimerClass(seconds) {
  if (seconds <= 10) return 'danger';
  if (seconds <= 30) return 'warning';
  return 'normal';
}

function handleTimerSync(msg) {
  if (msg.roomId && msg.roomId !== roomId) return;
  try {
    const data = JSON.parse(msg.data);
    if (data.connectionState) updateConnectionState(data.connectionState, msg.roomId || roomId);
    timerData.stepTime = data.stepTime;
    timerData.blackTotal = data.blackTotal;
    timerData.whiteTotal = data.whiteTotal;
    timerData.seatTotals = data.seatTotals || [data.blackTotal, data.whiteTotal];
    timerData.seatSteps = data.seatSteps;
    timerData.awaitingSides = data.awaitingSides;
    // 仅更新计时 DOM，不重建整个面板
    updateTimerDisplay();
  } catch(e) {}
}

function updateTimerDisplay() {
  const totals = Object.fromEntries((timerData.seatTotals || [timerData.blackTotal, timerData.whiteTotal]).map((time, i) => [i + 1, time]));
  Array.from({ length: targetPlayers }, (_, i) => i + 1).forEach(s => {
    const el = document.getElementById('timer-' + s);
    if (el) {
      const seconds = totals[s] ?? mod().totalTime;
      el.textContent = formatTime(seconds);
      el.className = 'timer-display ' + getTimerClass(seconds);
    }
  });
  // 步时
  Array.from({ length: targetPlayers }, (_, i) => i + 1).forEach(s => {
    const el = document.getElementById('step-timer-' + s);
    if (el) {
      const seconds = timerData.seatSteps?.[s - 1] ?? timerData.stepTime;
      el.textContent = seconds + 's';
      el.className = 'timer-display ' + ((timerData.awaitingSides || [currentTurn]).includes(s) ? getTimerClass(seconds) : '');
    }
  });
}

// ============================================================
// 回放（按游戏重建：moveHistory + moveEffects）
// ============================================================
function enterReplay() {
  if (replayMode || gameState !== 'OVER' || !replayAvailable || mod().html || !board) return;
  hideSettlementEntry();
  stopReplayPlayback();
  savedBoard = deepCopyBoard(board);
  savedReplayState = {
    lastMove: lastMove ? [...lastMove] : null,
    winLine: winLine ? deepCopyBoard(winLine) : null,
    selectedFrom: selectedFrom ? { ...selectedFrom } : null
  };
  replayMode = true;
  renderConnectionPresence();
  replayIndex = 0;
  const empty = replayMoves.length === 0;
  ['replay-prev-btn', 'replay-play-btn', 'replay-next-btn', 'replay-slider', 'replay-speed'].forEach(id => {
    const control = document.getElementById(id);
    if (control) control.disabled = empty;
  });
  const status = document.getElementById('replay-status');
  if (status) status.textContent = empty ? '本局在首次行动前结束，没有可播放的行动。' : '';
  document.getElementById('replay-slider').max = replayMoves.length;
  document.getElementById('replay-bar').style.display = 'block';
  replayDraw();
}

function exitReplay() {
  if (!replayMode) return;
  stopReplayPlayback();
  replayMode = false;
  renderConnectionPresence();
  document.getElementById('replay-bar').style.display = 'none';
  if (savedBoard) {
    board = savedBoard;
    savedBoard = null;
  }
  if (savedReplayState) {
    lastMove = savedReplayState.lastMove;
    winLine = savedReplayState.winLine;
    selectedFrom = savedReplayState.selectedFrom;
    savedReplayState = null;
  }
  drawBoard();

  // 游戏已结束时显示再来一局按钮
  if (gameState === 'OVER' && myId !== 'SPECTATOR') {
    document.getElementById('restart-bar').style.display = 'flex';
  }
}

function replayStep(dir) {
  if (!replayMode || !Number.isFinite(Number(dir))) return;
  replaySeek(replayIndex + Math.trunc(Number(dir)));
}

function replaySeek(val) {
  if (!replayMode || !Number.isFinite(Number(val))) return;
  stopReplayPlayback();
  replayIndex = Math.max(0, Math.min(replayMoves.length, Math.trunc(Number(val))));
  replayDraw();
}

function replayDraw() {
  if (!replayMode || !replayAvailable || mod().html) return;
  const m = mod();
  // 随机开局玩法（暗棋）使用服务端保存的开局盘面；固定开局用模块自带布局。
  board = replayInitialBoard ? deepCopyBoard(replayInitialBoard) : m.initialBoard();
  lastMove = null;
  for (let i = 0; i < replayIndex; i++) {
    const mv = replayMoves[i];
    if ((currentGameType === 'FLIGHT_CHESS' && mv[1] < 0) || mv[0] < 0) {
      lastMove = null;
      continue;
    }
    if (!m.usePieceValues) {
      board[mv[0]][mv[1]] = mv[2];
    }
    // 应用该手效果（提子/翻转/棋子移动）
    const effects = replayEffects[i];
    if (effects && effects.length) {
      m.applyEffects(board, effects);
    }
    lastMove = [mv[0], mv[1]];
  }
  winLine = null;

  document.getElementById('replay-slider').value = replayIndex;
  document.getElementById('replay-step-text').textContent = replayIndex + '/' + replayMoves.length;
  drawBoard();
}

function toggleReplayPlay() {
  if (!replayMode || !replayAvailable || replayMoves.length === 0) return;
  if (replayPlaying) {
    stopReplayPlayback();
    return;
  }
  if (replayIndex >= replayMoves.length) {
    replayIndex = 0;
    replayDraw();
  }
  startReplayPlayback();
}

function startReplayPlayback() {
  if (!replayMode || !replayAvailable || replayMoves.length === 0) return;
  stopReplayPlayback();
  replayPlaying = true;
  const button = document.getElementById('replay-play-btn');
  button.textContent = '⏸';
  button.setAttribute('aria-label', '暂停复盘');
  const timer = setInterval(() => {
    // 清理后的旧回调即使已进入事件队列，也不能覆盖新局或新一轮播放。
    if (replayTimer !== timer || !replayMode || !replayPlaying || !replayAvailable) return;
    if (replayIndex >= replayMoves.length) { stopReplayPlayback(); return; }
    replayIndex++;
    replayDraw();
    playStoneSound();
    if (replayIndex >= replayMoves.length) stopReplayPlayback();
  }, replaySpeed);
  replayTimer = timer;
}

function changeReplaySpeed() {
  if (!replayMode || !replayAvailable || replayMoves.length === 0) return;
  const speed = Number(document.getElementById('replay-speed').value);
  if (![250, 500, 1000].includes(speed)) return;
  replaySpeed = speed;
  if (replayPlaying) startReplayPlayback();
}

// ============================================================
// 战绩：我的统计 + 最近对局 + 独立复盘弹窗
// ============================================================
let rmMoves = [];         // 复盘棋谱
let rmEffects = [];       // 与棋谱对齐的每手效果
let rmInitialBoard = null; // 随机开局玩法（暗棋）的开局盘面
let rmTerminalInactiveSides = null; // 新版记录中的公开终局离场席位；旧记录为空
let rmBlackjackReplay = null;
let rmUnoReplay = null;
let rmHighCardReplay = null;
let rmDiceRaceReplay = null;
let rmReplayRounds = [];
let rmPlayerResults = [];
let rmGameType = 'GOMOKU';
let rmPlayerCount = 2;
let rmPlayerNames = [];
let rmShareId = null;
let rmIndex = 0;
let rmTimer = null;
let rmPlaying = false;
let rmReplayEmpty = false;
let rmLoad = null;
let rmReturnFocus = null;
let rmShareAttempt = 0;
const RM_SPEED = 350;

const GAME_TYPE_LABEL = {
  GOMOKU: '五子棋',
  REVERSI: '黑白棋',
  GO9: '围棋',
  XIANGQI: '象棋',
  CHECKERS: '西洋跳棋',
  JUNGLE: '斗兽棋',
  DARK_CHESS: '暗棋',
  FLIGHT_CHESS: '飞行棋',
  CONNECT4: '四子棋',
  ULTIMATE_TTT: '终极井字棋',
  DOTS_BOXES: '点格棋',
  RPG: '回合制对战',
  // 之前漏了这三个，记录页会显示「CARD 复盘」这种英文标题
  CARD: '卡牌对战',
  NIM: '取石子',
  HIGH_CARD: '比大小',
  UNO: 'UNO 对战',
  QUIZ: '答题对战',
  BLACKJACK: '21 点',
  BOMB_CAT: '炸弹猫',
  DOUDIZHU: '斗地主'
  ,DICE_RACE: '骰子竞速'
  ,GEM_AUCTION: '宝石拍卖'
  ,LIARS_DICE: '骰盅吹牛'
  ,BATTLESHIP: '海战'
};

function gameTypeLabel(type) {
  return GAME_TYPE_LABEL[type] || type || '';
}

/** 时间戳 → MM-DD HH:mm */
function formatStamp(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const p = n => (n < 10 ? '0' + n : '' + n);
  return p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
}

// Personal stats and public recent-game feeds live in js/lobby-history.js.

/** 渲染签到卡片：未签到显示可点按钮，已签到显示今日已领与连续天数 */
function renderCheckInStatus(s) {
  const card = document.getElementById('checkin-card');
  const title = document.getElementById('checkin-title');
  const sub = document.getElementById('checkin-sub');
  const btn = document.getElementById('checkin-btn');
  if (!card || !title || !sub || !btn) return;
  const signed = !!s.signedToday;
  const streak = s.streak || 0;
  card.classList.toggle('signed', signed);
  if (signed) {
    title.textContent = '今日已签到 · 连续 ' + streak + ' 天';
    const next = s.nextMilestone || 0;
    sub.textContent = next ? '再连续 ' + (next - streak) + ' 天可解锁 +' + milestoneXp(next) + ' 经验' : '已达最高连续奖励';
    btn.textContent = '已签到';
    btn.disabled = true;
  } else {
    title.textContent = '每日签到 · +15 经验';
    let extra = '';
    if (s.comebackAvailable) extra = ' · 欢迎回归，额外 +50';
    else if (s.nextMilestone) extra = ' · 连续 ' + streak + ' 天，明日里程碑 +' + milestoneXp(s.nextMilestone);
    sub.textContent = '连续签到可解锁额外奖励' + extra;
    btn.textContent = '签到';
    btn.disabled = false;
  }
}

/** 里程碑经验与后端 CheckInService.MILESTONES 保持一致 */
function milestoneXp(day) {
  return ({ 3: 30, 7: 80, 14: 150, 30: 400 })[day] || 0;
}

function loadCheckInStatus() {
  const card = document.getElementById('checkin-card');
  if (!card || !guestToken) return;
  fetch('/api/checkin/status', { headers: { Authorization: 'Bearer ' + guestToken } })
    .then(r => r.ok ? r.json() : Promise.reject(new Error('unauthorized')))
    .then(s => renderCheckInStatus(s))
    .catch(() => {});
}

function doCheckIn() {
  const btn = document.getElementById('checkin-btn');
  if (!guestToken || (btn && btn.disabled)) return;
  if (btn) { btn.disabled = true; btn.textContent = '签到中…'; }
  fetch('/api/checkin', { method: 'POST', headers: { Authorization: 'Bearer ' + guestToken } })
    .then(r => r.ok ? r.json() : Promise.reject(new Error('unauthorized')))
    .then(s => {
      renderCheckInStatus(Object.assign({}, s, { signedToday: true }));
      const reward = s.rewardXp || 0;
      if (reward > 0 && typeof setStatusMsg === 'function') {
        setStatusMsg('签到成功，+' + reward + ' 经验' + (s.comeback ? '（含回归礼包）' : ''), 'win');
      }
      // 经验已计入等级，刷新成长面板让玩家立刻看到升级进度
      loadPlayerProgress();
    })
    .catch(() => {
      if (btn) { btn.disabled = false; btn.textContent = '签到'; }
      if (typeof setStatusMsg === 'function') setStatusMsg('签到失败，请稍后重试', 'error');
    });
}

// 终局结算反馈用的快照：只记录展示所需的最小字段，避免把整份进度留在内存里
let progressSnapshot = null;
let lastQuestStatus = null;
let lastProgress = null;
let achievementFilter = 'all';
let achievementReturnFocus = null;
let playerProgressRequestId = 0;

function progressDigest(p) {
  return {
    xp: p.xp || 0,
    level: p.level || 1,
    title: p.title || '',
    unlocked: (p.achievements || []).filter(a => a.unlocked).map(a => ({ id: a.id, name: a.name }))
  };
}

function questDigest(s) {
  return { claimableXp: s.claimableXp || 0, todayGames: s.todayGames || 0 };
}

function loadDailyProgress() {
  loadCheckInStatus();
  const box = document.getElementById('daily-progress');
  if (!box || !guestToken) return Promise.resolve();
  return fetch('/api/quests', { headers: { Authorization: 'Bearer ' + guestToken } })
    .then(r => r.ok ? r.json() : Promise.reject(new Error('unauthorized')))
    .then(s => { renderDailyQuests(s); return s; })
    .catch(() => { box.textContent = '任务加载失败，稍后重试'; });
}

/** 渲染每日任务：进行中显示进度，完成后出现领取按钮，领取后变「已领取」 */
function renderDailyQuests(s) {
  lastQuestStatus = s;
  const box = document.getElementById('daily-progress');
  const streakEl = document.getElementById('daily-streak');
  if (!box) return;
  if (streakEl) streakEl.textContent = '连续 ' + (s.streakDays || 0) + ' 天';
  box.innerHTML = (s.quests || []).map(q => {
    const reward = q.rewardXp || 0;
    const desc = q.desc || '';
    let action;
    if (q.claimed) action = '<span class="quest-claimed">已领取</span>';
    else if (q.claimable) action = '<button class="quest-claim" onclick="claimQuest(\'' + escHtml(q.id) + '\')">领取</button>';
    else action = '<strong>' + Math.min(q.progress || 0, q.goal || 1) + '/' + (q.goal || 1) + '</strong>';
    return '<div class="daily-item ' + (q.claimed || q.claimable ? 'done' : '') + '" title="' + escHtml(desc) + '">'
      + '<span class="daily-icon">' + escHtml(q.icon || '🎯') + '</span>'
      + '<span class="daily-copy"><span class="daily-label">' + escHtml(q.name || '')
      + ' <em class="quest-xp">+' + reward + ' XP</em></span>'
      + '<span class="daily-description">' + escHtml(desc) + '</span></span>'
      + action + '</div>';
  }).join('');
}

function claimQuest(id) {
  if (!guestToken) return;
  document.querySelectorAll('.quest-claim').forEach(btn => { btn.disabled = true; });
  fetch('/api/quests/' + encodeURIComponent(id) + '/claim', {
    method: 'POST', headers: { Authorization: 'Bearer ' + guestToken }
  })
    .then(async r => {
      const body = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(body.message || '领取失败');
      return body;
    })
    .then(res => {
      if (res.status) renderDailyQuests(res.status);
      if (typeof setStatusMsg === 'function') setStatusMsg('任务奖励已领取，+' + (res.rewardXp || 0) + ' 经验', 'win');
      loadPlayerProgress();
    })
    .catch(e => {
      if (typeof setStatusMsg === 'function') setStatusMsg(e.message || '领取失败，请稍后重试', 'error');
      loadDailyProgress();
    });
}

// ============ 好友：好友码互加 · 在线状态 · 一键加入好友房间 ============

let friendsLoadedOnce = false;
let lastFriendsData = null;

/** 拉取好友全景（好友码/好友列表/申请）；失败静默，不打扰大厅 */
function loadFriends() {
  const listEl = document.getElementById('friends-list');
  if (!listEl || !guestToken) return;
  loadParty();
  loadDuels();
  fetch('/api/friends', { headers: { Authorization: 'Bearer ' + guestToken } })
    .then(r => r.ok ? r.json() : Promise.reject(new Error('unauthorized')))
    .then(data => renderFriends(data))
    .catch(() => { if (!friendsLoadedOnce) listEl.textContent = '好友服务暂不可用'; });
}

// ============ 最近同玩玩家：从本人对局历史派生，赛后直接查看名片 ============

let recentPlayersLoadedOnce = false;

/** 只在大厅进入/终局后刷新，避免每 15 秒好友轮询都全量扫一遍历史。 */
function loadRecentPlayers() {
  const panel = document.getElementById('recent-players-panel');
  const list = document.getElementById('recent-players-list');
  if (!panel || !list || !guestToken) return;
  fetch('/api/players/recent?limit=8', { headers: { Authorization: 'Bearer ' + guestToken }, cache: 'no-store' })
    .then(r => r.ok ? r.json() : Promise.reject(new Error('unauthorized')))
    .then(data => renderRecentPlayers(data.players || []))
    .catch(() => {
      if (!recentPlayersLoadedOnce) { panel.hidden = true; list.innerHTML = ''; }
    });
}

function renderRecentPlayers(players) {
  const panel = document.getElementById('recent-players-panel');
  const list = document.getElementById('recent-players-list');
  if (!panel || !list) return;
  recentPlayersLoadedOnce = true;
  panel.hidden = !players.length;
  if (!players.length) { list.innerHTML = ''; return; }
  list.innerHTML = players.map(p => {
    const result = p.result === 'WIN' ? '上局你胜' : p.result === 'LOSE' ? '上局你负' : '上局平局';
    const relation = p.relationship === 'friend'
      ? (p.online === true ? '<span class="recent-online">在线</span>' : '<span class="recent-offline">好友</span>')
      : p.relationship === 'incoming' ? '<span class="recent-relation">待你同意</span>'
      : p.relationship === 'outgoing' ? '<span class="recent-relation">已申请</span>' : '';
    return '<div class="recent-player-row">'
      + '<button type="button" class="recent-player-main" onclick="openPlayerProfile(\'' + escHtml(p.code) + '\')">'
      + '<b>' + escHtml(p.name || '玩家') + '</b>'
      + '<small>' + escHtml(p.gameLabel || p.gameType || '对局') + ' · 同玩 ' + (p.games || 0) + ' 局 · ' + escHtml(result) + '</small>'
      + '</button>'
      + relation
      + '<button type="button" class="btn-outline friend-mini" onclick="openPlayerProfile(\'' + escHtml(p.code) + '\')">名片</button>'
      + '</div>';
  }).join('');
}
// ============ 好友约战（邀请不占座，接受后由服务端原子安排双人私房） ============

let duelData = { incoming: [], outgoing: [] };
let duelGameType = null;
let duelClockOffset = 0;
let duelLoadVersion = 0;
let duelTimer = null;
let duelOwnerToken = null;
const duelActions = new Set();

function setDuelStatus(text, isError = false) {
  const status = document.getElementById('duel-status');
  if (!status) return;
  status.textContent = text || '';
  status.classList.toggle('error', isError);
}

function loadDuels() {
  const token = guestToken;
  if (!token) return;
  // 切换身份不能短暂展示上一个账号的邀请或接受按钮。
  if (duelOwnerToken !== token) {
    duelOwnerToken = token;
    duelData = { incoming: [], outgoing: [] };
    setDuelStatus('');
    renderDuels();
  }
  const version = ++duelLoadVersion;
  fetch('/api/duels', { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store' })
    .then(async response => {
      if (!response.ok) throw new Error('约战邀请暂时无法刷新，请稍后重试');
      return response.json();
    })
    .then(data => {
      if (token !== guestToken || version !== duelLoadVersion) return;
      duelData = { incoming: data.incoming || [], outgoing: data.outgoing || [] };
      if (Number.isFinite(data.serverTime)) duelClockOffset = data.serverTime - Date.now();
      renderDuels();
      if (lastFriendsData) renderFriends(lastFriendsData);
      if (postgameSocialOpponents.length) renderPostgameSocial();
    })
    .catch(() => {
      // 保留最后一次成功结果；到期仍由本地计时隐藏，操作时服务端再次校验。
    });
}

function duelGameChanged() {
  const picker = document.getElementById('duel-game');
  if (picker) duelGameType = picker.value;
}

function renderDuels() {
  const panel = document.getElementById('duel-panel');
  const picker = document.getElementById('duel-game');
  const container = document.getElementById('duel-invites');
  if (!panel || !picker || !container) return;
  panel.hidden = !guestToken;
  if (!picker.options.length) {
    Object.entries(GameModules).forEach(([type, game]) => {
      if ((game.minPlayers || 2) > 2 || (game.maxPlayers || 2) < 2) return;
      const option = document.createElement('option');
      option.value = type;
      option.textContent = game.name;
      picker.appendChild(option);
    });
  }
  if (!duelGameType || !GameModules[duelGameType] || !picker.querySelector('option[value="' + duelGameType + '"]')) {
    duelGameType = selectedGameType;
  }
  if (!picker.querySelector('option[value="' + duelGameType + '"]')) duelGameType = picker.options[0]?.value || 'GOMOKU';
  picker.value = duelGameType;
  container.replaceChildren();
  const now = Date.now() + duelClockOffset;
  const pending = [].concat(
    duelData.incoming.map(invite => ({ invite, incoming: true })),
    duelData.outgoing.map(invite => ({ invite, incoming: false }))
  ).filter(item => inviteIsLive(item.invite, now));
  for (const { invite, incoming } of pending) {
    const row = document.createElement('div');
    row.className = 'duel-row';
    row.dataset.inviteId = invite.id;
    const detail = document.createElement('div');
    detail.className = 'duel-detail';
    const title = document.createElement('strong');
    title.textContent = incoming ? (invite.fromName || '好友') + ' 邀你来一局' : '已邀请 ' + (invite.toName || '好友');
    const meta = document.createElement('div');
    meta.className = 'duel-meta';
    meta.appendChild(document.createTextNode((invite.gameLabel || invite.gameType) + ' · '));
    const remaining = document.createElement('span');
    remaining.dataset.duelExpiry = String(invite.expiresAt);
    meta.appendChild(remaining);
    detail.append(title, meta);
    const actions = document.createElement('div');
    actions.className = 'duel-actions';
    const busy = duelActions.size > 0;
    const button = (label, action, primary) => {
      const element = document.createElement('button');
      element.type = 'button';
      element.textContent = label;
      element.className = primary ? 'btn-outline duel-accept' : 'leave-btn';
      const canAccept = gameState === 'LOBBY' || gameState === 'OVER';
      element.disabled = busy || (action === 'accept' && !canAccept);
      element.title = action === 'accept' && !canAccept ? '请先结束当前对局' : '';
      element.addEventListener('click', () => respondDuel(invite.id, action));
      actions.appendChild(element);
    };
    if (incoming) {
      button('接受并开局', 'accept', true);
      button('拒绝', 'decline', false);
    } else {
      button('撤回', 'cancel', false);
    }
    row.append(detail, actions);
    container.appendChild(row);
  }
  if (duelTimer) { clearInterval(duelTimer); duelTimer = null; }
  updateDuelTimers();
  if (pending.length) duelTimer = setInterval(updateDuelTimers, 1000);
}

function inviteIsLive(invite, now) {
  return invite && Number(invite.expiresAt) > now;
}

function updateDuelTimers() {
  const now = Date.now() + duelClockOffset;
  const expired = [].concat(duelData.incoming || [], duelData.outgoing || [])
    .some(invite => !inviteIsLive(invite, now));
  if (expired) {
    duelData.incoming = (duelData.incoming || []).filter(invite => inviteIsLive(invite, now));
    duelData.outgoing = (duelData.outgoing || []).filter(invite => inviteIsLive(invite, now));
    renderDuels();
    if (lastFriendsData) renderFriends(lastFriendsData);
    return;
  }
  document.querySelectorAll('[data-duel-expiry]').forEach(element => {
    const seconds = Math.max(0, Math.ceil((Number(element.dataset.duelExpiry) - now) / 1000));
    element.textContent = '剩余 ' + Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  });
}

function challengeFriend(friendId) {
  if (!guestToken || duelActions.size) return;
  if (gameState !== 'LOBBY') { setDuelStatus('请先返回大厅再发起约战', true); return; }
  const picker = document.getElementById('duel-game');
  const gameType = (picker && picker.value) || selectedGameType;
  performDuelAction('invite:' + friendId, '/api/duels', 'POST', { target: friendId, gameType });
}

function respondDuel(inviteId, action) {
  if (!guestToken || duelActions.size || !['accept', 'decline', 'cancel'].includes(action)) return;
  if (action === 'accept' && gameState !== 'LOBBY' && gameState !== 'OVER') {
    setDuelStatus('请先结束当前对局，再接受约战', true);
    return;
  }
  const path = '/api/duels/' + encodeURIComponent(inviteId);
  performDuelAction(inviteId, path + (action === 'cancel' ? '' : '/' + action), action === 'cancel' ? 'DELETE' : 'POST');
}

async function performDuelAction(key, path, method, body) {
  const token = guestToken;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  duelActions.add(key);
  renderDuels();
  if (postgameSocialOpponents.length) renderPostgameSocial();
  if (lastFriendsData) renderFriends(lastFriendsData);
  const postgameAction = key.startsWith('postgame-');
  if (postgameAction) setPostgameSocialStatus(method === 'POST' && path.endsWith('/accept')
    ? '正在为双方开局…' : '正在处理约战…', false);
  setDuelStatus(method === 'POST' && path.endsWith('/accept') ? '正在为双方开局…' : '正在处理…');
  try {
    const response = await fetch(path, {
      method,
      signal: controller.signal,
      headers: Object.assign({ Authorization: 'Bearer ' + token }, body ? { 'Content-Type': 'application/json' } : {}),
      body: body ? JSON.stringify(body) : undefined
    });
    const result = await response.json().catch(() => ({}));
    if (token !== guestToken) return;
    if (!response.ok) throw new Error(result.message || '约战操作失败，请稍后重试');
    setDuelStatus(result.message || '已处理');
    if (postgameAction) setPostgameSocialStatus(result.message || '约战状态已更新', false);
  } catch (error) {
    if (token === guestToken) {
      const message = error.name === 'AbortError'
        ? '请求超时，正在刷新邀请，请确认当前状态后重试'
        : (error.message || '连接失败，请稍后重试');
      setDuelStatus(message, true);
      if (postgameAction) setPostgameSocialStatus(message, true);
    }
  } finally {
    clearTimeout(timeout);
    duelActions.delete(key);
    if (token === guestToken) {
      renderDuels();
      if (postgameSocialOpponents.length) renderPostgameSocial();
      loadDuels();
      if (lastFriendsData) renderFriends(lastFriendsData);
    }
  }
}

// ============ 队伍（在线好友组队：队长选玩法，全队由服务端一次安排进同一房间） ============

let partyData = null;

/** 拉取我的队伍与邀请（与好友列表同频刷新，面板一起更新） */
function loadParty() {
  if (!guestToken) return;
  fetch('/api/party', { headers: { Authorization: 'Bearer ' + guestToken } })
    .then(r => r.ok ? r.json() : Promise.reject(new Error('unauthorized')))
    .then(data => {
      partyData = data;
      renderParty();
      // 同队标记要出现在好友行上，队伍变化后顺手重绘一次
      if (lastFriendsData) renderFriends(lastFriendsData);
    })
    .catch(() => {});
}

/** 队伍面板：成员状态 + 队长的玩法选择与开局入口，邀请即时处理。 */
function renderParty() {
  const box = document.getElementById('party-panel');
  if (!box) return;
  const data = partyData || {};
  const party = data.party;
  const invites = data.invites || [];
  if (!party && !invites.length) { box.hidden = true; box.innerHTML = ''; return; }
  box.hidden = false;

  const parts = [];
  if (party) {
    const members = (party.members || []).map(m =>
      '<span class="party-member ' + (m.online ? 'online' : 'offline') + '">'
      + (m.leader ? '👑 ' : '') + escHtml(m.name || '玩家')
      + (m.online ? '' : '（离线）') + '</span>').join('');
    parts.push('<div class="party-head"><span class="party-code">队伍 ' + escHtml(String(party.id).replace(/^PTY-/, ''))
      + '</span><span class="party-count">' + (party.members || []).length + '/' + (data.maxMembers || 8)
      + '</span><button class="leave-btn friend-mini" onclick="leaveParty()">退出队伍</button></div>'
      + '<div class="party-members">' + members + '</div>');
    if (party.isLeader) {
      const options = Object.keys(GameModules).map(type => {
        const module = GameModules[type];
        const enough = party.members.length >= (module.minPlayers || 2)
          && party.members.length <= (module.maxPlayers || 2);
        return '<option value="' + type + '"' + (type === selectedGameType ? ' selected' : '')
          + (enough ? '' : ' disabled') + '>' + escHtml(module.name)
          + '（' + (module.minPlayers === module.maxPlayers ? module.maxPlayers
            : (module.minPlayers || 2) + '-' + (module.maxPlayers || 2)) + ' 人）</option>';
      }).join('');
      const ready = (party.members || []).every(m => m.online) && (party.members || []).length >= 2;
      parts.push('<label class="party-pick">全队玩：<select id="party-game" onchange="partyGameChanged()">' + options + '</select></label>'
        + '<button class="btn-match party-start"' + (ready ? '' : ' disabled')
        + ' onclick="startPartyGame()">▶ 带全队开局（' + party.members.length + ' 人）</button>'
        + '<div class="party-hint" id="party-hint">'
        + (ready ? '开局后全队进入同一房间；人数与玩法不符时无法开局。'
                 : '需要至少 2 名在线队员；有人离线时暂时无法开局。')
        + '</div>');
    } else {
      parts.push('<div class="party-hint">队长选择玩法并开局后，你会自动进入同一间房。</div>');
    }
  }
  if (invites.length) {
    parts.push(invites.map(i =>
      '<div class="party-invite"><span>' + escHtml(i.fromName || '好友') + ' 邀请你组队</span>'
      + '<span class="friend-request-actions">'
      + '<button class="btn-outline friend-mini" onclick="respondPartyInvite(\'' + i.id + '\',\'accept\')">加入</button>'
      + '<button class="leave-btn friend-mini" onclick="respondPartyInvite(\'' + i.id + '\',\'decline\')">拒绝</button>'
      + '</span></div>').join(''));
  }
  const picker = document.getElementById('party-game');
  if (picker) picker.value = selectedGameType;
  box.innerHTML = parts.join('');
}

/** 队长切换全队玩法：同步大厅玩法选择，人数选择器与会话目标保持一致。 */
function partyGameChanged() {
  const picker = document.getElementById('party-game');
  if (!picker || !picker.value) return;
  selectedGameType = picker.value;
  resetGameLibraryFilters();
  updatePlayerCountSelector();
  refreshRooms();
  renderParty();
}

/** 邀请好友组队（好友行 👥；仅在线好友可邀请，服务端同样校验） */
function inviteToParty(friendId) {
  if (!guestToken) return;
  fetch('/api/party/invite', {
    method: 'POST',
    headers: Object.assign({ 'Content-Type': 'application/json' }, { Authorization: 'Bearer ' + guestToken }),
    body: JSON.stringify({ target: friendId })
  }).then(async r => {
    const body = await r.json().catch(() => null);
    if (!r.ok) throw new Error((body && body.message) || '邀请失败');
    setStatusMsg('组队邀请已发送', 'waiting');
    loadParty();
  }).catch(e => setStatusMsg(e.message || '邀请失败', 'error'));
}

function respondPartyInvite(inviteId, action) {
  if (!guestToken) return;
  fetch('/api/party/invites/' + encodeURIComponent(inviteId) + '/' + action, {
    method: 'POST', headers: { Authorization: 'Bearer ' + guestToken }
  }).then(async r => {
    const body = await r.json().catch(() => null);
    if (!r.ok) throw new Error((body && body.message) || '操作失败');
    setStatusMsg(body.message || '已处理', 'win');
    loadParty();
  }).catch(e => setStatusMsg(e.message || '操作失败', 'error'));
}

function leaveParty() {
  if (!guestToken) return;
  fetch('/api/party/members', { method: 'DELETE', headers: { Authorization: 'Bearer ' + guestToken } })
    .then(async r => {
      const body = await r.json().catch(() => null);
      if (!r.ok) throw new Error((body && body.message) || '退出失败');
      setStatusMsg(body.message || '已退出队伍', 'waiting');
      loadParty();
    }).catch(e => setStatusMsg(e.message || '退出失败', 'error'));
}

/**
 * 队长带全队开局：只提交玩法，房号/座位/实际人数由服务端一次安排。
 * 任一队员离线、掉线或仍在房间中都不会占座，错误原样提示给队长。
 */
function startPartyGame() {
  const picker = document.getElementById('party-game');
  const type = (picker && picker.value) || selectedGameType;
  const button = document.querySelector('.party-start');
  if (button) { button.disabled = true; button.textContent = '正在开局…'; }
  fetch('/api/party/start', {
    method: 'POST',
    headers: Object.assign({ 'Content-Type': 'application/json' }, { Authorization: 'Bearer ' + guestToken }),
    body: JSON.stringify({ gameType: type })
  }).then(async r => {
    const body = await r.json().catch(() => null);
    if (!r.ok) throw new Error((body && body.message) || '开局失败');
    setStatusMsg('全队开局成功，正在进入房间…', 'waiting');
    // 服务端已把所有人放进同一房间并各自下发 GAME_START；队长这里只等推送。
  }).catch(e => {
    setStatusMsg(e.message || '开局失败', 'error');
    renderParty();
  });
}

function renderFriends(data) {
  friendsLoadedOnce = true;
  lastFriendsData = data;
  const listEl = document.getElementById('friends-list');
  const countEl = document.getElementById('friend-count');
  const codeEl = document.getElementById('friend-code');
  const reqEl = document.getElementById('friend-requests');
  if (!listEl || !reqEl) return;

  if (codeEl && data.me && data.me.code) codeEl.textContent = data.me.code;
  if (data.me && data.me.code) myFriendCode = data.me.code;
  if (countEl) countEl.textContent = (data.friends ? data.friends.length : 0) + '/50';

  // 待处理申请：收到的可同意/拒绝，发出的可撤回
  const incoming = data.incoming || [];
  const outgoing = data.outgoing || [];
  const rows = incoming.map(r =>
    '<div class="friend-request-row"><span class="friend-dot offline"></span><span class="friend-name">' + escHtml(r.name || '玩家') + ' 请求加你为好友</span>'
    + '<span class="friend-request-actions"><button class="btn-outline friend-mini" onclick="respondFriendRequest(\'' + r.id + '\',\'accept\')">同意</button>'
    + '<button class="leave-btn friend-mini" onclick="respondFriendRequest(\'' + r.id + '\',\'decline\')">拒绝</button></span></div>');
  for (const r of outgoing) {
    rows.push('<div class="friend-request-row"><span class="friend-dot offline"></span><span class="friend-name">已向 ' + escHtml(r.name || '玩家') + ' 发出申请</span>'
      + '<span class="friend-request-actions"><button class="leave-btn friend-mini" onclick="cancelFriendRequest(\'' + r.id + '\')">撤回</button></span></div>');
  }
  reqEl.hidden = rows.length === 0;
  reqEl.innerHTML = rows.join('');

  const friends = data.friends || [];
  if (!friends.length) {
    listEl.innerHTML = '<div class="friends-empty">还没有好友。把你的好友码发给朋友互加，或直接输入对方的好友码 / 用户名。</div>';
    return;
  }
  listEl.innerHTML = friends.map(f => {
    const roomLabel = f.roomId
      ? (f.joinable
          ? '<button class="btn-outline friend-mini" onclick="joinFriendRoom(\'' + f.roomId + '\',\'' + (f.gameType || '') + '\')">▶ 加入 TA 的房间</button>'
          : '<span class="friend-room-label">房间 ' + escHtml(String(f.roomId).replace(/^ROOM-/, '')) + '（不可加入）</span>')
      : '';
    const sameParty = partyData && partyData.party && (partyData.party.members || []).some(m => m.id === f.id);
    const partyChip = sameParty ? '<span class="friend-party">同队</span>' : '';
    const unread = dmUnread[f.id];
    const badge = unread ? '<span class="dm-badge" title="未读私聊">' + unread + '</span>' : '';
    // 邀请组队只对在线好友可用：离线时点击只会得到错误，直接把按钮收起来更清楚
    const inviteBtn = (f.online && !sameParty)
      ? '<button type="button" class="btn-outline friend-mini" title="邀请组队" aria-label="邀请组队" onclick="inviteToParty(\'' + f.id + '\')">👥</button>'
      : '';
    const pendingDuel = duelData.outgoing.some(invite => invite.toId === f.id)
      || duelData.incoming.some(invite => invite.fromId === f.id);
    const duelButton = f.online && !f.roomId
      ? '<button class="btn-outline friend-mini friend-duel" title="邀请好友进行双人对局" onclick="challengeFriend(\'' + f.id + '\')"'
        + (pendingDuel || duelActions.size ? ' disabled' : '') + '>' + (pendingDuel ? '等待回应' : '约战') + '</button>'
      : '';
    return '<div class="friend-row">'
      + '<span class="friend-dot ' + (f.online ? 'online' : 'offline') + '"></span>'
      + (f.code
        ? '<button type="button" class="friend-name friend-name-btn" title="查看名片" onclick="openPlayerProfile(\'' + escHtml(f.code) + '\')">' + escHtml(f.name || '玩家') + '</button>'
        : '<span class="friend-name">' + escHtml(f.name || '玩家') + '</span>')
      + partyChip + badge
      + '<span class="friend-room">' + roomLabel + '</span>'
      + '<button type="button" class="btn-outline friend-mini" title="私聊" aria-label="私聊" onclick="openFriendChat(\'' + f.id + '\')">💬</button>'
      + duelButton
      + inviteBtn
      + '<button type="button" class="leave-btn friend-mini" title="删除好友" aria-label="删除好友" onclick="removeFriendById(\'' + f.id + '\')">✕</button>'
      + '</div>';
  }).join('');
}

/** 好友码 / 用户名添加好友 */
function addFriend() {
  const input = document.getElementById('friend-input');
  if (!input || !guestToken) return;
  const target = (input.value || '').trim();
  if (!target) { setStatusMsg('请输入对方的好友码或用户名', 'error'); return; }
  fetch('/api/friends/requests', {
    method: 'POST',
    headers: Object.assign({ 'Content-Type': 'application/json' }, { Authorization: 'Bearer ' + guestToken }),
    body: JSON.stringify({ target })
  })
    .then(async r => {
      const body = await r.json().catch(() => null);
      if (!r.ok) throw new Error(friendErrorText(body));
      input.value = '';
      setStatusMsg(body && body.message ? body.message : '申请已发送', 'waiting');
      loadFriends();
    })
    .catch(e => setStatusMsg(e.message || '添加失败，请稍后重试', 'error'));
}

/** 同意 / 拒绝收到的申请 */
function respondFriendRequest(id, action) {
  if (!guestToken) return;
  fetch('/api/friends/requests/' + encodeURIComponent(id) + '/' + action, {
    method: 'POST', headers: { Authorization: 'Bearer ' + guestToken }
  })
    .then(async r => {
      if (!r.ok) throw new Error(friendErrorText(await r.json().catch(() => null)));
      if (action === 'accept') setStatusMsg('已添加好友', 'win');
      loadFriends();
    })
    .catch(e => setStatusMsg(e.message || '操作失败', 'error'));
}

/** 撤回我发出的申请 */
function cancelFriendRequest(id) {
  if (!guestToken) return;
  fetch('/api/friends/requests/' + encodeURIComponent(id), {
    method: 'DELETE', headers: { Authorization: 'Bearer ' + guestToken }
  })
    .then(async r => {
      if (!r.ok) throw new Error(friendErrorText(await r.json().catch(() => null)));
      loadFriends();
    })
    .catch(e => setStatusMsg(e.message || '操作失败', 'error'));
}

/** 删除好友（双向移除） */
function removeFriendById(id) {
  if (!guestToken || !confirm('确定删除该好友？双方都会移除这条关系。')) return;
  fetch('/api/friends/' + encodeURIComponent(id), {
    method: 'DELETE', headers: { Authorization: 'Bearer ' + guestToken }
  })
    .then(async r => {
      if (!r.ok) throw new Error(friendErrorText(await r.json().catch(() => null)));
      loadFriends();
    })
    .catch(e => setStatusMsg(e.message || '操作失败', 'error'));
}

/** 一键加入好友所在房间（带玩法类型，服务端校验房间与玩法匹配） */
function joinFriendRoom(roomId, gameType) {
  joinSpecificRoom(roomId, gameType || selectedGameType);
}

function copyFriendCode() {
  const codeEl = document.getElementById('friend-code');
  const code = codeEl ? codeEl.textContent.trim() : '';
  if (!code || code === '—') return;
  const done = () => setStatusMsg('好友码已复制，发给朋友即可互加', 'waiting');
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(code).then(done, () => { fallbackCopy(code); done(); });
  } else {
    fallbackCopy(code);
    done();
  }
}

/** 好友接口业务错误 → 用户可读文案 */
function friendErrorText(body) {
  if (!body) return '操作失败，请稍后重试';
  const messages = {
    NOT_FOUND: '找不到该好友码或用户名',
    CONFLICT: body.message || '请求与当前状态冲突',
    LIMIT: body.message || '操作过于频繁或已达上限',
    INVALID: body.message || '输入无效',
    UNAUTHORIZED: '身份已失效，请重新进入大厅'
  };
  return messages[body.code] || body.message || '操作失败，请稍后重试';
}

/** 大厅可见时每 15 秒刷新好友在线状态；切到后台不请求 */
function startFriendsPolling() {
  setInterval(() => {
    const lobby = document.getElementById('lobby-screen');
    if (!lobby || lobby.style.display === 'none' || document.hidden) return;
    loadFriends();
  }, 15000);
}

/** 好友事件实时提醒：收到 WS 推送立即刷新面板并弹提示（轮询只作兜底） */
function handleFriendEvent(msg) {
  let payload = null;
  try { payload = JSON.parse(msg.data); } catch (_) { return; }
  if (!payload || !payload.kind) return;
  if (payload.kind.startsWith('duel_')) {
    loadDuels();
    const who = payload.name || '好友';
    const messages = {
      duel_invite: who + ' 邀请你约战，接受后双方自动开局',
      duel_decline: who + ' 拒绝了约战邀请',
      duel_cancel: who + ' 撤回了约战邀请',
      duel_started: '约战已开始'
    };
    if (messages[payload.kind]) setDuelStatus(messages[payload.kind]);
    return;
  }
  if (payload.kind.startsWith('party_')) {
    // 队伍事件只驱动面板与提示：开局由服务端直接给全队下发 GAME_START，客户端不自行进房。
    loadParty();
    if (payload.kind === 'party_invite') {
      const inviter = payload.name || '好友';
      setStatusMsg('👥 ' + inviter + ' 邀请你组队', 'waiting');
    } else if (payload.kind === 'party_joined') {
      setStatusMsg('👥 ' + (payload.name || '好友') + ' 加入了队伍', 'waiting');
    } else if (payload.kind === 'party_left') {
      setStatusMsg('👥 ' + (payload.name || '好友') + ' 离开了队伍', 'waiting');
    } else if (payload.kind === 'party_left_self') {
      setStatusMsg('已退出队伍', 'waiting');
    } else if (payload.kind === 'party_disbanded') {
      setStatusMsg('队伍已解散', 'waiting');
    }
    return;
  }
  // 面板立即刷新；人在对局中也不打断（面板在大厅，回大厅自然看到新状态）
  loadFriends();
  // 若结算卡正开着，好友申请/通过会改变关系标签，立即重取而不等下一次进入结算。
  refreshPostgameSocialRelations();
  const who = payload.name || '好友';
  const tips = {
    online: '👥 ' + who + ' 上线了',
    offline: who + ' 离线了',
    request: '👥 ' + who + ' 请求加你为好友，去大厅好友面板处理',
    accepted: '👥 ' + who + ' 同意了你的好友申请'
  };
  const text = tips[payload.kind];
  if (text) setStatusMsg(text, 'waiting');
}

// ============ 好友私聊（DIRECT_MSG，仅好友之间；消息不落盘，刷新页面清空） ============

let dmOpenId = null;
const dmHistory = {};   // identityId -> [{me, text}]
const dmUnread = {};    // identityId -> 未读条数（弹窗没开时累计）
let dmReturnFocus = null;
let reportReturnFocus = null;
let adminReturnFocus = null;
let gameoverReturnFocus = null;
let difficultyReturnFocus = null;

/** 从最近一次好友数据里反查展示名（申请列表里的人也能聊） */
function friendNameOf(id) {
  const data = lastFriendsData;
  if (!data) return '好友';
  const all = [].concat(data.friends || [], data.incoming || [], data.outgoing || []);
  const hit = all.find(x => x.id === id);
  return (hit && hit.name) || '好友';
}

function openFriendChat(id) {
  const modal = document.getElementById('dm-modal');
  if (!modal.classList.contains('show')) dmReturnFocus = document.activeElement;
  dmOpenId = id;
  dmUnread[id] = 0;
  if (!dmHistory[id]) dmHistory[id] = [];
  setDmStatus('');
  document.getElementById('dm-title').textContent = '与 ' + escHtml(friendNameOf(id)) + ' 私聊';
  modal.classList.add('show');
  document.body.classList.add('modal-open');
  renderDm();
  setTimeout(() => { const input = document.getElementById('dm-input'); if (input) input.focus({ preventScroll: true }); }, 50);
}

function closeDm() {
  dmOpenId = null;
  const modal = document.getElementById('dm-modal');
  modal.classList.remove('show');
  document.body.classList.remove('modal-open');
  const target = dmReturnFocus;
  dmReturnFocus = null;
  if (target && document.contains(target) && target.getClientRects().length && typeof target.focus === 'function') {
    target.focus({ preventScroll: true });
  }
}

function trapDmFocus(event) {
  const modal = document.getElementById('dm-modal');
  if (!modal?.classList.contains('show')) return false;
  if (event.key === 'Escape') {
    event.preventDefault();
    closeDm();
    return true;
  }
  if (event.key !== 'Tab') return false;
  const focusable = [...modal.querySelectorAll('button, input, [tabindex]:not([tabindex="-1"])')]
    .filter(element => !element.disabled && !element.hidden && element.getClientRects().length > 0);
  if (!focusable.length) {
    event.preventDefault();
    return true;
  }
  const first = focusable[0];
  const last = focusable.at(-1);
  const active = document.activeElement;
  if (event.shiftKey && (!modal.contains(active) || active === first)) {
    event.preventDefault();
    last.focus({ preventScroll: true });
    return true;
  }
  if (!event.shiftKey && (!modal.contains(active) || active === last)) {
    event.preventDefault();
    first.focus({ preventScroll: true });
    return true;
  }
  return false;
}

function renderDm() {
  const box = document.getElementById('dm-messages');
  if (!box || !dmOpenId) return;
  const history = dmHistory[dmOpenId] || [];
  box.innerHTML = history.map(m =>
    '<div class="dm-line ' + (m.me ? 'me' : 'them') + '"><span>' + escHtml(m.text) + '</span></div>'
  ).join('') || '<div class="dm-empty">还没有消息，打个招呼吧～</div>';
  box.scrollTop = box.scrollHeight;
}

function setDmStatus(text) {
  const status = document.getElementById('dm-status');
  if (!status) return;
  status.textContent = text;
  status.hidden = !text;
}

function sendDm() {
  const input = document.getElementById('dm-input');
  if (!input || !dmOpenId) return;
  const text = (input.value || '').trim();
  if (!text) return;
  if (!ws || ws.readyState !== WebSocket.OPEN) {
    setDmStatus('连接已断开，消息暂未发送');
    return;
  }
  if (lastChatSentAt && Date.now() - lastChatSentAt < CHAT_SEND_INTERVAL_MS) {
    setDmStatus('发送间隔需 1 秒，请稍后重试');
    return;
  }
  const id = nextChatRequestId();
  const pending = { id, target: dmOpenId, text, timer: null };
  pendingDirectChats.set(id, pending);
  rememberPendingChat(pending, () => setDmStatus('私聊确认超时，内容仍保留，请重试'));
  send({ type: 'DIRECT_MSG', action: id, data: dmOpenId, message: text });
  lastChatSentAt = Date.now();
  setDmStatus('发送中…');
}/** 收到好友私聊：弹窗开着就地渲染，否则累计未读徽标 + 提示一条 */
function handleDirectMsg(msg) {
  const requestId = Number(msg.action);
  if (Number.isSafeInteger(requestId) && requestId > 0) {
    const pending = finishPendingChat(pendingDirectChats, requestId);
    if (!pending) return;
    const target = String(msg.data || pending.target);
    if (!dmHistory[target]) dmHistory[target] = [];
    dmHistory[target].push({ me: true, text: msg.message || pending.text });
    const input = document.getElementById('dm-input');
    if (dmOpenId === target) {
      renderDm();
      if (input && input.value.trim() === pending.text) input.value = '';
    }
    if (pendingDirectChats.size === 0) setDmStatus('');
    return;
  }
  const from = msg.playerId;
  const text = msg.message || '';
  if (!from || !text) return;
  if (!dmHistory[from]) dmHistory[from] = [];
  dmHistory[from].push({ me: false, text });
  if (dmOpenId === from) {
    renderDm();
  } else {
    dmUnread[from] = (dmUnread[from] || 0) + 1;
    loadFriends();
    setStatusMsg('💬 ' + (msg.playerName || '好友') + '：' + text.slice(0, 40), 'waiting');
  }
}// ============ 运营治理：举报与管理处置 ============

/** 打开举报弹窗：列出同房间的其他真人玩家 */
function openReport() {
  const targetSel = document.getElementById('report-target');
  if (!targetSel) return;
  const others = Object.values(players).filter(p => p.id !== myId && !p.ai);
  if (!others.length) {
    setStatusMsg('房间里没有可举报的其他玩家', 'waiting');
    return;
  }
  targetSel.innerHTML = others.map(p =>
    '<option value="' + escHtml(p.id) + '">' + escHtml(p.name || '玩家') + '</option>').join('');
  document.getElementById('report-detail').value = '';
  document.getElementById('report-hint').textContent = '恶意举报会被记录，请如实填写。';
  const modal = document.getElementById('report-modal');
  if (!modal.classList.contains('show')) reportReturnFocus = document.activeElement;
  modal.classList.add('show');
  document.body.classList.add('modal-open');
  targetSel.focus({ preventScroll: true });
}

function closeReport() {
  const modal = document.getElementById('report-modal');
  modal.classList.remove('show');
  document.body.classList.remove('modal-open');
  const target = reportReturnFocus;
  reportReturnFocus = null;
  if (target && document.contains(target) && target.getClientRects().length && typeof target.focus === 'function') {
    target.focus({ preventScroll: true });
  }
}

function trapReportFocus(event) {
  const modal = document.getElementById('report-modal');
  if (!modal?.classList.contains('show')) return false;
  if (event.key === 'Escape') {
    event.preventDefault();
    closeReport();
    return true;
  }
  if (event.key !== 'Tab') return false;
  const focusable = [...modal.querySelectorAll('button, select, textarea, input, [tabindex]:not([tabindex="-1"])')]
    .filter(element => !element.disabled && !element.hidden && element.getClientRects().length > 0);
  if (!focusable.length) {
    event.preventDefault();
    return true;
  }
  const first = focusable[0];
  const last = focusable.at(-1);
  const active = document.activeElement;
  if (event.shiftKey && (!modal.contains(active) || active === first)) {
    event.preventDefault();
    last.focus({ preventScroll: true });
    return true;
  }
  if (!event.shiftKey && (!modal.contains(active) || active === last)) {
    event.preventDefault();
    first.focus({ preventScroll: true });
    return true;
  }
  return false;
}

function trapAccountModalFocus(event) {
  const modal = [...document.querySelectorAll('.account-security-modal.show')].at(-1);
  if (!modal) return false;
  if (event.key === 'Escape') {
    event.preventDefault();
    if (modal.id === 'account-security-modal' && !document.getElementById('recovery-rotate-panel')?.hidden) {
      cancelRecoveryRotation();
    } else if (modal.id === 'account-security-modal') {
      closeAccountSecurity();
    } else if (modal.id === 'account-recovery-modal') {
      closePasswordRecovery();
    } else {
      closeRecoveryCode();
    }
    return true;
  }
  if (event.key !== 'Tab') return false;
  const focusable = [...modal.querySelectorAll('button, input, select, textarea, [tabindex]:not([tabindex="-1"])')]
    .filter(element => !element.disabled && !element.hidden && !element.closest('[hidden]') && element.getClientRects().length > 0);
  if (!focusable.length) {
    event.preventDefault();
    return true;
  }
  const first = focusable[0];
  const last = focusable.at(-1);
  const active = document.activeElement;
  if (event.shiftKey && (!modal.contains(active) || active === first)) {
    event.preventDefault();
    last.focus({ preventScroll: true });
    return true;
  }
  if (!event.shiftKey && (!modal.contains(active) || active === last)) {
    event.preventDefault();
    first.focus({ preventScroll: true });
    return true;
  }
  return false;
}

function submitReport() {
  const targetSel = document.getElementById('report-target');
  const reasonSel = document.getElementById('report-reason');
  const detail = document.getElementById('report-detail');
  if (!targetSel || !targetSel.value) return;
  const hint = document.getElementById('report-hint');
  send({
    type: 'REPORT',
    data: targetSel.value,
    action: Number(reasonSel ? reasonSel.value : 4),
    message: detail ? detail.value.trim().slice(0, 300) : ''
  });
  if (hint) hint.textContent = '已提交，正在等待服务端确认…';
}

/** 服务端举报结果的两种形态：房间内确认（GAME_CHAT）或错误提示 */
function handleReportFeedback(msg) {
  const hint = document.getElementById('report-hint');
  const text = msg.message || '';
  if (hint && /举报/.test(text)) hint.textContent = text;
  if (/举报已提交/.test(text)) {
    setTimeout(closeReport, 1200);
  }
}

// ============ 玩家举报进度 ============

let myReportsRequestId = 0;
let myReportsReturnFocus = null;

function openMyReports() {
  const modal = document.getElementById('my-reports-modal');
  if (!modal) return;
  if (!modal.classList.contains('show')) myReportsReturnFocus = document.activeElement;
  modal.classList.add('show');
  document.getElementById('my-reports-title')?.focus({ preventScroll: true });
  loadMyReports();
}

function closeMyReports() {
  myReportsRequestId++;
  const modal = document.getElementById('my-reports-modal');
  if (modal) modal.classList.remove('show');
  const returnFocus = myReportsReturnFocus;
  myReportsReturnFocus = null;
  if (returnFocus && document.contains(returnFocus) && !returnFocus.disabled
      && returnFocus.getClientRects().length > 0 && typeof returnFocus.focus === 'function') {
    returnFocus.focus({ preventScroll: true });
  }
}

function trapMyReportsFocus(event) {
  const modal = document.getElementById('my-reports-modal');
  if (!modal?.classList.contains('show')) return false;
  if (event.key === 'Escape') {
    event.preventDefault();
    closeMyReports();
    return true;
  }
  if (event.key !== 'Tab') return false;
  const focusable = [...modal.querySelectorAll(
    'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'
  )].filter(element => !element.closest('[hidden]') && element.getClientRects().length > 0
      && getComputedStyle(element).visibility !== 'hidden');
  if (!focusable.length) {
    event.preventDefault();
    document.getElementById('my-reports-title')?.focus({ preventScroll: true });
    return true;
  }
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  const activeIndex = focusable.indexOf(document.activeElement);
  if (activeIndex < 0) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus({ preventScroll: true });
  } else if (event.shiftKey && activeIndex === 0) {
    event.preventDefault();
    last.focus({ preventScroll: true });
  } else if (!event.shiftKey && activeIndex === focusable.length - 1) {
    event.preventDefault();
    first.focus({ preventScroll: true });
  }
  return true;
}

async function loadMyReports() {
  const status = document.getElementById('my-reports-status');
  const list = document.getElementById('my-reports-list');
  const refresh = document.getElementById('my-reports-refresh');
  if (!status || !list) return;
  const requestId = ++myReportsRequestId;
  const token = guestToken;
  list.textContent = '';
  if (!token) {
    status.textContent = '当前身份不可用，请重新进入大厅后再试。';
    if (refresh) refresh.disabled = false;
    return;
  }
  status.textContent = '正在读取举报记录…';
  if (refresh) refresh.disabled = true;
  try {
    const response = await fetch('/api/moderation/reports/mine?limit=20', {
      headers: { Authorization: 'Bearer ' + token },
      cache: 'no-store',
      signal: AbortSignal.timeout(8000)
    });
    let body = null;
    try { body = await response.json(); } catch (_) {}
    if (requestId !== myReportsRequestId || token !== guestToken) return;
    if (response.status === 401) {
      status.textContent = '身份凭证已失效，请重新进入大厅后刷新。';
      return;
    }
    if (!response.ok || !body || !Array.isArray(body.reports)) {
      status.textContent = '举报记录暂时无法读取，请稍后重试。';
      return;
    }
    renderMyReports(body);
  } catch (_) {
    if (requestId === myReportsRequestId && token === guestToken) {
      status.textContent = '连接失败或查询超时，请稍后重试。';
    }
  } finally {
    if (requestId === myReportsRequestId && refresh) refresh.disabled = false;
  }
}

function renderMyReports(body) {
  const status = document.getElementById('my-reports-status');
  const list = document.getElementById('my-reports-list');
  if (!status || !list) return;
  const reports = Array.isArray(body?.reports) ? body.reports : [];
  const pending = reports.filter(report => report && report.handled !== true).length;
  status.textContent = '最近 ' + reports.length + ' 条 · 待处理 ' + pending + ' 条';
  const reasonLabels = { abuse: '辱骂 / 人身攻击', spam: '刷屏 / 广告', cheating: '作弊 / 外挂', afk: '挂机 / 恶意拖延', other: '其他' };
  list.innerHTML = reports.map(report => {
    if (!report || typeof report !== 'object') return '';
    const reason = reasonLabels[report.reason] || '其他';
    const rawTime = report.createdAt;
    const reportDate = typeof rawTime === 'number' || typeof rawTime === 'string' ? new Date(rawTime) : null;
    const createdAt = reportDate && Number.isFinite(reportDate.getTime()) ? reportDate.toLocaleString() : '时间未知';
    const handled = report.handled === true;
    const note = String(report.handledNote || '').trim();
    const friendlyNote = note.replace(/^mute\/(\d+)h$/, '禁言 $1 小时')
      .replace(/^ban\/(\d+)d$/, '封禁 $1 天').replace(/^ban\/forever$/, '永久封禁');
    const state = handled
      ? '<span class="my-report-state handled">已处理</span>'
        + (friendlyNote ? '<div class="my-report-note">处理结果：' + escHtml(friendlyNote) + '</div>' : '')
      : '<span class="my-report-state pending">待运营核实</span>'
        + '<div class="my-report-note">运营人员尚未完成核实，之后可刷新查看。</div>';
    return '<article class="my-report-row">'
      + '<div class="my-report-head"><strong>' + escHtml(report.targetName || '玩家') + '</strong>'
      + '<span class="my-report-reason">' + escHtml(reason) + '</span>'
      + '<time>' + escHtml(createdAt) + '</time></div>'
      + (report.detail ? '<p class="my-report-detail">' + escHtml(report.detail) + '</p>' : '')
      + state + '</article>';
  }).join('') || '<div class="friends-empty my-reports-empty">还没有举报记录。需要反馈同房玩家时，可在对局信息中提交举报。</div>';
}

// ============ 管理后台（?admin=1 + X-Admin-Token） ============

let adminToken = null;

if (new URLSearchParams(location.search).get('admin') === '1') {
  // 令牌不入 URL（会被日志/分享泄露），首次进入用 prompt 输入并只放内存
  adminToken = window.prompt('请输入管理令牌（ADMIN_TOKEN）', '') || null;
  if (adminToken) {
    const entry = document.getElementById('admin-entry');
    if (entry) entry.style.display = 'inline-block';
  }
}

function openAdmin() {
  if (!adminToken) { setStatusMsg('未提供管理令牌', 'error'); return; }
  const modal = document.getElementById('admin-modal');
  if (!modal.classList.contains('show')) adminReturnFocus = document.activeElement;
  modal.classList.add('show');
  document.body.classList.add('modal-open');
  document.getElementById('admin-close')?.focus({ preventScroll: true });
  loadAdmin();
}

function closeAdmin() {
  const modal = document.getElementById('admin-modal');
  modal.classList.remove('show');
  document.body.classList.remove('modal-open');
  const target = adminReturnFocus;
  adminReturnFocus = null;
  if (target && document.contains(target) && target.getClientRects().length && typeof target.focus === 'function') {
    target.focus({ preventScroll: true });
  }
}

function trapAdminFocus(event) {
  const modal = document.getElementById('admin-modal');
  if (!modal?.classList.contains('show')) return false;
  if (event.key === 'Escape') {
    event.preventDefault();
    closeAdmin();
    return true;
  }
  if (event.key !== 'Tab') return false;
  const focusable = [...modal.querySelectorAll('button, input, select, textarea, [tabindex]:not([tabindex="-1"])')]
    .filter(element => !element.disabled && !element.hidden && !element.closest('[hidden]') && element.getClientRects().length > 0);
  if (!focusable.length) {
    event.preventDefault();
    return true;
  }
  const first = focusable[0];
  const last = focusable.at(-1);
  const active = document.activeElement;
  if (event.shiftKey && (!modal.contains(active) || active === first)) {
    event.preventDefault();
    last.focus({ preventScroll: true });
    return true;
  }
  if (!event.shiftKey && (!modal.contains(active) || active === last)) {
    event.preventDefault();
    first.focus({ preventScroll: true });
    return true;
  }
  return false;
}

function trapDifficultyFocus(event) {
  const modal = document.getElementById('difficulty-dialog');
  if (!modal?.classList.contains('show')) return false;
  if (event.key === 'Escape') {
    event.preventDefault();
    document.getElementById('difficulty-cancel')?.click();
    return true;
  }
  if (event.key !== 'Tab') return false;
  const focusable = [...modal.querySelectorAll('button, input, select, textarea, [tabindex]:not([tabindex="-1"])')]
    .filter(element => !element.disabled && !element.hidden && !element.closest('[hidden]') && element.getClientRects().length > 0);
  if (!focusable.length) {
    event.preventDefault();
    return true;
  }
  const first = focusable[0];
  const last = focusable.at(-1);
  const active = document.activeElement;
  if (event.shiftKey && (!modal.contains(active) || active === first)) {
    event.preventDefault();
    last.focus({ preventScroll: true });
    return true;
  }
  if (!event.shiftKey && (!modal.contains(active) || active === last)) {
    event.preventDefault();
    first.focus({ preventScroll: true });
    return true;
  }
  return false;
}

function adminFetch(path, options) {
  const opts = Object.assign({}, options || {});
  opts.headers = Object.assign({ 'X-Admin-Token': adminToken || '' }, opts.headers || {});
  return fetch(path, opts).then(async r => {
    let body = null;
    try { body = await r.json(); } catch (_) {}
    return { ok: r.ok, status: r.status, body };
  });
}

function loadAdmin() {
  const statusEl = document.getElementById('admin-status');
  const listEl = document.getElementById('admin-reports');
  if (!listEl) return;
  adminFetch('/api/admin/moderation?limit=100').then(({ ok, status, body }) => {
    if (!ok) {
      statusEl.textContent = (body && body.message) || ('管理接口不可用（' + status + '）');
      listEl.innerHTML = '';
      return;
    }
    const pending = (body.reports || []).filter(r => !r.handled).length;
    statusEl.textContent = '待处理举报 ' + pending + ' 条 · 共 ' + (body.reports || []).length + ' 条记录';
    listEl.innerHTML = (body.reports || []).map(r => {
      const reasonText = ({ abuse: '辱骂', spam: '刷屏', cheating: '作弊', afk: '挂机', other: '其他' })[r.reason] || r.reason;
      const when = new Date(r.createdAt).toLocaleString();
      const actions = r.handled
        ? '<span class="admin-done">已处理：' + escHtml(r.handledNote || '-') + '</span>'
        : '<div class="admin-actions">'
          + '<button class="btn-outline friend-mini" onclick="adminSanction(\'' + r.id + '\',\'mute\')">禁言 24h</button>'
          + '<button class="btn-outline friend-mini" onclick="adminSanction(\'' + r.id + '\',\'ban\')">封禁 7d</button>'
          + '<button class="leave-btn friend-mini" onclick="adminDismiss(\'' + r.id + '\')">忽略</button>'
          + '</div>';
      return '<div class="admin-row ' + (r.handled ? 'handled' : '') + '">'
        + '<div class="admin-row-head"><b>' + escHtml(r.reporterName || '举报人') + '</b> 举报 <b>' + escHtml(r.targetName || '被举报人') + '</b>'
        + '<span class="admin-tag">' + escHtml(reasonText) + '</span><span class="admin-time">' + escHtml(when) + '</span></div>'
        + (r.detail ? '<div class="admin-detail">' + escHtml(r.detail) + '</div>' : '')
        + '<div class="admin-meta">' + escHtml(r.gameType || '') + ' · ' + escHtml(r.roomId || '') + ' · ' + escHtml(r.id) + '</div>'
        + actions + '</div>';
    }).join('') || '<div class="friends-empty">暂无举报记录。</div>';

    const sanctionEl = document.getElementById('admin-sanctions');
    sanctionEl.innerHTML = (body.sanctions || []).map(s => {
      const active = s.active ? '<span class="admin-tag active">生效中</span>' : '<span class="admin-tag">已过期</span>';
      const action = s.action === 'ban' ? '封禁' : '禁言';
      return '<div class="admin-row compact"><div class="admin-row-head"><b>' + escHtml(s.id) + '</b> ' + action + active
        + '<button class="leave-btn friend-mini" onclick="adminLift(\'' + escHtml(s.id) + '\')">撤销</button></div>'
        + (s.reason ? '<div class="admin-detail">' + escHtml(s.reason) + '</div>' : '') + '</div>';
    }).join('') || '<div class="friends-empty">暂无处置记录。</div>';
  });
}

function adminSanction(reportId, action) {
  adminFetch('/api/admin/moderation/reports/' + encodeURIComponent(reportId) + '/sanction', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, duration: action === 'ban' ? '7d' : '24h', reason: '举报核实' })
  }).then(({ ok, body }) => {
    if (!ok) { setStatusMsg((body && body.message) || '处置失败', 'error'); return; }
    loadAdmin();
  });
}

function adminDismiss(reportId) {
  adminFetch('/api/admin/moderation/reports/' + encodeURIComponent(reportId) + '/dismiss', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ note: '证据不足' })
  }).then(({ ok, body }) => {
    if (!ok) { setStatusMsg((body && body.message) || '操作失败', 'error'); return; }
    loadAdmin();
  });
}

function adminLift(identityId) {
  adminFetch('/api/admin/moderation/sanctions/' + encodeURIComponent(identityId), { method: 'DELETE' })
    .then(({ ok, body }) => {
      if (!ok) { setStatusMsg((body && body.message) || '撤销失败', 'error'); return; }
      loadAdmin();
    });
}

// ============ 运营数据看板（管理员） ============

let opsLoaded = false;
let announceAdminLoaded = false;
let eventsAdminLoaded = false;

function handleAdminTabKey(event) {
  const ids = ['reports', 'ops', 'announce', 'events'];
  const current = ids.findIndex(key => document.getElementById('admin-tab-' + key) === event.currentTarget);
  if (current < 0) return;
  let next = current;
  if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (current + 1) % ids.length;
  else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (current + ids.length - 1) % ids.length;
  else if (event.key === 'Home') next = 0;
  else if (event.key === 'End') next = ids.length - 1;
  else return;
  event.preventDefault();
  const tab = document.getElementById('admin-tab-' + ids[next]);
  switchAdminTab(ids[next]);
  tab?.focus();
}

function switchAdminTab(tab) {
  const tabs = { reports: 'admin-tab-reports', ops: 'admin-tab-ops', announce: 'admin-tab-announce', events: 'admin-tab-events' };
  const panes = { reports: 'admin-pane-reports', ops: 'admin-pane-ops', announce: 'admin-pane-announce', events: 'admin-pane-events' };
  Object.keys(tabs).forEach(key => {
    const tabEl = document.getElementById(tabs[key]);
    tabEl.classList.toggle('active', key === tab);
    tabEl.setAttribute('aria-selected', String(key === tab));
    tabEl.tabIndex = key === tab ? 0 : -1;
    document.getElementById(panes[key]).style.display = key === tab ? 'flex' : 'none';
  });
  if (tab === 'ops' && !opsLoaded) loadOps();
  if (tab === 'announce' && !announceAdminLoaded) loadAdminAnnouncements();
  if (tab === 'events' && !eventsAdminLoaded) loadAdminEvents();
}

function loadOps() {
  const statusEl = document.getElementById('ops-status');
  adminFetch('/api/admin/ops?days=14').then(({ ok, status, body }) => {
    if (!ok) {
      statusEl.textContent = (body && body.message) || ('运营数据不可用（' + status + '）');
      return;
    }
    opsLoaded = true;
    const metrics = body.metrics || {};
    const realtime = body.realtime || {};
    const expiry = metrics.retention || {};
    const realtimeText = '此刻在线 ' + (realtime.totalPlayers || 0) + ' 人 · 房间 ' + (realtime.totalRooms || 0)
      + '（对局中 ' + (realtime.playingRooms || 0) + '）';
    const d1 = expiry.d1 == null ? '—' : expiry.d1 + '%';
    const d7 = expiry.d7 == null ? '—' : expiry.d7 + '%';
    statusEl.textContent = realtimeText + ' · 统计窗口 ' + (metrics.from || '') + ' ~ ' + (metrics.to || '');

    document.getElementById('ops-cards').innerHTML = [
      ['今日活跃', metrics.todayActive || 0, '人'],
      ['窗口活跃', metrics.activeUsers || 0, '人'],
      ['真人对局', metrics.totalGames || 0, '局'],
      ['计分局', metrics.rankedGames || 0, '局'],
      ['完局后次日回访', d1, ''],
      ['完局后 7 日回访', d7, '']
    ].map(([label, value, unit]) =>
      '<div class="ops-card"><div class="ops-card-value">' + escHtml(String(value)) + '<small>' + unit + '</small></div>'
      + '<div class="ops-card-label">' + escHtml(label) + '</div></div>').join('');

    renderOpsBars('ops-trend', (metrics.trend || []).map(r => ({
      label: String(r.date || '').slice(5), value: r.users || 0, note: (r.games || 0) + ' 局'
    })));
    renderOpsVisitRetention(body.funnel || {});
    renderOpsBars('ops-games', (metrics.gameTypes || []).map(r => ({
      label: r.gameType, value: r.games, note: (r.share || 0) + '%'
    })));
    renderOpsBars('ops-hours', (metrics.hourly || []).map(r => ({
      label: r.slot, value: r.games
    })));
    renderOpsFunnel(body.funnel || {});
    renderOpsSocial(body.funnel && body.funnel.social);
    const funnelDefinitions = (body.funnel && body.funnel.definitions) || [];
    document.getElementById('ops-definitions').innerHTML = (metrics.definitions || []).concat(funnelDefinitions)
      .map(d => '<div class="ops-definition">· ' + escHtml(d) + '</div>').join('');
  });
}

/** 社交统计只展示窗口内独立事件数，缺失字段与真实零值分开呈现。 */
function renderOpsSocial(social) {
  const el = document.getElementById('ops-social');
  const note = document.getElementById('ops-social-note');
  if (!el || !note) return;
  const available = social != null && typeof social === 'object' && !Array.isArray(social);
  let missing = false;
  const cards = [
    ['roomChatMessages', '房间聊天', '条'],
    ['duelInvites', '约战邀请', '次'],
    ['duelStarts', '约战开局', '局']
  ].map(([key, label, unit]) => {
    const count = available ? social[key] : undefined;
    const valid = Number.isSafeInteger(count) && count >= 0;
    if (!valid) missing = true;
    const card = document.createElement('div');
    card.className = 'ops-card';
    card.dataset.metric = key;
    const value = document.createElement('div');
    value.className = 'ops-card-value';
    value.textContent = valid ? String(count) : '—';
    const suffix = document.createElement('small');
    suffix.textContent = unit;
    value.appendChild(suffix);
    const title = document.createElement('div');
    title.className = 'ops-card-label';
    title.textContent = label;
    card.append(value, title);
    return card;
  });
  el.replaceChildren(...cards);
  const definition = '按所选窗口汇总事件次数，非去重人数。约战邀请仅统计服务端成功创建，约战开局仅统计成功开局；邀请与开局可能跨窗口，不能据此计算转化率。仅从本版本上线后采集，旧历史不回填；不保存聊天内容。';
  note.textContent = !available
    ? '当前服务未提供社交统计，请更新服务后重试。'
    : (missing ? '缺少或无效的指标显示 —。' : '') + definition;
}

/** 大厅回访按每日访客 cohort 展示；未成熟/缺少目标日数据的单元格保留为 —。 */
function renderOpsVisitRetention(funnel) {
  const el = document.getElementById('ops-visit-retention');
  if (!el) return;
  const rows = funnel.visitRetention || [];
  if (!rows.length) {
    el.innerHTML = '<div class="friends-empty">暂无大厅访问数据</div>';
    return;
  }
  const cell = (row, key) => row[key] == null || row[key + 'Returned'] == null
    ? '—'
    : escHtml(String(row[key])) + '% <small>' + escHtml(String(row[key + 'Returned']))
      + '/' + escHtml(String(row.cohortUsers || 0)) + '</small>';
  el.innerHTML = '<table class="ops-table"><thead><tr><th>访客日期</th><th>大厅访客</th>'
    + '<th>D1 再次进厅</th><th>D7 再次进厅</th></tr></thead><tbody>'
    + rows.map(row => '<tr><td>' + escHtml(String(row.cohortDate || '').slice(5)) + '</td>'
      + '<td>' + (row.cohortUsers == null ? '—' : (row.cohortCapped ? '≥' : '')
        + escHtml(String(row.cohortUsers))) + '</td>'
      + '<td>' + cell(row, 'd1') + '</td><td>' + cell(row, 'd7') + '</td></tr>').join('')
    + '</tbody></table>';
}

/** 产品漏斗：阶段条 + 入口模式表 + 匹配质量。所有数值来自服务端真实边界事件。 */
function renderOpsFunnel(funnel) {
  const stagesEl = document.getElementById('ops-funnel');
  if (stagesEl) {
    const stages = funnel.stages || [];
    if (!stages.length) {
      stagesEl.innerHTML = '<div class="friends-empty">暂无漏斗数据</div>';
    } else {
      stagesEl.innerHTML = stages.map(s => {
        const width = Math.max(0, Math.min(100, Number(s.conversion) || 0));
        return '<div class="ops-funnel-row" title="' + escHtml(s.label + '：' + s.users + ' 人 / ' + s.events + ' 次') + '">'
          + '<span class="ops-funnel-label">' + escHtml(s.label) + '</span>'
          + '<span class="ops-funnel-track"><span class="ops-funnel-fill" style="width:' + width + '%"></span></span>'
          + '<span class="ops-funnel-value">' + (s.users || 0) + '<small>人 · ' + (s.conversion || 0) + '%</small></span>'
          + '</div>';
      }).join('');
    }
  }

  const modesEl = document.getElementById('ops-modes');
  if (modesEl) {
    const modes = funnel.gameModes || [];
    if (!modes.length) {
      modesEl.innerHTML = '<div class="friends-empty">暂无开局数据</div>';
    } else {
      modesEl.innerHTML = '<table class="ops-table"><thead><tr>'
        + '<th>入口</th><th>开局</th><th>完局</th><th>完局率</th><th>再来一局</th></tr></thead><tbody>'
        + modes.map(m => '<tr><td>' + escHtml(m.label || m.mode) + '</td>'
          + '<td>' + (m.starts || 0) + '</td><td>' + (m.finishes || 0) + '</td>'
          + '<td>' + (m.finishRate || 0) + '%</td><td>' + (m.rematchRate || 0) + '%</td></tr>').join('')
        + '</tbody></table>';
    }
  }

  const recommendationEl = document.getElementById('ops-recommendation');
  if (recommendationEl) {
    const recommendation = funnel.recommendation || {};
    recommendationEl.innerHTML = [
      ['推荐曝光', recommendation.shownUsers || 0, recommendation.shownEvents || 0],
      ['推荐入座', recommendation.matchUsers || 0, (recommendation.matchRate || 0) + '%'],
      ['推荐开局', recommendation.startEvents || 0, ''],
      ['推荐完局', recommendation.finishEvents || 0, (recommendation.finishRate || 0) + '%']
    ].map(([label, value, unit]) =>
      '<div class="ops-card"><div class="ops-card-value">' + escHtml(String(value))
      + '<small>' + escHtml(String(unit)) + '</small></div>'
      + '<div class="ops-card-label">' + escHtml(label) + '</div></div>').join('');
  }

  const qualityEl = document.getElementById('ops-quality');
  if (qualityEl) {
    const fail = funnel.matchFail || {};
    const reconnect = funnel.reconnect || {};
    qualityEl.innerHTML = [
      ['匹配失败', fail.count == null ? '—' : fail.count, fail.rate == null ? '' : fail.rate + '%'],
      ['匹配尝试', fail.attempts || 0, ''],
      ['重连成功', reconnect.success || 0, reconnect.rate == null ? '' : reconnect.rate + '%'],
      ['重连失败', reconnect.failure || 0, '']
    ].map(([label, value, unit]) =>
      '<div class="ops-card"><div class="ops-card-value">' + escHtml(String(value))
      + '<small>' + escHtml(String(unit)) + '</small></div>'
      + '<div class="ops-card-label">' + escHtml(label) + '</div></div>').join('');
  }

  const waitEl = document.getElementById('ops-wait');
  if (waitEl) {
    const wait = funnel.wait || {};
    const summaryEl = document.getElementById('ops-wait-summary');
    if (summaryEl) {
      summaryEl.textContent = '平均等待 ' + Math.round((wait.avgMs || 0) / 100) / 10 + ' 秒 · '
        + (wait.samples || 0) + ' 个开局样本';
    }
    renderOpsBars('ops-wait', (wait.buckets || []).map(b => ({
      label: b.label, value: b.count || 0
    })));
  }
}

/** 横向条形图：纯 DOM，不引图表库（看板只给管理员看，够用即可） */
function renderOpsBars(containerId, rows) {
  const el = document.getElementById(containerId);
  if (!el) return;
  if (!rows.length) { el.innerHTML = '<div class="friends-empty">暂无数据</div>'; return; }
  const max = Math.max.apply(null, rows.map(r => r.value).concat([1]));
  el.innerHTML = rows.map(r => {
    const pct = Math.round((r.value / max) * 100);
    return '<div class="ops-bar-row"><span class="ops-bar-label">' + escHtml(String(r.label)) + '</span>'
      + '<span class="ops-bar-track"><span class="ops-bar-fill" style="width:' + pct + '%"></span></span>'
      + '<span class="ops-bar-value">' + r.value + (r.note ? ' <small>' + escHtml(r.note) + '</small>' : '') + '</span></div>';
  }).join('');
}

// ============ 运营公告管理（管理员） ============

function announceExpiryText(item) {
  return item.expiresAt > 0 ? '至 ' + new Date(item.expiresAt).toLocaleString() : '永久';
}

function loadAdminAnnouncements() {
  const statusEl = document.getElementById('announce-status');
  adminFetch('/api/admin/announcements').then(({ ok, status, body }) => {
    if (!ok) {
      statusEl.textContent = (body && body.message) || ('公告接口不可用（' + status + '）');
      return;
    }
    announceAdminLoaded = true;
    const list = body.announcements || [];
    const live = list.filter(a => a.active && !a.expired).length;
    statusEl.textContent = '生效中 ' + live + ' 条 · 共 ' + list.length + ' 条记录';
    document.getElementById('admin-announcements').innerHTML = list.map(a => {
      const level = announceLevelMeta(a.level);
      const state = a.expired ? '<span class="admin-tag">已过期</span>'
        : (a.active ? '<span class="admin-tag active">生效中</span>' : '<span class="admin-tag">已下线</span>');
      const toggle = a.active
        ? '<button class="leave-btn friend-mini" onclick="adminToggleAnnouncement(\'' + escHtml(a.id) + '\',false)">下线</button>'
        : '<button class="btn-outline friend-mini" onclick="adminToggleAnnouncement(\'' + escHtml(a.id) + '\',true)">上线</button>';
      return '<div class="admin-row ' + (a.active && !a.expired ? '' : 'handled') + '"'
        + ' data-announce-admin-id="' + escHtml(a.id) + '">'
        + '<div class="admin-row-head"><span class="announce-level">' + level.label + '</span>'
        + '<b>' + escHtml(a.title) + '</b>' + state
        + '<span class="admin-time">' + new Date(a.createdAt).toLocaleString() + '</span></div>'
        + '<div class="admin-detail">' + escHtml(a.body) + '</div>'
        + '<div class="admin-meta">有效期 ' + escHtml(announceExpiryText(a)) + ' · ' + escHtml(a.id) + '</div>'
        + '<div class="admin-actions">' + toggle
        + '<button class="leave-btn friend-mini" onclick="adminDeleteAnnouncement(\'' + escHtml(a.id) + '\')">删除</button>'
        + '</div></div>';
    }).join('') || '<div class="friends-empty">还没有发布过公告。</div>';
  });
}

function publishAnnouncement() {
  const title = document.getElementById('announce-title').value.trim();
  const content = document.getElementById('announce-body').value.trim();
  if (!title || !content) { setStatusMsg('公告标题和内容都不能为空', 'error'); return; }
  adminFetch('/api/admin/announcements', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: title,
      body: content,
      level: document.getElementById('announce-level').value,
      ttl: document.getElementById('announce-ttl').value
    })
  }).then(({ ok, body }) => {
    if (!ok) { setStatusMsg((body && body.message) || '发布失败', 'error'); return; }
    document.getElementById('announce-title').value = '';
    document.getElementById('announce-body').value = '';
    loadAdminAnnouncements();
    loadAnnouncements();
    setStatusMsg('公告已发布', 'waiting');
  });
}

function adminToggleAnnouncement(id, active) {
  adminFetch('/api/admin/announcements/' + encodeURIComponent(id), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ active: active })
  }).then(({ ok, body }) => {
    if (!ok) { setStatusMsg((body && body.message) || '操作失败', 'error'); return; }
    loadAdminAnnouncements();
    loadAnnouncements();
  });
}

function adminDeleteAnnouncement(id) {
  if (!window.confirm('删除后不可恢复，确认删除这条公告？')) return;
  adminFetch('/api/admin/announcements/' + encodeURIComponent(id), { method: 'DELETE' })
    .then(({ ok, body }) => {
      if (!ok) { setStatusMsg((body && body.message) || '删除失败', 'error'); return; }
      loadAdminAnnouncements();
      loadAnnouncements();
    });
}

// ============ 限时活动管理（管理员） ============

function loadAdminEvents() {
  const statusEl = document.getElementById('event-admin-status');
  adminFetch('/api/admin/events').then(({ ok, status, body }) => {
    if (!ok) {
      statusEl.textContent = (body && body.message) || ('活动接口不可用（' + status + '）');
      return;
    }
    eventsAdminLoaded = true;
    const list = body.events || [];
    const live = list.filter(e => e.live).length;
    statusEl.textContent = '生效中 ' + live + ' 个 · 共 ' + list.length + ' 个活动';

    const select = document.getElementById('event-game');
    if (select && body.gameTypes && !select.dataset.loaded) {
      const current = select.value || 'ALL';
      select.innerHTML = body.gameTypes.map(t =>
        '<option value="' + escHtml(t.value) + '">' + escHtml(t.label) + '</option>').join('');
      select.value = current;
      select.dataset.loaded = '1';
    }

    document.getElementById('admin-events').innerHTML = list.map(e => {
      const state = e.live ? '<span class="admin-tag active">生效中</span>'
        : (e.ended ? '<span class="admin-tag">已结束</span>' : '<span class="admin-tag">已暂停</span>');
      const toggle = e.ended ? ''
        : (e.active
          ? '<button class="leave-btn friend-mini" onclick="adminToggleEvent(\'' + escHtml(e.id) + '\',false)">暂停</button>'
          : '<button class="btn-outline friend-mini" onclick="adminToggleEvent(\'' + escHtml(e.id) + '\',true)">恢复</button>');
      return '<div class="admin-row ' + (e.live ? '' : 'handled') + '" data-event-admin-id="' + escHtml(e.id) + '">'
        + '<div class="admin-row-head"><b>' + escHtml(e.title) + '</b>' + state
        + '<span class="admin-time">至 ' + escHtml(new Date(e.endsAt).toLocaleString()) + '</span></div>'
        + '<div class="admin-meta">' + escHtml(e.gameLabel || e.gameType)
        + ' · 经验 +' + (e.xpPercent || 0) + '% · ' + escHtml(e.id) + '</div>'
        + '<div class="admin-actions">' + toggle
        + '<button class="leave-btn friend-mini" onclick="adminDeleteEvent(\'' + escHtml(e.id) + '\')">删除</button>'
        + '</div></div>';
    }).join('') || '<div class="friends-empty">还没有创建过活动。</div>';
  });
}

function publishEvent() {
  const title = document.getElementById('event-title').value.trim();
  if (!title) { setStatusMsg('活动标题不能为空', 'error'); return; }
  adminFetch('/api/admin/events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: title,
      gameType: document.getElementById('event-game').value,
      xpPercent: Number(document.getElementById('event-percent').value),
      duration: document.getElementById('event-duration').value
    })
  }).then(({ ok, body }) => {
    if (!ok) { setStatusMsg((body && body.message) || '创建失败', 'error'); return; }
    document.getElementById('event-title').value = '';
    loadAdminEvents();
    loadEvents();
    setStatusMsg('活动已创建', 'waiting');
  });
}

function adminToggleEvent(id, active) {
  adminFetch('/api/admin/events/' + encodeURIComponent(id), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ active: active })
  }).then(({ ok, body }) => {
    if (!ok) { setStatusMsg((body && body.message) || '操作失败', 'error'); return; }
    loadAdminEvents();
    loadEvents();
  });
}

function adminDeleteEvent(id) {
  if (!window.confirm('删除后不可恢复，确认删除这个活动？')) return;
  adminFetch('/api/admin/events/' + encodeURIComponent(id), { method: 'DELETE' })
    .then(({ ok, body }) => {
      if (!ok) { setStatusMsg((body && body.message) || '删除失败', 'error'); return; }
      loadAdminEvents();
      loadEvents();
    });
}

function loadPlayerProgress() {
  const grid = document.getElementById('achievement-grid');
  const tokenAtRequest = guestToken;
  if (!grid || !tokenAtRequest) return Promise.resolve(null);
  const requestId = ++playerProgressRequestId;
  return fetch('/api/me/progress', { headers: { Authorization: 'Bearer ' + tokenAtRequest } })
    .then(r => r.ok ? r.json() : Promise.reject(new Error('unauthorized')))
    .then(p => {
      if (requestId !== playerProgressRequestId || tokenAtRequest !== guestToken) return null;
      progressSnapshot = progressDigest(p);
      lastProgress = p;
      const set = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };
      set('level-badge', 'Lv.' + p.level);
      set('level-title', p.title || '新手');
      set('level-xp', (p.levelXp || 0) + ' / ' + (p.levelXpGoal || 100) + ' XP');
      set('level-meta', '成就 ' + (p.achievementsUnlocked || 0) + ' / ' + (p.achievementsTotal || 0)
        + ' · 对局 ' + (p.totalGames || 0) + ' · 玩法 ' + (p.gameTypes || 0));
      const fill = document.getElementById('level-bar-fill');
      if (fill) fill.style.width = Math.max(0, Math.min(100, p.levelProgress || 0)) + '%';
      grid.innerHTML = (p.achievements || []).slice(0, 6).map(a =>
        '<div class="achievement ' + (a.unlocked ? 'unlocked' : '') + '" title="' + escHtml(a.desc || '') + '">'
        + '<span class="achievement-icon">' + (a.unlocked ? '★' : '☆') + '</span>'
        + '<span class="achievement-name">' + escHtml(a.name || '') + '</span>'
        + '<span class="achievement-progress">' + (a.progress || 0) + '/' + (a.goal || 1) + '</span></div>'
      ).join('');
      const wall = document.getElementById('achv-modal');
      if (wall && wall.classList.contains('show')) renderAchievementWall();
      return p;
    })
    .catch(() => null);
}

function openAchievementWall() {
  const modal = document.getElementById('achv-modal');
  if (!modal) return;
  if (!modal.classList.contains('show')) achievementReturnFocus = document.activeElement;
  modal.classList.add('show');
  document.body.classList.add('modal-open');
  renderAchievementWall();
  if (guestToken) loadPlayerProgress();
  document.getElementById('achv-close')?.focus({ preventScroll: true });
}

function closeAchievementWall() {
  const modal = document.getElementById('achv-modal');
  if (!modal || !modal.classList.contains('show')) return;
  modal.classList.remove('show');
  document.body.classList.remove('modal-open');
  const target = achievementReturnFocus;
  achievementReturnFocus = null;
  if (target && document.contains(target) && target.getClientRects().length
      && typeof target.focus === 'function') target.focus({ preventScroll: true });
}

function trapAchievementFocus(event) {
  const modal = document.getElementById('achv-modal');
  if (!modal?.classList.contains('show')) return false;
  if (event.key === 'Escape') {
    event.preventDefault();
    closeAchievementWall();
    return true;
  }
  if (event.key !== 'Tab') return false;
  const focusable = Array.from(modal.querySelectorAll(
    'a[href], button, input:not([type="hidden"]), select, textarea, [tabindex]'))
    .filter(element => element.tabIndex >= 0 && !element.disabled && !element.hidden && !element.closest('[hidden]'))
    .filter(element => {
      const style = window.getComputedStyle(element);
      return style.display !== 'none' && style.visibility !== 'hidden';
    });
  if (!focusable.length) {
    event.preventDefault();
    return true;
  }
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  const active = document.activeElement;
  if (event.shiftKey && (!modal.contains(active) || active === first)) {
    event.preventDefault();
    last.focus({ preventScroll: true });
    return true;
  }
  if (!event.shiftKey && (!modal.contains(active) || active === last)) {
    event.preventDefault();
    first.focus({ preventScroll: true });
    return true;
  }
  return false;
}

function handleAchievementTabKey(event) {
  const filters = ['all', 'unlocked', 'locked'];
  const current = filters.findIndex(filter => document.getElementById('achv-tab-' + filter) === event.currentTarget);
  if (current < 0) return;
  let next = current;
  if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (current + 1) % filters.length;
  else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (current + filters.length - 1) % filters.length;
  else if (event.key === 'Home') next = 0;
  else if (event.key === 'End') next = filters.length - 1;
  else return;
  event.preventDefault();
  const tab = document.getElementById('achv-tab-' + filters[next]);
  setAchievementFilter(filters[next]);
  tab?.focus({ preventScroll: true });
}

function setAchievementFilter(filter) {
  achievementFilter = filter;
  document.querySelectorAll('.achv-tab').forEach(btn => {
    const active = btn.getAttribute('data-filter') === filter;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
    btn.tabIndex = active ? 0 : -1;
  });
  const panel = document.getElementById('achv-wall');
  const activeTab = document.getElementById('achv-tab-' + filter);
  if (panel && activeTab) panel.setAttribute('aria-labelledby', activeTab.id);
  renderAchievementWall();
}

function renderAchievementWall() {
  const wall = document.getElementById('achv-wall');
  if (!wall) return;
  const p = lastProgress;
  if (!p) {
    wall.innerHTML = '<div class="achv-empty">正在加载成就…</div>';
    return;
  }
  const all = p.achievements || [];
  const unlockedCount = all.filter(a => a.unlocked).length;
  const sub = document.getElementById('achv-sub');
  if (sub) {
    sub.textContent = '已解锁 ' + unlockedCount + ' / ' + all.length
      + ' · ' + (all.length ? Math.round(unlockedCount * 100 / all.length) : 0) + '%'
      + ' · 每种玩法首胜都是一个收集目标';
  }
  const list = all.filter(a => achievementFilter === 'all'
    || (achievementFilter === 'unlocked' ? !!a.unlocked : !a.unlocked));
  if (!list.length) {
    wall.innerHTML = '<div class="achv-empty">'
      + (achievementFilter === 'unlocked' ? '还没有已解锁成就，先打一局吧' : '没有符合条件的成就')
      + '</div>';
    return;
  }
  wall.innerHTML = list.map(a => {
    const goal = a.goal || 1;
    const progress = a.progress || 0;
    const pct = Math.max(0, Math.min(100, Math.round(progress * 100 / goal)));
    return '<div class="achv-card ' + (a.unlocked ? 'unlocked' : '') + '">'
      + '<div class="achv-card-head"><span class="achv-star">' + (a.unlocked ? '★' : '☆') + '</span>'
      + '<span class="achv-card-name">' + escHtml(a.name || '') + '</span>'
      + '<span class="achv-card-progress">' + progress + '/' + goal + '</span></div>'
      + '<div class="achv-card-desc">' + escHtml(a.desc || '') + '</div>'
      + '<div class="achv-bar"><div class="achv-bar-fill" style="width:' + pct + '%"></div></div></div>';
  }).join('');
}

/** 打开某局的独立复盘（拉详情棋谱，不影响当前对局棋盘） */
function openRecordReplay(id, gameType, frame = null, opener = document.activeElement) {
  const modal = document.getElementById('replay-modal');
  const title = document.getElementById('rm-title');
  const sub = document.getElementById('rm-sub');
  const content = document.getElementById('rm-content');
  const share = document.getElementById('rm-share');
  if (!modal.open) rmReturnFocus = opener;
  rmLoad?.controller.abort();
  const request = { id, gameType, frame, controller: new AbortController() };
  rmLoad = request;
  stopRecordReplayPlayback();
  resetRecordReplayShare();
  rmShareId = null;
  if (share) share.style.display = 'none';
  if (title) title.textContent = '对局复盘';
  if (sub) sub.textContent = '';
  if (content) content.hidden = true;
  setRecordReplayFeedback('正在加载对局记录…');
  modal.classList.add('show');
  if (!modal.open) modal.showModal();
  document.getElementById('rm-close')?.focus({ preventScroll: true });
  const signal = AbortSignal.any([request.controller.signal, AbortSignal.timeout(12000)]);
  return fetch('/api/games/' + encodeURIComponent(id), { signal })
    .then(r => {
      if (r.status === 404 || r.status === 410) {
        if (rmLoad === request) setRecordReplayFeedback('找不到该对局记录，可能已过期。请核对分享链接。');
        return undefined;
      }
      if (!r.ok) throw new Error('archive request failed');
      return r.json();
    })
    .then(rec => {
      if (rmLoad !== request || !modal.open || rec === undefined) return;
      const storedHistory = rec.moveHistory;
      const completeEmpty = Array.isArray(storedHistory)
        && storedHistory.length === 0 && Number.isSafeInteger(rec.moveCount) && rec.moveCount === 0;
      // An explicitly stored [] is a valid zero-action game (forfeit/leave before
      // the first move). Missing, null, malformed, or truncated histories remain
      // unavailable so the UI does not pretend that a partial archive is complete.
      if (!Array.isArray(storedHistory) || (storedHistory.length === 0 && !completeEmpty)) {
        setRecordReplayFeedback('该局棋谱未存档，无法回放。');
        return;
      }
      rmMoves = storedHistory;
      rmEffects = rec.moveEffects || [];
      rmInitialBoard = Array.isArray(rec.initialBoard) ? rec.initialBoard : null;
      rmBlackjackReplay = rec.blackjackReplay || null;
      rmUnoReplay = rec.unoReplay || null;
      rmHighCardReplay = rec.highCardReplay || null;
      rmDiceRaceReplay = Array.isArray(rec.diceRaceReplay?.rounds) ? rec.diceRaceReplay : null;
      rmGameType = rec.gameType || gameType || 'GOMOKU';
      rmReplayRounds = recordReplayRounds();
      rmPlayerCount = rec.participants?.length || 2;
      const seats = Array.from({ length: rmPlayerCount }, (_, index) => {
        const side = index + 1;
        const participants = rec.participants || [];
        return participants.find(item => Number(item?.stone) === side) || participants[side - 1];
      });
      rmPlayerResults = seats.map(player => player?.result || '');
      rmPlayerNames = seats.map(player => String(player?.name || ''));
      rmTerminalInactiveSides = Array.isArray(rec.terminalInactiveSides)
        ? [...new Set(rec.terminalInactiveSides.filter(side => Number.isInteger(side) && side > 0 && side <= rmPlayerCount))]
        : null;
      rmShareId = /^[A-Za-z0-9-]+$/.test(String(id)) ? id : null;
      const shareBtn = document.getElementById('rm-share');
      if (shareBtn) shareBtn.style.display = rmShareId ? '' : 'none';

      rmReplayEmpty = completeEmpty;

      // 标题与副标题
      if (title) title.textContent = gameTypeLabel(rmGameType) + ' 复盘';
      if (sub) {
        const ps = rec.participants || [];
        const lines = ps.map(p => {
          const delta = p.eloChange ? `（${p.eloChange > 0 ? '+' : ''}${p.eloChange}）` : '';
          const deck = p.deckLabel ? ` · ${escHtml(p.deckLabel)}套牌` : '';
          return `${escHtml(p.name)}${p.ai ? '(AI)' : ''} ${p.result}${delta}${deck}`;
        });
        // 自定义套牌的配比明细单独一行：预组的风格从名字就能看出来，
        // 自定义必须列出配比才知道「他到底带了多少张火球」。
        const custom = ps.filter(p => p.deckSummary)
          .map(p => `${escHtml(p.name)}：${escHtml(p.deckSummary)}`).join('<br>');
        sub.innerHTML = `${formatStamp(rec.endedAt)} · ${rec.moveCount} 手 · ${escHtml(rec.reason || '')}`
          + (lines.length ? '<br>' + lines.join('  ·  ') : '')
          + (custom ? `<div class="rm-deck-summary">${custom}</div>` : '')
          + (completeEmpty ? '<br>本局在首次行动前结束，没有可播放的行动。' : '');
      }

      // 画布尺寸按游戏模块设置，避免不同游戏棋盘尺寸串味。
      // 注意：交叉点类游戏（五子棋/围棋/黑白棋）提供 canvasSize()，
      // 而象棋/四子棋提供 canvasWidth()/canvasHeight()，两套接口都要兼容，
      // 否则 replays 会因为「canvasSize 不是函数」抛异常、整个弹窗打不开。
      const mc = window.GameModules[rmGameType];
      const cvs = document.getElementById('rm-canvas');
      const isHtmlModule = !!(mc && mc.html);
      configureRecordReplayPresentation(isHtmlModule, completeEmpty);
      if (mc && cvs && !isHtmlModule) {
        const w = mc.canvasWidth ? mc.canvasWidth() : (mc.canvasSize ? mc.canvasSize() : 0);
        const h = mc.canvasHeight ? mc.canvasHeight() : (mc.canvasSize ? mc.canvasSize() : 0);
        if (w > 0) cvs.width = w;
        if (h > 0) cvs.height = h;
      }

      // 文字战报没有盘面可看，从 0 手开始等于打开一个空面板。
      // 所以非棋盘玩法直接停在最后一手（看完整战报），用户可以往回拖。
      rmIndex = Number.isSafeInteger(frame) && frame >= 0
        ? Math.min(frame, rmMoves.length) : isHtmlModule ? rmMoves.length : 0;
      stopRecordReplayPlayback();
      document.querySelectorAll('.replay-modal-ctrl button, .replay-modal-ctrl input').forEach(control => {
        control.disabled = completeEmpty;
      });

      const slider = document.getElementById('rm-slider');
      if (slider) {
        slider.max = rmMoves.length;
        slider.value = rmIndex;
      }
      const stepText = document.getElementById('rm-step-text');
      if (stepText) stepText.textContent = rmIndex + '/' + rmMoves.length;

      if (content) content.hidden = false;
      rmDraw();
      setRecordReplayFeedback('');
      rmLoad = null;
    })
    .catch(() => {
      if (rmLoad !== request || !modal.open) return;
      if (content) content.hidden = true;
      if (share) share.style.display = 'none';
      rmShareId = null;
      setRecordReplayFeedback('暂时无法加载对局记录，请重试。', true);
    });
}

function setRecordReplayFeedback(message, canRetry = false) {
  const panel = document.getElementById('rm-feedback');
  const status = document.getElementById('rm-message');
  const retry = document.getElementById('rm-retry');
  if (panel) panel.hidden = !message;
  if (status) status.textContent = message;
  if (retry) retry.hidden = !canRetry;
}

function retryRecordReplay() {
  if (rmLoad) return openRecordReplay(rmLoad.id, rmLoad.gameType, rmLoad.frame);
}

function parseRecordReplayFrame(value) {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return null;
  const frame = Number(value);
  return Number.isSafeInteger(frame) ? frame : null;
}

function recordReplayRounds() {
  const dice = rmGameType === 'DICE_RACE' && rmDiceRaceReplay;
  if (!dice && rmGameType !== 'GEM_AUCTION') return [];
  const rounds = [];
  for (const [index, move] of rmMoves.entries()) {
    if (!Array.isArray(move) || move.length < (dice ? 8 : 10)) return [];
    const number = move[dice ? 4 : 5];
    if (number === rounds.length + 1) rounds.push({ number, start: index, end: index + 1 });
    if (number !== rounds.length || number < 1 || number > (dice ? 6 : 5)) return [];
    rounds[number - 1].end = index + 1;
  }
  return rounds;
}

function configureRecordReplayPresentation(isHtmlModule, completeEmpty) {
  const cvs = document.getElementById('rm-canvas');
  const rpgLogEl = document.getElementById('rm-rpg-log');
  const replayBox = document.querySelector?.('.replay-modal-box');
  const panels = {
    battleship: rmGameType === 'BATTLESHIP', blackjack: rmGameType === 'BLACKJACK',
    doudizhu: rmGameType === 'DOUDIZHU', uno: rmGameType === 'UNO',
    'high-card': rmGameType === 'HIGH_CARD' && !!rmHighCardReplay,
    'dice-race': rmGameType === 'DICE_RACE' && !!rmDiceRaceReplay,
    'gem-auction': rmGameType === 'GEM_AUCTION' && rmReplayRounds.length > 0
  };
  if (cvs) cvs.style.display = isHtmlModule ? 'none' : '';
  if (rpgLogEl) rpgLogEl.style.display = isHtmlModule && !completeEmpty && !Object.values(panels).some(Boolean) ? 'block' : 'none';
  for (const [name, active] of Object.entries(panels)) {
    const panel = document.getElementById('rm-' + name + '-replay');
    if (panel) panel.style.display = active ? 'flex' : 'none';
    replayBox?.classList.toggle('is-' + name + '-replay', active);
  }
  const nav = document.getElementById('rm-round-nav');
  if (nav) {
    nav.hidden = !rmReplayRounds.length;
    nav.innerHTML = rmReplayRounds.map(({number, end}) => '<button type="button" aria-label="跳至第 '
      + number + ' 轮末" onclick="rmSeek(' + end + ')">' + number + ' 轮</button>').join('');
  }
}

function stopRecordReplayPlayback() {
  rmPlaying = false;
  if (rmTimer !== null) { clearInterval(rmTimer); rmTimer = null; }
  const button = document.getElementById('rm-play-btn');
  if (button) {
    button.textContent = '▶';
    button.setAttribute('aria-label', '播放复盘');
  }
}

function closeRecordReplay() {
  stopRecordReplayPlayback();
  rmLoad?.controller.abort();
  rmLoad = null;
  resetRecordReplayShare();
  const modal = document.getElementById('replay-modal');
  modal.classList.remove('show');
  if (modal.open) modal.close();
  rmShareId = null;
  rmReplayEmpty = false;
  const shareBtn = document.getElementById('rm-share');
  if (shareBtn) shareBtn.style.display = 'none';
  const fallback = document.getElementById('recent-games-list');
  const target = rmReturnFocus !== document.body && rmReturnFocus?.getClientRects?.().length ? rmReturnFocus
    : fallback?.getClientRects?.().length ? fallback : document.getElementById('join-button');
  rmReturnFocus = null;
  target?.focus?.({ preventScroll: true });
}

function resetRecordReplayShare() {
  rmShareAttempt++;
  const panel = document.getElementById('rm-share-panel');
  const input = document.getElementById('rm-share-url');
  if (panel) panel.hidden = true;
  if (input) { input.hidden = true; input.value = ''; }
}

async function copyReplayShare() {
  if (!rmShareId) return;
  const attempt = ++rmShareAttempt;
  const frame = rmIndex;
  const url = new URL(location.pathname, location.origin);
  url.searchParams.set('replay', rmShareId);
  url.searchParams.set('frame', frame);
  let copied = false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url.href);
      copied = true;
    }
  } catch (_) {}
  if (attempt !== rmShareAttempt) return;
  if (!copied) copied = fallbackCopy(url.href);
  const panel = document.getElementById('rm-share-panel');
  const status = document.getElementById('rm-share-status');
  const input = document.getElementById('rm-share-url');
  if (panel) panel.hidden = false;
  if (status) status.textContent = copied ? '已复制第 ' + frame + ' 步的复盘链接。'
    : '无法自动复制，请手动复制第 ' + frame + ' 步的链接。';
  if (!input) return;
  input.value = url.href;
  input.hidden = copied;
  if (!copied) { input.focus({ preventScroll: true }); input.select(); }
}

/** 把各玩法的历史编码翻译成可读行动（新玩法不再显示「行动 0」） */
function replayActionText(type, mv) {
  if (!mv) return '';
  if (type === 'BATTLESHIP') {
    const shipNames = ['航母', '战列舰', '巡洋舰', '潜艇', '驱逐舰'];
    if (mv[1] === 100) return '完成秘密布舰，舰位保密';
    if (mv[1] === -1) return '退出本局';
    if (mv[1] === 0 && Number.isInteger(mv[2]) && mv[2] >= 0 && mv[2] < 10
      && Number.isInteger(mv[3]) && mv[3] >= 0 && mv[3] < 10) {
      const coordinate = String.fromCharCode(65 + mv[2]) + (mv[3] + 1);
      const result = mv[4] === 2 ? '命中' : mv[4] === 1 ? '落空' : '射击';
      const sunk = mv[6] === 1 && Number.isInteger(mv[5]) ? shipNames[mv[5]] : '';
      return coordinate + ' · ' + result + (sunk ? ' · 击沉 ' + sunk : '');
    }
    return '海战行动';
  }
  if (type === 'LIARS_DICE') {
    if (mv[1] === 0) return '第 ' + mv[2] + ' 轮叫注：至少 ' + mv[3] + ' 个 ' + mv[4] + ' 点';
    if (mv[1] === 2) return '退出本局，本轮叫注作废；全桌剩 ' + mv[3] + ' 颗骰子';
    if (mv[1] === 1) {
      const cups = [];
      for (let i = 9; i + 1 < mv.length;) {
        const side = mv[i++], count = mv[i++];
        if (!Number.isInteger(count) || count < 0 || count > 5 || i + count > mv.length) break;
        cups.push(side + ' 号：' + mv.slice(i, i + count).join(' / ')); i += count;
      }
      return '第 ' + mv[2] + ' 轮开盅质疑 ' + mv[5] + ' 号叫的 ' + mv[3] + ' 个 ' + mv[4] + ' 点'
        + '，实际 ' + mv[6] + ' 个；' + mv[7] + ' 号失去 1 颗骰子，' + (mv[8] === 0 ? '淘汰' : '剩 ' + mv[8] + ' 颗')
        + (cups.length ? '。揭晓：' + cups.join('；') : '');
    }
  }
  if (type === 'UNO') {
    if (mv[1] === 100) return '摸 ' + (mv[2] || 0) + ' 张牌';
    if (mv[1] === 101) return '喊 UNO';
    if (mv[1] === 102) return '保留摸到的牌，结束摸牌';
    if (mv[1] === 103) return '抓到 ' + mv[2] + ' 号玩家未喊 UNO，罚摸 ' + (mv[3] || 2) + ' 张';
    const colours = ['红', '黄', '绿', '蓝'];
    const face = mv[2] <= 9 ? String(mv[2]) : ({ 10: '跳过', 11: '反转', 12: '+2', 13: '万能', 14: '万能 +4' }[mv[2]] || '牌');
    return '打出 ' + (mv[1] >= 0 ? colours[mv[1]] || '' : '') + face
      + (mv[1] < 0 ? '，选择' + (colours[mv[3]] || '未知') + '色' : '')
      + (mv[5] === 1 ? '，最后一张获胜' : mv[2] === 0 ? '，轮转在场玩家手牌' : mv[2] === 7 ? mv[4] > 0 ? '，与 ' + mv[4] + ' 号玩家换手' : '，交换手牌' : '');
  }
  if (type === 'HIGH_CARD') return mv[1] === -2 ? '暗选（第 ' + mv[2] + ' 轮）' : mv[1] < 0 ? '退出本局'
    : '暗选 ' + mv[1] + (mv[3] === 1 ? ' ×2 = ' + mv[1] * 2 + '（王牌）' : '') + '（第 ' + mv[2] + ' 轮）';
  if (type === 'DICE_RACE') {
    if (mv[1] === -2) return '已提交隐藏行动' + (mv[4] ? '（第 ' + mv[4] + ' 轮）' : '');
    const names = ['稳健', '冒险', '追击', '收分', '加掷', '护盾加掷'];
    const choice = names[mv[1]] || ('策略 ' + mv[1]);
    const roll = mv.length >= 8 ? mv[1] >= 4 ? ' · 掷出 ' + mv[7] + (mv[7] === 1 ? mv[1] === 5 ? '，护盾保分' : '，本轮爆掉' : '')
      : mv[1] < 3 ? ' · 首骰 ' + mv[5] + (mv[6] > 0 ? '+' + mv[6] : '') : '' : '';
    const pending = mv.length >= 8 && mv[1] === 1 && mv[5] !== 1 && mv[6] !== 1;
    return (mv[4] ? '第 ' + mv[4] + ' 轮 · ' : '') + choice + roll
      + (pending ? '，等待收分/加掷决定' : '，本轮 +' + (mv[2] || 0)) + '（总分 ' + (mv[3] || 0) + '）';
  }
  if (type === 'GEM_AUCTION') {
    if (mv[1] === -2) return '已提交隐藏出价（' + (mv[5] ? '第 ' + mv[5] + ' 轮，' : '') + '未揭晓）';
    if (mv.length >= 10) {
      const color = ['红宝石','蓝宝石','祖母绿'][mv[6]] || '宝石';
      return '第 ' + mv[5] + ' 轮 · ' + color + ' · ' + (mv[1] === 0 ? '弃拍，回收 ' + mv[9] + ' 金币'
        : '出价 ' + mv[1] + (mv[7] > 0 ? '，中标 +' + mv[7] + (mv[8] > 0 ? '，组合 +' + mv[8] : '') : '，未中标'))
        + '（总分 ' + mv[4] + '，余 ' + mv[3] + ' 金币）';
    }
    const gems = mv[2] > 0 ? '，拿下 ' + mv[2] + ' 分宝石' : '';
    return '出价 ' + mv[1] + ' 金币' + gems + '（余 ' + (mv[3] || 0) + ' 金币）';
  }
  if (type === 'BLACKJACK') {
    if (mv[1] === 0) {
      const ranks = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
      const suits = ['♠', '♥', '♦', '♣'];
      return '要牌 ' + (ranks[(mv[2] || 1) - 1] || '?') + (suits[mv[3]] || '') + '（' + (mv[4] || 0) + ' 点）';
    }
    if (mv[1] === 1) return '停牌（' + (mv[4] || 0) + ' 点）';
    return '退出本局';
  }
  if (type === 'CARD') {
    // 卡牌历史不保存当时的随从身份；攻击和自动攻击数量只按权威历史解释，
    // 不从终局牌桌倒推攻击者或攻击顺序。
    const cards = ['步兵', '弓箭手', '骑士', '守卫', '幼龙', '火球术', '治疗术', '横扫', '鼓舞',
      '狂战士', '骨龙', '圣盾卫兵', '骷髅', '幼狼', '吸血鬼', '血族领主', '剑客', '刺客',
      '持盾者', '战争泰坦', '死灵法师', '血皇后', '骷髅战士'];
    if (mv[1] === 101) {
      const attacks = Number.isInteger(mv[2]) ? Math.max(0, mv[2]) : 0;
      return attacks > 0 ? '结束回合，随从自动攻击 ' + attacks + ' 次' : '结束回合';
    }
    if (mv[1] === 100) {
      const target = Number.isInteger(mv[2]) ? mv[2] : -1;
      return target < 0 ? '发动攻击：敌方英雄' : '发动攻击：敌方第 ' + (target + 1) + ' 个随从';
    }
    const card = cards[mv[1]];
    if (card == null) return '打出卡牌 #' + mv[1];
    if (mv[1] === 5) return '施放火球术（4 点伤害）';
    if (mv[1] === 6) return '施放治疗术（恢复 ' + (mv[2] || 0) + ' 点）';
    if (mv[1] === 7) return '施放横扫（命中 ' + (mv[2] || 0) + ' 个随从）';
    if (mv[1] === 8) return '施放鼓舞（强化 +2/+2）';
    return '打出 ' + card;
  }
  if (type === 'BOMB_CAT') {
    const names = ['拆弹器', '跳过', '攻击', '预知', '洗牌', '偷牌', '炸弹'];
    const card = names[mv[2]] || '牌';
    if (mv[1] === 100) {
      if (mv[3] === 1) return '抽牌 · 抽到炸弹，使用拆弹器';
      if (mv[3] === 2) return '抽牌 · 这是被放回的炸弹';
      return mv[2] === 6 ? '抽牌 · 抽到炸弹并出局' : '抽牌 · 结束回合';
    }
    if (mv[1] === 110) return '把炸弹放回牌库顶';
    if (mv[1] === 111) return '把炸弹放回牌库中间';
    if (mv[1] === 112) return '把炸弹放回牌库底';
    if (mv[2] === 5) return '偷取 ' + (mv[2] > 0 ? '其他玩家' : '') + '一张手牌';
    return '打出 ' + card;
  }
  if (type === 'DOUDIZHU') {
    if (mv[1] === 101) return '叫 ' + (mv[2] || 0) + ' 分地主';
    if (mv[1] === 102) return '不叫地主';
    if (mv[1] === 100) return '过牌';
    if (mv[1] === 200) {
      const labels = [];
      for (let i = 3; i < mv.length; i++) labels.push(doudizhuDisplayLabel(mv[i]));
      return '出牌：' + labels.join(' ');
    }
    return '斗地主行动';
  }
  if (type === 'CHECKERS') {
    // 棋谱：{toRow, toCol, side, fromRow, fromCol, promoted}
    const cols = 'ABCDEFGH';
    const from = (cols[mv[4]] || '?') + (8 - mv[3]);
    const to = (cols[mv[1]] || '?') + (8 - mv[0]);
    return from + ' → ' + to + (mv[5] ? '（升王）' : '');
  }
  if (type === 'JUNGLE') {
    // 棋谱：{toRow, toCol, side, fromRow, fromCol, capturedType, jump}
    const names = ['', '鼠', '猫', '狗', '狼', '豹', '虎', '狮', '象'];
    const from = 'ABCDEFG'[mv[4]] + (mv[3] + 1);
    const to = 'ABCDEFG'[mv[1]] + (mv[0] + 1);
    const capture = mv[5] ? '，吃' + (names[mv[5]] || '子') : '';
    return from + ' → ' + to + capture + (mv[6] ? '（跳河）' : '');
  }
  if (type === 'DARK_CHESS') {
    // 棋谱：[toRow, toCol, side, fromRow, fromCol, kind(0翻/1走/2吃), movedPiece, capturedPiece]
    const redNames = ['', '帅', '仕', '相', '车', '马', '炮', '兵'];
    const blackNames = ['', '将', '士', '象', '车', '马', '炮', '卒'];
    const cols = 'ABCDEFGH';
    const at = (r, c) => (cols[c] || '?') + ((r || 0) + 1);
    const nameOf = piece => {
      const side = Math.floor(piece / 10), type = piece % 10;
      return (side === 1 ? redNames[type] : blackNames[type]) || '棋子';
    };
    if (mv[5] === 0) {
      const revealed = nameOf(mv[6] || 0);
      return '翻开 ' + at(mv[0], mv[1]) + '：' + revealed;
    }
    const mover = nameOf(mv[6] || 0);
    const head = at(mv[3], mv[4]) + ' → ' + at(mv[0], mv[1]) + '（' + mover + '）';
    if (mv[5] !== 2) return head;
    const captured = mv[7] ? nameOf(mv[7]) : '暗棋';
    return head + ' 吃 ' + captured;
  }
  if (type === 'FLIGHT_CHESS') {
    // 棋谱：{side, pieceIndex, fromPos, toPos, dice, finished, kickedSide}
    const piece = '第 ' + ((mv[1] || 0) + 1) + ' 枚';
    const kick = mv[6] ? '，撞回 ' + mv[6] + ' 号玩家' : '';
    return '掷出 ' + (mv[4] || 0) + ' 点 · ' + piece + ' '
      + (mv[2] === 0 ? '起飞' : (mv[3] >= 57 ? '到达终点' : '前进到第 ' + mv[3] + ' 格')) + kick;
  }
  return '';
}

function drawBlackjackRecordReplay() {
  const root = rmBlackjackReplay;
  const status = document.getElementById('rm-bj-status');
  const dealerCardsEl = document.getElementById('rm-bj-dealer-cards');
  const dealerTotalEl = document.getElementById('rm-bj-dealer-total');
  const playersEl = document.getElementById('rm-bj-players');
  const logEl = document.getElementById('rm-bj-log');
  const slider = document.getElementById('rm-slider');
  const stepText = document.getElementById('rm-step-text');
  if (slider) slider.value = rmIndex;
  if (stepText) stepText.textContent = rmIndex + '/' + rmMoves.length;
  if (!root || !Array.isArray(root.playerHands)) {
    if (status) status.textContent = '该局缺少 21 点牌面快照，只能查看行动记录。';
    if (dealerCardsEl) dealerCardsEl.innerHTML = '';
    if (dealerTotalEl) dealerTotalEl.textContent = '';
    if (playersEl) playersEl.innerHTML = '';
    if (logEl) logEl.innerHTML = rmMoves.map((mv, i) => '<div>' + (i + 1) + '. ' + escHtml(replayActionText('BLACKJACK', mv)) + '</div>').join('');
    return;
  }
  const ranks = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const suits = ['♠', '♥', '♦', '♣'];
  const cardInfo = card => {
    const n = Number(card);
    const rank = ((n % 13) + 13) % 13 + 1;
    const suit = Math.max(0, Math.min(3, Math.floor(n / 13)));
    return { rank, suit, label: ranks[rank - 1] || '?', suitLabel: suits[suit] || '' };
  };
  const score = cards => {
    let total = 0, aces = 0;
    (cards || []).forEach(card => {
      const rank = cardInfo(card).rank;
      if (rank === 1) { aces++; total += 11; }
      else total += Math.min(rank, 10);
    });
    while (total > 21 && aces > 0) { total -= 10; aces--; }
    let low = 0;
    (cards || []).forEach(card => { const rank = cardInfo(card).rank; low += Math.min(rank, 10); });
    return { total, soft: aces > 0 && low + 10 <= 21 };
  };
  const cardMarkup = (card, hidden) => {
    if (hidden) return '<div class="bj-card rm-bj-card hidden" aria-label="庄家暗牌">?</div>';
    const c = cardInfo(card);
    return '<div class="bj-card rm-bj-card ' + ((c.suit === 1 || c.suit === 2) ? 'red' : '')
      + '" aria-label="' + escHtml(c.suitLabel + c.label) + '"><span>' + escHtml(c.label)
      + '</span><small>' + escHtml(c.suitLabel) + '</small></div>';
  };
  const hands = root.playerHands.map(hand => Array.isArray(hand) ? hand.map(Number) : []);
  while (hands.length < rmPlayerCount) hands.push([]);
  const states = hands.map(hand => ({ stood: score(hand).total === 21 && hand.length === 2, busted: false, left: false }));
  for (let i = 0; i < rmIndex; i++) {
    const mv = rmMoves[i];
    if (!Array.isArray(mv)) continue;
    const side = Number(mv[0]) - 1;
    if (side < 0 || side >= hands.length) continue;
    if (Number(mv[1]) === 0) {
      const rank = Number(mv[2]), suit = Number(mv[3]);
      if (rank >= 1 && rank <= 13 && suit >= 0 && suit <= 3) hands[side].push(suit * 13 + rank - 1);
      const total = score(hands[side]).total;
      if (total > 21) { states[side].busted = true; states[side].stood = true; }
      else if (total === 21) states[side].stood = true;
    } else if (Number(mv[1]) === 1) states[side].stood = true;
    else if (Number(mv[1]) < 0) { states[side].left = true; states[side].stood = true; }
  }
  const terminal = rmIndex === rmMoves.length;
  const dealerInitial = Array.isArray(root.dealerInitial) ? root.dealerInitial.map(Number) : [];
  const dealerFinal = Array.isArray(root.dealerFinal) ? root.dealerFinal.map(Number) : dealerInitial;
  const dealerCards = terminal ? dealerFinal : dealerInitial;
  if (status) status.textContent = terminal
    ? '终局 · 庄家已揭牌 · 共 ' + rmMoves.length + ' 个玩家行动'
    : '第 ' + rmIndex + ' / ' + rmMoves.length + ' 个玩家行动 · 庄家暗牌与补牌尚未揭晓';
  if (dealerCardsEl) dealerCardsEl.innerHTML = dealerCards.map((card, i) => cardMarkup(card, !terminal && i === 1)).join('');
  if (dealerTotalEl) dealerTotalEl.textContent = terminal
    ? score(dealerCards).total + ' 点' + (score(dealerCards).soft ? ' · 软点' : '')
    : (dealerInitial.length ? '明牌 ' + score([dealerInitial[0]]).total + ' 点 · 暗牌' : '牌面待载入');
  if (playersEl) playersEl.innerHTML = hands.slice(0, rmPlayerCount).map((hand, side) => {
    const s = score(hand), state = states[side] || {};
    const natural = hand.length === 2 && s.total === 21;
    const name = rmPlayerNames[side] || ('玩家 ' + (side + 1));
    let label = state.left ? '已离场 · 判负' : state.busted ? '爆牌' : natural ? '黑杰克 · 自动停牌'
      : state.stood ? '已停牌' : '等待行动';
    if (terminal && rmPlayerResults[side]) label += ' · ' + ({ WIN: '胜', LOSE: '负', DRAW: '和' }[rmPlayerResults[side]] || rmPlayerResults[side]);
    return '<article class="rm-bj-player ' + (state.busted ? 'is-busted' : '') + '"><div class="rm-bj-player-head"><strong>'
      + escHtml(name) + '</strong><span class="rm-bj-player-meta">第 ' + (side + 1) + ' 席</span></div>'
      + '<div class="rm-bj-player-points">' + s.total + ' 点' + (s.soft ? ' <small>软</small>' : '') + '</div>'
      + '<div class="bj-hand">' + hand.map(card => cardMarkup(card, false)).join('') + '</div>'
      + '<span class="rm-bj-player-status">' + escHtml(label) + '</span></article>';
  }).join('');
  if (logEl) {
    logEl.innerHTML = rmMoves.slice(0, rmIndex).map((mv, i) => {
      const side = Number(mv?.[0]);
      const name = rmPlayerNames[side - 1] || ('玩家 ' + side);
      return '<div' + (i === rmIndex - 1 ? ' class="is-current"' : '') + '>' + (i + 1) + '. '
        + escHtml(name) + ' ' + escHtml(replayActionText('BLACKJACK', mv)) + '</div>';
    }).join('') || '<div>还没有可回放的行动</div>';
    logEl.scrollTop = logEl.scrollHeight;
  }
}

function drawBattleshipRecordReplay() {
  const names = [null, rmPlayerNames[0] || '玩家一', rmPlayerNames[1] || '玩家二'];
  const makeGrid = fill => Array.from({ length: 10 }, () => Array(10).fill(fill));
  const fleets = [null, makeGrid(-1), makeGrid(-1)];
  const incoming = [null, makeGrid(0), makeGrid(0)];
  const sunkShips = [null, Array(5).fill(false), Array(5).fill(false)];
  const placed = [0, 0, 0];
  const shots = [0, 0, 0];
  const hits = [0, 0, 0];
  const shipNames = ['航母', '战列舰', '巡洋舰', '潜艇', '驱逐舰'];
  const shipLengths = [5, 4, 3, 3, 2];
  let deployments = 0;
  for (let i = 0; i < rmIndex; i++) {
    const move = rmMoves[i];
    if (!Array.isArray(move)) continue;
    const side = Number(move[0]);
    if (side !== 1 && side !== 2) continue;
    if (move[1] === 100) {
      const row = Number(move[2]), col = Number(move[3]), orientation = Number(move[4]), ship = Number(move[5]);
      const length = shipLengths[ship];
      if (!Number.isInteger(row) || !Number.isInteger(col) || !length || ![1, 2].includes(orientation)) continue;
      const cells = Array.from({ length }, (_, offset) => [row + (orientation === 2 ? offset : 0), col + (orientation === 1 ? offset : 0)]);
      if (cells.some(([r, c]) => r < 0 || r >= 10 || c < 0 || c >= 10 || fleets[side][r][c] >= 0)) continue;
      for (const [r, c] of cells) fleets[side][r][c] = ship;
      placed[side]++;
      deployments++;
      continue;
    }
    if (move[1] !== 0) continue;
    const row = Number(move[2]), col = Number(move[3]), result = Number(move[4]);
    if (!Number.isInteger(row) || row < 0 || row >= 10 || !Number.isInteger(col) || col < 0 || col >= 10 || ![1, 2].includes(result)) continue;
    incoming[3 - side][row][col] = result;
    shots[side]++;
    if (result === 2) hits[side]++;
    if (move[6] === 1 && Number.isInteger(move[5]) && move[5] >= 0 && move[5] < shipNames.length) sunkShips[3 - side][move[5]] = true;
  }

  const terminalFrame = rmIndex === rmMoves.length;
  const totalShots = shots[1] + shots[2];
  const status = document.getElementById('rm-bs-status');
  if (status) status.textContent = terminalFrame
    ? '终局 · 共 ' + totalShots + ' 次射击 · 双方舰队已揭晓'
    : totalShots ? '交战进行中 · 第 ' + totalShots + ' 次射击后 · 舰位仍保密'
      : deployments ? '秘密布舰阶段 · ' + deployments + ' 次部署行动 · 舰位仍保密' : '布舰阶段 · 尚无行动 · 舰位保密';

  const fleetEl = document.getElementById('rm-bs-fleets');
  if (fleetEl) fleetEl.innerHTML = [1, 2].map(side => {
    const badges = terminalFrame ? shipNames.map((name, ship) => {
      const exists = placed[side] >= ship + 1;
      const state = sunkShips[side][ship] ? '已击沉' : exists ? '存活' : '未部署';
      const css = sunkShips[side][ship] ? 'is-sunk' : exists ? 'is-afloat' : 'is-pending';
      return '<span class="bs-fleet-ship ' + css + '" aria-label="' + name + '：' + state + '">' + name + ' · ' + state + '</span>';
    }).join('') : '<span class="bs-fleet-ship is-unknown">舰位保密 · 终局揭晓</span>';
    return '<article class="bs-fleet-player"><div><strong>' + escHtml(names[side]) + '</strong><span>'
      + (terminalFrame ? placed[side] + ' / 5 艘已部署' : sunkShips[side].filter(Boolean).length + ' 艘已击沉 · ' + hits[3 - side] + ' 次受击')
      + '</span></div><div class="bs-fleet-ships">' + badges + '</div></article>';
  }).join('');

  for (const side of [1, 2]) {
    const title = document.getElementById('rm-bs-player-' + side);
    if (title) title.textContent = names[side] + ' 的海域';
    const grid = document.getElementById('rm-bs-grid-' + side);
    if (!grid) continue;
    let html = '<span class="rm-bs-axis" aria-hidden="true"></span>';
    for (let col = 0; col < 10; col++) html += '<span class="rm-bs-axis" aria-hidden="true">' + (col + 1) + '</span>';
    for (let row = 0; row < 10; row++) {
      html += '<span class="rm-bs-axis" aria-hidden="true">' + String.fromCharCode(65 + row) + '</span>';
      for (let col = 0; col < 10; col++) {
        const ship = fleets[side][row][col];
        const shot = incoming[side][row][col];
        const revealedShip = terminalFrame && ship >= 0;
        const hitSunkShip = shot === 2 && ship >= 0 && sunkShips[side][ship];
        const classes = ['rm-bs-cell'];
        if (revealedShip) classes.push('has-ship');
        if (shot === 2) classes.push('is-hit');
        if (shot === 1) classes.push('is-miss');
        if (hitSunkShip) classes.push('is-sunk-ship');
        const description = shot === 2 ? '命中' : shot === 1 ? '落空' : revealedShip ? '舰船' : '未搜索';
        const shipText = revealedShip ? ' · ' + shipNames[ship] + (sunkShips[side][ship] ? '，已击沉' : '，存活') : '';
        const symbol = shot === 2 ? '✦' : shot === 1 ? '·' : revealedShip ? '◆' : '';
        html += '<span class="' + classes.join(' ') + '" role="gridcell" aria-label="' + String.fromCharCode(65 + row) + (col + 1) + '：' + description + shipText + '">' + symbol + '</span>';
      }
    }
    grid.innerHTML = html;
  }

  const log = document.getElementById('rm-bs-log');
  if (log) {
    const lines = [];
    for (let i = 0; i < rmIndex; i++) {
      const move = rmMoves[i];
      if (!Array.isArray(move) || (Number(move[0]) !== 1 && Number(move[0]) !== 2)) continue;
      const text = replayActionText('BATTLESHIP', move);
      const player = names[Number(move[0])];
      lines.push('<div' + (i === rmIndex - 1 ? ' class="is-current"' : '') + '>' + (i + 1) + '. ' + escHtml(player) + ' ' + escHtml(text) + '</div>');
    }
    log.innerHTML = lines.join('') || '<div>还没有可回放的行动</div>';
    log.scrollTop = log.scrollHeight;
  }
}

function drawDoudizhuRecordReplay() {
  const status = document.getElementById('rm-ddz-status');
  const playersEl = document.getElementById('rm-ddz-players');
  const labelEl = document.getElementById('rm-ddz-table-label');
  const cardsEl = document.getElementById('rm-ddz-table-cards');
  const logEl = document.getElementById('rm-ddz-log');
  const counts = Array.from({ length: rmPlayerCount + 1 }, () => 17);
  const bids = Array.from({ length: rmPlayerCount + 1 }, () => 0);
  const active = Array.from({ length: rmPlayerCount + 1 }, () => true);
  let bidding = true, bidTurns = 0, highestBid = 0, landlord = 0;
  let lastSide = 0, lastPlaySide = 0, lastCards = [], lastLabel = '', consecutivePasses = 0;
  let redeals = 0;
  const label = value => doudizhuDisplayLabel(Number(value));
  const comboLabel = cards => {
    const values = (cards || []).map(Number);
    if (!values.length) return '';
    const unique = [...new Set(values)].sort((a, b) => a - b);
    if (values.length === 2 && unique.includes(16) && unique.includes(17)) return '王炸';
    if (values.length === 4 && unique.length === 1) return '炸弹';
    if (values.length === 1) return '单张';
    if (values.length === 2 && unique.length === 1) return '对子';
    if (values.length === 3 && unique.length === 1) return '三张';
    return '出牌';
  };
  for (let i = 0; i < rmIndex; i++) {
    const mv = rmMoves[i];
    if (!Array.isArray(mv)) continue;
    const side = Number(mv[0]);
    if (!Number.isInteger(side) || side < 1 || side > rmPlayerCount) continue;
    const action = Number(mv[1]);
    if (action === 101 || action === 102) {
      if (!bidding) continue;
      if (action === 101) {
        const bid = Number(mv[2]) || 0;
        if (bid > highestBid) { highestBid = bid; landlord = side; bids[side] = bid; }
      }
      bidTurns++;
      if (highestBid === 3 || bidTurns >= 3) {
        if (highestBid > 0) {
          bidding = false;
          counts[landlord] += 3;
        } else {
          redeals++;
          bidTurns = 0;
          highestBid = 0;
          landlord = 0;
          for (let s = 1; s <= rmPlayerCount; s++) bids[s] = 0;
        }
      }
      lastSide = side; lastLabel = action === 101 ? '叫 ' + (mv[2] || 0) + ' 分' : '不叫';
    } else if (!bidding && action === 200) {
      const size = Math.max(0, Number(mv[2]) || 0);
      const cards = mv.slice(3, 3 + size).map(Number).filter(Number.isFinite);
      counts[side] = Math.max(0, counts[side] - cards.length);
      lastSide = side; lastPlaySide = side; lastCards = cards; lastLabel = comboLabel(cards); consecutivePasses = 0;
    } else if (!bidding && action === 100) {
      lastSide = side; consecutivePasses++;
      if (consecutivePasses >= 2 && lastPlaySide) {
        lastCards = [];
        lastLabel = '两家过牌 · 重新领出';
        lastPlaySide = 0;
      } else {
        lastLabel = '过牌 · 保留场上牌面';
      }
    } else if (action < 0) {
      active[side] = false;
    }
  }
  const terminal = rmIndex === rmMoves.length;
  const phase = bidding ? '叫分阶段' : '出牌阶段';
  if (status) status.textContent = terminal
    ? '终局 · ' + (rmMoves.length ? '共 ' + rmMoves.length + ' 个公开行动' : '尚无行动')
    : '第 ' + rmIndex + ' / ' + rmMoves.length + ' 个公开行动 · ' + phase;
  if (redeals) status.textContent += ' · 重发牌 ' + redeals + ' 次';
  if (playersEl) playersEl.innerHTML = Array.from({ length: rmPlayerCount }, (_, index) => {
    const side = index + 1;
    const result = terminal && rmPlayerResults[side - 1] ? ({ WIN: '胜', LOSE: '负', DRAW: '和' }[rmPlayerResults[side - 1]] || rmPlayerResults[side - 1]) : '';
    const role = landlord === side ? '地主' : landlord ? '农民' : '等待定地主';
    const bid = bids[side] ? ' · 叫 ' + bids[side] + ' 分' : '';
    return '<article class="rm-ddz-player ' + (side === lastSide ? 'is-current' : '') + '"><div class="rm-ddz-player-head"><strong>'
      + escHtml(rmPlayerNames[index] || ('玩家 ' + side)) + '</strong><span>第 ' + side + ' 席</span></div>'
      + '<div class="rm-ddz-player-count">' + counts[side] + ' 张</div><div class="rm-ddz-player-meta">'
      + escHtml(role + bid + (result ? ' · ' + result : '')) + '</div></article>';
  }).join('');
  if (labelEl) labelEl.textContent = lastSide ? (rmPlayerNames[lastSide - 1] || ('玩家 ' + lastSide)) + ' · ' + lastLabel : '自由出牌';
  if (cardsEl) cardsEl.innerHTML = lastCards.length
    ? lastCards.map(value => '<span class="rm-ddz-card"><strong>' + escHtml(label(value)) + '</strong></span>').join('')
    : '<span class="rm-ddz-empty">' + (lastLabel || '尚无场上牌面') + '</span>';
  if (logEl) {
    logEl.innerHTML = rmMoves.slice(0, rmIndex).map((mv, i) => {
      const side = Number(mv?.[0]);
      return '<div' + (i === rmIndex - 1 ? ' class="is-current"' : '') + '>' + (i + 1) + '. '
        + escHtml(rmPlayerNames[side - 1] || ('玩家 ' + side)) + ' ' + escHtml(replayActionText('DOUDIZHU', mv)) + '</div>';
    }).join('') || '<div>还没有可回放的行动</div>';
    logEl.scrollTop = logEl.scrollHeight;
  }
}

function drawUnoRecordReplay() {
  const status = document.getElementById('rm-uno-status');
  const playersEl = document.getElementById('rm-uno-players');
  const tableEl = document.getElementById('rm-uno-table');
  const labelEl = document.getElementById('rm-uno-table-label');
  const logEl = document.getElementById('rm-uno-log');
  const root = rmUnoReplay;
  const showLog = () => {
    if (logEl) logEl.innerHTML = rmMoves.map((mv, i) => '<div>' + (i + 1) + '. ' + escHtml(replayActionText('UNO', mv)) + '</div>').join('');
  };
  if (!root || !Array.isArray(root.initialHandCounts)) {
    if (status) status.textContent = '该局缺少 UNO 牌面快照，只能查看行动记录。';
    if (playersEl) playersEl.innerHTML = '';
    if (tableEl) tableEl.innerHTML = '';
    showLog();
    return;
  }
  const colours = ['红', '黄', '绿', '蓝'];
  const face = value => value <= 9 ? String(value) : ({ 10: '跳过', 11: '反转', 12: '+2', 13: '万能', 14: '万能 +4' }[value] || '牌');
  const cardLabel = (color, value) => (color >= 0 ? (colours[color] || '未知') : '四色') + face(value);
  const counts = Array.from({ length: rmPlayerCount }, (_, i) => Math.max(0, Number(root.initialHandCounts[i]) || 0));
  while (counts.length < rmPlayerCount) counts.push(7);
  const active = counts.map(() => true);
  let topColor = Number(root.initialTopColor);
  let topValue = Number(root.initialTopValue);
  let activeColor = Number(root.initialActiveColor);
  let direction = Number(root.initialDirection) < 0 ? -1 : 1;
  let lastSide = 0;
  let lastText = '开局顶牌 · ' + cardLabel(topColor, topValue);
  for (let i = 0; i < rmIndex; i++) {
    const mv = rmMoves[i];
    if (!Array.isArray(mv)) continue;
    const side = Number(mv[0]);
    if (!Number.isInteger(side) || side < 1 || side > counts.length) continue;
    const action = Number(mv[1]);
    lastSide = side;
    if (action === 100) {
      counts[side - 1] += Math.max(0, Number(mv[2]) || 0);
      lastText = replayActionText('UNO', mv);
    } else if (action === 103) {
      const offender = Number(mv[2]);
      if (offender >= 1 && offender <= counts.length) counts[offender - 1] += Math.max(0, Number(mv[3]) || 2);
      lastText = replayActionText('UNO', mv);
    } else if (action === 102 || action === 101) {
      lastText = replayActionText('UNO', mv);
    } else if (action >= 0) {
      const color = action;
      const value = Number(mv[2]);
      counts[side - 1] = Math.max(0, counts[side - 1] - 1);
      const finalCard = Number(mv[5]) === 1;
      if (value === 7 && !finalCard) {
        const target = Number(mv[4]);
        if (target >= 1 && target <= counts.length && target !== side) {
          const tmp = counts[side - 1]; counts[side - 1] = counts[target - 1]; counts[target - 1] = tmp;
        }
      } else if (value === 0 && !finalCard) {
        const old = counts.slice();
        for (let target = 1; target <= counts.length; target++) {
          const source = ((target - 1 - direction + counts.length * 2) % counts.length);
          counts[target - 1] = old[source];
        }
      }
      topColor = color;
      topValue = value;
      activeColor = Number.isFinite(Number(mv[3])) ? Number(mv[3]) : activeColor;
      if (value === 11) direction = -direction;
      lastText = replayActionText('UNO', mv);
    } else if (action < 0) {
      active[side - 1] = false;
      lastText = '退出本局';
    }
  }
  const terminal = rmIndex === rmMoves.length;
  if (status) status.textContent = (terminal ? '终局' : ('第 ' + rmIndex + ' / ' + rmMoves.length + ' 个公开行动'))
    + ' · 当前颜色 ' + (colours[activeColor] || '未知') + ' · ' + (direction < 0 ? '逆时针' : '顺时针');
  if (tableEl) tableEl.innerHTML = '<div class="rm-uno-card ' + ((topColor < 0 || topValue >= 13) ? 'is-wild' : '') + '"><strong>'
    + escHtml(cardLabel(topColor, topValue)) + '</strong><small>当前颜色 · ' + escHtml(colours[activeColor] || '未知') + '</small></div>';
  if (labelEl) labelEl.textContent = lastSide ? (rmPlayerNames[lastSide - 1] || ('玩家 ' + lastSide)) + ' · ' + lastText : '开局牌面';
  if (playersEl) playersEl.innerHTML = counts.map((count, index) => {
    const result = terminal && rmPlayerResults[index] ? ({ WIN: '胜', LOSE: '负', DRAW: '和' }[rmPlayerResults[index]] || rmPlayerResults[index]) : '';
    return '<article class="rm-uno-player ' + (index + 1 === lastSide ? 'is-current' : '') + '"><div class="rm-uno-player-head"><strong>'
      + escHtml(rmPlayerNames[index] || ('玩家 ' + (index + 1))) + '</strong><span>第 ' + (index + 1) + ' 席</span></div>'
      + '<div class="rm-uno-player-count">' + count + ' 张</div><div class="rm-uno-player-meta">'
      + escHtml(active[index] ? (result || (count === 1 ? '剩 1 张 · UNO 窗口' : '在场')) : '已退出') + '</div></article>';
  }).join('');
  if (logEl) {
    logEl.innerHTML = rmMoves.slice(0, rmIndex).map((mv, i) => '<div' + (i === rmIndex - 1 ? ' class="is-current"' : '') + '>'
      + (i + 1) + '. ' + escHtml(rmPlayerNames[Number(mv?.[0]) - 1] || ('玩家 ' + Number(mv?.[0]))) + ' ' + escHtml(replayActionText('UNO', mv)) + '</div>').join('')
      || '<div>还没有可回放的行动</div>';
    logEl.scrollTop = logEl.scrollHeight;
  }
}

function drawGemAuctionRecordReplay() {
  const lot = document.getElementById('rm-ga-lot');
  const seats = document.getElementById('rm-ga-seats');
  const log = document.getElementById('rm-ga-log');
  const colors = ['红宝石', '蓝宝石', '祖母绿'];
  const current = rmReplayRounds.find(round => rmIndex <= round.end);
  const color = rmMoves[current.start][6];
  const players = rmPlayerNames.map(name => ({ name, coins: 30, score: 0, collection: [0, 0, 0] }));
  const lines = [];
  const terminal = rmIndex === rmMoves.length;
  let revealed = 0, winners = 0;
  for (const round of rmReplayRounds) {
    if (round.start >= rmIndex) break;
    for (let index = round.start; index < Math.min(round.end, rmIndex); index++) {
      const move = rmMoves[index];
      const player = players[move[0] - 1];
      if (!player) continue;
      const visible = rmIndex >= round.end && move[1] >= 0;
      if (visible) {
        player.coins = move[3];
        player.score = move[4];
        if (move[7] > 0) player.collection[move[6]]++;
      }
      if (current === round) {
        player.bid = visible ? move : null;
        if (visible) revealed++;
        if (visible && move[7] > 0) winners++;
      }
      const action = replayActionText('GEM_AUCTION', visible ? move : [move[0], -2, 0, 0, 0, round.number]);
      lines.push('<div>' + (index + 1) + '. ' + escHtml(player.name) + ' · ' + escHtml(action) + '</div>');
    }
  }
  const phase = !revealed ? terminal ? '未揭晓' : '暗投中' : winners > 1 ? winners + ' 人并列中标' : winners ? '已揭标' : '流拍';
  if (lot) {
    lot.setAttribute('data-color', color);
    lot.innerHTML = '<span>第 ' + current.number + ' 轮</span><strong>' + (colors[color] || '宝石')
      + '</strong><span>' + (terminal ? '终局 · ' : '') + phase + '</span>';
  }
  if (seats) seats.innerHTML = players.map((player, index) => {
    const move = player.bid;
    const won = move?.[7] > 0;
    const bid = move === undefined ? '未出价' : !move ? (revealed || terminal ? '出价已取消' : '已暗投')
      : move[1] === 0 ? '弃拍 · 回收 ' + move[9] + ' 金币'
        : '出价 ' + move[1] + (won ? ' · 中标 +' + move[7] + (move[8] ? ' · 组合 +' + move[8] : '') : ' · 未中标');
    const collection = player.collection.map((count, colorIndex) => '<span data-color="' + colorIndex + '" aria-label="'
      + colors[colorIndex] + ' ' + count + ' 枚">' + count + '</span>').join('');
    return '<article' + (won ? ' class="is-winner"' : '') + '><strong>' + escHtml(player.name || ('玩家 ' + (index + 1)))
      + '</strong><b>' + Number(player.score) + ' 分</b><div>' + escHtml(bid) + '</div><div class="rm-ga-purse">'
      + collection + '<small>余 ' + Number(player.coins) + ' 金币</small></div></article>';
  }).join('');
  if (log) {
    log.innerHTML = lines.join('') || '<div>所有玩家提交出价后，整轮一起揭标。</div>';
    log.scrollTop = log.scrollHeight;
  }
}

function drawDiceRaceRecordReplay() {
  const root = rmDiceRaceReplay;
  const status = document.getElementById('rm-dr-status');
  const playersEl = document.getElementById('rm-dr-players');
  const roundLabel = document.getElementById('rm-dr-round-label');
  const roundsEl = document.getElementById('rm-dr-rounds');
  const logEl = document.getElementById('rm-dr-log');
  const rounds = root.rounds.filter(Boolean);
  const count = rmPlayerCount;
  const scoreStates = Array.from({ length: count }, (_, index) => ({
    side: index + 1, active: true, totalScore: 0, streak: 0, shieldAvailable: true
  }));
  let completed = 0, currentRound = null, phase = 'READY', phasePlayers = [];
  for (const round of rounds) {
    const revealedAt = Number(round.revealedAtMoveCount);
    const settledAt = Number(round.settledAtMoveCount);
    if (Number.isInteger(settledAt) && settledAt >= 0 && rmIndex >= settledAt) {
      completed++;
      currentRound = round;
      phase = 'SETTLED';
      phasePlayers = round.settledPlayers || [];
      phasePlayers.forEach(seat => {
        const side = Number(seat?.side);
        if (side >= 1 && side <= count) scoreStates[side - 1] = { ...scoreStates[side - 1], ...seat };
      });
      continue;
    }
    if (Number.isInteger(revealedAt) && revealedAt >= 0 && rmIndex >= revealedAt) {
      currentRound = round;
      phase = 'PRESS';
      phasePlayers = round.revealedPlayers || [];
      phasePlayers.forEach(seat => {
        const side = Number(seat?.side);
        if (side >= 1 && side <= count) scoreStates[side - 1] = { ...scoreStates[side - 1], ...seat };
      });
    }
    break;
  }
  const terminal = rmIndex === rmMoves.length;
  const terminalBySide = new Map();
  if (terminal && Array.isArray(root.terminalPlayers)) {
    root.terminalPlayers.forEach(seat => {
      const side = Number(seat?.side);
      if (side >= 1 && side <= count) {
        scoreStates[side - 1] = { ...scoreStates[side - 1], ...seat };
        terminalBySide.set(side, seat);
      }
    });
  }
  const lastSide = Number(rmMoves[rmIndex - 1]?.[0]) || 0;
  const submittedRound = Number(rmMoves[rmIndex - 1]?.[4]) || 1;
  const pendingStrategy = phase !== 'PRESS' && submittedRound > Number(currentRound?.round || 0);
  const unfinishedTerminal = terminal && currentRound && phase === 'PRESS';
  if (status) status.textContent = terminal
    ? unfinishedTerminal ? '终局 · 第 ' + currentRound.round + ' 轮已揭晓骰点，但未结算'
      : '终局 · 已结算 ' + completed + (rounds.length ? ' / ' + rounds.length : '') + ' 轮' + (pendingStrategy && rmIndex > 0 ? ' · 第 ' + submittedRound + ' 轮策略未揭晓' : '')
    : phase === 'PRESS' ? '第 ' + currentRound.round + ' 轮 · 骰点已揭晓，等待收分 / 加掷决定'
      : pendingStrategy ? '第 ' + submittedRound + ' 轮 · 策略暗选中'
      : phase === 'SETTLED' ? '第 ' + currentRound.round + ' 轮 · 结算已公开'
        : '第 ' + (rounds[completed]?.round || 1) + ' 轮 · 策略暗选中';
  if (roundLabel) roundLabel.textContent = currentRound
    ? '第 ' + currentRound.round + ' 轮 · ' + (phase === 'PRESS' ? '骰点揭晓' : '得分结算')
    : '策略尚未揭晓';
  const choiceNames = ['稳健', '冒险', '追击'];
  const decisionNames = { 3: '收分', 4: '加掷', 5: '护盾加掷' };
  if (roundsEl) roundsEl.innerHTML = phasePlayers.length ? phasePlayers.map(sourceSeat => {
    const terminalSeat = terminalBySide.get(Number(sourceSeat?.side));
    const seat = terminalSeat ? { ...sourceSeat, active: terminalSeat.active } : sourceSeat;
    const side = Number(seat?.side);
    const choice = Number(seat?.choice);
    const active = seat.active !== false;
    const dice = [Number(seat?.firstDie) || 0, Number(seat?.secondDie) || 0].filter(value => value > 0);
    const roll = dice.length ? dice.map(value => ['','⚀','⚁','⚂','⚃','⚄','⚅'][value]).join(' + ') : '未掷骰';
    const pick = choiceNames[choice] || (active ? '未参与' : '已退出');
    const decision = phase === 'SETTLED' && Number(seat?.decision) >= 3 ? decisionNames[seat.decision] || '已决定' : '';
    const push = Number(seat?.push) > 0 ? ' · 掷出 ' + seat.push + (seat.push === 1 ? seat.decision === 5 ? '，护盾保分' : '，爆掉' : '') : '';
    const points = phase === 'SETTLED' ? '+' + (Number(seat.roundScore) || 0) + ' 分 · 总分 ' + (Number(seat.totalScore) || 0)
      : active ? '待收 ' + (Number(seat.pendingScore) || 0) + ' 分' : '已离场';
    return '<article class="rm-dr-player ' + (!active ? 'is-out ' : '') + (Number(seat.roundScore) > 0 ? 'is-scored' : '') + '">'
      + '<strong>' + escHtml(rmPlayerNames[side - 1] || ('玩家 ' + side)) + '</strong><span>' + escHtml(pick) + '</span>'
      + '<b aria-label="骰点 ' + dice.join('、') + '">' + escHtml(roll) + '</b><small>' + escHtml((decision ? decision + push + ' · ' : '') + points) + '</small></article>';
  }).join('') : '<div class="rm-dr-empty">' + (terminal ? '本局在首骰揭晓前结束' : '所有玩家提交策略后，首骰结果才会揭晓') + '</div>';
  if (playersEl) playersEl.innerHTML = scoreStates.map((seat, index) => {
    const result = terminal && rmPlayerResults[index] ? ({ WIN: '胜', LOSE: '负', DRAW: '和' }[rmPlayerResults[index]] || rmPlayerResults[index]) : '';
    return '<article class="rm-dr-total ' + (index + 1 === lastSide ? 'is-current ' : '') + (terminal && !seat.active ? 'is-out' : '') + '">'
      + '<strong>' + escHtml(rmPlayerNames[index] || ('玩家 ' + (index + 1))) + '</strong>'
      + '<b>' + (Number(seat.totalScore) || 0) + '<small> 分</small></b>'
      + '<span>' + escHtml((terminal && result ? result + ' · ' : '') + (!seat.active ? '已退出' : '护盾 ' + (seat.shieldAvailable ? '可用' : '已用'))) + '</span></article>';
  }).join('');
  if (logEl) {
    logEl.innerHTML = rmMoves.slice(0, rmIndex).map((move, index) => {
      const roundNumber = Number(move?.[4]) || 1;
      const round = rounds.find(item => Number(item.round) === roundNumber);
      const acted = index + 1;
      const revealed = !!round && rmIndex >= Number(round.revealedAtMoveCount);
      const settled = !!round && Number(round.settledAtMoveCount) >= 0 && rmIndex >= Number(round.settledAtMoveCount);
      const side = Number(move?.[0]) || 0;
      let description = '已提交隐藏行动';
      if (revealed && round && acted <= Number(round.revealedAtMoveCount)) {
        const seat = (round.revealedPlayers || []).find(player => Number(player?.side) === side);
        if (seat && seat.choice >= 0) description = choiceNames[Number(seat.choice)] + ' · 骰点 '
          + [seat.firstDie, seat.secondDie].filter(value => Number(value) > 0).join('+')
          + (Number(seat.pendingScore) > 0 ? ' · 待收 ' + seat.pendingScore : '');
      } else if (settled && round) {
        const seat = (round.settledPlayers || []).find(player => Number(player?.side) === side);
        if (seat && seat.decision >= 3) description = decisionNames[Number(seat.decision)]
          + (seat.push > 0 ? ' · 掷出 ' + seat.push : '')
          + ' · 本轮 +' + (Number(seat.roundScore) || 0) + ' · 总分 ' + (Number(seat.totalScore) || 0);
      } else if (revealed) description = '已提交收分 / 加掷决定';
      return '<div' + (index === rmIndex - 1 ? ' class="is-current"' : '') + '>' + (index + 1) + '. '
        + escHtml(rmPlayerNames[side - 1] || ('玩家 ' + side)) + ' · 第 ' + roundNumber + ' 轮 · ' + escHtml(description) + '</div>';
    }).join('') || '<div>还没有可回放的行动</div>';
    logEl.scrollTop = logEl.scrollHeight;
  }
}

function drawHighCardRecordReplay() {
  const root = rmHighCardReplay;
  const status = document.getElementById('rm-hc-status');
  const playersEl = document.getElementById('rm-hc-players');
  const cardsEl = document.getElementById('rm-hc-cards');
  const roundLabel = document.getElementById('rm-hc-round-label');
  const logEl = document.getElementById('rm-hc-log');
  const setProgress = () => {
    const slider = document.getElementById('rm-slider');
    const stepText = document.getElementById('rm-step-text');
    if (slider) slider.value = rmIndex;
    if (stepText) stepText.textContent = rmIndex + '/' + rmMoves.length;
  };
  setProgress();
  if (!root || !Array.isArray(root.rounds)) {
    if (status) status.textContent = '该局缺少比大小揭晓快照，只能查看行动记录。';
    if (playersEl) playersEl.innerHTML = '';
    if (cardsEl) cardsEl.innerHTML = '';
    if (roundLabel) roundLabel.textContent = '';
    if (logEl) logEl.innerHTML = rmMoves.slice(0, rmIndex).map((mv, i) => '<div>' + (i + 1) + '. ' + escHtml(replayActionText('HIGH_CARD', mv)) + '</div>').join('');
    return;
  }
  const rounds = root.rounds.filter(Boolean);
  const count = Math.max(rmPlayerCount, Number(root.initialHandCounts?.length) || 0, ...rounds.flatMap(r => (r.players || []).map(p => Number(p?.side) || 0)));
  const counts = Array.from({ length: count }, (_, i) => Math.max(0, Number(root.initialHandCounts?.[i]) || 10));
  const scores = Array.from({ length: count }, () => 0);
  const active = Array.from({ length: count }, () => true);
  const submitted = Array.from({ length: count }, () => false);
  let completed = 0, currentRound = 1, lastSide = 0;
  const revealRound = () => {
    const result = rounds[completed];
    if (!result) return false;
    (result.players || []).forEach(seat => {
      const seatSide = Number(seat?.side);
      if (seatSide >= 1 && seatSide <= count) {
        scores[seatSide - 1] += Number(seat.points) || 0;
        active[seatSide - 1] = seat.active !== false;
      }
    });
    completed++;
    submitted.fill(false);
    currentRound++;
    return true;
  };
  for (let i = 0; i < rmIndex; i++) {
    const mv = rmMoves[i];
    if (!Array.isArray(mv)) continue;
    const side = Number(mv[0]) - 1;
    if (side < 0 || side >= count) continue;
    lastSide = side + 1;
    if (Number(mv[1]) === -1) {
      active[side] = false;
      submitted[side] = false;
      // The engine ends immediately when only one active player remains;
      // an already submitted card in that unfinished round stays hidden.
      if (active.filter(Boolean).length > 1 && active.every((on, index) => !on || submitted[index])) revealRound();
      continue;
    }
    counts[side] = Math.max(0, counts[side] - 1);
    submitted[side] = true;
    currentRound = Math.max(currentRound, Number(mv[2]) || currentRound);
    if (active.every((on, index) => !on || submitted[index])) {
      revealRound();
    }
  }
  const terminal = rmIndex === rmMoves.length;
  const revealed = completed > 0 ? rounds[completed - 1] : null;
  if (status) status.textContent = terminal
    ? '终局 · 已揭晓 ' + completed + ' / ' + rounds.length + ' 轮'
    : '第 ' + rmIndex + ' / ' + rmMoves.length + ' 个公开行动 · ' + (completed < rounds.length ? '第 ' + currentRound + ' 轮暗选中' : '等待揭晓');
  if (roundLabel) roundLabel.textContent = revealed ? '第 ' + revealed.round + ' 轮 · ' + revealed.points + ' 分' : '尚未完成一轮';
  if (cardsEl) cardsEl.innerHTML = revealed && Array.isArray(revealed.players)
    ? revealed.players.map(seat => {
        const side = Number(seat.side);
        const card = Number(seat.card);
        const value = Number(seat.effectiveCard);
        const label = seat.active === false ? '已退出' : card >= 0 ? card + (seat.ace ? ' ×2 = ' + value : '') : '未揭晓';
        return '<article class="rm-hc-card ' + (seat.points > 0 ? 'is-winner' : '') + '"><strong>' + escHtml(rmPlayerNames[side - 1] || ('玩家 ' + side)) + '</strong><span>' + escHtml(label) + '</span><small>' + (seat.points > 0 ? '+' + seat.points + ' 分' : '未得分') + '</small></article>';
      }).join('')
    : '<span class="rm-hc-empty">本轮所有暗选提交后才会揭晓牌面</span>';
  if (playersEl) playersEl.innerHTML = Array.from({ length: count }, (_, index) => {
    const result = terminal && rmPlayerResults[index] ? ({ WIN: '胜', LOSE: '负', DRAW: '和' }[rmPlayerResults[index]] || rmPlayerResults[index]) : '';
    return '<article class="rm-hc-player ' + (index + 1 === lastSide ? 'is-current' : '') + '"><div class="rm-hc-player-head"><strong>'
      + escHtml(rmPlayerNames[index] || ('玩家 ' + (index + 1))) + '</strong><span>第 ' + (index + 1) + ' 席</span></div>'
      + '<div class="rm-hc-player-score">' + scores[index] + '<small> 分</small></div><div class="rm-hc-player-meta">'
      + escHtml(active[index] ? (result || counts[index] + ' 张待用') : (result || '已退出')) + '</div></article>';
  }).join('');
  if (logEl) {
    logEl.innerHTML = rmMoves.slice(0, rmIndex).map((mv, i) => '<div' + (i === rmIndex - 1 ? ' class="is-current"' : '') + '>'
      + (i + 1) + '. ' + escHtml(rmPlayerNames[Number(mv?.[0]) - 1] || ('玩家 ' + Number(mv?.[0]))) + ' ' + escHtml(replayActionText('HIGH_CARD', mv)) + '</div>').join('')
      || '<div>还没有可回放的行动</div>';
    logEl.scrollTop = logEl.scrollHeight;
  }
}

/** 按 rmIndex 重建盘面 */
function rmDraw() {
  const m = window.GameModules[rmGameType];
  const cvs = document.getElementById('rm-canvas');
  if (!m || !cvs) return;

  if (rmReplayRounds.length || (rmGameType === 'DICE_RACE' && rmDiceRaceReplay)) {
    const slider = document.getElementById('rm-slider');
    const stepText = document.getElementById('rm-step-text');
    if (slider) slider.value = rmIndex;
    if (stepText) stepText.textContent = rmIndex + '/' + rmMoves.length;
    const buttons = document.getElementById('rm-round-nav')?.children;
    rmReplayRounds.forEach(({start, end}, index) => {
      buttons?.[index]?.setAttribute('aria-current', (start === 0 || rmIndex > start) && rmIndex <= end ? 'step' : 'false');
    });
    if (rmGameType === 'DICE_RACE') drawDiceRaceRecordReplay();
    else drawGemAuctionRecordReplay();
    return;
  }

  if (rmGameType === 'BLACKJACK') {
    drawBlackjackRecordReplay();
    return;
  }

  // 非棋盘玩法：用文字战报代替盘面，{side, action, value} 直接翻译成人话
  if (m.html) {
    if (rmGameType === 'BATTLESHIP') {
      drawBattleshipRecordReplay();
      const slider = document.getElementById('rm-slider');
      if (slider) slider.value = rmIndex;
      const stepText = document.getElementById('rm-step-text');
      if (stepText) stepText.textContent = rmIndex + '/' + rmMoves.length;
      return;
    }
    if (rmGameType === 'DOUDIZHU') {
      drawDoudizhuRecordReplay();
      const sliderDdz = document.getElementById('rm-slider');
      if (sliderDdz) sliderDdz.value = rmIndex;
      const stepTextDdz = document.getElementById('rm-step-text');
      if (stepTextDdz) stepTextDdz.textContent = rmIndex + '/' + rmMoves.length;
      return;
    }
    if (rmGameType === 'UNO') {
      drawUnoRecordReplay();
      const sliderUno = document.getElementById('rm-slider');
      if (sliderUno) sliderUno.value = rmIndex;
      const stepTextUno = document.getElementById('rm-step-text');
      if (stepTextUno) stepTextUno.textContent = rmIndex + '/' + rmMoves.length;
      return;
    }
    if (rmGameType === 'HIGH_CARD' && rmHighCardReplay) {
      drawHighCardRecordReplay();
      return;
    }
    const logEl = document.getElementById('rm-rpg-log');
    if (logEl) {
      const labels = m.actionLabels || [];
      const sides = m.sides || [];
      const lines = [];
      for (let i = 0; i < rmIndex; i++) {
        const mv = rmMoves[i];
        const sideName = sides[mv[0] - 1] ? sides[mv[0] - 1].label + '方' : ('第' + mv[0] + '方');
        const custom = replayActionText(rmGameType, mv);
        const actionName = custom || labels[mv[1]] || ('行动 ' + mv[1]);
        const extra = (!custom && mv[2] > 0) ? '（' + mv[2] + '）' : '';
        lines.push('<div>' + (i + 1) + '. ' + escHtml(sideName) + ' ' + escHtml(actionName) + escHtml(extra) + '</div>');
      }
      logEl.innerHTML = lines.join('') || '<div>还没有可回放的行动</div>';
      logEl.scrollTop = logEl.scrollHeight;
    }
    const slider0 = document.getElementById('rm-slider');
    if (slider0) slider0.value = rmIndex;
    const stepText0 = document.getElementById('rm-step-text');
    if (stepText0) stepText0.textContent = rmIndex + '/' + rmMoves.length;
    return;
  }

  const c2d = cvs.getContext('2d');

  let b = rmInitialBoard ? deepCopyBoard(rmInitialBoard) : m.initialBoard();
  let last = null;
  for (let i = 0; i < rmIndex; i++) {
    const mv = rmMoves[i];
    if (rmGameType === 'FLIGHT_CHESS' && mv[1] < 0) {
      last = null;
      continue;
    }
    if (mv[0] < 0) { last = null; continue; } // 停一手后清除上一手高亮
    if (!m.usePieceValues) {
      b[mv[0]][mv[1]] = mv[2];
    }
    const effects = rmEffects[i];
    if (effects && effects.length) {
      m.applyEffects(b, effects);
    }
    last = [mv[0], mv[1]];
  }

  m.draw(c2d, b, { lastMove: last, winLine: null, myStone: 0, currentTurn: 0, hint: false,
    playerCount: rmPlayerCount, replaying: true,
    replayPlayers: m.replayPlayers ? m.replayPlayers(rmMoves, rmEffects, rmIndex, rmPlayerCount) : null,
    terminalInactiveSides: rmIndex === rmMoves.length ? rmTerminalInactiveSides : null });

  const slider = document.getElementById('rm-slider');
  if (slider) slider.value = rmIndex;
  const stepText = document.getElementById('rm-step-text');
  if (stepText) stepText.textContent = rmIndex + '/' + rmMoves.length;
}

function rmStep(dir) {
  const step = Number(dir);
  if (!Number.isFinite(step)) return;
  rmSeek(rmIndex + Math.trunc(step));
}

function rmSeek(val) {
  const index = Number(val);
  if (!document.getElementById('replay-modal')?.classList.contains('show') || !Number.isFinite(index)) return;
  stopRecordReplayPlayback();
  rmIndex = Math.max(0, Math.min(rmMoves.length, Math.trunc(index)));
  rmDraw();
}

function rmTogglePlay() {
  if (!document.getElementById('replay-modal')?.classList.contains('show') || rmReplayEmpty || rmMoves.length === 0) return;
  const btn = document.getElementById('rm-play-btn');
  if (rmPlaying) {
    stopRecordReplayPlayback();
    return;
  }
  stopRecordReplayPlayback();
  if (rmIndex >= rmMoves.length) {
    rmIndex = 0;
    rmDraw();
  }
  rmPlaying = true;
  if (btn) {
    btn.textContent = '⏸';
    btn.setAttribute('aria-label', '暂停复盘');
  }
  const timer = setInterval(() => {
    // 已排队的旧回调不能推进手动选帧、已关闭或刚换过的记录。
    if (rmTimer !== timer || !rmPlaying || !document.getElementById('replay-modal')?.classList.contains('show')) return;
    if (rmIndex >= rmMoves.length) {
      stopRecordReplayPlayback();
      return;
    }
    rmIndex++;
    rmDraw();
    playStoneSound();
    if (rmIndex >= rmMoves.length) stopRecordReplayPlayback();
  }, RM_SPEED);
  rmTimer = timer;
}

// ============================================================
// 排行榜（分游戏页签）
// ============================================================
// Ranking view and request lifecycle live in js/lobby-leaderboard.js.

// ============================================================
// 初始化
// ============================================================
initGameModule('GOMOKU');
drawBoard();

// 回车加入
function initOpeningChallenge() {
  const opening = document.getElementById('opening');
  if (!opening) return;
  opening.open = !window.matchMedia('(max-width:900px)').matches;
  const art = document.getElementById('opening-art');
  const points = document.getElementById('opening-points');
  const tip = document.getElementById('opening-tip');
  const action = document.getElementById('opening-action');
  const challenge = document.getElementById('opening-challenge');
  challenge.onclick = () => joinGame(true);
  const game = { ...GameModules.GOMOKU, rows: 7, cols: 7, cell: 64, padding: 58 };
  art.width = art.height = game.canvasSize();
  points.style.inset = (game.padding - game.cell / 2) * 100 / art.width + '%';
  const puzzles = [
    { line: [22,23,24,25,26], gap: 26, extra: [16], white: [21,15,17,30,32], hint: '第 4 行，沿着黑子向右看' },
    { line: [8,16,24,32,40], gap: 16, extra: [23,25,31], white: [9,15,17,22,30,33,39], hint: '从 B2 向右下方看，补上断点' },
    { line: [6,12,18,24,30], gap: 18, extra: [9,16,17,22,31,38], white: [5,10,11,15,19,23,25,29,32,37], hint: '从右上角沿斜线向左下方找' }
  ];
  let stage = 0, solved = null, position;
  function winningMove(row, col) {
    for (const [dr, dc] of [[0,1],[1,0],[1,1],[1,-1]]) {
      const winLine = [[row, col]];
      for (const direction of [-1, 1]) {
        for (let step = direction; position[row + step * dr]?.[col + step * dc] === 1; step += direction) {
          winLine.push([row + step * dr, col + step * dc]);
        }
      }
      if (winLine.length >= 5) return { lastMove: [row, col], winLine };
    }
    return null;
  }
  const buttons = [];
  function render() {
    const puzzle = puzzles[stage];
    const coords = index => [Math.floor(index / 7), index % 7];
    position = game.initialBoard();
    buttons.forEach((button, index) => {
      const [row, col] = coords(index);
      const black = puzzle.extra.includes(index) || (puzzle.line.includes(index) && index !== puzzle.gap)
        || (solved && solved.lastMove[0] === row && solved.lastMove[1] === col);
      const stone = black ? 1 : puzzle.white.includes(index) ? 2 : 0;
      position[row][col] = stone;
      button.setAttribute('aria-label', 'ABCDEFG'[col] + (row + 1) + ' ' + ['空位','黑子','白子'][stone]);
    });
    game.draw(art.getContext('2d'), position, solved || {});
    document.getElementById('opening-stage').textContent = `试玩 · ${stage + 1} / ${puzzles.length}`;
    action.textContent = !solved ? '给我提示' : stage === puzzles.length - 1 ? '再玩一次' : '下一关';
    challenge.hidden = !solved || stage !== puzzles.length - 1;
  }
  function select(index) {
    buttons.forEach((button, point) => button.tabIndex = index === point ? 0 : -1);
    buttons[index].focus();
  }
  for (let index = 0; index < 49; index++) {
    const button = document.createElement('button');
    button.type = 'button';
    button.tabIndex = index === 24 ? 0 : -1;
    button.onkeydown = event => {
      const offset = {ArrowUp:-7, ArrowDown:7, ArrowLeft:-1, ArrowRight:1}[event.key];
      if (!offset) return;
      event.preventDefault();
      const next = index + offset;
      if (buttons[next] && Math.abs(next % 7 - index % 7) <= 1) select(next);
    };
    button.onclick = () => {
      if (solved) return;
      select(index);
      if (position[Math.floor(index / 7)][index % 7]) { tip.textContent = '这里已有棋子，请选空位'; return; }
      solved = winningMove(Math.floor(index / 7), index % 7);
      if (!solved) { tip.textContent = '这一步还连不成五，再试试'; return; }
      render();
      tip.textContent = challenge.hidden ? '五子连珠！你赢了' : '三关全胜！选个难度，来一局完整五子棋';
      (challenge.hidden ? action : challenge).focus();
      playStoneSound();
    };
    buttons.push(button);
    points.appendChild(button);
  }
  action.onclick = () => {
    if (!solved) { tip.textContent = puzzles[stage].hint; return; }
    stage = (stage + 1) % puzzles.length;
    solved = null;
    tip.textContent = '执黑，点一个空位连成五子';
    render();
    select(24);
  };
  render();
}
initOpeningChallenge();
document.getElementById('player-name').addEventListener('keydown', e => {
  if (e.key === 'Enter') joinGame();
});

// 加载排行榜 / 战绩 / 最近对局
buildLbTabs();
loadLeaderboard();
loadMyStats();
loadRecentGames();
// 关闭标签页后重新打开：提示用户可以直接恢复上一局座位
try {
  if (localStorage.getItem(SESSION_BACKUP_KEY)) {
    const hintEl = document.getElementById('recovery-hint');
    if (hintEl) {
      hintEl.textContent = '检测到未结束的对局，进入大厅后自动恢复座位';
      hintEl.style.display = '';
    }
  }
} catch (_) {}

// 分享落地页：/?replay=<id> 直接打开对应复盘
try {
  const params = new URLSearchParams(location.search);
  const replayParam = params.get('replay');
  if (replayParam && /^[A-Za-z0-9-]+$/.test(replayParam)) {
    openRecordReplay(replayParam, undefined, parseRecordReplayFrame(params.get('frame')));
  }
} catch (_) {}

document.getElementById('replay-modal')?.addEventListener('cancel', event => {
  event.preventDefault();
  closeRecordReplay();
});
document.getElementById('replay-modal')?.addEventListener('keydown', function (event) {
  if (event.key !== 'Tab') return;
  const focusable = [...this.querySelectorAll('button:not(:disabled), input:not(:disabled)')]
    .filter(node => node.getClientRects().length > 0);
  const first = focusable[0], last = focusable.at(-1);
  const wrap = event.shiftKey ? document.activeElement === first : document.activeElement === last;
  if (wrap) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
  }
});

setInterval(loadLeaderboard, 30000); // 30 秒刷新
setInterval(loadOnlineStats, 30000);
setInterval(function () {
  // 大厅看等待人数、等待房中看同玩法还有谁在等；对局中不必轮询
  if (gameState === 'LOBBY' || gameState === 'WAITING') loadMatchOverview();
}, 10000);
setInterval(function () {
  // 大厅可见时才刷新战绩，避免在棋局中无谓请求
  if (gameState === 'LOBBY') {
    loadMyStats();
    loadRecentGames();
  }
}, 30000);
setInterval(function () {
  // 公告变化不频繁，一分钟拉一次即可；局中不拉
  if (gameState === 'LOBBY') loadAnnouncements();
}, 60000);
setInterval(function () {
  // 活动可能被管理员随时暂停/结束，大厅保持一分钟内的同步
  if (gameState === 'LOBBY') loadEvents();
}, 60000);


/** 展示邀请链接上下文；真正是否可加入由服务端房号校验决定。 */
function renderInviteLanding(code, gameType) {
  const panel = document.getElementById('invite-landing');
  if (!panel) return;
  const game = GameModules[gameType];
  const label = game ? game.name : (GAME_TYPE_LABEL[gameType] || gameType || '游戏');
  const gameEl = document.getElementById('invite-game-name');
  const roomEl = document.getElementById('invite-room-code');
  if (gameEl) gameEl.textContent = label;
  if (roomEl) roomEl.textContent = code.replace(/^ROOM-/, '');
  panel.hidden = false;
}

function hideInviteLanding() {
  const panel = document.getElementById('invite-landing');
  if (panel) panel.hidden = true;
}

/** 邀请链接下的退出入口：不自动进房，按普通大厅流程继续。 */
function cancelPendingInvite() {
  pendingJoinCode = '';
  pendingInviteContext = null;
  inviteJoinPending = false;
  hideInviteLanding();
  const input = document.getElementById('join-code');
  if (input) input.value = '';
  try {
    const url = new URL(location.href);
    url.searchParams.delete('room');
    url.searchParams.delete('game');
    history.replaceState({}, '', url.pathname + url.search + url.hash);
  } catch (_) {}
  setLoginStatus('已取消邀请，将按普通大厅进入');
}

// 邀请链接：/?room=ABC123 → 预填房号，登录成功后自动进房
(function () {
  try {
    const params = new URLSearchParams(location.search);
    const requestedType = params.get('game');
    if (requestedType && GameModules[requestedType]) {
      selectedGameType = requestedType;
      selectedCategory = 'ALL';
    }
    const code = normalizeRoomCode(params.get('room') || '');
    if (!code) return;
    pendingJoinCode = code;
    pendingInviteContext = { code: code, gameType: selectedGameType };
    renderInviteLanding(code, selectedGameType);
    const input = document.getElementById('join-code');
    if (input) input.value = code.replace(/^ROOM-/, '');
  } catch (e) {
    // 旧浏览器不支持 URLSearchParams：忽略，不影响手动输入
  }
})();


let unoChoice = null;
const UNO_COLOURS = ['红 ◆', '黄 ●', '绿 ▲', '蓝 ■'];

function unoCardMarkup(card, interactive, disabled, selected) {
  const colour = card.color >= 0 ? UNO_COLOURS[card.color] : '四色';
  const face = card.value <= 9 ? String(card.value) : ({ 10: '跳过', 11: '反转', 12: '+2', 13: '万能', 14: '+4' }[card.value] || '?');
  const detail = card.value === 0 ? '轮转手牌' : card.value === 7 ? '交换手牌' : card.color < 0 ? '选择颜色' : '同色 / 同数';
  const tag = interactive ? 'button' : 'div';
  return '<' + tag + ' class="uno-card' + (selected ? ' is-selected' : '') + '" data-colour="' + card.color + '"'
    + (interactive ? ' type="button" data-uno-index="' + card.index + '" aria-label="打出 ' + escHtml(colour + ' ' + face) + '"' + (disabled ? ' disabled' : '') : ' aria-label="顶牌 ' + escHtml(colour + ' ' + face) + '"')
    + '><span>' + escHtml(colour) + '</span><strong>' + escHtml(face) + '</strong><small>' + detail + '</small></' + tag + '>';
}

function submitUnoCard(index, targetSide, targetIndex) {
  const view = rpgView, mine = view?.players?.find(p => p.side === myStone);
  const card = mine?.hand?.find(c => c.index === index);
  if (currentGameType !== 'UNO' || gameState !== 'PLAYING' || currentTurn !== myStone
      || myId === 'SPECTATOR' || mine?.active === false || view?.over || !card?.playable) return;
  if (card.color < 0 && (targetSide !== 1 || !Number.isInteger(targetIndex) || targetIndex < 0 || targetIndex > 3)) return;
  if (card.value === 7 && mine.hand.length > 1 && (targetSide !== 2 || !view.players.some(p => p.side === targetIndex && p.side !== myStone && p.active !== false))) return;
  unoChoice = null;
  send({ type: 'MOVE', action: index, ...(targetSide ? { targetSide, targetIndex } : {}), moveSeq });
  renderUnoPanel();
}

function renderUnoPanel() {
  const topEl = document.getElementById('uno-top'), playersEl = document.getElementById('uno-players'), handEl = document.getElementById('uno-hand'), logEl = document.getElementById('uno-log'), drawBtn = document.getElementById('uno-draw'), drawEndBtn = document.getElementById('uno-draw-end'), catchBtn = document.getElementById('uno-catch');
  if (!topEl || !playersEl || !handEl || !logEl) return;
  const v = rpgView;
  const choiceEl = document.getElementById('uno-choice'), discardEl = document.getElementById('uno-discard');
  if (!v || !v.players) { unoChoice = null; topEl.textContent = '等待开始…'; playersEl.innerHTML = ''; handEl.innerHTML = ''; logEl.innerHTML = ''; if (choiceEl) choiceEl.hidden = true; if (discardEl) discardEl.innerHTML = ''; return; }
  const mine = v.players.find(p => p.side === myStone);
  const myTurn = gameState === 'PLAYING' && !v.over && currentTurn === myStone && myId !== 'SPECTATOR' && !!mine && mine.active !== false;
  const unoPending = v.unoPendingSide === myStone;
  const drawnPending = v.drawnPendingSide === myStone;
  let statusText;
  if (v.over) statusText = '本局结束';
  else if (drawnPending) statusText = '摸到了可出的牌：只能打出新摸到的这张，或结束摸牌';
  else if (unoPending) statusText = '你只剩 1 张牌，请喊 UNO';
  else if (v.unoCatchable && v.unoPendingSide !== myStone) statusText = '有人忘了喊 UNO，可以抓牌';
  else statusText = (myTurn ? '你的回合' : '轮到 ' + ((v.players.find(p => p.side === v.turn) || {}).name || ('第 ' + v.turn + ' 方')))
    + ' · 顶牌：' + (v.top?.label || '—')
    + (v.pendingDraw ? ' · 需摸 ' + v.pendingDraw + ' 张' : '')
    + (v.discardLeft ? ' · 弃牌 ' + v.discardLeft : '')
    + (v.direction < 0 ? ' · 逆时针' : ' · 顺时针');
  topEl.textContent = statusText;
  if (discardEl && v.top) discardEl.innerHTML = unoCardMarkup(v.top, false);
  const colourEl = document.getElementById('uno-colour');
  if (colourEl) colourEl.textContent = '当前颜色 · ' + (UNO_COLOURS[v.activeColor] || '—') + (v.direction < 0 ? ' · 逆时针 ↶' : ' · 顺时针 ↷');
  playersEl.innerHTML = v.players.map(p => '<div class="uno-seat' + (p.side === v.turn && !v.over && p.active !== false ? ' is-turn' : '') + (p.active === false ? ' is-out' : '') + '"><span>' + p.side + ' 号 · ' + escHtml(p.name) + (p.side === myStone ? '（你）' : '') + '</span><strong>' + p.handCount + '<small> 张</small></strong><small>' + (p.active === false ? '已退出' : p.side === v.turn && !v.over ? '行动中' : p.handCount === 1 ? '剩一张！' : '等待回合') + (p.score ? ' · ' + p.score + '分' : '') + '</small></div>').join('');
  const hand = (mine && mine.hand) || [];
  const choiceVersion = roomId + ':' + actionVersion + ':' + moveSeq;
  if (unoChoice && (!myTurn || unoChoice.version !== choiceVersion || !hand.some(c => c.index === unoChoice.index && c.playable))) unoChoice = null;
  handEl.innerHTML = hand.map(c => unoCardMarkup(c, true, !myTurn || !c.playable, unoChoice?.index === c.index)).join('');
  handEl.querySelectorAll('[data-uno-index]').forEach(el => el.addEventListener('click', () => {
    const index = Number(el.dataset.unoIndex), card = hand.find(c => c.index === index);
    if (!card?.playable || !myTurn) return;
    if (card.color < 0 || card.value === 7 && hand.length > 1) {
      unoChoice = { index, version: choiceVersion };
      renderUnoPanel();
      choiceEl?.querySelector('button')?.focus({ preventScroll: true });
      choiceEl?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    } else submitUnoCard(index);
  }));
  if (choiceEl) {
    choiceEl.hidden = !unoChoice;
    choiceEl.innerHTML = '';
    if (unoChoice) {
      const selected = hand.find(c => c.index === unoChoice.index);
      const wild = selected.color < 0;
      choiceEl.innerHTML = '<p>' + (wild ? '万能牌 · 选择接下来的颜色' : '7 换手 · 选择一位仍在场的玩家，交换全部手牌') + '</p><div class="uno-choice-options">'
        + (wild ? UNO_COLOURS.map((label, colour) => '<button type="button" class="uno-colour-option" data-colour="' + colour + '" data-uno-target="' + colour + '">' + label + '</button>').join('')
          : v.players.filter(p => p.side !== myStone && p.active !== false).map(p => '<button type="button" data-uno-target="' + p.side + '">' + p.side + ' 号 · ' + escHtml(p.name) + ' · ' + p.handCount + ' 张</button>').join(''))
        + '<button type="button" id="uno-cancel-choice">取消</button></div>';
      const cancel = () => { const index = unoChoice?.index; unoChoice = null; renderUnoPanel(); handEl.querySelector('[data-uno-index="' + index + '"]')?.focus({ preventScroll: true }); };
      choiceEl.querySelector('#uno-cancel-choice').onclick = cancel;
      choiceEl.onkeydown = event => { if (event.key === 'Escape') { event.preventDefault(); cancel(); } };
      choiceEl.querySelectorAll('[data-uno-target]').forEach(button => button.onclick = () => {
        if (unoChoice?.version !== roomId + ':' + actionVersion + ':' + moveSeq) { unoChoice = null; renderUnoPanel(); return; }
        submitUnoCard(unoChoice.index, wild ? 1 : 2, Number(button.dataset.unoTarget));
      });
    }
  }
  const handHint = document.getElementById('uno-hand-hint');
  if (handHint) handHint.textContent = !mine ? '观战中 · 其他玩家的手牌保密' : mine.active === false ? '你已退出本局' : drawnPending ? '你的手牌 · 只有新摸到的牌可以打出' : unoPending ? '请先喊 UNO，再继续游戏' : '你的手牌 · 亮起的牌可以打出';
  if (drawBtn) { drawBtn.disabled = !myTurn || !v.canDraw; drawBtn.textContent = v.pendingDraw ? '接受罚摸 ' + v.pendingDraw + ' 张' : '摸一张'; }
  if (drawEndBtn) drawEndBtn.disabled = !myTurn || !v.canEndDraw;
  const unoButton = document.getElementById('uno-call'); if (unoButton) unoButton.disabled = !myTurn || !v.canCallUno;
  if (catchBtn) catchBtn.disabled = gameState !== 'PLAYING' || !v.canCatchUno || myId === 'SPECTATOR' || !mine || mine.active === false;
  const hint = document.getElementById('uno-hint');
  if (hint) hint.textContent = v.pendingDraw ? '+2 / +4 可叠加，也可以接受累计罚摸；有当前颜色的牌时不能出 +4。' : '0 轮转 · 7 换手 · 最后一张直接获胜；剩一张时记得喊 UNO。';
  logEl.innerHTML = (v.log || []).map(line => '<div>' + escHtml(line) + '</div>').join('');
}
document.getElementById('player-name').value = readPreference('gomoku_name', '');
restoreAccount();
startFriendsPolling();
const soundButton = document.getElementById('sound-toggle');
soundButton.textContent = '音效 ' + (soundEnabled ? '开' : '关');
soundButton.setAttribute('aria-pressed', String(soundEnabled));
document.addEventListener('pointerdown', () => { if (audioCtx?.state === 'suspended') audioCtx.resume(); }, { passive: true });

let coachAvailable = false;
fetch('/api/coach').then(r => r.json()).then(data => {
  coachAvailable = data.available;
  document.getElementById('coach-status').textContent = data.available
    ? '点击后，将当前可见局势发送给管理员配置的模型服务。' : '管理员尚未启用大模型讲解。';
  document.getElementById('coach-button').disabled = !data.available;
}).catch(() => { document.getElementById('coach-status').textContent = '导师服务暂不可用'; });
async function requestCoach() {
  const button = document.getElementById('coach-button');
  const answer = document.getElementById('coach-answer');
  if (!mySessionId) { answer.textContent = '请先加入房间'; return; }
  button.disabled = true; answer.textContent = '正在分析当前可见局势…';
  try {
    const response = await fetch('/api/coach', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionId: mySessionId }) });
    const data = await response.json(); answer.textContent = data.message;
  } catch (_) { answer.textContent = '讲解暂不可用，请稍后重试'; }
  finally { button.disabled = !coachAvailable; }
}











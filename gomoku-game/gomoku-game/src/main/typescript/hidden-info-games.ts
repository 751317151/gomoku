// Hidden-information renderers for Battleship and Liar's Dice.
/* Hidden-information game renderers used by GameModules.render. Keep these function names global. */

interface LiarsDicePlayerView {
  side: number;
  name: string;
  diceCount: number;
  active: boolean;
  departed: boolean;
  dice?: DiceFace[];
}

interface LiarsDiceRevealPlayer {
  side: number;
  name: string;
  dice: DiceFace[];
}

interface LiarsDiceReveal {
  round: number;
  quantity: number;
  face: DiceFace;
  bidder: number;
  challenger: number;
  actual: number;
  loser: number;
  remaining: number;
  players: LiarsDiceRevealPlayer[];
}

interface LiarsDiceView {
  kind: 'LIARS_DICE';
  turn: number;
  over: boolean;
  winner?: number | null;
  round: number;
  totalDice: number;
  quantity: number;
  face: number;
  bidder: number;
  canBid: boolean;
  canChallenge: boolean;
  legalBids: number[];
  players: LiarsDicePlayerView[];
  lastReveal?: LiarsDiceReveal | null;
  log: string[];
}

type BattleshipGridCell = -1 | 0 | 1 | 2 | 3 | 4;
type BattleshipGrid = BattleshipGridCell[][];
type DiceFace = 1 | 2 | 3 | 4 | 5 | 6;
type BattleshipPlacement = [row: number, col: number, orientation: 1 | 2];
type BattleshipPhase = 'DEPLOY' | 'FIRE' | 'OVER';

interface BattleshipPlayerView {
  side: number;
  name: string;
  active: boolean;
  placedCount: number;
  shipsRemaining: number;
  sunkShips?: boolean[];
  hitsReceived: number;
  shotsMade: number;
}

interface BattleshipActionView {
  kind: string;
  row: number;
  col: number;
  sunk?: string | null;
}

interface BattleshipView {
  kind: 'BATTLESHIP';
  phase: BattleshipPhase;
  turn: number;
  over: boolean;
  winner?: number | null;
  placementRound: number;
  nextShipIndex: number;
  nextShipLength: number;
  fleetLengths: number[];
  actionRound: number;
  lastAction?: BattleshipActionView | null;
  players: BattleshipPlayerView[];
  shots: Record<string, BattleshipGrid>;
  ownGrid?: BattleshipGrid;
  legalPlacements?: BattleshipPlacement[];
  enemyFleet?: BattleshipGrid;
  revealedFleets?: Record<string, BattleshipGrid>;
  log: string[];
}

interface BattleshipPendingPlacement {
  row: number;
  col: number;
  orientation: 1 | 2;
  shipIndex: number;
  placedCount: number;
}

declare function sendAction(action: number): void;

function hiddenRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hiddenNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function hiddenInteger(value: unknown): value is number {
  return hiddenNumber(value) && Number.isInteger(value);
}

function hiddenDiceFace(value: unknown): value is DiceFace {
  return value === 1 || value === 2 || value === 3 || value === 4 || value === 5 || value === 6;
}

function hiddenStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item === 'string');
}

function liarsDicePlayer(value: unknown): value is LiarsDicePlayerView {
  if (!hiddenRecord(value) || !hiddenInteger(value.side) || typeof value.name !== 'string'
      || !hiddenInteger(value.diceCount) || typeof value.active !== 'boolean' || typeof value.departed !== 'boolean') return false;
  return (value.dice === undefined || (Array.isArray(value.dice)
    && value.dice.every(hiddenDiceFace)))
    && (value.dice === undefined || value.dice.length === value.diceCount);
}

function liarsDiceReveal(value: unknown): value is LiarsDiceReveal {
  if (!hiddenRecord(value) || !['round', 'quantity', 'bidder', 'challenger', 'actual', 'loser', 'remaining']
      .every(key => hiddenInteger(value[key])) || !hiddenDiceFace(value.face) || !Array.isArray(value.players)) return false;
  return value.players.every(player => hiddenRecord(player) && hiddenInteger(player.side)
    && typeof player.name === 'string' && Array.isArray(player.dice)
    && player.dice.every(hiddenDiceFace));
}

function liarsDiceView(value: unknown): LiarsDiceView | null {
  if (!hiddenRecord(value) || value.kind !== 'LIARS_DICE' || !hiddenInteger(value.turn)
      || typeof value.over !== 'boolean' || !(value.winner === undefined || value.winner === null || hiddenInteger(value.winner))
      || !['round', 'totalDice', 'quantity', 'face', 'bidder'].every(key => hiddenInteger(value[key]))
      || typeof value.canBid !== 'boolean' || typeof value.canChallenge !== 'boolean'
      || !Array.isArray(value.legalBids) || !value.legalBids.every(hiddenInteger)
      || !Array.isArray(value.players) || !value.players.every(liarsDicePlayer)
      || !(value.lastReveal === undefined || value.lastReveal === null || liarsDiceReveal(value.lastReveal)) || !hiddenStringArray(value.log)) return null;
  return value as unknown as LiarsDiceView;
}

function battleshipGrid(value: unknown): value is BattleshipGrid {
  return Array.isArray(value) && value.length === 10 && value.every(row => Array.isArray(row)
    && row.length === 10 && row.every(cell => hiddenInteger(cell) && cell >= -1 && cell <= 4));
}

function battleshipPlayer(value: unknown): value is BattleshipPlayerView {
  return hiddenRecord(value) && hiddenInteger(value.side) && typeof value.name === 'string'
    && typeof value.active === 'boolean' && hiddenInteger(value.placedCount)
    && hiddenInteger(value.shipsRemaining) && hiddenInteger(value.hitsReceived) && hiddenInteger(value.shotsMade);
}

function battleshipSunkShips(value: unknown): value is boolean[] {
  return Array.isArray(value) && value.length === 5 && value.every(ship => typeof ship === 'boolean');
}

function battleshipPlacement(value: unknown): value is BattleshipPlacement {
  return Array.isArray(value) && value.length === 3 && hiddenInteger(value[0]) && value[0] >= 0 && value[0] < 10
    && hiddenInteger(value[1]) && value[1] >= 0 && value[1] < 10
    && (value[2] === 1 || value[2] === 2);
}

function battleshipView(value: unknown): BattleshipView | null {
  if (!hiddenRecord(value) || value.kind !== 'BATTLESHIP'
      || (value.phase !== 'DEPLOY' && value.phase !== 'FIRE' && value.phase !== 'OVER')
      || !hiddenInteger(value.turn) || typeof value.over !== 'boolean'
      || !(value.winner === undefined || value.winner === null || hiddenInteger(value.winner))
      || !['placementRound', 'nextShipIndex', 'nextShipLength', 'actionRound'].every(key => hiddenInteger(value[key]))
      || !Array.isArray(value.fleetLengths) || value.fleetLengths.length !== 5 || !value.fleetLengths.every(hiddenInteger)
      || !Array.isArray(value.players) || !value.players.every(battleshipPlayer)
      || !hiddenRecord(value.shots) || !battleshipGrid(value.shots['1']) || !battleshipGrid(value.shots['2'])
      || !hiddenStringArray(value.log)) return null;
  if (value.ownGrid !== undefined && !battleshipGrid(value.ownGrid)) return null;
  if (value.enemyFleet !== undefined && !battleshipGrid(value.enemyFleet)) return null;
  if (value.legalPlacements !== undefined && (!Array.isArray(value.legalPlacements)
      || !value.legalPlacements.every(battleshipPlacement))) return null;
  if (value.revealedFleets !== undefined && (!hiddenRecord(value.revealedFleets)
      || !battleshipGrid(value.revealedFleets['1']) || !battleshipGrid(value.revealedFleets['2']))) return null;
  if (value.lastAction !== undefined && value.lastAction !== null && (!hiddenRecord(value.lastAction) || typeof value.lastAction.kind !== 'string'
      || !hiddenInteger(value.lastAction.row) || !hiddenInteger(value.lastAction.col)
      || !(value.lastAction.sunk === undefined || value.lastAction.sunk === null || typeof value.lastAction.sunk === 'string'))) return null;
  return value as unknown as BattleshipView;
}

function hiddenElement<T extends HTMLElement>(id: string): T | null {
  return document.getElementById(id) as T | null;
}

// 叫注先在本地选择，确认才发送；每次服务器版本变化都丢弃旧选择。
let liarsDiceSelection = { key: '', quantity: 0, face: 0 };
function liarsDie(face: number): string {
  const pipsByFace: Record<number, number[]> = {1:[5], 2:[1,9], 3:[1,5,9], 4:[1,3,7,9], 5:[1,3,5,7,9], 6:[1,3,4,6,7,9]};
  const pips = pipsByFace[face] || [];
  return '<span class="ld-die" data-face="' + face + '" role="img" aria-label="' + face + ' 点">'
    + Array.from({length:9}, (_, i) => '<i' + (pips.includes(i + 1) ? ' class="is-lit"' : '') + '></i>').join('') + '</span>';
}
function renderLiarsDicePanel() {
  const roundEl = hiddenElement<HTMLElement>('ld-round'), totalEl = hiddenElement<HTMLElement>('ld-total');
  const bidEl = hiddenElement<HTMLElement>('ld-bid'), statusEl = hiddenElement<HTMLElement>('ld-status');
  const playersEl = hiddenElement<HTMLElement>('ld-players'), handEl = hiddenElement<HTMLElement>('ld-hand');
  const quantityEl = hiddenElement<HTMLSelectElement>('ld-quantity'), facesEl = hiddenElement<HTMLElement>('ld-faces');
  const submit = hiddenElement<HTMLButtonElement>('ld-submit'), challenge = hiddenElement<HTMLButtonElement>('ld-challenge');
  const revealEl = hiddenElement<HTMLElement>('ld-reveal'), logEl = hiddenElement<HTMLElement>('ld-log');
  if (!roundEl || !totalEl || !bidEl || !statusEl || !playersEl || !handEl || !quantityEl || !facesEl
      || !submit || !challenge || !revealEl || !logEl) return;
  const v = liarsDiceView(rpgView);
  if (!v) {
    roundEl.textContent = '等待开局'; totalEl.textContent = '';
    bidEl.textContent = '还没有人叫注'; statusEl.textContent = '入座后，每人将获得 5 颗私有骰子';
    playersEl.innerHTML = ''; handEl.innerHTML = ''; logEl.innerHTML = ''; facesEl.innerHTML = '';
    quantityEl.innerHTML = ''; quantityEl.disabled = true; submit.disabled = true; challenge.disabled = true;
    revealEl.hidden = true; revealEl.innerHTML = ''; liarsDiceSelection.key = '';
    return;
  }
  const spectator = myId === 'SPECTATOR';
  const me = spectator ? undefined : v.players.find(p => p.side === myStone);
  const nameOf = (side: number): string => v.players.find(p => p.side === side)?.name || ('玩家' + side);
  const myTurn = gameState === 'PLAYING' && !v.over && !spectator && !!me?.active && v.turn === myStone;
  const legal = myTurn && v.canBid ? v.legalBids : [];
  const key = [roomId, myStone, gameState, actionVersion, moveSeq, v.round, v.turn, v.quantity, v.face].join(':');
  if (liarsDiceSelection.key !== key) liarsDiceSelection = { key, quantity: legal.length ? Math.floor(legal[0] / 10) : 0, face: 0 };
  const selection = liarsDiceSelection;
  roundEl.textContent = '第 ' + v.round + ' 轮'; totalEl.textContent = '全桌 ' + v.totalDice + ' 颗骰';
  bidEl.innerHTML = v.over ? '<span>本局结束 · 最后留场者获胜</span>' : v.bidder ? '<strong>' + v.quantity + '</strong><span>个</span>' + liarsDie(v.face)
    + '<span>' + v.face + ' 点</span><small>' + escHtml(nameOf(v.bidder)) + ' 的叫注</small>' : '<span>新一轮 · 等待首次叫注</span>';
  statusEl.textContent = v.over ? v.winner === undefined || v.winner === null ? '本局结束 · 无人留场' : '本局结束 · ' + nameOf(v.winner) + ' 留到最后'
    : spectator ? '观战中 · 当前骰子不公开，开盅后可查看上一轮'
    : !me?.active ? (me?.departed ? '你已退出本局' : '你的骰子已用完，本局淘汰') + ' · 仍可观看其他玩家'
    : myTurn ? (v.canBid ? '轮到你：先选数量与点数，再确认叫注' + (v.canChallenge ? '；也可直接开盅质疑' : '') : '已到最高叫注，请开盅质疑')
    : '等待 ' + nameOf(v.turn) + ' 加注或开盅';
  playersEl.innerHTML = v.players.map(p => '<article class="ld-seat' + (p.side === myStone && !spectator ? ' is-you' : '')
    + (!p.active ? ' is-out' : '') + (p.side === v.turn && !v.over ? ' is-turn' : '') + '" data-side="' + p.side + '">'
    + '<span>' + escHtml(p.name) + (p.side === myStone && !spectator ? '（你）' : '') + '</span><strong>' + p.diceCount + '<small> 颗骰</small></strong><em>'
    + (p.departed ? '已退出' : !p.active ? '已淘汰' : v.over ? (p.side === v.winner ? '最后留场 · 获胜' : '已结束') : p.side === v.turn ? '行动中' : '等待') + '</em></article>').join('');
  handEl.innerHTML = me && Array.isArray(me.dice) && me.dice.length ? me.dice.map(liarsDie).join('')
    : '<p class="ld-empty">' + (spectator ? '观战只显示各席数量，不能查看当前骰盅。' : '当前没有在手骰子。') + '</p>';
  const quantities = [...new Set(legal.map(action => Math.floor(action / 10)))];
  quantityEl.innerHTML = quantities.map(q => '<option value="' + q + '">' + q + '</option>').join('');
  quantityEl.value = String(selection.quantity); quantityEl.disabled = !quantities.length;
  const renderChoices = () => {
    facesEl.innerHTML = Array.from({length:6}, (_, i) => {
      const f = i + 1, allowed = legal.includes(selection.quantity * 10 + f);
      return '<button type="button" data-ld-face="' + f + '" aria-label="选择 ' + f + ' 点" aria-pressed="' + (selection.face === f) + '"'
        + (allowed ? '' : ' disabled') + '>' + liarsDie(f) + '<small>' + f + ' 点</small></button>';
    }).join('');
    submit.disabled = !legal.includes(selection.quantity * 10 + selection.face);
    submit.textContent = submit.disabled ? '请选择叫注点数' : '确认叫注 ' + selection.quantity + ' 个 ' + selection.face + ' 点';
    facesEl.querySelectorAll<HTMLButtonElement>('[data-ld-face]').forEach(button => button.onclick = () => {
      selection.face = Number(button.dataset.ldFace); renderChoices();
      facesEl.querySelector<HTMLButtonElement>('[data-ld-face="' + selection.face + '"]')?.focus({preventScroll:true});
    });
  };
  quantityEl.onchange = () => {
    selection.quantity = Number(quantityEl.value);
    if (!legal.includes(selection.quantity * 10 + selection.face)) selection.face = 0;
    renderChoices();
  };
  renderChoices();
  submit.onclick = () => {
    const action = selection.quantity * 10 + selection.face;
    if (!submit.disabled && legal.includes(action)) sendAction(action);
  };
  challenge.disabled = !myTurn || !v.canChallenge;
  challenge.textContent = v.canChallenge ? '开盅质疑 ' + v.quantity + ' 个 ' + v.face + ' 点' : '开盅质疑';
  challenge.onclick = () => { if (!challenge.disabled) sendAction(0); };
  const reveal = v.lastReveal;
  revealEl.hidden = !reveal;
  revealEl.innerHTML = reveal ? '<div class="ld-reveal-head"><h3>第 ' + reveal.round + ' 轮 · 开盅结果</h3><b>' + reveal.face + ' 点共有 ' + reveal.actual + ' 个</b></div>'
    + '<p>' + escHtml(nameOf(reveal.challenger)) + ' 质疑 ' + escHtml(nameOf(reveal.bidder)) + ' 的「' + reveal.quantity + ' 个 ' + reveal.face + ' 点」：'
    + (reveal.actual >= reveal.quantity ? '叫注成立' : '叫注不成立') + '。' + escHtml(nameOf(reveal.loser)) + ' 失去 1 颗骰'
    + (reveal.remaining ? '，剩余 ' + reveal.remaining + ' 颗。' : '，本局淘汰。') + '</p><small>'
    + (v.over ? '以下为终局开盅时的骰子。' : '以下仅为上一轮的骰子；本轮在场玩家已重新摇骰。') + '</small><div class="ld-reveal-cups">'
    + reveal.players.map(p => '<div><span>' + escHtml(p.name) + '</span><div class="ld-dice">' + p.dice.map(liarsDie).join('') + '</div></div>').join('') + '</div>' : '';
  logEl.innerHTML = (v.log || []).map(line => '<div>' + escHtml(line) + '</div>').join(''); logEl.scrollTop = logEl.scrollHeight;
}

// 战舰舰位仅由服务端按席位返回；对手海域只渲染公开的命中/未命中记录。
let battleshipOrientation: 1 | 2 = 1;
let battleshipPendingPlacement: BattleshipPendingPlacement | null = null;
let battleshipPlacementSubmitting = false;
function renderBattleshipPanel() {
  const phaseEl = hiddenElement<HTMLElement>('bs-phase');
  const ownEl = hiddenElement<HTMLElement>('bs-own-grid');
  const targetEl = hiddenElement<HTMLElement>('bs-target-grid');
  const turnEl = hiddenElement<HTMLElement>('bs-turn');
  const hintEl = hiddenElement<HTMLElement>('bs-hint');
  const toolsEl = hiddenElement<HTMLElement>('bs-deploy-tools');
  const fleetStatusEl = hiddenElement<HTMLElement>('bs-fleet-status');
  const shipLabelEl = hiddenElement<HTMLElement>('bs-ship-label');
  const orientationBtn = hiddenElement<HTMLButtonElement>('bs-orientation');
  const confirmEl = hiddenElement<HTMLButtonElement>('bs-deploy-confirm');
  const cancelEl = hiddenElement<HTMLButtonElement>('bs-deploy-cancel');
  const randomEl = hiddenElement<HTMLButtonElement>('bs-random');
  const lastActionEl = hiddenElement<HTMLElement>('bs-last-action');
  const logEl = hiddenElement<HTMLElement>('bs-log');
  if (!phaseEl || !ownEl || !targetEl || !turnEl || !hintEl || !toolsEl || !fleetStatusEl
      || !shipLabelEl || !orientationBtn || !confirmEl || !cancelEl || !randomEl || !lastActionEl || !logEl) return;
  const v = battleshipView(rpgView);
  if (!v) {
    battleshipPendingPlacement = null;
    battleshipPlacementSubmitting = false;
    toolsEl.hidden = true;
    confirmEl.hidden = true; confirmEl.disabled = true;
    cancelEl.hidden = true; cancelEl.disabled = true;
    phaseEl.textContent = '等待舰队情报';
    turnEl.textContent = '加入房间后开始部署';
    hintEl.textContent = '双方舰队位置互相保密。';
    ownEl.innerHTML = ''; targetEl.innerHTML = '';
    fleetStatusEl.innerHTML = '';
    return;
  }
  const spectator = myId === 'SPECTATOR' || myStone <= 0;
  const mine = v.players?.find(player => player.side === myStone);
  const waiting = v.phase === 'DEPLOY' && !spectator && (mine?.placedCount || 0) > (v.placementRound || 0);
  if (!mine || v.phase !== 'DEPLOY' || waiting || (battleshipPendingPlacement
    && (battleshipPendingPlacement.shipIndex !== Number(v.nextShipIndex)
      || Number(mine.placedCount || 0) > battleshipPendingPlacement.placedCount))) {
    battleshipPendingPlacement = null;
    battleshipPlacementSubmitting = false;
  }
  const myTurn = v.phase === 'FIRE' && !v.over && !spectator && v.turn === myStone;
  const shipNames = ['航母','战列舰','巡洋舰','潜艇','驱逐舰'];
  phaseEl.textContent = v.phase === 'DEPLOY' ? '舰队部署 · ' + (v.placementRound + 1) + ' / 5'
    : v.phase === 'OVER' ? '战斗结束' : '交战中 · 回合 ' + Math.max(1, Math.floor((v.log || []).filter(line => line.includes('射击')).length / 2) + 1);
  const acting = v.players?.find(player => player.side === v.turn);
  turnEl.textContent = v.phase === 'DEPLOY'
    ? spectator ? '观战 · 双方正在秘密布舰' : waiting ? '已就位 · 等待对手完成当前部署' : '双方同时部署，不会泄露舰位'
    : v.over ? (spectator ? '终局舰队已公开' : '双方舰队现已公开，可复盘战况')
      : spectator ? '观战 · ' + (acting?.name || '玩家') + ' 正在搜索' : myTurn ? '轮到你搜索敌方海域' : '等待 ' + (acting?.name || '对手') + ' 行动';
  toolsEl.hidden = v.phase !== 'DEPLOY' || spectator || waiting;
  const nextIndex = Number(v.nextShipIndex);
  shipLabelEl.textContent = '部署 ' + (shipNames[nextIndex] || '舰船')
    + ' · ' + (v.nextShipLength || 0) + ' 格';
  orientationBtn.textContent = '方向：' + (battleshipOrientation === 1 ? '横向 →' : '纵向 ↓');
  orientationBtn.setAttribute('aria-pressed', String(battleshipOrientation === 2));
  orientationBtn.disabled = battleshipPlacementSubmitting;
  orientationBtn.onclick = () => {
    if (battleshipPlacementSubmitting) return;
    battleshipOrientation = battleshipOrientation === 1 ? 2 : 1;
    battleshipPendingPlacement = null;
    renderBattleshipPanel();
  };

  const placements = v.legalPlacements || [];
  const canPlace = v.phase === 'DEPLOY' && !waiting && !spectator && gameState === 'PLAYING';
  const isLegalPlacement = (position: BattleshipPendingPlacement | null): boolean => !!position && placements.some(candidate => candidate[0] === position.row
    && candidate[1] === position.col && candidate[2] === position.orientation);
  if (battleshipPendingPlacement && !isLegalPlacement(battleshipPendingPlacement)) {
    battleshipPendingPlacement = null;
    battleshipPlacementSubmitting = false;
  }
  const choosePlacement = (position: BattleshipPlacement): void => {
    if (!canPlace || !position || battleshipPlacementSubmitting) return;
    battleshipPendingPlacement = {
      row: position[0], col: position[1], orientation: position[2],
      shipIndex: nextIndex, placedCount: Number(mine?.placedCount || 0)
    };
    renderBattleshipPanel();
  };
  randomEl.disabled = !canPlace || !placements.length || battleshipPlacementSubmitting;
  randomEl.onclick = () => {
    const options = placements.filter(position => position[2] === battleshipOrientation);
    const pool = options.length ? options : placements;
    if (!pool.length) return;
    const position = pool[Math.floor(Math.random() * pool.length)];
    battleshipOrientation = position[2];
    choosePlacement(position);
    if (battleshipPendingPlacement) confirmEl.focus();
  };
  confirmEl.hidden = !canPlace || !battleshipPendingPlacement;
  confirmEl.disabled = !canPlace || !battleshipPendingPlacement || battleshipPlacementSubmitting;
  confirmEl.onclick = () => {
    const position = battleshipPendingPlacement;
    if (!canPlace || !position || !isLegalPlacement(position) || battleshipPlacementSubmitting) return;
    battleshipPlacementSubmitting = true;
    sendBattleshipMove(100, position.row, position.col, position.orientation, position.shipIndex);
    renderBattleshipPanel();
  };
  cancelEl.hidden = !canPlace || !battleshipPendingPlacement;
  cancelEl.disabled = !canPlace || !battleshipPendingPlacement || battleshipPlacementSubmitting;
  cancelEl.onclick = () => {
    if (battleshipPlacementSubmitting) return;
    battleshipPendingPlacement = null;
    renderBattleshipPanel();
    randomEl.focus();
  };

  const ownGrid = v.ownGrid || null;
  const publicShots = v.shots;
  const revealedFleets = v.revealedFleets || null;
  const revealedGrid = (fleet: BattleshipGrid | undefined, incomingShots: BattleshipGrid | undefined): BattleshipGrid | null => fleet
    ? fleet.map((row, r) => row.map((cell, c) => incomingShots?.[r]?.[c] === 2 ? 2 : incomingShots?.[r]?.[c] === 1 ? 3 : cell >= 0 ? 1 : 0))
    : null;
  const publicFleetOne = revealedFleets?.['1'];
  const ownFinalFleet = !spectator && revealedFleets?.[String(myStone)];
  const incoming = ownGrid || (spectator
    ? (v.phase === 'OVER' ? revealedGrid(publicFleetOne, publicShots['2'])
      : Array.from({length:10}, (_, row) => Array.from({length:10}, (_, col) => (publicShots['2']?.[row]?.[col] || 0) === 2 ? 2 : (publicShots['2']?.[row]?.[col] || 0) === 1 ? 3 : 0)))
    : (ownFinalFleet ? revealedGrid(ownFinalFleet, publicShots[String(3 - myStone)]) : null));
  const enemyShots = publicShots[String(spectator ? 1 : myStone)] || Array.from({length:10}, () => Array(10).fill(0));
  const enemyFleet = v.enemyFleet || revealedFleets?.[String(spectator ? 2 : 3 - myStone)];
  const previewCells = new Set();
  if (battleshipPendingPlacement && isLegalPlacement(battleshipPendingPlacement)) {
    for (let offset = 0; offset < Number(v.nextShipLength || 0); offset++) {
      const row = battleshipPendingPlacement.row + (battleshipPendingPlacement.orientation === 2 ? offset : 0);
      const col = battleshipPendingPlacement.col + (battleshipPendingPlacement.orientation === 1 ? offset : 0);
      previewCells.add(row + ',' + col);
    }
  }
  const enemyBoard = Array.from({length:10}, (_, row) => Array.from({length:10}, (_, col) => {
    if (enemyShots[row]?.[col] === 2) return 2;
    if (enemyShots[row]?.[col] === 1) return 3;
    return enemyFleet && enemyFleet[row]?.[col] >= 0 ? 1 : 0;
  }));
  const renderGrid = (element: HTMLElement, grid: BattleshipGrid | null, label: string, clickable: boolean, placementGrid: boolean): void => {
    let html = '<span class="bs-axis bs-corner" aria-hidden="true"></span>';
    for (let col = 0; col < 10; col++) html += '<span class="bs-axis" aria-hidden="true">' + (col + 1) + '</span>';
    for (let row = 0; row < 10; row++) {
      html += '<span class="bs-axis" aria-hidden="true">' + String.fromCharCode(65 + row) + '</span>';
      for (let col = 0; col < 10; col++) {
        const value = grid?.[row]?.[col] || 0;
        const legal = placementGrid && placements.some(position => position[0] === row && position[1] === col && position[2] === battleshipOrientation);
        const pending = placementGrid && previewCells.has(row + ',' + col);
        const className = 'bs-cell' + (value === 1 ? ' has-ship' : '') + (value === 2 ? ' is-hit' : '')
          + (value === 3 ? ' is-miss' : '') + (legal ? ' is-legal' : '') + (pending ? ' is-preview' : '');
        const state = value === 1 ? '舰船' : value === 2 ? '命中' : value === 3 ? '未命中' : '未发现';
        const accessibleState = state + (pending ? '，待确认舰位' : '');
        const enabled = placementGrid ? clickable && legal : clickable && value === 0;
        html += '<button type="button" class="' + className + '" data-row="' + row + '" data-col="' + col + '"'
          + ' role="gridcell" aria-label="' + label + ' ' + String.fromCharCode(65 + row) + (col + 1) + '，' + accessibleState + '"'
          + (enabled ? '' : ' disabled') + '>' + (value === 2 ? '✦' : value === 3 ? '·' : value === 1 ? '◆' : '') + '</button>';
      }
    }
    element.innerHTML = html;
    if (placementGrid) element.querySelectorAll<HTMLButtonElement>('.bs-cell.is-legal').forEach(cell => {
      const clearPreview = () => element.querySelectorAll('.bs-cell.is-preview').forEach(part => part.classList.remove('is-preview'));
      const preview = () => {
        if (battleshipPendingPlacement) return;
        clearPreview();
        for (let offset = 0; offset < Number(v.nextShipLength || 0); offset++) {
          const row = Number(cell.dataset.row) + (battleshipOrientation === 2 ? offset : 0);
          const col = Number(cell.dataset.col) + (battleshipOrientation === 1 ? offset : 0);
          element.querySelector('.bs-cell[data-row="' + row + '"][data-col="' + col + '"]')?.classList.add('is-preview');
        }
      };
      cell.onpointerenter = preview;
      cell.onfocus = preview;
      cell.onpointerleave = () => { if (!battleshipPendingPlacement) clearPreview(); };
      cell.onblur = () => { if (!battleshipPendingPlacement) clearPreview(); };
      cell.onclick = () => {
        choosePlacement([Number(cell.dataset.row), Number(cell.dataset.col), battleshipOrientation]);
        if (battleshipPendingPlacement) confirmEl.focus();
      };
    });
    else if (label === '敌方') element.querySelectorAll<HTMLButtonElement>('.bs-cell:not(:disabled)').forEach(cell => cell.onclick = () => {
      sendBattleshipMove(0, Number(cell.dataset.row), Number(cell.dataset.col));
    });
  };
  if (spectator) {
    ownEl.closest('.battleship-sea')?.querySelector('h3')?.replaceChildren(document.createTextNode((v.players[0]?.name || '玩家一') + ' 的海域'));
    targetEl.closest('.battleship-sea')?.querySelector('h3')?.replaceChildren(document.createTextNode((v.players[1]?.name || '玩家二') + ' 的海域'));
    renderGrid(ownEl, incoming, '玩家一', false, false);
    renderGrid(targetEl, enemyBoard, '玩家二', false, false);
  } else {
    ownEl.closest('.battleship-sea')?.querySelector('h3')?.replaceChildren(document.createTextNode('我的海域'));
    targetEl.closest('.battleship-sea')?.querySelector('h3')?.replaceChildren(document.createTextNode('搜索海域'));
    renderGrid(ownEl, incoming, '己方', canPlace && !battleshipPlacementSubmitting, canPlace);
    renderGrid(targetEl, enemyBoard, '敌方', myTurn, false);
  }
  ownEl.closest('.battleship-sea')?.classList.toggle('is-active', canPlace);
  targetEl.closest('.battleship-sea')?.classList.toggle('is-active', myTurn);

  fleetStatusEl.innerHTML = v.players.map(player => {
    const you = !spectator && player.side === myStone;
    const sunkShips = battleshipSunkShips(player.sunkShips) ? player.sunkShips : null;
    const placedCount = Number.isFinite(Number(player.placedCount)) ? Number(player.placedCount) : 0;
    const title = shipNames.map((name, index) => {
      const status = sunkShips === null ? '未知' : sunkShips[index] ? '已沉'
        : index < placedCount ? (v.phase === 'DEPLOY' ? '已部署' : '在航') : '待部署';
      const stateClass = sunkShips === null ? 'is-unknown' : sunkShips[index] ? 'is-sunk' : index < placedCount ? 'is-afloat' : 'is-pending';
      return '<span class="bs-fleet-ship ' + stateClass + '" data-side="' + Number(player.side) + '" data-ship-index="' + index
        + '" aria-label="' + name + '：' + status + '">' + name + ' · ' + status + '</span>';
    }).join('');
    return '<article class="bs-fleet-player' + (you ? ' is-you' : '') + '" data-side="' + Number(player.side) + '"><div><strong>' + escHtml(player.name)
      + (you ? '（你）' : '') + '</strong><span>' + (v.phase === 'DEPLOY' ? player.placedCount + ' / 5 艘已部署'
        : player.shipsRemaining + ' 艘在航 · ' + player.hitsReceived + ' 次命中') + '</span></div><div class="bs-fleet-ships">' + title + '</div></article>';
  }).join('');
  hintEl.textContent = v.phase === 'DEPLOY'
    ? waiting ? '舰位已锁定，等对手完成同一艘舰船的部署。' : spectator ? '舰队部署期间不会公开任何船只位置。'
      : battleshipPlacementSubmitting ? '部署请求已发送，等待服务器确认。'
        : battleshipPendingPlacement ? '已预览舰位；确认后才会提交，取消可重新选择。'
          : '选择格子作为舰首；舰身将沿当前方向延伸。确认后才会秘密部署。'
    : v.phase === 'OVER' ? spectator ? '最终舰队布局已经公开。' : '你的舰队显示在左侧；右侧可回看敌方舰位与全部射击结果。'
      : spectator ? '观战期间只能看到射击结果，舰队位置仍然保密。'
        : myTurn ? '选择敌方海域的未搜索格开火。' : '等待对手行动；你可以查看己方海域受击位置。';
  if (waiting && document.activeElement === confirmEl) hintEl.focus();
  const event = v.lastAction;
  lastActionEl.textContent = event?.kind === 'HIT'
    ? '命中 · ' + String.fromCharCode(65 + event.row) + (event.col + 1) + (event.sunk ? ' · 击沉 ' + event.sunk : '')
    : event?.kind === 'MISS' ? '落空 · ' + String.fromCharCode(65 + event.row) + (event.col + 1)
      : event?.kind === 'DEPLOYED' ? '舰船已秘密部署' : event?.kind === 'FORFEIT' ? '对局因离场结束' : '雷达待命';
  logEl.innerHTML = v.log.map(line => '<div>' + escHtml(line) + '</div>').join('');
}

function sendBattleshipMove(action: 0 | 100, row: number, col: number, orientation?: 1 | 2, shipIndex?: number): void {
  if (gameState !== 'PLAYING' || currentGameType !== 'BATTLESHIP' || myStone <= 0 || myId === 'SPECTATOR') return;
  const message: {type: string; action: number; row: number; col: number; moveSeq: number; targetSide?: number; targetIndex?: number} = {type:'MOVE', action, row, col, moveSeq};
  if (orientation) { message.targetSide = orientation; message.targetIndex = shipIndex; }
  send(message);
}

function resetBattleshipPendingPlacement() {
  if (currentGameType !== 'BATTLESHIP' || battleshipView(rpgView)?.phase !== 'DEPLOY') return;
  battleshipPlacementSubmitting = false;
  renderBattleshipPanel();
  const confirm = hiddenElement<HTMLButtonElement>('bs-deploy-confirm');
  if (battleshipPendingPlacement && confirm && !confirm.hidden && !confirm.disabled) {
    confirm.focus({ preventScroll: true });
  }
}

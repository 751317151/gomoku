type BlackjackRank = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13;
type BlackjackSuit = 0 | 1 | 2 | 3;
type BlackjackResult = -1 | 0 | 1;

interface BlackjackCard {
  hidden?: boolean;
  rank?: BlackjackRank;
  suit?: BlackjackSuit;
  suitLabel?: string;
  label?: string;
}

interface BlackjackPlayer {
  side: number;
  name: string;
  total: number;
  lowTotal?: number;
  soft?: boolean;
  cards?: BlackjackCard[];
  left?: boolean;
  busted?: boolean;
  blackjack?: boolean;
  stood?: boolean;
  result?: BlackjackResult;
}

interface BlackjackView {
  kind: 'BLACKJACK';
  over: boolean;
  turn: number;
  canHit: boolean;
  dealerVisibleTotal: number;
  dealerTotal?: number;
  dealerBlackjack?: boolean;
  dealerSoft?: boolean;
  dealer?: BlackjackCard[];
  players: BlackjackPlayer[];
  log?: string[];
}

interface BlackjackPending {
  key: string;
  socket: WebSocket;
  action: 0 | 1;
  timedOut: boolean;
  timer?: ReturnType<typeof setTimeout>;
}

let blackjackPending: BlackjackPending | null = null;
let blackjackNotice = '';

function blackjackRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function blackjackRank(value: unknown): value is BlackjackRank {
  return Number.isInteger(value) && typeof value === 'number' && value >= 1 && value <= 13;
}

function blackjackSuit(value: unknown): value is BlackjackSuit {
  return Number.isInteger(value) && typeof value === 'number' && value >= 0 && value <= 3;
}

function blackjackResult(value: unknown): value is BlackjackResult {
  return value === -1 || value === 0 || value === 1;
}

function isBlackjackCard(value: unknown): value is BlackjackCard {
  return blackjackRecord(value) && (value.hidden === undefined || typeof value.hidden === 'boolean')
    && (value.rank === undefined || blackjackRank(value.rank))
    && (value.suit === undefined || blackjackSuit(value.suit))
    && (value.suitLabel === undefined || typeof value.suitLabel === 'string')
    && (value.label === undefined || typeof value.label === 'string');
}

function isBlackjackPlayer(value: unknown): value is BlackjackPlayer {
  if (!blackjackRecord(value) || typeof value.side !== 'number' || typeof value.name !== 'string'
      || typeof value.total !== 'number') return false;
  return (value.cards === undefined || (Array.isArray(value.cards) && value.cards.every(isBlackjackCard)))
    && (value.left === undefined || typeof value.left === 'boolean')
    && (value.busted === undefined || typeof value.busted === 'boolean')
    && (value.blackjack === undefined || typeof value.blackjack === 'boolean')
    && (value.stood === undefined || typeof value.stood === 'boolean')
    && (value.result === undefined || blackjackResult(value.result));
}

function blackjackView(value: unknown): BlackjackView | null {
  if (!blackjackRecord(value) || value.kind !== 'BLACKJACK' || typeof value.over !== 'boolean'
      || typeof value.turn !== 'number' || typeof value.canHit !== 'boolean'
      || typeof value.dealerVisibleTotal !== 'number' || !Array.isArray(value.players)
      || !value.players.every(isBlackjackPlayer)
      || (value.dealer !== undefined && (!Array.isArray(value.dealer) || !value.dealer.every(isBlackjackCard)))) return null;
  return value as unknown as BlackjackView;
}

function resetBlackjackAction(): void {
  if (blackjackPending?.timer) clearTimeout(blackjackPending.timer);
  blackjackPending = null;
  blackjackNotice = '';
}

function blackjackActionKey(): string {
  return roomId + ':' + myStone + ':' + actionVersion;
}

function blackjackReady(): boolean {
  const view = blackjackView(rpgView);
  return currentGameType === 'BLACKJACK' && gameState === 'PLAYING' && myId !== 'SPECTATOR'
    && myStone > 0 && ws?.readyState === WebSocket.OPEN && !!view && !view.over && view.turn === myStone && view.canHit;
}

function submitBlackjackAction(action: 0 | 1): void {
  if (!blackjackReady()) return;
  if (blackjackPending && (!blackjackPending.timedOut || blackjackPending.action !== action)) return;
  const key = blackjackActionKey();
  const socket = ws;
  if (!socket) return;
  if (blackjackPending?.timer) clearTimeout(blackjackPending.timer);
  const pending: BlackjackPending = { key, socket, action, timedOut: false };
  blackjackPending = pending;
  blackjackNotice = '';
  pending.timer = setTimeout(() => {
    if (blackjackPending !== pending) return;
    if (blackjackActionKey() !== key || ws !== socket || !blackjackReady()) {
      resetBlackjackAction();
      return;
    }
    pending.timedOut = true;
    blackjackNotice = '尚未收到确认。可重试同一动作；确认前暂不能改选。';
    renderBlackjackPanel();
  }, 6000);
  try {
    send({ type: 'MOVE', action });
  } catch (_) {
    resetBlackjackAction();
    blackjackNotice = '发送失败，请在连接恢复后重试。';
  }
  renderBlackjackPanel();
}

function handleBlackjackError(): void {
  if (currentGameType !== 'BLACKJACK' || !blackjackPending) return;
  resetBlackjackAction();
  blackjackNotice = '操作未被接受，请核对当前牌面后再选择。';
  renderBlackjackPanel();
}

function renderBlackjackPanel(): void {
  const panel = document.getElementById('blackjack-panel');
  const view = blackjackView(rpgView);
  if (!panel || !view) return;
  if (blackjackPending && (blackjackPending.key !== blackjackActionKey() || view.over || view.turn !== myStone)) resetBlackjackAction();
  const mine = view.players.find(player => player.side === myStone);
  const turn = view.players.find(player => player.side === view.turn);
  const ready = blackjackReady();
  document.getElementById('bj-status')!.textContent = view.over ? '本局结束 · 每人独立对庄家结算'
    : turn ? '轮到 ' + turn.name + ' 行动' : '庄家结算中…';
  document.getElementById('bj-dealer')!.textContent = view.over
    ? '庄家 ' + view.dealerTotal + ' 点' + (view.dealerBlackjack ? ' · 黑杰克' : view.dealerTotal! > 21 ? ' · 爆牌' : view.dealerSoft ? ' · 软点数' : '')
    : '明牌 ' + view.dealerVisibleTotal + ' 点 · 另有一张暗牌';
  const cardHtml = (card: BlackjackCard): string => card.hidden
    ? '<div class="bj-card hidden" aria-label="庄家暗牌">?</div>'
    : '<div class="bj-card ' + (card.suit === 1 || card.suit === 2 ? 'red' : '') + '" aria-label="' + escHtml(card.suitLabel || '' + (card.label || '')) + '"><span>' + escHtml(card.label || '') + '</span><small>' + escHtml(card.suitLabel || '') + '</small></div>';
  document.getElementById('bj-dealer-cards')!.innerHTML = (view.dealer || []).map(cardHtml).join('');
  document.getElementById('bj-players')!.innerHTML = view.players.map(player => {
    const state = player.left ? '已离场 · 判负' : player.busted ? '爆牌' : player.blackjack ? '黑杰克 · 自动停牌'
      : player.stood ? '已停牌' : !view.over && player.side === view.turn ? '正在行动' : '等待回合';
    const result = view.over ? '<strong class="bj-result">' + (player.result! > 0 ? '胜' : player.result === 0 ? '平' : '负') + '</strong>' : '';
    return '<section class="bj-player ' + (player.side === myStone ? 'is-you ' : '') + (player.busted || player.left ? 'is-busted ' : '') + (!view.over && player.side === view.turn ? 'is-turn' : '') + '" data-side="' + player.side + '">'
      + '<div class="bj-player-head"><b>' + escHtml(player.name) + (player.side === myStone ? '（你）' : '') + '</b>' + result + '</div>'
      + '<div class="bj-points">' + player.total + '<small> 点' + (player.soft ? ' · 软 ' + player.lowTotal + ' / ' + player.total : '') + '</small></div>'
      + '<div class="bj-hand">' + (player.cards || []).map(cardHtml).join('') + '</div>'
      + '<span class="bj-seat-status">' + state + '</span></section>';
  }).join('');
  const hit = document.getElementById('bj-hit') as HTMLButtonElement;
  const stand = document.getElementById('bj-stand') as HTMLButtonElement;
  const actions: Array<{ button: HTMLButtonElement; action: 0 | 1; label: string }> = [
    { button: hit, action: 0, label: '要牌' },
    { button: stand, action: 1, label: '停牌' }
  ];
  for (const { button, action, label } of actions) {
    button.disabled = !ready || (blackjackPending !== null && (!blackjackPending.timedOut || blackjackPending.action !== action));
    button.textContent = blackjackPending?.action === action ? (blackjackPending.timedOut ? '重试' + label : '确认中…') : label;
  }
  document.getElementById('bj-actions')!.setAttribute('aria-busy', String(blackjackPending !== null && !blackjackPending.timedOut));
  document.getElementById('bj-hint')!.textContent = blackjackNotice || (view.over ? '庄家已亮牌。查看每席胜负，或再来一局。'
    : !mine ? '观战中 · 暗牌在全桌行动完成后揭晓'
      : ws?.readyState !== WebSocket.OPEN ? '连接恢复中 · 暂停操作，等待同步牌面'
        : mine.left ? '你已离场，本席判负；其他玩家继续'
          : mine.busted ? '你已爆牌，本席判负；其他玩家继续'
            : mine.stood ? (mine.blackjack ? '起手黑杰克！已自动停牌，等待庄家揭晓。' : '你已停牌，等待其他玩家完成行动。')
              : blackjackPending ? '正在确认' + (blackjackPending.action === 0 ? '要牌' : '停牌') + '，请稍候'
                : ready ? (mine.soft ? '软 ' + mine.total + '：A 暂算 11，超点时自动改算 1。'
                  : '硬 ' + mine.total + (mine.total <= 11 ? '：下一张不会直接爆牌；停牌后不能再要牌。' : '：继续要牌可能爆牌，停牌后不能再要牌。')) : '等待 ' + (turn?.name || '其他玩家') + ' 行动');
  const log = document.getElementById('bj-log')!;
  log.innerHTML = (view.log || []).map(line => '<div>' + escHtml(line) + '</div>').join('');
  log.scrollTop = log.scrollHeight;
}

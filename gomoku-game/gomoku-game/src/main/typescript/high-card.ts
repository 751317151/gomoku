type HighCardCard = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
type HighCardChoice = -1 | HighCardCard;

interface HighCardDraft {
  card: HighCardCard;
  ace: boolean;
}

interface HighCardPending {
  context: string;
  socket: WebSocket;
  timedOut: boolean;
  timer?: ReturnType<typeof setTimeout>;
}

interface HighCardSeatView {
  side: number;
  name: string;
  score: number;
  active: boolean;
  answered: boolean;
  aceAvailable: boolean;
  hand?: HighCardCard[];
  choice?: HighCardChoice;
  aceChoice?: boolean;
  lastChoice?: HighCardChoice;
  lastAce?: boolean;
  lastEffectiveChoice?: number;
}

interface HighCardRoundSeatView {
  side: number;
  active: boolean;
  card: HighCardChoice;
  effectiveCard: number;
  ace: boolean;
  points: number;
}

interface HighCardRoundView {
  round: number;
  points: number;
  players: HighCardRoundSeatView[];
}

interface HighCardView {
  kind: 'HIGH_CARD';
  round: number;
  roundPoints: number;
  over: boolean;
  players: HighCardSeatView[];
  log?: string[];
  roundResults?: HighCardRoundView[];
}

let highCardDraft: HighCardDraft | null = null;
let highCardPending: HighCardPending | null = null;
let highCardContext = '';
let highCardNotice = '';

function highCardRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function highCardNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function highCardCard(value: unknown): value is HighCardCard {
  return highCardNumber(value) && Number.isInteger(value) && value >= 1 && value <= 10;
}

function highCardChoice(value: unknown): value is HighCardChoice {
  return value === -1 || highCardCard(value);
}

function isHighCardSeat(value: unknown): value is HighCardSeatView {
  if (!highCardRecord(value)) return false;
  const validHand = value.hand === undefined || (Array.isArray(value.hand)
    && value.hand.every(highCardCard));
  return highCardNumber(value.side) && typeof value.name === 'string' && highCardNumber(value.score)
    && typeof value.active === 'boolean' && typeof value.answered === 'boolean'
    && typeof value.aceAvailable === 'boolean' && validHand
    && (value.choice === undefined || highCardChoice(value.choice))
    && (value.aceChoice === undefined || typeof value.aceChoice === 'boolean')
    && (value.lastChoice === undefined || highCardChoice(value.lastChoice))
    && (value.lastAce === undefined || typeof value.lastAce === 'boolean')
    && (value.lastEffectiveChoice === undefined || (highCardNumber(value.lastEffectiveChoice)
      && Number.isInteger(value.lastEffectiveChoice) && value.lastEffectiveChoice >= -1 && value.lastEffectiveChoice <= 20));
}

function isHighCardRoundSeat(value: unknown): value is HighCardRoundSeatView {
  return highCardRecord(value) && highCardNumber(value.side) && typeof value.active === 'boolean'
    && highCardChoice(value.card) && highCardNumber(value.effectiveCard)
    && Number.isInteger(value.effectiveCard) && value.effectiveCard >= -1 && value.effectiveCard <= 20
    && typeof value.ace === 'boolean' && highCardNumber(value.points);
}

function isHighCardRound(value: unknown): value is HighCardRoundView {
  return highCardRecord(value) && highCardNumber(value.round) && highCardNumber(value.points)
    && Array.isArray(value.players) && value.players.every(isHighCardRoundSeat);
}

function highCardView(value: unknown): HighCardView | null {
  if (!highCardRecord(value) || value.kind !== 'HIGH_CARD'
      || !highCardNumber(value.round) || !highCardNumber(value.roundPoints)
      || typeof value.over !== 'boolean' || !Array.isArray(value.players)
      || !value.players.every(isHighCardSeat)
      || !value.players.every(player => player.side === myStone
        || (player.hand === undefined && player.choice === undefined && player.aceChoice === undefined))
      || (value.log !== undefined && (!Array.isArray(value.log) || !value.log.every(line => typeof line === 'string')))
      || (value.roundResults !== undefined && (!Array.isArray(value.roundResults) || !value.roundResults.every(isHighCardRound)))) {
    return null;
  }
  return value as unknown as HighCardView;
}

function resetHighCardChoice(): void {
  if (highCardPending?.timer) clearTimeout(highCardPending.timer);
  highCardDraft = null;
  highCardPending = null;
  highCardContext = '';
  highCardNotice = '';
}

function highCardKey(): string {
  const round = highCardRecord(rpgView) ? rpgView.round : undefined;
  return [roomId, myStone, round, actionVersion].join(':');
}

function highCardReady(): boolean {
  return currentGameType === 'HIGH_CARD' && gameState === 'PLAYING'
    && highCardView(rpgView)?.over !== true && myId !== 'SPECTATOR' && ws?.readyState === WebSocket.OPEN;
}

function handleHighCardError(message: unknown): void {
  if (!highCardPending || currentGameType !== 'HIGH_CARD' || !highCardRecord(message)
      || (message.roomId && message.roomId !== roomId) || message.message !== '无效落子') return;
  if (highCardPending.timer) clearTimeout(highCardPending.timer);
  highCardPending = null;
  highCardNotice = '本次暗选未被接受，请核对手牌后重新确认。';
  renderHighCardPanel();
}

function submitHighCardChoice(): void {
  const view = highCardView(rpgView);
  const mine = view?.players.find(player => player.side === myStone);
  if (!highCardReady() || !mine?.active || mine.answered || highCardContext !== highCardKey()) return;
  if (highCardPending && !highCardPending.timedOut) return;
  if (!highCardDraft || !mine.hand?.includes(highCardDraft.card) || (highCardDraft.ace && !mine.aceAvailable)) return;
  const context = highCardKey();
  const socket = ws;
  if (!socket) return;
  if (highCardPending?.timer) clearTimeout(highCardPending.timer);
  const pending: HighCardPending = { context, socket, timedOut: false };
  highCardPending = pending;
  highCardNotice = '';
  pending.timer = setTimeout(() => {
    if (highCardPending !== pending) return;
    if (highCardKey() !== context || ws !== socket || !highCardReady()) {
      resetHighCardChoice();
      return;
    }
    pending.timedOut = true;
    highCardNotice = '尚未收到确认。可重试同一暗选，或等待重连核对；确认前不能改牌。';
    renderHighCardPanel();
  }, 6000);
  const message = highCardDraft.ace
    ? { type: 'MOVE', action: 100, targetSide: 1, targetIndex: highCardDraft.card }
    : { type: 'MOVE', action: highCardDraft.card };
  try {
    send(message);
  } catch (_) {
    if (pending.timer) clearTimeout(pending.timer);
    highCardPending = null;
    highCardNotice = '连接暂不可用，暗选未发送。请在连接恢复后重新选择。';
  }
  renderHighCardPanel();
}

function renderHighCardPanel(): void {
  const panel = document.getElementById('high-card-panel');
  if (!panel) return;
  const active = document.activeElement;
  const focused = active instanceof HTMLElement && panel.contains(active) ? active : null;
  const focusId = focused?.id;
  const focusCard = focused?.dataset.card;
  const historyOpen = panel.querySelector<HTMLDetailsElement>('#hc-history')?.open;
  const view = highCardView(rpgView);
  if (!view) {
    resetHighCardChoice();
    panel.innerHTML = '<div class="table-intro">♠<h2>比大小</h2><p>2–8 人 · 同时暗选 · 五轮定胜负</p><p>邀请朋友，或添加电脑填满座位。</p></div>';
    return;
  }
  const key = highCardKey();
  const mine = view.players.find(player => player.side === myStone);
  if (highCardContext !== key) {
    resetHighCardChoice();
    highCardContext = key;
  }
  if (mine?.answered || !mine?.active || view.over) {
    if (highCardPending?.timer) clearTimeout(highCardPending.timer);
    highCardPending = null;
    highCardDraft = null;
    highCardNotice = '';
  }
  const ready = highCardReady() && !!mine?.active && !mine.answered;
  const editable = ready && !highCardPending;
  const status = view.over ? '本局已结束 · 查看各轮揭晓与得分'
    : !mine ? '观战中 · 所有暗选与王牌将在整轮结束后一起揭晓'
      : !mine.active ? '你已退出本局，可以继续观战'
        : !highCardReady() ? '连接恢复中 · 暂停选牌，重连后核对本轮状态'
          : mine.answered ? '已暗选 ' + mine.choice + (mine.aceChoice ? ' × 2 = ' + (mine.choice || 0) * 2 + '（王牌）' : '') + ' · 等待其余玩家'
            : highCardPending ? '正在确认暗选 · 请等待服务端回应' : '先选手牌，再确认暗选；提交后本轮不能更改';
  panel.innerHTML = '<div class="table-heading"><span>THE CARD TABLE</span><h2>比大小 <small>第 ' + view.round + ' / 5 轮</small></h2><p>'
    + (view.roundPoints === 2 ? '决胜轮 · 最大牌得 2 分' : '本轮最大牌得 1 分') + ' · 并列均得分</p></div>'
    + '<div class="table-seats">' + view.players.map(player => '<div class="table-seat ' + (player.side === myStone ? 'is-you ' : '') + (!player.active ? 'is-out' : '') + '">'
      + '<span>' + player.side + ' 号 · ' + escHtml(player.name) + (player.side === myStone ? '（你）' : '') + '</span><strong>' + player.score + '<small> 分</small></strong>'
      + '<span>' + (!player.active ? '已退出' : view.over ? '已结算' : player.answered ? '已暗选' : '正在选牌') + '</span>'
      + '<span>' + (player.aceAvailable ? '王牌未公开使用' : '王牌已使用') + '</span>'
      + ((player.lastChoice ?? 0) > 0 ? '<span>上轮 ' + player.lastChoice + (player.lastAce ? ' × 2 = ' + player.lastEffectiveChoice : '') + '</span>' : '') + '</div>').join('') + '</div>'
    + '<section class="hc-choice" aria-label="本轮暗选"><p id="hc-status" class="hand-caption" role="status" tabindex="-1">' + escHtml(status) + '</p>'
    + '<div class="high-card-hand" role="group" aria-label="你的剩余手牌">' + (mine?.hand || []).map(card => '<button type="button" class="number-card" data-card="' + card + '" aria-pressed="' + (highCardDraft?.card === card) + '" '
      + (!editable ? 'disabled ' : '') + 'aria-label="选择手牌 ' + card + '"><span>♠</span>' + card + '</button>').join('') + '</div>'
    + (mine && mine.active && !view.over && !mine.answered ? '<div class="hc-preview" id="hc-preview" aria-live="polite">'
      + (highCardDraft ? '<small>仅自己可见 · 尚未揭晓</small><strong>' + highCardDraft.card + (highCardDraft.ace ? ' × 2 = ' + highCardDraft.card * 2 : '') + '</strong><span>' + (highCardDraft.ace ? '消耗本局唯一一次王牌' : '普通暗选 · 保留王牌') + '</span>'
        : '<span>选择手牌可预览牌值；王牌可将这张牌翻倍。</span>') + '</div><div class="hc-actions">'
      + '<button type="button" id="hc-ace" aria-pressed="' + !!highCardDraft?.ace + '" ' + (!editable || !highCardDraft || !mine.aceAvailable ? 'disabled' : '') + '>' + (!mine.aceAvailable ? '王牌已用完' : highCardDraft?.ace ? '取消王牌翻倍' : '加用王牌 ×2') + '</button>'
      + '<button type="button" id="hc-cancel" ' + (!editable || !highCardDraft ? 'disabled' : '') + '>取消选择</button>'
      + '<button type="button" id="hc-confirm" ' + (!ready || !highCardDraft || (highCardPending !== null && !highCardPending.timedOut) ? 'disabled' : '') + '>' + (highCardPending?.timedOut ? '重试同一暗选' : highCardPending ? '正在确认…' : '确认暗选') + '</button></div>' : '')
    + '<p id="hc-notice" role="status">' + escHtml(highCardNotice) + '</p></section>'
    + renderHighCardHistory(view, historyOpen)
    + '<details class="hc-log"><summary>对局日志</summary><div class="table-log">' + (view.log || []).map(line => '<p>' + escHtml(line) + '</p>').join('') + '</div></details>';
  panel.querySelectorAll<HTMLButtonElement>('[data-card]').forEach(button => button.onclick = () => {
    if (!highCardReady() || highCardPending || highCardContext !== highCardKey()) return;
    const card = Number(button.dataset.card);
    if (!highCardCard(card)) return;
    highCardDraft = { card, ace: !!highCardDraft?.ace && mine?.aceAvailable === true };
    highCardNotice = '';
    renderHighCardPanel();
  });
  const ace = panel.querySelector<HTMLButtonElement>('#hc-ace');
  const cancel = panel.querySelector<HTMLButtonElement>('#hc-cancel');
  const confirm = panel.querySelector<HTMLButtonElement>('#hc-confirm');
  if (ace) ace.onclick = () => {
    if (highCardDraft && editable && highCardKey() === key) {
      highCardDraft.ace = !highCardDraft.ace;
      renderHighCardPanel();
    }
  };
  if (cancel) cancel.onclick = () => {
    const card = highCardDraft?.card;
    highCardDraft = null;
    highCardNotice = '';
    renderHighCardPanel();
    panel.querySelector<HTMLButtonElement>('[data-card="' + card + '"]')?.focus({ preventScroll: true });
  };
  if (confirm) confirm.onclick = submitHighCardChoice;
  panel.onkeydown = event => {
    if (event.key === 'Escape' && editable && highCardDraft) {
      event.preventDefault();
      cancel?.click();
    }
  };
  const restore = focusCard ? panel.querySelector<HTMLElement>('[data-card="' + focusCard + '"]')
    : focusId ? panel.querySelector<HTMLElement>('#' + focusId) : null;
  if (focused) (restore && !(restore instanceof HTMLButtonElement && restore.disabled)
    ? restore : panel.querySelector<HTMLElement>('#hc-status'))?.focus({ preventScroll: true });
}

function renderHighCardHistory(view: HighCardView, open?: boolean): string {
  const results = view.roundResults || [];
  return '<details id="hc-history" class="hc-history"' + (open !== false ? ' open' : '') + '><summary>已揭晓牌 · ' + results.length + ' / 5 轮</summary>'
    + (!results.length ? '<p class="hc-empty">尚无公开牌。整轮提交后会显示每人的牌值、王牌与得分。</p>'
      : results.slice().reverse().map(result => '<section class="hc-round"><h3>第 ' + result.round + ' 轮 <small>本轮 ' + result.points + ' 分</small></h3><div class="hc-result-seats">'
        + result.players.map(player => '<div class="hc-result ' + (player.points > 0 ? 'is-winner' : '') + '"><span>' + player.side + ' 号 · ' + escHtml(view.players.find(seat => seat.side === player.side)?.name || '玩家') + '</span>'
          + '<strong>' + (!player.active ? '已退出' : player.card + (player.ace ? ' ×2 = ' + player.effectiveCard : '')) + '</strong><small>' + (player.points > 0 ? '+' + player.points + ' 分' : '未得分') + '</small></div>').join('')
        + '</div></section>').join('')) + '</details>';
}

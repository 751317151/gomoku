/* Simultaneous private choices: a local draft is never a submitted move. */
let highCardDraft = null;
let highCardPending = null;
let highCardContext = '';
let highCardNotice = '';

function resetHighCardChoice() {
  clearTimeout(highCardPending?.timer);
  highCardDraft = highCardPending = null;
  highCardContext = highCardNotice = '';
}

function highCardKey() {
  return [roomId, myStone, rpgView?.round, actionVersion].join(':');
}

function highCardReady() {
  return currentGameType === 'HIGH_CARD' && gameState === 'PLAYING' && !rpgView?.over
    && myId !== 'SPECTATOR' && ws?.readyState === WebSocket.OPEN;
}

function handleHighCardError(msg) {
  if (!highCardPending || currentGameType !== 'HIGH_CARD' || msg.roomId && msg.roomId !== roomId) return;
  if (msg.message !== '无效落子') return;
  clearTimeout(highCardPending.timer); highCardPending = null;
  highCardNotice = '本次暗选未被接受，请核对手牌后重新确认。';
  renderHighCardPanel();
}

function submitHighCardChoice() {
  const mine = rpgView?.players?.find(p => p.side === myStone);
  if (!highCardReady() || !mine?.active || mine.answered || highCardContext !== highCardKey()) return;
  if (highCardPending && !highCardPending.timedOut) return;
  if (!highCardDraft || !mine.hand?.includes(highCardDraft.card) || highCardDraft.ace && !mine.aceAvailable) return;
  const context = highCardKey(), socket = ws;
  clearTimeout(highCardPending?.timer);
  highCardPending = { context, socket, timedOut: false };
  highCardNotice = '';
  highCardPending.timer = setTimeout(() => {
    if (highCardPending?.context !== context || highCardPending.socket !== socket) return;
    if (highCardKey() !== context || ws !== socket || !highCardReady()) { resetHighCardChoice(); return; }
    highCardPending.timedOut = true;
    highCardNotice = '尚未收到确认。可重试同一暗选，或等待重连核对；确认前不能改牌。';
    renderHighCardPanel();
  }, 6000);
  const message = highCardDraft.ace
    ? { type: 'MOVE', action: 100, targetSide: 1, targetIndex: highCardDraft.card }
    : { type: 'MOVE', action: highCardDraft.card };
  try { send(message); }
  catch (_) {
    clearTimeout(highCardPending.timer); highCardPending = null;
    highCardNotice = '连接暂不可用，暗选未发送。请在连接恢复后重新选择。';
  }
  renderHighCardPanel();
}

function renderHighCardPanel() {
  const panel = document.getElementById('high-card-panel');
  const focused = panel.contains(document.activeElement) ? document.activeElement : null;
  const focusId = focused?.id, focusCard = focused?.dataset.card;
  const historyOpen = panel.querySelector('#hc-history')?.open;
  const view = rpgView;
  if (!view || view.kind !== 'HIGH_CARD') {
    resetHighCardChoice();
    panel.innerHTML = '<div class="table-intro">♠<h2>比大小</h2><p>2–8 人 · 同时暗选 · 五轮定胜负</p><p>邀请朋友，或添加电脑填满座位。</p></div>';
    return;
  }
  const key = highCardKey(), me = view.players.find(p => p.side === myStone);
  if (highCardContext !== key) { resetHighCardChoice(); highCardContext = key; }
  if (me?.answered || !me?.active || view.over) {
    clearTimeout(highCardPending?.timer); highCardPending = highCardDraft = null; highCardNotice = '';
  }
  const ready = highCardReady() && me?.active && !me.answered;
  const editable = ready && !highCardPending;
  const status = view.over ? '本局已结束 · 查看各轮揭晓与得分'
    : !me ? '观战中 · 所有暗选与王牌将在整轮结束后一起揭晓'
      : !me.active ? '你已退出本局，可以继续观战'
        : !highCardReady() ? '连接恢复中 · 暂停选牌，重连后核对本轮状态'
          : me.answered ? '已暗选 ' + me.choice + (me.aceChoice ? ' × 2 = ' + me.choice * 2 + '（王牌）' : '') + ' · 等待其余玩家'
            : highCardPending ? '正在确认暗选 · 请等待服务端回应' : '先选手牌，再确认暗选；提交后本轮不能更改';
  panel.innerHTML = '<div class="table-heading"><span>THE CARD TABLE</span><h2>比大小 <small>第 ' + view.round + ' / 5 轮</small></h2><p>'
    + (view.roundPoints === 2 ? '决胜轮 · 最大牌得 2 分' : '本轮最大牌得 1 分') + ' · 并列均得分</p></div>'
    + '<div class="table-seats">' + view.players.map(p => '<div class="table-seat ' + (p.side === myStone ? 'is-you ' : '') + (!p.active ? 'is-out' : '') + '">'
      + '<span>' + p.side + ' 号 · ' + escHtml(p.name) + (p.side === myStone ? '（你）' : '') + '</span><strong>' + p.score + '<small> 分</small></strong>'
      + '<span>' + (!p.active ? '已退出' : view.over ? '已结算' : p.answered ? '已暗选' : '正在选牌') + '</span>'
      + '<span>' + (p.aceAvailable ? '王牌未公开使用' : '王牌已使用') + '</span>'
      + (p.lastChoice > 0 ? '<span>上轮 ' + p.lastChoice + (p.lastAce ? ' × 2 = ' + p.lastEffectiveChoice : '') + '</span>' : '') + '</div>').join('') + '</div>'
    + '<section class="hc-choice" aria-label="本轮暗选"><p id="hc-status" class="hand-caption" role="status" tabindex="-1">' + escHtml(status) + '</p>'
    + '<div class="high-card-hand" role="group" aria-label="你的剩余手牌">' + (me?.hand || []).map(card => '<button type="button" class="number-card" data-card="' + card + '" aria-pressed="' + (highCardDraft?.card === card) + '" '
      + (!editable ? 'disabled ' : '') + 'aria-label="选择手牌 ' + card + '"><span>♠</span>' + card + '</button>').join('') + '</div>'
    + (me && me.active && !view.over && !me.answered ? '<div class="hc-preview" id="hc-preview" aria-live="polite">'
      + (highCardDraft ? '<small>仅自己可见 · 尚未揭晓</small><strong>' + highCardDraft.card + (highCardDraft.ace ? ' × 2 = ' + highCardDraft.card * 2 : '') + '</strong><span>' + (highCardDraft.ace ? '消耗本局唯一一次王牌' : '普通暗选 · 保留王牌') + '</span>'
        : '<span>选择手牌可预览牌值；王牌可将这张牌翻倍。</span>') + '</div><div class="hc-actions">'
      + '<button type="button" id="hc-ace" aria-pressed="' + !!highCardDraft?.ace + '" ' + (!editable || !highCardDraft || !me.aceAvailable ? 'disabled' : '') + '>' + (!me.aceAvailable ? '王牌已用完' : highCardDraft?.ace ? '取消王牌翻倍' : '加用王牌 ×2') + '</button>'
      + '<button type="button" id="hc-cancel" ' + (!editable || !highCardDraft ? 'disabled' : '') + '>取消选择</button>'
      + '<button type="button" id="hc-confirm" ' + (!ready || !highCardDraft || highCardPending && !highCardPending.timedOut ? 'disabled' : '') + '>' + (highCardPending?.timedOut ? '重试同一暗选' : highCardPending ? '正在确认…' : '确认暗选') + '</button></div>' : '')
    + '<p id="hc-notice" role="status">' + escHtml(highCardNotice) + '</p></section>'
    + renderHighCardHistory(view, historyOpen)
    + '<details class="hc-log"><summary>对局日志</summary><div class="table-log">' + (view.log || []).map(line => '<p>' + escHtml(line) + '</p>').join('') + '</div></details>';
  panel.querySelectorAll('[data-card]').forEach(button => button.onclick = () => {
    if (!highCardReady() || highCardPending || highCardContext !== highCardKey()) return;
    highCardDraft = { card: Number(button.dataset.card), ace: !!highCardDraft?.ace && me.aceAvailable };
    highCardNotice = ''; renderHighCardPanel();
  });
  const ace = panel.querySelector('#hc-ace'), cancel = panel.querySelector('#hc-cancel'), confirm = panel.querySelector('#hc-confirm');
  if (ace) ace.onclick = () => { if (highCardDraft && editable && highCardKey() === key) { highCardDraft.ace = !highCardDraft.ace; renderHighCardPanel(); } };
  if (cancel) cancel.onclick = () => {
    const card = highCardDraft?.card;
    highCardDraft = null; highCardNotice = ''; renderHighCardPanel();
    panel.querySelector('[data-card="' + card + '"]')?.focus({ preventScroll: true });
  };
  if (confirm) confirm.onclick = submitHighCardChoice;
  panel.onkeydown = event => { if (event.key === 'Escape' && editable && highCardDraft) { event.preventDefault(); cancel?.click(); } };
  const restore = focusCard ? panel.querySelector('[data-card="' + focusCard + '"]') : focusId ? panel.querySelector('#' + focusId) : null;
  if (focused) (restore && !restore.disabled ? restore : panel.querySelector('#hc-status')).focus({ preventScroll: true });
}

function renderHighCardHistory(view, open) {
  const results = view.roundResults || [];
  return '<details id="hc-history" class="hc-history"' + (open !== false ? ' open' : '') + '><summary>已揭晓牌 · ' + results.length + ' / 5 轮</summary>'
    + (!results.length ? '<p class="hc-empty">尚无公开牌。整轮提交后会显示每人的牌值、王牌与得分。</p>'
      : results.slice().reverse().map(result => '<section class="hc-round"><h3>第 ' + result.round + ' 轮 <small>本轮 ' + result.points + ' 分</small></h3><div class="hc-result-seats">'
        + result.players.map(p => '<div class="hc-result ' + (p.points > 0 ? 'is-winner' : '') + '"><span>' + p.side + ' 号 · ' + escHtml(view.players.find(seat => seat.side === p.side)?.name || '玩家') + '</span>'
          + '<strong>' + (!p.active ? '已退出' : p.card + (p.ace ? ' ×2 = ' + p.effectiveCard : '')) + '</strong><small>' + (p.points > 0 ? '+' + p.points + ' 分' : '未得分') + '</small></div>').join('')
        + '</div></section>').join('')) + '</details>';
}

// 21 点：按权威局面版本确认一次行动，重试始终沿用同一动作。
let blackjackPending = null;
let blackjackNotice = '';

function resetBlackjackAction() {
  clearTimeout(blackjackPending?.timer);
  blackjackPending = null;
  blackjackNotice = '';
}

function blackjackActionKey() {
  return roomId + ':' + myStone + ':' + actionVersion;
}

function blackjackReady() {
  return currentGameType === 'BLACKJACK' && gameState === 'PLAYING' && myId !== 'SPECTATOR'
    && myStone > 0 && ws?.readyState === WebSocket.OPEN && rpgView?.kind === 'BLACKJACK'
    && !rpgView.over && rpgView.turn === myStone && rpgView.canHit === true;
}

function submitBlackjackAction(action) {
  if (!blackjackReady() || ![0, 1].includes(action)) return;
  if (blackjackPending && (!blackjackPending.timedOut || blackjackPending.action !== action)) return;
  const key = blackjackActionKey(), socket = ws;
  clearTimeout(blackjackPending?.timer);
  blackjackPending = { key, socket, action, timedOut: false };
  blackjackNotice = '';
  blackjackPending.timer = setTimeout(() => {
    if (blackjackPending?.key !== key || blackjackPending.socket !== socket) return;
    if (blackjackActionKey() !== key || !blackjackReady()) { resetBlackjackAction(); return; }
    blackjackPending.timedOut = true;
    blackjackNotice = '尚未收到确认。可重试同一动作；确认前暂不能改选。';
    renderBlackjackPanel();
  }, 6000);
  try { send({ type: 'MOVE', action }); }
  catch (_) {
    resetBlackjackAction();
    blackjackNotice = '发送失败，请在连接恢复后重试。';
  }
  renderBlackjackPanel();
}

function handleBlackjackError() {
  if (currentGameType !== 'BLACKJACK' || !blackjackPending) return;
  resetBlackjackAction();
  blackjackNotice = '操作未被接受，请核对当前牌面后再选择。';
  renderBlackjackPanel();
}

function renderBlackjackPanel() {
  const panel = document.getElementById('blackjack-panel');
  const v = rpgView;
  if (!panel || v?.kind !== 'BLACKJACK') return;
  if (blackjackPending && (blackjackPending.key !== blackjackActionKey() || v.over || v.turn !== myStone)) resetBlackjackAction();
  const me = v.players.find(p => p.side === myStone);
  const turn = v.players.find(p => p.side === v.turn);
  const ready = blackjackReady();
  document.getElementById('bj-status').textContent = v.over ? '本局结束 · 每人独立对庄家结算'
    : turn ? '轮到 ' + turn.name + ' 行动' : '庄家结算中…';
  document.getElementById('bj-dealer').textContent = v.over
    ? '庄家 ' + v.dealerTotal + ' 点' + (v.dealerBlackjack ? ' · 黑杰克' : v.dealerTotal > 21 ? ' · 爆牌' : v.dealerSoft ? ' · 软点数' : '')
    : '明牌 ' + v.dealerVisibleTotal + ' 点 · 另有一张暗牌';
  const cardHtml = c => c.hidden
    ? '<div class="bj-card hidden" aria-label="庄家暗牌">?</div>'
    : '<div class="bj-card ' + (c.suit === 1 || c.suit === 2 ? 'red' : '') + '" aria-label="' + escHtml(c.suitLabel + c.label) + '"><span>' + escHtml(c.label) + '</span><small>' + escHtml(c.suitLabel) + '</small></div>';
  document.getElementById('bj-dealer-cards').innerHTML = (v.dealer || []).map(cardHtml).join('');
  document.getElementById('bj-players').innerHTML = v.players.map(p => {
    const state = p.left ? '已离场 · 判负' : p.busted ? '爆牌' : p.blackjack ? '黑杰克 · 自动停牌'
      : p.stood ? '已停牌' : !v.over && p.side === v.turn ? '正在行动' : '等待回合';
    const result = v.over ? '<strong class="bj-result">' + (p.result > 0 ? '胜' : p.result === 0 ? '平' : '负') + '</strong>' : '';
    return '<section class="bj-player ' + (p.side === myStone ? 'is-you ' : '') + (p.busted || p.left ? 'is-busted ' : '') + (!v.over && p.side === v.turn ? 'is-turn' : '') + '" data-side="' + p.side + '">'
      + '<div class="bj-player-head"><b>' + escHtml(p.name) + (p.side === myStone ? '（你）' : '') + '</b>' + result + '</div>'
      + '<div class="bj-points">' + p.total + '<small> 点' + (p.soft ? ' · 软 ' + p.lowTotal + ' / ' + p.total : '') + '</small></div>'
      + '<div class="bj-hand">' + (p.cards || []).map(cardHtml).join('') + '</div>'
      + '<span class="bj-seat-status">' + state + '</span></section>';
  }).join('');
  const hit = document.getElementById('bj-hit'), stand = document.getElementById('bj-stand');
  for (const [button, action, label] of [[hit, 0, '要牌'], [stand, 1, '停牌']]) {
    button.disabled = !ready || !!blackjackPending && (!blackjackPending.timedOut || blackjackPending.action !== action);
    button.textContent = blackjackPending?.action === action ? (blackjackPending.timedOut ? '重试' + label : '确认中…') : label;
  }
  document.getElementById('bj-actions').setAttribute('aria-busy', String(!!blackjackPending && !blackjackPending.timedOut));
  document.getElementById('bj-hint').textContent = blackjackNotice || (v.over ? '庄家已亮牌。查看每席胜负，或再来一局。'
    : !me ? '观战中 · 暗牌在全桌行动完成后揭晓'
      : ws?.readyState !== WebSocket.OPEN ? '连接恢复中 · 暂停操作，等待同步牌面'
        : me.left ? '你已离场，本席判负；其他玩家继续'
          : me.busted ? '你已爆牌，本席判负；其他玩家继续'
            : me.stood ? (me.blackjack ? '起手黑杰克！已自动停牌，等待庄家揭晓。' : '你已停牌，等待其他玩家完成行动。')
              : blackjackPending ? '正在确认' + (blackjackPending.action === 0 ? '要牌' : '停牌') + '，请稍候'
                : ready ? (me.soft ? '软 ' + me.total + '：A 暂算 11，超点时自动改算 1。'
                  : '硬 ' + me.total + (me.total <= 11 ? '：下一张不会直接爆牌；停牌后不能再要牌。' : '：继续要牌可能爆牌，停牌后不能再要牌。')) : '等待 ' + (turn?.name || '其他玩家') + ' 行动');
  const log = document.getElementById('bj-log');
  log.innerHTML = (v.log || []).map(line => '<div>' + escHtml(line) + '</div>').join('');
  log.scrollTop = log.scrollHeight;
}

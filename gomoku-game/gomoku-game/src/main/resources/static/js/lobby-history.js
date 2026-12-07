/* Personal cumulative stats and public recent games. Replay stays in app.js. */
function historyNode(tag, className, text) {
  const node = document.createElement(tag); node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// The two feeds share cancellation and feedback, but keep separate generations,
// credentials, filters and successful snapshots. Nothing is persisted in storage.
function createHistoryFeed(prefix, regionId, clear) {
  let pending = null, renderedKey = '';
  const controls = () => ({
    region: document.getElementById(regionId), status: document.getElementById(prefix + '-status'),
    refresh: document.getElementById(prefix + '-refresh'), retry: document.getElementById(prefix + '-retry')
  });
  function reset(message) {
    const old = pending; pending = null; old?.controller.abort(); renderedKey = '';
    const ui = controls(); clear();
    ui.region.setAttribute('aria-busy', 'false'); ui.region.dataset.loadState = 'idle';
    ui.status.textContent = message; ui.refresh.disabled = false; ui.retry.hidden = true;
  }
  function load(context, force) {
    if (!force && pending?.key === context.key) return pending.promise;
    const old = pending, request = { key: context.key, controller: new AbortController(), timedOut: false };
    pending = request; old?.controller.abort();
    const ui = controls(), current = () => pending === request && context.current();
    const previous = renderedKey === context.key;
    if (!previous) { clear(); renderedKey = ''; }
    ui.region.setAttribute('aria-busy', 'true'); ui.region.dataset.loadState = 'loading';
    ui.status.textContent = previous ? '正在刷新…' : '正在加载…';
    ui.refresh.disabled = true; ui.retry.hidden = true;
    const timer = setTimeout(() => { request.timedOut = true; request.controller.abort(); }, 12000);
    let onAbort;
    const aborted = new Promise((_, reject) => {
      onAbort = () => reject(new Error('cancelled'));
      request.controller.signal.addEventListener('abort', onAbort, { once: true });
    });
    request.promise = (async () => {
      try {
        const data = await Promise.race([
          (async () => {
            const response = await fetch(context.url, { headers: context.headers || {}, signal: request.controller.signal });
            if (!response.ok) { const error = new Error('HTTP ' + response.status); error.status = response.status; throw error; }
            return response.json();
          })(), aborted
        ]);
        if (!current()) return;
        context.validate(data); context.render(data); renderedKey = context.key;
        ui.region.dataset.loadState = context.empty(data) ? 'empty' : 'success';
        ui.status.textContent = context.summary(data);
      } catch (error) {
        if (!current()) return;
        const unauthorized = context.personal && (error.status === 401 || error.status === 403);
        if (unauthorized) { clear(); renderedKey = ''; }
        const retained = renderedKey === context.key;
        ui.region.dataset.loadState = 'error';
        ui.status.textContent = unauthorized ? '身份已失效，请重新进入大厅后再试。'
          : (request.timedOut ? '请求超时' : '加载失败') + (retained ? '，当前为上次成功数据。' : '，请重试。');
        if (!retained && context.failure) context.failure();
        ui.retry.hidden = false;
      } finally {
        clearTimeout(timer); request.controller.signal.removeEventListener('abort', onAbort);
        if (pending === request) { pending = null; ui.region.setAttribute('aria-busy', 'false'); ui.refresh.disabled = false; }
      }
    })();
    return request.promise;
  }
  return { load, reset };
}

function clearPersonalStats() {
  ['my-win', 'my-lose', 'my-draw', 'my-rate', 'my-elo'].forEach(id => { document.getElementById(id).textContent = '—'; });
}
const personalStatsFeed = createHistoryFeed('my-stats', 'my-stats', clearPersonalStats);
function resetPersonalStats() { personalStatsFeed.reset('进入大厅后，按当前身份查看累计战绩。'); }

function validatePersonalStats(stats) {
  const count = value => Number.isSafeInteger(value) && value >= 0;
  const fields = ['wins', 'losses', 'draws', 'total', 'elo', 'rankedTotal', 'casualTotal'];
  if (!stats || typeof stats !== 'object' || Array.isArray(stats) || !fields.every(key => count(stats[key]))
      || !Number.isFinite(stats.winRate) || stats.winRate < 0 || stats.winRate > 100
      || stats.total !== stats.wins + stats.losses + stats.draws || stats.total !== stats.rankedTotal + stats.casualTotal)
    throw new Error('invalid personal stats');
}

function loadMyStats(force = false) {
  // Nicknames are not identities; missing credentials must never claim namesakes' history.
  if (!guestToken) { resetPersonalStats(); return Promise.resolve(); }
  const type = selectedLbType, token = guestToken;
  return personalStatsFeed.load({
    key: JSON.stringify([type, token]), personal: true,
    current: () => type === selectedLbType && token === guestToken,
    url: '/api/me/stats?gameType=' + encodeURIComponent(type), headers: { Authorization: 'Bearer ' + token },
    validate: validatePersonalStats, empty: stats => stats.total === 0,
    summary: stats => stats.total ? '已更新 · 累计 ' + stats.total + ' 局' : '暂无战绩，完成一局后这里会更新。',
    render: stats => {
      document.getElementById('my-win').textContent = stats.wins;
      document.getElementById('my-lose').textContent = stats.losses;
      document.getElementById('my-draw').textContent = stats.draws;
      document.getElementById('my-rate').textContent = stats.total ? stats.winRate + '%' : '—';
      document.getElementById('my-elo').textContent = stats.rankedTotal
        ? 'ELO ' + stats.elo + (stats.casualTotal ? ' · 休闲 ' + stats.casualTotal : '')
        : stats.casualTotal ? '休闲局 ' + stats.casualTotal : 'ELO —';
    }
  }, force);
}

const RECORD_DECK_LABELS = { BALANCED: '均衡', AGGRO: '快攻', CONTROL: '控制', CUSTOM: '自定义' };
function syncRecordDeckFilter() {
  const isCard = selectedLbType === 'CARD';
  if (!isCard) selectedRecordDeck = '';
  document.getElementById('recent-deck-filter').style.display = isCard ? 'flex' : 'none';
  document.getElementById('recent-deck-select').value = selectedRecordDeck;
}
function onRecentDeckChange(deck) {
  selectedRecordDeck = Object.prototype.hasOwnProperty.call(RECORD_DECK_LABELS, deck) ? deck : '';
  syncRecordDeckFilter(); return loadRecentGames();
}

function recentGamesMessage(message) {
  document.getElementById('recent-games-list').replaceChildren(historyNode('p', 'record-empty', message));
}
const recentGamesFeed = createHistoryFeed('recent-games', 'recent-games-list', () => recentGamesMessage('正在获取公开对局…'));

function validateRecentGames(list, type) {
  if (!Array.isArray(list) || !list.every(game => game && typeof game === 'object'
      && typeof game.id === 'string' && game.id.length > 0 && game.gameType === type
      && Number.isSafeInteger(game.moveCount) && game.moveCount >= 0
      && Number.isFinite(game.endedAt) && game.endedAt >= 0 && !Number.isNaN(new Date(game.endedAt).getTime())
      && Array.isArray(game.participants) && game.participants.every(player => player && typeof player === 'object'
        && (player.name == null || typeof player.name === 'string')))) throw new Error('invalid recent games');
}

function renderRecentGames(list, type, deck) {
  const container = document.getElementById('recent-games-list'); container.replaceChildren();
  if (!list.length) {
    recentGamesMessage(gameTypeLabel(type) + (deck ? ' · ' + RECORD_DECK_LABELS[deck] + '套牌' : '') + '暂无对局记录'); return;
  }
  for (const game of list) {
    const row = historyNode('button', 'record-row'); row.type = 'button';
    const names = game.participants.map(player => (player.name || '游客') + (player.ai ? '(AI)' : '')).join(' vs ');
    row.setAttribute('aria-label', '查看复盘：' + (names || gameTypeLabel(type)) + '，' + game.moveCount + ' 手');
    row.onclick = () => openRecordReplay(game.id, game.gameType);
    const top = historyNode('span', 'record-row-top');
    top.append(historyNode('span', 'record-row-name', names || '—'), historyNode('span', 'record-row-time', formatStamp(game.endedAt)));
    const bottom = historyNode('span', 'record-row-bottom');
    bottom.append(historyNode('span', '', (typeof game.winnerName === 'string' && game.winnerName ? game.winnerName + ' 胜' : '平局') + ' · ' + game.moveCount + ' 手'),
      historyNode('span', 'record-tag' + (game.ranked ? ' ranked' : ''), game.ranked ? '计分' : game.participants.some(player => player.ai) ? '人机' : '休闲'));
    row.append(top, bottom);
    const decks = game.participants.filter(player => typeof player.deckLabel === 'string' && player.deckLabel)
      .map(player => (player.name || '游客') + ' ' + player.deckLabel).join(' · ');
    if (decks) row.appendChild(historyNode('span', 'record-row-decks', '套牌：' + decks));
    container.appendChild(row);
  }
}

function loadRecentGames(force = false) {
  syncRecordDeckFilter();
  const type = selectedLbType, deck = selectedRecordDeck;
  // The public list intentionally has no identity token or name filter.
  return recentGamesFeed.load({
    key: JSON.stringify([type, deck]), current: () => type === selectedLbType && deck === selectedRecordDeck,
    url: '/api/games?limit=15&gameType=' + encodeURIComponent(type) + (deck ? '&deck=' + encodeURIComponent(deck) : ''),
    validate: list => validateRecentGames(list, type), empty: list => list.length === 0,
    render: list => renderRecentGames(list, type, deck), failure: () => recentGamesMessage('暂时无法获取公开对局。'),
    summary: list => list.length ? '已更新 · 最近 ' + list.length + ' 局 · 点击查看复盘' : '已更新 · 当前筛选暂无公开对局'
  }, force);
}

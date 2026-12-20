interface HistoryControls {
  region: HTMLElement;
  status: HTMLElement;
  refresh: HTMLButtonElement;
  retry: HTMLButtonElement;
}

interface HistoryRequest {
  key: string;
  controller: AbortController;
  timedOut: boolean;
  promise: Promise<void>;
}

interface HistoryFeedContext<T> {
  key: string;
  current(): boolean;
  url: string;
  headers?: Record<string, string>;
  personal?: boolean;
  validate(data: unknown): T;
  render(data: T): void;
  empty(data: T): boolean;
  summary(data: T): string;
  failure?(): void;
}

interface PersonalStats {
  wins: number;
  losses: number;
  draws: number;
  total: number;
  elo: number;
  rankedTotal: number;
  casualTotal: number;
  winRate: number;
}

interface RecentGameParticipant {
  name?: string | null;
  ai?: boolean;
  deckLabel?: string;
}

interface RecentGame {
  id: string;
  gameType: string;
  moveCount: number;
  endedAt: number;
  participants: RecentGameParticipant[];
  winnerName?: string;
  ranked?: boolean;
}

type RecordDeck = '' | 'BALANCED' | 'AGGRO' | 'CONTROL' | 'CUSTOM';

const RECORD_DECK_LABELS: Record<Exclude<RecordDeck, ''>, string> = {
  BALANCED: '均衡', AGGRO: '快攻', CONTROL: '控制', CUSTOM: '自定义'
};

function historyNode<K extends keyof HTMLElementTagNameMap>(
  tag: K, className: string, text?: string
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function isHistoryRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function historyErrorStatus(error: unknown): number | undefined {
  if (!isHistoryRecord(error)) return undefined;
  return typeof error.status === 'number' ? error.status : undefined;
}

function createHistoryFeed<T>(prefix: string, regionId: string, clear: () => void) {
  let pending: HistoryRequest | null = null;
  let renderedKey = '';
  const controls = (): HistoryControls => ({
    region: document.getElementById(regionId)!,
    status: document.getElementById(prefix + '-status')!,
    refresh: document.getElementById(prefix + '-refresh') as HTMLButtonElement,
    retry: document.getElementById(prefix + '-retry') as HTMLButtonElement
  });
  function reset(message: string): void {
    const old = pending;
    pending = null;
    old?.controller.abort();
    renderedKey = '';
    const ui = controls();
    clear();
    ui.region.setAttribute('aria-busy', 'false');
    ui.region.dataset.loadState = 'idle';
    ui.status.textContent = message;
    ui.refresh.disabled = false;
    ui.retry.hidden = true;
  }
  function load(context: HistoryFeedContext<T>, force: boolean): Promise<void> {
    if (!force && pending?.key === context.key) return pending.promise;
    const old = pending;
    const request: HistoryRequest = {
      key: context.key,
      controller: new AbortController(),
      timedOut: false,
      promise: Promise.resolve()
    };
    pending = request;
    old?.controller.abort();
    const ui = controls();
    const current = (): boolean => pending === request && context.current();
    const previous = renderedKey === context.key;
    if (!previous) {
      clear();
      renderedKey = '';
    }
    ui.region.setAttribute('aria-busy', 'true');
    ui.region.dataset.loadState = 'loading';
    ui.status.textContent = previous ? '正在刷新…' : '正在加载…';
    ui.refresh.disabled = true;
    ui.retry.hidden = true;
    const timer = setTimeout(() => {
      request.timedOut = true;
      request.controller.abort();
    }, 12000);
    let onAbort: (() => void) | undefined;
    const aborted = new Promise<T>((_, reject) => {
      onAbort = () => reject(new Error('cancelled'));
      request.controller.signal.addEventListener('abort', onAbort, { once: true });
    });
    request.promise = (async (): Promise<void> => {
      try {
        const data = await Promise.race([
          (async (): Promise<T> => {
            const response = await fetch(context.url, {
              headers: context.headers || {}, signal: request.controller.signal
            });
            if (!response.ok) {
              const error = new Error('HTTP ' + response.status) as Error & { status: number };
              error.status = response.status;
              throw error;
            }
            return context.validate(await response.json());
          })(),
          aborted
        ]);
        if (!current()) return;
        context.render(data);
        renderedKey = context.key;
        ui.region.dataset.loadState = context.empty(data) ? 'empty' : 'success';
        ui.status.textContent = context.summary(data);
      } catch (error: unknown) {
        if (!current()) return;
        const status = historyErrorStatus(error);
        const unauthorized = context.personal === true && (status === 401 || status === 403);
        if (unauthorized) {
          clear();
          renderedKey = '';
        }
        const retained = renderedKey === context.key;
        ui.region.dataset.loadState = 'error';
        ui.status.textContent = unauthorized ? '身份已失效，请重新进入大厅后再试。'
          : (request.timedOut ? '请求超时' : '加载失败') + (retained ? '，当前为上次成功数据。' : '，请重试。');
        if (!retained) context.failure?.();
        ui.retry.hidden = false;
      } finally {
        clearTimeout(timer);
        if (onAbort) request.controller.signal.removeEventListener('abort', onAbort);
        if (pending === request) {
          pending = null;
          ui.region.setAttribute('aria-busy', 'false');
          ui.refresh.disabled = false;
        }
      }
    })();
    return request.promise;
  }
  return { load, reset };
}

function clearPersonalStats(): void {
  ['my-win', 'my-lose', 'my-draw', 'my-rate', 'my-elo'].forEach(id => {
    document.getElementById(id)!.textContent = '—';
  });
}

const personalStatsFeed = createHistoryFeed<PersonalStats>('my-stats', 'my-stats', clearPersonalStats);

function resetPersonalStats(): void {
  personalStatsFeed.reset('进入大厅后，按当前身份查看累计战绩。');
}

function validatePersonalStats(stats: unknown): PersonalStats {
  if (!isHistoryRecord(stats)) throw new Error('invalid personal stats');
  const count = (value: unknown): value is number => typeof value === 'number'
    && Number.isSafeInteger(value) && value >= 0;
  const fields = ['wins', 'losses', 'draws', 'total', 'elo', 'rankedTotal', 'casualTotal'];
  if (!fields.every(key => count(stats[key])) || typeof stats.winRate !== 'number'
      || !Number.isFinite(stats.winRate) || stats.winRate < 0 || stats.winRate > 100
      || stats.total !== (stats.wins as number) + (stats.losses as number) + (stats.draws as number)
      || stats.total !== (stats.rankedTotal as number) + (stats.casualTotal as number)) {
    throw new Error('invalid personal stats');
  }
  return stats as unknown as PersonalStats;
}

function loadMyStats(force = false): Promise<void> {
  if (!guestToken) {
    resetPersonalStats();
    return Promise.resolve();
  }
  const type = selectedLbType;
  const token = guestToken;
  return personalStatsFeed.load({
    key: JSON.stringify([type, token]),
    personal: true,
    current: () => type === selectedLbType && token === guestToken,
    url: '/api/me/stats?gameType=' + encodeURIComponent(type),
    headers: { Authorization: 'Bearer ' + token },
    validate: validatePersonalStats,
    empty: stats => stats.total === 0,
    summary: stats => stats.total ? '已更新 · 累计 ' + stats.total + ' 局' : '暂无战绩，完成一局后这里会更新。',
    render: stats => {
      document.getElementById('my-win')!.textContent = String(stats.wins);
      document.getElementById('my-lose')!.textContent = String(stats.losses);
      document.getElementById('my-draw')!.textContent = String(stats.draws);
      document.getElementById('my-rate')!.textContent = stats.total ? stats.winRate + '%' : '—';
      document.getElementById('my-elo')!.textContent = stats.rankedTotal
        ? 'ELO ' + stats.elo + (stats.casualTotal ? ' · 休闲 ' + stats.casualTotal : '')
        : stats.casualTotal ? '休闲局 ' + stats.casualTotal : 'ELO —';
    }
  }, force);
}

function syncRecordDeckFilter(): void {
  const isCard = selectedLbType === 'CARD';
  if (!isCard) selectedRecordDeck = '';
  (document.getElementById('recent-deck-filter') as HTMLElement).style.display = isCard ? 'flex' : 'none';
  (document.getElementById('recent-deck-select') as HTMLSelectElement).value = selectedRecordDeck;
}

function onRecentDeckChange(deck: string): Promise<void> {
  selectedRecordDeck = Object.prototype.hasOwnProperty.call(RECORD_DECK_LABELS, deck) ? deck as RecordDeck : '';
  syncRecordDeckFilter();
  return loadRecentGames();
}

function recentGamesMessage(message: string): void {
  document.getElementById('recent-games-list')!.replaceChildren(historyNode('p', 'record-empty', message));
}

const recentGamesFeed = createHistoryFeed<RecentGame[]>('recent-games', 'recent-games-list', () => {
  recentGamesMessage('正在获取公开对局…');
});

function validateRecentGames(list: unknown, type: string): RecentGame[] {
  if (!Array.isArray(list) || !list.every(game => isHistoryRecord(game)
      && typeof game.id === 'string' && game.id.length > 0 && game.gameType === type
      && typeof game.moveCount === 'number' && Number.isSafeInteger(game.moveCount) && game.moveCount >= 0
      && typeof game.endedAt === 'number' && Number.isFinite(game.endedAt) && game.endedAt >= 0
      && !Number.isNaN(new Date(game.endedAt).getTime())
      && Array.isArray(game.participants) && game.participants.every((player: unknown) => isHistoryRecord(player)
        && (player.name == null || typeof player.name === 'string')
        && (player.ai === undefined || typeof player.ai === 'boolean')
        && (player.deckLabel === undefined || typeof player.deckLabel === 'string'))
      && (game.winnerName === undefined || typeof game.winnerName === 'string')
      && (game.ranked === undefined || typeof game.ranked === 'boolean'))) {
    throw new Error('invalid recent games');
  }
  return list as RecentGame[];
}

function renderRecentGames(list: RecentGame[], type: string, deck: RecordDeck): void {
  const container = document.getElementById('recent-games-list')!;
  container.replaceChildren();
  if (!list.length) {
    recentGamesMessage(gameTypeLabel(type) + (deck ? ' · ' + RECORD_DECK_LABELS[deck] + '套牌' : '') + '暂无对局记录');
    return;
  }
  for (const game of list) {
    const row = historyNode('button', 'record-row');
    row.type = 'button';
    const names = game.participants.map(player => (player.name || '游客') + (player.ai ? '(AI)' : '')).join(' vs ');
    row.setAttribute('aria-label', '查看复盘：' + (names || gameTypeLabel(type)) + '，' + game.moveCount + ' 手');
    row.onclick = () => openRecordReplay(game.id, game.gameType, null, row);
    const top = historyNode('span', 'record-row-top');
    top.append(historyNode('span', 'record-row-name', names || '—'),
      historyNode('span', 'record-row-time', formatStamp(game.endedAt)));
    const bottom = historyNode('span', 'record-row-bottom');
    bottom.append(historyNode('span', '', (typeof game.winnerName === 'string' && game.winnerName
      ? game.winnerName + ' 胜' : '平局') + ' · ' + game.moveCount + ' 手'),
    historyNode('span', 'record-tag' + (game.ranked ? ' ranked' : ''), game.ranked ? '计分'
      : game.participants.some(player => player.ai) ? '人机' : '休闲'));
    row.append(top, bottom);
    const decks = game.participants.filter(player => typeof player.deckLabel === 'string' && player.deckLabel)
      .map(player => (player.name || '游客') + ' ' + player.deckLabel).join(' · ');
    if (decks) row.appendChild(historyNode('span', 'record-row-decks', '套牌：' + decks));
    container.appendChild(row);
  }
}

function loadRecentGames(force = false): Promise<void> {
  syncRecordDeckFilter();
  const type = selectedLbType;
  const deck = selectedRecordDeck as RecordDeck;
  return recentGamesFeed.load({
    key: JSON.stringify([type, deck]),
    current: () => type === selectedLbType && deck === selectedRecordDeck,
    url: '/api/games?limit=15&gameType=' + encodeURIComponent(type) + (deck ? '&deck=' + encodeURIComponent(deck) : ''),
    validate: list => validateRecentGames(list, type),
    empty: list => list.length === 0,
    render: list => renderRecentGames(list, type, deck),
    failure: () => recentGamesMessage('暂时无法获取公开对局。'),
    summary: list => list.length ? '已更新 · 最近 ' + list.length + ' 局 · 点击查看复盘' : '已更新 · 当前筛选暂无公开对局'
  }, force);
}

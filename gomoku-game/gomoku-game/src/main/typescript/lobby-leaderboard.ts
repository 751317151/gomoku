type LeaderboardMode = 'elo' | 'weekly' | 'season';

interface LeaderboardRow {
  name?: string;
  code?: string;
  tier?: string;
  elo?: number;
  wins?: number;
  games?: number;
  points?: number;
  [key: string]: unknown;
}

interface SeasonPayload {
  [key: string]: unknown;
}

const LEADERBOARD_MODES: Record<LeaderboardMode, string> = {
  elo: 'ELO 总榜', weekly: '本周活跃', season: '赛季段位'
};

let leaderboardMode: LeaderboardMode = 'elo';
let leaderboardRequestId = 0;
let leaderboardAbort: AbortController | null = null;
let leaderboardPendingKey = '';
let leaderboardRenderedKey = '';

function leaderboardElement<K extends keyof HTMLElementTagNameMap>(
  tag: K, className: string, text?: string
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finiteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function buildLbTabs(): void {
  const select = document.getElementById('lb-game-select') as HTMLSelectElement | null;
  if (!select) return;
  if (!select.options.length) {
    Object.entries(GameModules).forEach(([type, module]) => {
      const option = document.createElement('option');
      option.value = type;
      option.textContent = module.name;
      select.appendChild(option);
    });
    select.addEventListener('change', () => selectLeaderboardGame(select.value));
    document.querySelectorAll<HTMLElement>('[data-lb-mode]').forEach(button => {
      button.addEventListener('click', () => setLeaderboardMode(button.dataset.lbMode || ''));
    });
    (document.getElementById('lb-refresh') as HTMLButtonElement).onclick = () => loadLeaderboard(true);
    (document.getElementById('lb-retry') as HTMLButtonElement).onclick = () => loadLeaderboard(true);
  }
  select.value = selectedLbType;
  const gameName = GameModules[selectedLbType].name;
  document.getElementById('lb-filter-hint')!.textContent = leaderboardMode === 'elo'
    ? '同时筛选我的战绩与最近对局。' : '此榜汇总全部玩法；下方战绩仍按所选玩法显示。';
  document.getElementById('lb-context')!.textContent = leaderboardMode === 'elo'
    ? gameName + ' · 双人计分局 ELO，最多 20 人'
    : leaderboardMode === 'weekly' ? '全部玩法 · 近 7 天真人对局' : '全部玩法 · 本月真人对局 · 胜 3 分 / 平 1 分';
  document.getElementById('lb-game-label')!.textContent = leaderboardMode === 'elo' ? '榜单玩法' : '战绩玩法';
  document.getElementById('my-stats-title')!.textContent = '我的战绩 · ' + gameName;
  document.getElementById('recent-games-title')!.textContent = '最近对局 · ' + gameName;
  document.querySelectorAll<HTMLElement>('[data-lb-mode]').forEach(button => {
    const selected = button.dataset.lbMode === leaderboardMode;
    button.classList.toggle('selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
  (document.getElementById('season-banner') as HTMLElement).hidden = leaderboardMode !== 'season';
}

function selectLeaderboardGame(type: string): void {
  if (!Object.prototype.hasOwnProperty.call(GameModules, type) || selectedLbType === type) return;
  selectedLbType = type;
  syncRecordDeckFilter();
  buildLbTabs();
  loadLeaderboard();
  loadMyStats();
  loadRecentGames();
}

function setLeaderboardMode(mode: string): void {
  if (!Object.prototype.hasOwnProperty.call(LEADERBOARD_MODES, mode) || leaderboardMode === mode) return;
  leaderboardMode = mode as LeaderboardMode;
  buildLbTabs();
  loadLeaderboard();
}

function toggleLeaderboardMode(): void {
  const modes = Object.keys(LEADERBOARD_MODES) as LeaderboardMode[];
  setLeaderboardMode(modes[(modes.indexOf(leaderboardMode) + 1) % modes.length]);
}

function renderLeaderboardRows(rows: LeaderboardRow[], mode: LeaderboardMode): void {
  const container = document.getElementById('leaderboard-list')!;
  container.replaceChildren();
  if (!rows.length) {
    const message = mode === 'elo' ? '这个玩法暂无计分战绩。ELO 仅统计双人计分局；也可查看全部玩法的活跃榜或赛季榜。'
      : mode === 'weekly' ? '本周暂无真人活跃数据。' : '本赛季暂无真人战绩，来抢第一！';
    container.appendChild(leaderboardElement('p', 'lb-message', message));
    return;
  }
  const list = leaderboardElement('ol', 'lb-list');
  rows.forEach((item, index) => {
    const row = leaderboardElement('li', 'lb-row');
    row.appendChild(leaderboardElement('span', 'lb-rank', String(index + 1)));
    const name = typeof item.name === 'string' && item.name ? item.name : '游客';
    const code = typeof item.code === 'string' ? item.code : '';
    const hasProfile = /^[A-HJ-NP-Z2-9]{8}$/i.test(code);
    const player = leaderboardElement(hasProfile ? 'button' : 'span', 'lb-name' + (hasProfile ? ' lb-name-btn' : ''), name);
    if (hasProfile) {
      const button = player as HTMLButtonElement;
      button.type = 'button';
      button.title = '查看玩家名片';
      button.onclick = () => openPlayerProfile(code);
    }
    if (mode === 'season') {
      player.appendChild(leaderboardElement('span', 'lb-tier', typeof item.tier === 'string' ? item.tier : ''));
    }
    row.appendChild(player);
    row.appendChild(leaderboardElement('span', 'lb-elo', mode === 'elo' ? String(item.elo ?? 0)
      : mode === 'weekly' ? (item.wins ?? 0) + '胜 / ' + (item.games ?? 0) + '局' : (item.points ?? 0) + ' 分'));
    list.appendChild(row);
  });
  container.appendChild(list);
}

function validateLeaderboardRows(rows: unknown, mode: LeaderboardMode): LeaderboardRow[] {
  if (!Array.isArray(rows)) throw new Error('invalid leaderboard');
  const fields: string[] = mode === 'elo' ? ['elo'] : mode === 'weekly' ? ['wins', 'games'] : ['points'];
  if (!rows.every(item => isRecord(item)
      && (item.name === undefined || typeof item.name === 'string')
      && (item.code === undefined || typeof item.code === 'string')
      && (item.tier === undefined || typeof item.tier === 'string')
      && (item.elo === undefined || finiteNumber(item.elo))
      && (item.wins === undefined || finiteNumber(item.wins))
      && (item.games === undefined || finiteNumber(item.games))
      && (item.points === undefined || finiteNumber(item.points))
      && fields.every(field => finiteNumber(item[field])))) {
    throw new Error('invalid leaderboard row');
  }
  return rows;
}

function renderSeasonBanner(season: unknown): void {
  const banner = document.getElementById('season-banner')!;
  const payload = isRecord(season) ? season : {};
  const me = isRecord(payload.me) ? payload.me : {};
  const numeric = (value: unknown): number => finiteNumber(value) ? value : 0;
  banner.replaceChildren();
  banner.appendChild(leaderboardElement('div', 'season-name', typeof payload.label === 'string' ? payload.label : '本月赛季'));
  banner.appendChild(leaderboardElement('div', 'season-sub', '剩余 ' + numeric(payload.daysLeft) + ' 天 · 我：'
    + (typeof me.tier === 'string' ? me.tier : '青铜') + ' ' + numeric(me.points) + ' 分'));
  const bar = leaderboardElement('div', 'season-bar');
  const fill = leaderboardElement('div', 'season-bar-fill');
  fill.style.width = Math.max(0, Math.min(100, numeric(me.tierProgress))) + '%';
  bar.appendChild(fill);
  banner.appendChild(bar);
  const titles = leaderboardElement('div', 'season-titles');
  titles.id = 'season-titles';
  banner.appendChild(titles);
}

async function loadLeaderboard(force = false): Promise<void> {
  const container = document.getElementById('leaderboard-list');
  if (!container) return;
  const mode = leaderboardMode;
  const type = selectedLbType;
  const token = guestToken;
  const key = JSON.stringify([mode, mode === 'elo' ? type : '', token]);
  if (!force && leaderboardPendingKey === key) return;
  const request = ++leaderboardRequestId;
  leaderboardAbort?.abort();
  const controller = new AbortController();
  leaderboardAbort = controller;
  leaderboardPendingKey = key;
  const current = (): boolean => request === leaderboardRequestId && token === guestToken && mode === leaderboardMode
    && (mode !== 'elo' || type === selectedLbType);
  const status = document.getElementById('lb-status')!;
  const retry = document.getElementById('lb-retry') as HTMLButtonElement;
  const refresh = document.getElementById('lb-refresh') as HTMLButtonElement;
  const banner = document.getElementById('season-banner')!;
  container.setAttribute('aria-busy', 'true');
  refresh.disabled = true;
  retry.hidden = true;
  status.textContent = leaderboardRenderedKey === key ? '正在刷新榜单…' : '正在加载榜单…';
  if (leaderboardRenderedKey !== key) {
    container.replaceChildren(leaderboardElement('p', 'lb-message', '正在获取' + LEADERBOARD_MODES[mode] + '…'));
    leaderboardRenderedKey = '';
    banner.replaceChildren();
  }
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, 12000);
  const headers: Record<string, string> = mode === 'season' && token ? { Authorization: 'Bearer ' + token } : {};
  const json = async (url: string): Promise<unknown> => {
    const response = await fetch(url, { headers, signal: controller.signal });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return response.json();
  };
  try {
    const data = await json(mode === 'elo' ? '/api/leaderboard?gameType=' + encodeURIComponent(type)
      : mode === 'weekly' ? '/api/leaderboard/weekly?limit=10' : '/api/season?limit=10');
    const rows = validateLeaderboardRows(mode === 'season' && isRecord(data) ? data.leaderboard : data, mode);
    if (!current()) return;
    renderLeaderboardRows(rows, mode);
    if (mode === 'season') renderSeasonBanner(data);
    leaderboardRenderedKey = key;
    status.textContent = rows.length ? '已更新 · ' + rows.length + ' 位玩家' : '已更新 · 暂无数据';
    if (mode === 'season' && token) {
      try {
        const history = await json('/api/season/history?limit=6');
        if (!current() || !isRecord(history)) return;
        const box = document.getElementById('season-titles');
        if (!box || !Array.isArray(history.history)) return;
        box.replaceChildren();
        if (!history.history.length) {
          box.appendChild(leaderboardElement('span', 'season-title-empty', '赢下赛季，解锁专属称号'));
        } else {
          box.appendChild(leaderboardElement('span', 'season-title-label', '赛季称号'));
          history.history.slice(0, 6).forEach(item => {
            if (isRecord(item) && typeof item.tier === 'string' && typeof item.seasonId === 'string') {
              box.appendChild(leaderboardElement('span', 'season-title-chip', item.tier + ' · ' + item.seasonId));
            }
          });
        }
      } catch (_) {
        if (current()) document.getElementById('season-titles')?.replaceChildren(
          leaderboardElement('span', 'season-title-empty', '称号暂不可用，下次刷新时重试'));
      }
    }
  } catch (_) {
    if (!current()) return;
    const previous = leaderboardRenderedKey === key;
    status.textContent = (timedOut ? '加载超时' : '加载失败') + (previous ? '，当前为上次成功数据。' : '，请重试。');
    if (!previous) container.replaceChildren(leaderboardElement('p', 'lb-message', '暂时无法获取榜单。'));
    retry.hidden = false;
  } finally {
    clearTimeout(timer);
    if (request === leaderboardRequestId) {
      leaderboardPendingKey = '';
      leaderboardAbort = null;
      container.setAttribute('aria-busy', 'false');
      refresh.disabled = false;
    }
  }
}

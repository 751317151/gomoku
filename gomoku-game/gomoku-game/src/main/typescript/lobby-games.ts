/* Lobby game discovery. Gameplay, matchmaking and server state stay in app.js. */
type LobbyGameCategory = 'ALL' | 'board' | 'card' | 'party' | 'duel';
type PlayCategory = Exclude<LobbyGameCategory, 'ALL'>;

interface LobbyGameModule {
  name: string;
  icon: string;
  footer?: string;
  minPlayers?: number;
  maxPlayers?: number;
}

interface GameLibraryFilterOptions {
  query?: string;
  category?: LobbyGameCategory;
  favoritesOnly?: boolean;
  favorites?: string[];
}

interface LibraryFocus {
  attribute: string;
  value: string;
}

const GAME_CATEGORY: Record<string, PlayCategory> = {
  GOMOKU: 'board', REVERSI: 'board', GO9: 'board', XIANGQI: 'board', CHECKERS: 'board',
  JUNGLE: 'board', DARK_CHESS: 'board', CONNECT4: 'board', ULTIMATE_TTT: 'board',
  DOTS_BOXES: 'board', BATTLESHIP: 'board', FLIGHT_CHESS: 'party',
  CARD: 'card', UNO: 'card', HIGH_CARD: 'card', BLACKJACK: 'card', BOMB_CAT: 'card', DOUDIZHU: 'card',
  DICE_RACE: 'party', GEM_AUCTION: 'party', LIARS_DICE: 'party', RPG: 'duel', NIM: 'duel', QUIZ: 'duel'
};
const CATEGORY_LABELS: Record<LobbyGameCategory, string> = { ALL: '全部', board: '棋盘', card: '卡牌', party: '派对', duel: '对战' };
const GAME_SEARCH_ALIASES: Record<string, string> = {
  BATTLESHIP: '海战 战舰', REVERSI: '翻转棋 奥赛罗', BLACKJACK: '二十一点 blackjack',
  GO9: '九路围棋', LIARS_DICE: '吹牛 骰盅 大话骰', DOTS_BOXES: '点与格 围格',
  ULTIMATE_TTT: '大井字棋 终极井字棋', DOUDIZHU: 'landlord', XIANGQI: '象棋'
};
const GAME_FAVORITES_KEY = 'gomoku_game_favorites_v1';

// Pure catalog operations are also exercised without a server or DOM.
const GameLibrary = Object.freeze({
  normalize(value: unknown): string {
    return String(value || '').normalize('NFKC').toLowerCase().replace(/[\s_-]+/g, '');
  },
  parseFavorites(raw: string | null, modules: Record<string, LobbyGameModule>): string[] {
    try {
      const values: unknown = JSON.parse(raw || 'null');
      if (!Array.isArray(values)) return [];
      return [...new Set(values.filter((type): type is string => typeof type === 'string'
        && Object.prototype.hasOwnProperty.call(modules, type)))];
    } catch { return []; }
  },
  filter(modules: Record<string, LobbyGameModule>, options: GameLibraryFilterOptions = {}): string[] {
    const { query = '', category = 'ALL', favoritesOnly = false, favorites = [] } = options;
    const needle = GameLibrary.normalize(query);
    return Object.keys(modules).filter(type => {
      if (category !== 'ALL' && GAME_CATEGORY[type] !== category) return false;
      if (favoritesOnly && !favorites.includes(type)) return false;
      const module = modules[type];
      return !needle || [type, module.name, GAME_SEARCH_ALIASES[type] || '']
        .some(text => GameLibrary.normalize(text).includes(needle));
    });
  }
});
window.GameLibrary = GameLibrary;
let selectedCategory: LobbyGameCategory = 'ALL';
let gameLibraryQuery = '';
let gameLibraryFavoritesOnly = false;
let gameLibraryFavorites: string[] | null = null;
let gameLibraryStorageAvailable = true;

function requireLobbyElement<T extends HTMLElement = HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error('Missing lobby element: ' + id);
  return element as T;
}

function readGameFavorites(): string[] {
  if (gameLibraryFavorites === null) {
    gameLibraryFavorites = GameLibrary.parseFavorites(readPreference(GAME_FAVORITES_KEY), GameModules);
  }
  return gameLibraryFavorites;
}

function visibleLibraryTypes(): string[] {
  return GameLibrary.filter(GameModules, { query: gameLibraryQuery, category: selectedCategory,
    favoritesOnly: gameLibraryFavoritesOnly, favorites: readGameFavorites() });
}

function toggleGameFavorite(type: string): void {
  if (!Object.prototype.hasOwnProperty.call(GameModules, type)) return;
  const favorites = new Set(readGameFavorites());
  if (favorites.has(type)) favorites.delete(type); else favorites.add(type);
  gameLibraryFavorites = [...favorites];
  try {
    localStorage.setItem(GAME_FAVORITES_KEY, JSON.stringify(gameLibraryFavorites));
    gameLibraryStorageAvailable = true;
  } catch { gameLibraryStorageAvailable = false; }
  buildGameSelector();
}

function resetGameLibraryFilters(focusSearch = false): void {
  gameLibraryQuery = '';
  selectedCategory = 'ALL';
  gameLibraryFavoritesOnly = false;
  buildGameSelector();
  if (focusSearch) document.getElementById('game-search')?.focus();
}

function revealSelectedLibraryGame(): void {
  resetGameLibraryFilters();
  document.querySelector<HTMLElement>('#game-selector .game-card.selected')?.focus({ preventScroll: true });
}

function selectLibraryGame(type: string): void {
  selectedGameType = type;
  buildGameSelector();
  updatePlayerCountSelector();
  refreshRooms();
}

function bindGameLibraryControls(): void {
  const search = document.getElementById('game-search') as HTMLInputElement | null;
  if (!search || search.dataset.bound) return;
  search.dataset.bound = 'true';
  const applySearch = () => { gameLibraryQuery = search.value; buildGameSelector(); };
  search.addEventListener('input', event => { if (!(event instanceof InputEvent) || !event.isComposing) applySearch(); });
  search.addEventListener('compositionend', applySearch);
  search.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.isComposing && search.value) {
      event.preventDefault(); event.stopPropagation(); search.value = ''; applySearch();
    }
  });
  requireLobbyElement<HTMLButtonElement>('game-search-clear').onclick = () => {
    search.value = ''; applySearch(); search.focus();
  };
  requireLobbyElement<HTMLButtonElement>('game-favorites-filter').onclick = () => {
    gameLibraryFavoritesOnly = !gameLibraryFavoritesOnly; buildGameSelector();
  };
  requireLobbyElement<HTMLButtonElement>('game-library-reset').onclick = () => resetGameLibraryFilters(true);
  requireLobbyElement<HTMLButtonElement>('game-library-reveal').onclick = revealSelectedLibraryGame;
  requireLobbyElement<HTMLButtonElement>('game-library-empty-reset').onclick = () => resetGameLibraryFilters(true);
}

function libraryFocus(): LibraryFocus | null {
  const element = document.activeElement;
  if (!element || !element.closest('#game-selector, #game-categories')) return null;
  const attributes = ['data-favorite', 'data-rules', 'data-solo', 'data-category', 'data-game-type'];
  for (const attribute of attributes) {
    if (element.hasAttribute(attribute)) return { attribute, value: element.getAttribute(attribute) || '' };
  }
  return null;
}

function restoreLibraryFocus(focus: LibraryFocus | null): void {
  if (!focus) return;
  const target = [...document.querySelectorAll<HTMLElement>('#game-selector [' + focus.attribute + '], #game-categories [' + focus.attribute + ']')]
    .find(element => element.getAttribute(focus.attribute) === focus.value);
  const fallback = document.querySelector<HTMLElement>('#game-selector [data-favorite]')
    || requireLobbyElement('game-favorites-filter');
  (target || fallback)?.focus({ preventScroll: true });
}

function updateGameLibrarySummary(types: string[]): void {
  const search = document.getElementById('game-search') as HTMLInputElement | null;
  if (search && search.value !== gameLibraryQuery) search.value = gameLibraryQuery;
  requireLobbyElement<HTMLButtonElement>('game-search-clear').hidden = !gameLibraryQuery;
  requireLobbyElement('game-library-result').textContent = '显示 ' + types.length + ' / ' + Object.keys(GameModules).length + ' 种玩法';
  const selectedModule = GameModules[selectedGameType];
  requireLobbyElement('game-library-selected').textContent = '已选：' + selectedModule.name;
  const heroGameTitle = document.getElementById('lobby-hero-game-title');
  if (heroGameTitle) heroGameTitle.textContent = selectedModule.name;
  const heroGameDescription = document.getElementById('lobby-hero-game-description');
  if (heroGameDescription) heroGameDescription.textContent = selectedModule.footer || '选择玩法，开启一局';
  requireLobbyElement<HTMLButtonElement>('game-library-reveal').hidden = types.includes(selectedGameType);
  requireLobbyElement<HTMLButtonElement>('game-library-reset').hidden = !gameLibraryQuery && selectedCategory === 'ALL' && !gameLibraryFavoritesOnly;
  const favorites = requireLobbyElement<HTMLButtonElement>('game-favorites-filter');
  favorites.setAttribute('aria-pressed', String(gameLibraryFavoritesOnly));
  favorites.classList.toggle('selected', gameLibraryFavoritesOnly);
  requireLobbyElement('game-favorites-count').textContent = String(readGameFavorites().length);
  requireLobbyElement('game-library-help').textContent = gameLibraryStorageAvailable
    ? '按名称或英文名查找，收藏保存在此浏览器。' : '浏览器暂时无法保存收藏，本次仍可使用，刷新后可能丢失。';
  const empty = requireLobbyElement('game-library-empty');
  empty.hidden = types.length > 0;
  requireLobbyElement('game-library-empty-title').textContent = gameLibraryFavoritesOnly && !readGameFavorites().length
    ? '还没有收藏的玩法' : '没有找到符合条件的玩法';
  requireLobbyElement('game-library-empty-hint').textContent = gameLibraryFavoritesOnly && !readGameFavorites().length
    ? '回到全部玩法，点卡片右上角的星标，下次就能从这里找到。' : '试试其他名称，或清除搜索、分类和收藏筛选。';
}

function buildGameSelector(): void {
  const container = document.getElementById('game-selector');
  if (!container) return;
  bindGameLibraryControls();
  const focus = libraryFocus();
  const types = visibleLibraryTypes();
  const catBox = document.getElementById('game-categories');
  if (catBox) {
    catBox.replaceChildren();
    Object.keys(CATEGORY_LABELS).forEach(value => {
      const cat = value as LobbyGameCategory;
      const chip = document.createElement('button');
      chip.type = 'button'; chip.dataset.category = cat;
      chip.className = 'game-category' + (cat === selectedCategory ? ' selected' : '');
      chip.textContent = CATEGORY_LABELS[cat];
      chip.setAttribute('aria-pressed', String(cat === selectedCategory));
      chip.onclick = () => {
        selectedCategory = cat;
        const matches = visibleLibraryTypes();
        if (!matches.includes(selectedGameType) && matches.length) selectedGameType = matches[0];
        buildGameSelector(); updatePlayerCountSelector(); refreshRooms();
      };
      catBox.appendChild(chip);
    });
  }
  container.replaceChildren();
  types.forEach(type => {
    const module = GameModules[type], selected = type === selectedGameType;
    const favorite = readGameFavorites().includes(type);
    const card = document.createElement('div');
    card.className = 'game-card' + (selected ? ' selected' : '');
    card.dataset.gameType = type; card.dataset.category = GAME_CATEGORY[type]; card.tabIndex = 0;
    card.setAttribute('role', 'group');
    card.setAttribute('aria-label', (selected ? '已选：' : '') + module.name + '：' + (module.footer || ''));
    card.setAttribute('aria-keyshortcuts', 'Enter Space');
    const min = module.minPlayers || 2, max = module.maxPlayers || 2;
    card.innerHTML = `<div class="game-card-icon" aria-hidden="true">${module.icon}</div>
      <div class="game-card-name">${module.name}</div>
      <div class="game-card-desc">${module.footer}</div>
      <div class="game-card-players">${min === max ? min : min + '–' + max} 人 · ${CATEGORY_LABELS[GAME_CATEGORY[type]] || '对战'}</div>
      <span class="game-card-activity" data-activity="${type}" style="display:none"></span>
      <button type="button" class="game-card-favorite" data-favorite="${type}" aria-pressed="${favorite}"
        aria-label="${favorite ? '取消收藏' : '收藏'}${module.name}" title="${favorite ? '取消收藏' : '收藏'}${module.name}">${favorite ? '★' : '☆'}</button>
      <button type="button" class="btn-rules" data-rules="${type}" aria-label="查看${module.name}规则">规则</button>
      ${selected ? `<button type="button" class="btn-solo" data-solo="${type}">▶ 人机对战</button>` : ''}`;
    const activate = (event: Event): void => {
      if (!(event.target instanceof Element)) return;
      const actions: Array<[string, (gameType: string) => void]> = [
        ['data-favorite', toggleGameFavorite], ['data-rules', openRules], ['data-solo', startSoloGame]
      ];
      for (const [attribute, action] of actions) {
        const button = event.target.closest('[' + attribute + ']');
        if (button) { event.stopPropagation(); action(button.getAttribute(attribute) || type); return; }
      }
      selectLibraryGame(type);
    };
    card.onclick = activate;
    card.onkeydown = event => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault(); event.stopPropagation(); activate(event);
    };
    container.appendChild(card);
  });
  updateGameLibrarySummary(types);
  updateGameActivityBadges();
  restoreLibraryFocus(focus);
}

window.addEventListener('storage', (event: StorageEvent) => {
  if (event.key !== GAME_FAVORITES_KEY && event.key !== null) return;
  gameLibraryFavorites = GameLibrary.parseFavorites(event.newValue, GameModules);
  if (typeof updateGameActivityBadges === 'function' && document.getElementById('game-selector')) buildGameSelector();
});

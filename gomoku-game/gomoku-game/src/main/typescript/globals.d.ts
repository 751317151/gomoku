declare const GameModules: Record<string, LobbyGameModule>;
declare let selectedGameType: string;
declare let selectedLbType: string;
declare let selectedRecordDeck: string;
declare let guestToken: string | null;
declare let authMode: 'guest' | 'login' | 'register';
declare let accountInfo: AccountSessionPayload | null;
declare let myName: string;
declare let mySessionId: string | null;
declare let reconnectAttempts: number;
declare let reconnectTimer: ReturnType<typeof setTimeout> | null;
declare let heartbeatTimer: ReturnType<typeof setInterval> | null;
declare let myStone: number;
declare let board: unknown[][];
declare let rpgView: unknown;
declare let actionVersion: unknown;
declare let moveSeq: number;
declare let moveCount: number;
declare let replayMode: boolean;
declare let ws: WebSocket | null;
declare let myId: string | null;
declare let roomId: string;
declare let gameState: string;
declare let currentGameType: string;
declare let targetPlayers: number;
declare let players: Record<string, unknown>;
declare let matchRoomIsPublic: boolean;
declare let latestMatchOverview: { games?: Array<{ gameType: string; waitingPlayers?: number }> } | null;

declare function readPreference(key: string, fallback?: string | null): string | null;
declare function savePreference(key: string, value: string): void;
declare function updatePlayerCountSelector(): void;
declare function refreshRooms(): void;
declare function openRules(type: string): void;
declare function startSoloGame(type: string): void;
declare function updateGameActivityBadges(): void;
declare function syncRecordDeckFilter(): void;
declare function loadMyStats(force?: boolean): Promise<void>;
declare function loadRecentGames(force?: boolean): Promise<void>;
declare function openPlayerProfile(code: string): void;
declare function gameTypeLabel(type: string): string;
declare function formatStamp(timestamp: number): string;
declare function openRecordReplay(id: string, gameType: string | undefined, frame?: number | null, opener?: HTMLElement | null): void;
declare function loadMatchOverview(): void;
declare function showConfirm(message: string, onOk?: () => void): void;
declare function setStatusMsg(message: string, kind: string): void;
declare function send(message: { type: string; [key: string]: unknown }): void;
declare function fallbackCopy(text: string): boolean;
declare function escHtml(value: unknown): string;
declare function loadFriends(): void;
declare function clearPersistedSession(): void;
declare function hideReconnectUi(): void;
declare function hideSettlementEntry(): void;
declare function showLogin(): void;
declare function setStatus(connected: boolean, text: string): void;
declare function updateRematchState(state: unknown): void;
declare function exitReplay(): void;
declare function closeMyReports(): void;

interface AccountSessionPayload {
  token?: string;
  username?: string;
  nickname?: string;
  passwordScheme?: string;
  recoveryCode?: string;
  revoked?: number;
  message?: string;
}

interface Window {
  GameLibrary: typeof GameLibrary;
}

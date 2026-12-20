interface WaitingRoomContext {
  roomId: string;
  socket: WebSocket | null;
}

interface PendingAiFill extends WaitingRoomContext {
  remaining: number;
  expectedCount: number;
  timer: ReturnType<typeof setTimeout> | null;
}

interface RoomInviteContext extends WaitingRoomContext {
  code: string;
  name: string;
  url: string;
  busy: boolean;
}

interface MatchOverviewGame {
  gameType: string;
  waitingPlayers?: number;
}

let matchWaitStartedAt = 0;
let matchWaitTimer: ReturnType<typeof setInterval> | null = null;
let matchTimeoutTimer: ReturnType<typeof setTimeout> | null = null;
let matchWaitRoomId: string | null = null;
let matchRosterRoomId: string | null = null;
let matchAiFill: PendingAiFill | null = null;
let matchWaitPrompt: string | null = null;
let roomInviteContext: RoomInviteContext | null = null;

function waitingConnectionReady(): boolean {
  return ws !== null && ws.readyState === WebSocket.OPEN;
}

function sameWaitingRoom(context: WaitingRoomContext | null): boolean {
  return context !== null && gameState === 'WAITING' && myId !== 'SPECTATOR'
    && roomId === context.roomId && ws === context.socket && waitingConnectionReady();
}

function startMatchWait(): void {
  if (gameState !== 'WAITING' || myId === 'SPECTATOR' || !roomId) {
    stopMatchWait(true);
    return;
  }
  if (matchWaitRoomId !== roomId) {
    stopMatchWait(true);
    matchWaitRoomId = roomId;
    matchWaitStartedAt = Date.now();
  }
  document.getElementById('match-helper')!.style.display = '';
  renderMatchWait();
  if (!matchWaitTimer) matchWaitTimer = setInterval(renderMatchWait, 1000);
  loadMatchOverview();
  if (matchRoomIsPublic && !matchTimeoutTimer && Date.now() - matchWaitStartedAt < 20000) {
    const context: WaitingRoomContext = { roomId, socket: ws };
    matchTimeoutTimer = setTimeout(() => {
      matchTimeoutTimer = null;
      if (!sameWaitingRoom(context) || matchAiFill || roomInviteContext
          || document.getElementById('confirm-dialog')!.classList.contains('show')) return;
      const prompt = '暂时没有匹配到其他玩家，是否补入电脑立即开局？';
      matchWaitPrompt = prompt;
      showConfirm(prompt, () => {
        matchWaitPrompt = null;
        if (sameWaitingRoom(context)) fillSeatsWithAI();
      });
    }, Math.max(0, 20000 - (Date.now() - matchWaitStartedAt)));
  }
}

function cancelWaitingActions(): void {
  if (matchAiFill?.timer) clearTimeout(matchAiFill.timer);
  matchAiFill = null;
  closeRoomInvite();
  if (matchWaitPrompt && document.getElementById('confirm-msg')!.textContent === matchWaitPrompt) {
    (document.getElementById('confirm-cancel') as HTMLButtonElement).click();
  }
  matchWaitPrompt = null;
  updateWaitingButtons();
}

function stopMatchWait(hide: boolean): void {
  if (matchWaitTimer) clearInterval(matchWaitTimer);
  if (matchTimeoutTimer) clearTimeout(matchTimeoutTimer);
  matchWaitTimer = matchTimeoutTimer = null;
  matchWaitStartedAt = 0;
  matchWaitRoomId = matchRosterRoomId = null;
  cancelWaitingActions();
  if (hide) document.getElementById('match-helper')!.style.display = 'none';
  document.getElementById('invite-btn')!.style.display = 'none';
}

function syncWaitingRoom(sourceRoomId: string): void {
  if (gameState !== 'WAITING' || myId === 'SPECTATOR' || sourceRoomId !== roomId) return;
  matchRosterRoomId = sourceRoomId;
  renderMatchWait();
  continueAiFill();
}

function updateWaitingButtons(): void {
  const ready = gameState === 'WAITING' && myId !== 'SPECTATOR' && waitingConnectionReady();
  const fill = document.getElementById('match-fill-ai') as HTMLButtonElement;
  fill.disabled = !ready || matchRosterRoomId !== roomId || matchAiFill !== null;
  fill.textContent = matchAiFill ? '正在确认电脑入座…' : '补齐电脑开局';
  fill.setAttribute('aria-busy', String(matchAiFill !== null));
  document.querySelectorAll<HTMLButtonElement>('[data-room-invite]').forEach(button => { button.disabled = !ready; });
}

function renderMatchWait(): void {
  if (gameState !== 'WAITING' || myId === 'SPECTATOR' || roomId !== matchWaitRoomId) {
    stopMatchWait(true);
    return;
  }
  if (!waitingConnectionReady() && (matchAiFill || roomInviteContext)) cancelWaitingActions();
  const elapsed = Math.max(0, Math.floor((Date.now() - matchWaitStartedAt) / 1000));
  document.getElementById('match-elapsed')!.textContent = (matchRoomIsPublic ? '公开匹配' : '好友房')
    + ' · 已等待 ' + Math.floor(elapsed / 60) + ':' + String(elapsed % 60).padStart(2, '0');
  const count = Object.keys(players).length;
  document.getElementById('match-summary')!.textContent = (GameModules[currentGameType]?.name || currentGameType)
    + (matchRosterRoomId === roomId ? ' · 已入座 ' + count + '/' + targetPlayers + ' · 满员自动开局' : ' · 正在同步座位…');
  document.getElementById('invite-btn')!.style.display = '';
  updateWaitingButtons();
  renderMatchWaitHint();
  refreshRoomInvite();
}

function renderMatchWaitHint(): void {
  const hint = document.getElementById('match-hint');
  if (!hint || gameState !== 'WAITING') return;
  if (!waitingConnectionReady()) {
    hint.textContent = '连接已断开，正在恢复房间；恢复后可继续邀请或补电脑。';
    return;
  }
  if (!matchRoomIsPublic) {
    hint.textContent = '仅凭房号或链接加入 · 邀请好友，或补齐空座立即开局。';
    return;
  }
  const game = latestMatchOverview?.games?.find(item => item.gameType === currentGameType);
  if (!game) {
    hint.textContent = '正在寻找同玩法的在线玩家…';
    return;
  }
  const others = Math.max(0, (game.waitingPlayers || 0) - 1);
  hint.textContent = others > 0 ? '还有 ' + others + ' 人等待本玩法（含本房玩家）· 满员后自动开局。'
    : '暂时没有别人在等这个玩法 · 邀请好友，或补齐空座立即开局。';
}

function finishAiFill(message?: string): void {
  if (matchAiFill?.timer) clearTimeout(matchAiFill.timer);
  matchAiFill = null;
  updateWaitingButtons();
  if (message) setStatusMsg(message, 'waiting');
}

function continueAiFill(): void {
  const pending = matchAiFill;
  if (!pending) return;
  if (!sameWaitingRoom(pending)) {
    finishAiFill();
    return;
  }
  const count = Object.keys(players).length;
  if (count < pending.expectedCount) return;
  if (pending.timer) clearTimeout(pending.timer);
  if (count >= targetPlayers || pending.remaining <= 0) {
    finishAiFill();
    return;
  }
  pending.expectedCount = count + 1;
  pending.remaining--;
  pending.timer = setTimeout(() => {
    if (matchAiFill !== pending) return;
    const stillHere = sameWaitingRoom(pending);
    finishAiFill(stillHere ? '未确认电脑入座，已停止补位；请检查座位后重试。' : undefined);
  }, 6000);
  send({ type: 'ADD_AI', roomId: pending.roomId, data: '4' });
}

function fillSeatsWithAI(): void {
  const context: WaitingRoomContext = { roomId, socket: ws };
  if (matchAiFill || !sameWaitingRoom(context) || matchRosterRoomId !== roomId) return;
  const count = Object.keys(players).length;
  const empty = Math.max(0, targetPlayers - count);
  if (!empty) return;
  matchAiFill = { ...context, remaining: empty, expectedCount: count, timer: null };
  setStatusMsg('正在补齐空座，每个电脑入座后继续…', 'waiting');
  updateWaitingButtons();
  continueAiFill();
}

function refreshRoomInvite(): void {
  if (!roomInviteContext) return;
  if (!sameWaitingRoom(roomInviteContext)) {
    closeRoomInvite();
    return;
  }
  document.getElementById('room-invite-detail')!.textContent = (matchRoomIsPublic ? '公开匹配房' : '好友私人房')
    + ' · 已入座 ' + Object.keys(players).length + '/' + targetPlayers + ' · 满员自动开局';
}

function openRoomInvite(): void {
  const initialContext: WaitingRoomContext = { roomId, socket: ws };
  if (!sameWaitingRoom(initialContext)) return;
  closeRoomInvite();
  const code = roomId.replace(/^ROOM-/, '');
  const name = GameModules[currentGameType]?.name || currentGameType;
  const url = new URL(location.pathname, location.origin);
  url.searchParams.set('room', code);
  url.searchParams.set('game', currentGameType);
  roomInviteContext = { ...initialContext, code, name, url: url.href, busy: false };
  document.getElementById('room-invite-title')!.textContent = '邀请好友玩' + name;
  (document.getElementById('room-invite-code') as HTMLInputElement).value = code;
  (document.getElementById('room-invite-link') as HTMLInputElement).value = url.href;
  document.getElementById('room-invite-status')!.textContent = '把链接发给好友，进入大厅后会自动加入此房。';
  (document.getElementById('room-invite-share') as HTMLButtonElement).hidden = typeof navigator.share !== 'function';
  updateRoomInviteButtons(false);
  refreshRoomInvite();
  (document.getElementById('room-invite-dialog') as HTMLDialogElement).showModal();
}

function closeRoomInvite(): void {
  roomInviteContext = null;
  const dialog = document.getElementById('room-invite-dialog') as HTMLDialogElement;
  if (dialog.open) dialog.close();
}

function updateRoomInviteButtons(busy: boolean): void {
  for (const id of ['room-invite-copy', 'room-invite-share']) {
    (document.getElementById(id) as HTMLButtonElement).disabled = busy;
  }
  (document.getElementById('room-invite-copy') as HTMLButtonElement).textContent = busy ? '正在处理…' : '复制邀请';
}

async function copyInvite(): Promise<void> {
  const context = roomInviteContext;
  if (!context || context.busy || !sameWaitingRoom(context)) return;
  context.busy = true;
  updateRoomInviteButtons(true);
  const text = '来玩' + context.name + '！房间号 ' + context.code + '\n' + context.url;
  let copied = false;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    if (navigator.clipboard?.writeText) {
      await Promise.race([navigator.clipboard.writeText(text), new Promise<never>((_, reject) => {
        timeout = setTimeout(() => reject(new Error('clipboard timeout')), 6000);
      })]);
      copied = true;
    }
  } catch (_) {
  } finally {
    if (timeout) clearTimeout(timeout);
  }
  if (roomInviteContext !== context || !sameWaitingRoom(context)) return;
  if (!copied) copied = fallbackCopy(text);
  context.busy = false;
  updateRoomInviteButtons(false);
  document.getElementById('room-invite-status')!.textContent = copied
    ? '邀请已复制，发给好友即可。房间满员后会自动开局。'
    : '未能自动复制。请点选下方房号或链接，长按或使用 Ctrl+C 手动复制。';
}

async function shareRoomInvite(): Promise<void> {
  const context = roomInviteContext;
  if (!context || context.busy || !sameWaitingRoom(context) || typeof navigator.share !== 'function') return;
  context.busy = true;
  updateRoomInviteButtons(true);
  let message: string;
  try {
    await navigator.share({ title: '邀请好友玩' + context.name, text: '房间号 ' + context.code + '，满员自动开局。', url: context.url });
    message = '已打开系统分享，请在目标应用确认发送。';
  } catch (error: unknown) {
    message = error instanceof DOMException && error.name === 'AbortError' ? '已取消分享，可继续复制邀请或手动转发链接。'
      : isWaitingError(error) && error.name === 'AbortError' ? '已取消分享，可继续复制邀请或手动转发链接。'
        : '无法打开系统分享，请复制邀请或手动转发链接。';
  }
  if (roomInviteContext !== context || !sameWaitingRoom(context)) return;
  context.busy = false;
  updateRoomInviteButtons(false);
  document.getElementById('room-invite-status')!.textContent = message;
}

function isWaitingError(error: unknown): error is { name: string } {
  return typeof error === 'object' && error !== null && 'name' in error && typeof error.name === 'string';
}

const roomInviteDialog = document.getElementById('room-invite-dialog') as HTMLDialogElement;
roomInviteDialog.addEventListener('close', () => {
  if (!roomInviteDialog.open) roomInviteContext = null;
});
roomInviteDialog.addEventListener('keydown', event => {
  if (event.key !== 'Tab' || event.altKey || event.ctrlKey || event.metaKey) return;
  const controls = [...roomInviteDialog.querySelectorAll<HTMLElement>('button:not(:disabled), input')]
    .filter(element => element.getClientRects().length);
  const first = controls[0];
  const last = controls[controls.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last?.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first?.focus();
  }
});

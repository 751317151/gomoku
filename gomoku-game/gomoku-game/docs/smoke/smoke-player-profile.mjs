// 玩家名片端到端冒烟：真实双人五子棋 → 公开统计 → 一对一交手 → 最近同玩 → 好友关系边界 → ELO 榜名片码。
// 默认自启隔离服务；也支持 APP_URL/REST_URL/WS_URL/JAR_PATH/OUT_DIR。
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, openSync, closeSync, readFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const project = fileURLToPath(new URL('../../', import.meta.url));
const jar = resolve(process.env.JAR_PATH || join(project, 'target/gomoku-game-1.0-SNAPSHOT.jar'));
const external = Boolean(process.env.REST_URL || process.env.WS_URL || process.env.APP_URL);
const OUT = resolve(process.env.OUT_DIR || join(project, 'target/player-profile-validation'));
mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let passed = 0, failed = 0;
function check(name, ok, detail) {
  if (ok) { passed++; console.log('[profile] PASS ' + name); }
  else { failed++; console.error('[profile] FAIL ' + name + (detail ? ' :: ' + detail : '')); }
}
async function until(fn, label, timeout = 15000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    try { if (await fn()) return true; } catch (_) {}
    await sleep(80);
  }
  console.error('[profile] 等待超时: ' + label);
  return false;
}
async function freePort() {
  const s = createServer();
  await new Promise((ok, bad) => { s.once('error', bad); s.listen(0, '127.0.0.1', ok); });
  const port = s.address().port;
  await new Promise(ok => s.close(ok));
  return port;
}
let httpPort = 0, wsPort = 0;
if (!external) {
  httpPort = await freePort();
  do { wsPort = await freePort(); } while (wsPort === httpPort);
}
const REST = process.env.REST_URL || 'http://127.0.0.1:' + httpPort;
const WS = process.env.WS_URL || 'ws://127.0.0.1:' + wsPort;

let service = null, serviceFd = null;
async function startService() {
  if (external) return;
  if (!existsSync(jar)) throw new Error('先执行 mvn package，找不到 ' + jar);
  const log = join(OUT, 'server.log');
  serviceFd = openSync(log, 'a');
  // 隔离实例把相对 data/ 固定到本次 OUT_DIR，不能继承仓库根目录的正式测试数据。
  service = spawn(process.env.JAVA_BIN || 'java', ['-jar', jar,
    '--server.address=127.0.0.1', '--server.port=' + httpPort, '--netty.port=' + wsPort,
    '--admin.token=smoke-admin-token', '--coach.enabled=false',
    '--gomoku.records.directory=' + join(OUT, 'data/games'),
    '--gomoku.analytics.directory=' + join(OUT, 'data/analytics')], { cwd: OUT, windowsHide: true, stdio: ['ignore', serviceFd, serviceFd] });
  const ready = await until(async () => {
    if (service.exitCode !== null) throw new Error('服务退出码 ' + service.exitCode);
    const r = await fetch(REST + '/actuator/health', { signal: AbortSignal.timeout(1000) });
    return r.ok;
  }, '隔离服务启动', 90000);
  if (!ready) throw new Error('隔离服务未启动，日志 ' + log + '\\n' + readFileSync(log, 'utf8').slice(-1200));
}
async function stopService() {
  if (!service || service.exitCode !== null) return;
  service.kill();
  await Promise.race([new Promise(ok => service.once('exit', ok)), sleep(5000).then(() => {
    if (service.exitCode === null) service.kill('SIGKILL');
  })]);
  if (serviceFd !== null) { try { closeSync(serviceFd); } catch (_) {} serviceFd = null; }
}
async function request(path, token, options = {}) {
  const headers = Object.assign({}, options.headers || {});
  if (token) headers.Authorization = 'Bearer ' + token;
  const r = await fetch(REST + path, Object.assign({}, options, { headers }));
  let body = null;
  try { body = await r.json(); } catch (_) {}
  return { status: r.status, body };
}
async function newGuest() {
  const r = await request('/api/guest', null, { method: 'POST' });
  if (!r.body || !r.body.token) throw new Error('签发游客失败');
  return r.body;
}
function wsClient(name, token) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(WS);
    const state = { socket, name, messages: [], errors: [], roomId: null, stone: 0, gameStart: null };
    socket.onopen = () => resolve(state);
    socket.onerror = reject;
    socket.onmessage = event => {
      let m; try { m = JSON.parse(String(event.data)); } catch (_) { return; }
      state.messages.push(m);
      if (m.type === 'ERROR') state.errors.push(m.message || '');
      if (m.type === 'WAITING' && m.roomId) state.roomId = m.roomId;
      if (m.type === 'GAME_START') { state.roomId = m.roomId; state.stone = m.stone; state.gameStart = m; }
    };
  });
}
async function waitMessage(state, type, timeout = 15000, from = 0) {
  const ok = await until(() => state.messages.slice(from).some(m => m.type === type), state.name + ' 等待 ' + type, timeout);
  if (!ok) return null;
  const hit = state.messages.slice(from).find(m => m.type === type);
  return { ...hit, __index: state.messages.indexOf(hit) };
}
async function send(state, payload) { state.socket.send(JSON.stringify(payload)); }

let wsA = null, wsB = null;
try {
  console.log('== 玩家名片（真实协议）==');
  await startService();
  const a = await newGuest();
  const b = await newGuest();
  check('两个游客身份签发', !!a.token && !!b.token);

  const anon = await request('/api/players/ABCDEFGH', null);
  check('未带凭证查看名片 401', anon.status === 401, 'status=' + anon.status);

  wsA = await wsClient('名片甲', a.token);
  wsB = await wsClient('名片乙', b.token);
  await send(wsA, { type: 'JOIN', playerName: '名片甲', gameType: 'GOMOKU', guestToken: a.token, createRoom: true, playerCount: 2, entryMode: 'PRIVATE' });
  const waiting = await waitMessage(wsA, 'WAITING');
  check('房主创建等待房', !!waiting && !!waiting.roomId, JSON.stringify(waiting));
  const roomId = waiting && waiting.roomId;
  await send(wsB, { type: 'JOIN', playerName: '名片乙', gameType: 'GOMOKU', guestToken: b.token, roomId });
  const startA = await waitMessage(wsA, 'GAME_START');
  const startB = await waitMessage(wsB, 'GAME_START');
  check('双方进入同一局', !!startA && !!startB && startA.roomId === startB.roomId, JSON.stringify({ a: startA && startA.roomId, b: startB && startB.roomId }));
  check('开局座位带公开好友码', (() => {
    try {
      const data = JSON.parse(startA.data || '{}');
      const seats = data.players || data.roomData?.players || [];
      return seats.length === 2 && seats.every(p => /^[A-HJ-NP-Z2-9]{8}$/.test(p.friendCode || ''));
    } catch (_) { return false; }
  })(), startA && startA.data);

  // 甲执黑：横线 7,7 → 7,11；乙下远角，五手后甲连五。
  const aMoves = [[7,7],[7,8],[7,9],[7,10],[7,11]];
  const bMoves = [[0,0],[0,2],[0,4],[0,6]];
  let seq = 0, over = false;
  let cursorA = 0, cursorB = 0;
  for (let i = 0; i < aMoves.length && !over; i++) {
    await send(wsA, { type: 'MOVE', row: aMoves[i][0], col: aMoves[i][1], moveSeq: seq + 1 });
    // 服务端序号是全局手数；必须等这一手在两端的广播都到达，再发下一手。
    const ownA = await waitMessage(wsA, 'GAME_MOVE', 8000, cursorA);
    if (ownA) { seq = Number(ownA.moveSeq) || seq; cursorA = ownA.__index + 1; }
    const mirrorB = await waitMessage(wsB, 'GAME_MOVE', 8000, cursorB);
    if (mirrorB) { cursorB = mirrorB.__index + 1; }
    if (wsA.messages.some(m => m.type === 'GAME_OVER')) { over = true; break; }
    if (i < bMoves.length) {
      await send(wsB, { type: 'MOVE', row: bMoves[i][0], col: bMoves[i][1], moveSeq: seq + 1 });
      const ownB = await waitMessage(wsB, 'GAME_MOVE', 8000, cursorB);
      if (ownB) { seq = Number(ownB.moveSeq) || seq; cursorB = ownB.__index + 1; }
      const mirrorA = await waitMessage(wsA, 'GAME_MOVE', 8000, cursorA);
      if (mirrorA) { cursorA = mirrorA.__index + 1; }
      if (wsB.messages.some(m => m.type === 'GAME_OVER')) over = true;
    }
  }
  over = await until(() => wsA.messages.some(m => m.type === 'GAME_OVER') || wsB.messages.some(m => m.type === 'GAME_OVER'), '终局广播', 5000);
  check('五子棋自然终局', over, 'seq=' + seq);
  if (over) await sleep(300); // 等待记录索引对 REST 可见

  const listA = await request('/api/friends', a.token);
  const listB = await request('/api/friends', b.token);
  const codeA = listA.body.me.code;
  const codeB = listB.body.me.code;
  check('双方好友码已签发', /^[A-HJ-NP-Z2-9]{8}$/.test(codeA) && /^[A-HJ-NP-Z2-9]{8}$/.test(codeB));

  const strangerView = await request('/api/players/' + codeA, b.token);
  check('名片可按好友码读取', strangerView.status === 200, JSON.stringify(strangerView.body));
  check('陌生人名片不泄露身份与在线状态', !('id' in strangerView.body) && !('online' in strangerView.body), JSON.stringify(strangerView.body));
  check('名片统计来自真实对局', strangerView.body.totalGames === 1 && strangerView.body.wins === 1 && strangerView.body.winRate === 100, JSON.stringify(strangerView.body));
  check('名片返回一对一交手', strangerView.body.headToHead && strangerView.body.headToHead.games === 1
    && strangerView.body.headToHead.losses === 1, JSON.stringify(strangerView.body.headToHead));
  check('名片包含最近对局与成就', (strangerView.body.recentGames || []).length === 1
    && (strangerView.body.achievements || []).length >= 1);

  const selfView = await request('/api/players/' + codeB, b.token);
  check('自己的名片带身份与在线状态', selfView.body.relationship === 'self' && selfView.body.id === b.id && selfView.body.online === true);

  const unknown = await request('/api/players/ZZZZZZZZ', b.token);
  check('未知好友码 404', unknown.status === 404 && unknown.body.code === 'NOT_FOUND');
  const lower = await request('/api/players/' + codeA.toLowerCase(), b.token);
  check('好友码大小写不敏感', lower.status === 200 && lower.body.code === codeA);

  // 陌生人边界必须在加好友之前检查，否则 relationship 已经是 friend，online 本就应该返回。
  const recentForA = await request('/api/players/recent?limit=8', a.token);
  check('最近同玩返回真实对手', recentForA.status === 200 && Array.isArray(recentForA.body.players)
    && recentForA.body.players.length === 1 && recentForA.body.players[0].name === '名片乙'
    && recentForA.body.players[0].games === 1, JSON.stringify(recentForA.body));
  check('最近同玩对陌生人隐藏身份与在线', !('id' in recentForA.body.players[0]) && !('online' in recentForA.body.players[0]), JSON.stringify(recentForA.body.players[0]));
  check('最近同玩带公开码与最近玩法', /^[A-HJ-NP-Z2-9]{8}$/.test(recentForA.body.players[0].code || '')
    && recentForA.body.players[0].gameType === 'GOMOKU', JSON.stringify(recentForA.body.players[0]));
  const recentForB = await request('/api/players/recent?limit=1', b.token);
  check('最近同玩 limit 生效', recentForB.status === 200 && recentForB.body.players.length === 1, JSON.stringify(recentForB.body));
  const recentAnon = await request('/api/players/recent', null);
  check('最近同玩未登录 401', recentAnon.status === 401, 'status=' + recentAnon.status);

  const apply = await request('/api/friends/requests', b.token, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ target: codeA })
  });
  check('按名片好友码发起申请', apply.status === 200, JSON.stringify(apply.body));
  const afterRequest = await request('/api/players/' + codeA, b.token);
  check('申请后关系为 outgoing', afterRequest.body.relationship === 'outgoing' && !!afterRequest.body.id, JSON.stringify(afterRequest.body));
  const accept = await request('/api/friends/requests/' + b.id + '/accept', a.token, { method: 'POST' });
  check('对方同意申请', accept.status === 200, JSON.stringify(accept.body));
  const friendView = await request('/api/players/' + codeA, b.token);
  check('通过后关系为 friend 且可见在线', friendView.body.relationship === 'friend' && friendView.body.online === true, JSON.stringify(friendView.body));
  const recentFriend = await request('/api/players/recent?limit=8', a.token);
  check('好友最近同玩可见在线', recentFriend.body.players[0].relationship === 'friend' && recentFriend.body.players[0].online === true, JSON.stringify(recentFriend.body.players[0]));

  const board = await request('/api/leaderboard?gameType=GOMOKU', b.token);
  check('ELO 榜带公开名片码', Array.isArray(board.body) && board.body.some(row => row.code === codeA) && board.body.every(row => !('_identity' in row) && !('_legacyName' in row)), JSON.stringify(board.body));

  check('页面脚本无协议异常', wsA.errors.length === 0 && wsB.errors.length === 0, JSON.stringify([wsA.errors, wsB.errors]));
  console.log(failed === 0 ? '[profile] PASS (' + passed + '/' + passed + ')' : '[profile] FAIL (' + failed + ' failed, ' + passed + ' passed)');
} catch (error) {
  failed++;
  console.error('[profile] FAIL 异常 :: ' + (error && (error.stack || error.message)));
} finally {
  try { if (wsA) wsA.socket.close(); } catch (_) {}
  try { if (wsB) wsB.socket.close(); } catch (_) {}
  await stopService();
}
process.exit(failed === 0 ? 0 : 1);

// 真实 HTTP + WebSocket：重连身份、设备撤销、改密和恢复码轮换后续局。
// 默认自启隔离服务；复用服务时必须同时提供 REST_URL / WS_URL。
// BINARY_RESPONSES=1 在每个连接先协商二进制响应，请求凭证仍保留 JSON。
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync, mkdirSync, mkdtempSync, openSync, closeSync } from 'node:fs';
import { createServer } from 'node:net';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

const project = fileURLToPath(new URL('../../', import.meta.url));
const out = resolve(process.env.OUT_DIR || join(project, 'target/reconnect-security'));
mkdirSync(out, { recursive: true });
const run = mkdtempSync(join(out, 'run-'));
const clients = [];
const binaryResponses = process.env.BINARY_RESPONSES === '1';
const codec = { ArrayBuffer, DataView, TextDecoder, TextEncoder, Uint8Array };
runInNewContext(readFileSync(join(project, 'src/main/resources/static/js/protocol-codec.js'), 'utf8'), codec);
const sleep = ms => new Promise(done => setTimeout(done, ms));
let service, logFd, passed = 0;
let REST = process.env.REST_URL, WS = process.env.WS_URL;
function check(label, condition) { assert.ok(condition, label); passed++; console.log('[reconnect-security] PASS ' + label); }
async function until(test, label, timeout = 12000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const parseError = clients.find(client => client.parseError)?.parseError;
    if (parseError) throw parseError;
    if (await test()) return; await sleep(30);
  }
  throw new Error('等待超时: ' + label);
}
async function port() {
  const server = createServer();
  await new Promise((done, fail) => { server.once('error', fail); server.listen(0, '127.0.0.1', done); });
  const result = server.address().port;
  await new Promise(done => server.close(done));
  return result;
}
async function start() {
  if (REST || WS) { assert.ok(REST && WS, 'REST_URL 与 WS_URL 必须同时设置'); return; }
  const http = await port();
  let netty; do { netty = await port(); } while (netty === http);
  REST = 'http://127.0.0.1:' + http; WS = 'ws://127.0.0.1:' + netty;
  logFd = openSync(join(run, 'server.log'), 'a');
  service = spawn(process.env.JAVA_BIN || 'java', ['-jar', resolve(process.env.JAR_PATH || join(project, 'target/gomoku-game-1.0-SNAPSHOT.jar')),
    '--server.address=127.0.0.1', '--server.port=' + http, '--netty.port=' + netty],
  { cwd: run, windowsHide: true, stdio: ['ignore', logFd, logFd] });
  let startError; service.on('error', error => { startError = error; });
  await until(async () => {
    if (startError) throw startError;
    if (service.exitCode !== null) throw new Error('隔离服务退出，请检查 ' + join(run, 'server.log'));
    try {
      const response = await fetch(REST + '/actuator/health', { signal: AbortSignal.timeout(1000) });
      return response.ok && (await response.json()).status === 'UP';
    } catch { return false; }
  }, '隔离服务启动', 45000);
}
async function request(path, method = 'GET', token, body) {
  const response = await fetch(REST + path, { method, headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}),
    ...(body ? { 'Content-Type': 'application/json' } : {}) },
  ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(10000) });
  let data = {}; try { data = await response.json(); } catch {}
  return { status: response.status, data };
}
async function connect() {
  const socket = new WebSocket(WS), client = { socket, messages: [], transports: [], closed: false };
  socket.binaryType = 'arraybuffer';
  clients.push(client);
  socket.onmessage = event => {
    try {
      const isText = typeof event.data === 'string';
      const message = isText ? JSON.parse(event.data) : codec.decodeBinary(event.data);
      assert.ok(message, '服务端响应必须完整可解析');
      client.messages.push(message); client.transports.push(isText ? 'text' : 'binary');
    } catch (error) { client.parseError = error; }
  };
  socket.onclose = () => { client.closed = true; };
  client.send = message => socket.send(JSON.stringify(message));
  await new Promise((done, fail) => {
    const timer = setTimeout(() => fail(new Error('WebSocket 握手超时')), 10000);
    socket.onopen = () => { clearTimeout(timer); done(); };
    socket.onerror = () => { clearTimeout(timer); fail(new Error('WebSocket 握手失败')); };
  });
  if (binaryResponses) {
    socket.send(codec.encodeBinary({ type: 'GET_ROOMS' }));
    await until(() => last(client, 'ROOM_LIST'), '二进制响应协商');
  }
  return client;
}
const last = (client, type) => client.messages.filter(message => message.type === type).at(-1);
async function reconnect(sessionId, token) {
  const client = await connect();
  client.send({ type: 'RECONNECT', sessionId, ...(token ? { guestToken: token } : {}) });
  await until(() => last(client, 'GAME_SYNC') || last(client, 'ERROR'), '重连响应');
  return client;
}
async function deny(sessionId, token, label) {
  const client = await reconnect(sessionId, token);
  check(label, !!last(client, 'ERROR') && !last(client, 'GAME_SYNC')
    && !client.messages.some(message => message.playerId || message.sessionId || message.type === 'ROOM_INFO'));
  client.socket.close();
  await until(() => client.closed, '拒绝连接清理');
}
function restored(client, session, playerId, side, seq) {
  const sync = last(client, 'GAME_SYNC');
  assert.ok(sync, '有效凭证应恢复原对局: ' + (last(client, 'ERROR')?.message || '未收到同步'));
  const state = JSON.parse(sync.data);
  assert.equal(sync.sessionId, session); assert.equal(sync.playerId, playerId); assert.equal(sync.stone, side);
  assert.equal(state.moveSeq, seq); assert.equal(state.board[7][7], 1);
  return sync;
}
async function revoked(client, label) {
  await until(() => client.closed, label);
  check(label, client.messages.some(message => message.type === 'ERROR' && message.data === 'SESSION_REVOKED'));
}

try {
  await start();
  const username = 'rc' + Date.now().toString(36);
  const password = 'Reconnect!12345', nextPassword = 'Reconnect!54321';
  const registration = await request('/api/account/register', 'POST', undefined, { username, password, nickname: '重连验收' });
  assert.equal(registration.status, 200);
  const tokenA = registration.data.token;
  const login = await request('/api/account/login', 'POST', undefined, { username, password });
  assert.equal(login.status, 200); const tokenB = login.data.token;
  const guest = await request('/api/guest', 'POST'); assert.equal(guest.status, 200);
  const a = await connect(); a.send({ type: 'HALL_BIND', playerName: '保留设备', guestToken: tokenA });
  a.send({ type: 'GET_ROOMS' }); await until(() => last(a, 'ROOM_LIST'), '主设备大厅绑定');
  const b = await connect(); b.send({ type: 'JOIN', gameType: 'GOMOKU', playerName: '对局设备', guestToken: tokenB, createRoom: true });
  await until(() => last(b, 'WAITING')?.sessionId, '私房创建并收到可恢复会话');
  const waiting = last(b, 'WAITING'), session = waiting.sessionId, playerId = waiting.playerId;
  assert.ok(session && playerId, '重连回归必须取得服务端真实会话与玩家编号');
  const foe = await connect(); foe.send({ type: 'JOIN', gameType: 'GOMOKU', playerName: '对手', guestToken: guest.data.token, roomId: waiting.roomId });
  await until(() => last(b, 'GAME_START') && last(foe, 'GAME_START'), '双人开局');
  assert.equal(last(b, 'GAME_START').stone, 1);
  b.send({ type: 'MOVE', row: 7, col: 7, moveSeq: 1 });
  await until(() => last(foe, 'GAME_MOVE')?.moveSeq === 1, '首手同步');
  b.socket.close(); await until(() => b.closed, '真实掉线');
  await deny(session, undefined, '仅凭房间 sessionId 不能恢复持久身份席位');
  await deny(session, 'invalid-reconnect-token', '伪造凭证不能取得席位或局面');
  await deny(session, guest.data.token, '其他有效身份不能恢复别人的席位');
  const resumedB = await reconnect(session, tokenB); restored(resumedB, session, playerId, 1, 1);
  check('合法重连保留原玩家、座位、棋盘与手数', !last(resumedB, 'ERROR'));
  const logoutOthers = await request('/api/account/logout-others', 'POST', tokenA);
  assert.equal(logoutOthers.status, 200);
  await revoked(resumedB, '退出其他设备立即关闭已经重连的旧连接');
  check('当前设备凭证保留，另一设备 REST 立即失效', (await request('/api/account/me', 'GET', tokenA)).status === 200
    && (await request('/api/account/me', 'GET', tokenB)).status === 401 && !a.closed);
  await deny(session, tokenB, '被撤销设备不能用旧 sessionId 再次复活');
  let current = await reconnect(session, tokenA); restored(current, session, playerId, 1, 1);
  check('同身份的有效当前设备可以接管保留席位', !last(current, 'ERROR'));
  const currentMessages = current.messages.length;
  assert.equal((await request('/api/account/logout-others', 'POST', tokenA)).status, 200);
  current.send({ type: 'GET_ROOMS' });
  await until(() => current.messages.slice(currentMessages).some(message => message.type === 'ROOM_LIST'), '当前凭证保持在线');
  check('重连后的凭证绑定不会误踢当前设备', !current.closed);
  const change = await request('/api/account/password', 'POST', tokenA, { oldPassword: password, newPassword: nextPassword });
  assert.equal(change.status, 200); const tokenC = change.data.token;
  await revoked(current, '改密立即撤销局内旧连接');
  await revoked(a, '改密同时撤销大厅旧连接');
  await deny(session, tokenA, '改密前的凭证不能重连回原局');
  current = await reconnect(session, tokenC); restored(current, session, playerId, 1, 1);
  check('改密当前设备换发凭证后仍能恢复原局', !last(current, 'ERROR'));
  foe.send({ type: 'MOVE', row: 7, col: 8, moveSeq: 2 });
  await until(() => last(current, 'GAME_MOVE')?.moveSeq === 2, '对手继续落子');
  await sleep(350); current.send({ type: 'MOVE', row: 8, col: 7, moveSeq: 3 });
  await until(() => last(foe, 'GAME_MOVE')?.moveSeq === 3, '当前设备继续落子');
  check('换发凭证恢复后双方仍可正常轮流走棋', !last(current, 'ERROR'));
  const recovery = await request('/api/account/recover-password', 'POST', undefined, { username, recoveryCode: change.data.recoveryCode, newPassword: 'Recovered!67890' });
  assert.equal(recovery.status, 200);
  await revoked(current, '恢复码找回密码立即关闭已有对局连接');
  await deny(session, tokenC, '找回密码后的旧凭证同样不能重连');
  current = await reconnect(session, recovery.data.token); restored(current, session, playerId, 1, 3);
  check('恢复码换发的新凭证可找回已有棋盘与席位', !last(current, 'ERROR'));
  assert.equal((await request('/api/account/logout', 'POST', recovery.data.token)).status, 200);
  await revoked(current, '主动退出立即关闭本机已恢复的连接');
  await deny(session, recovery.data.token, '主动退出后旧凭证无法恢复席位');
  check(binaryResponses ? '安全回归所有已协商连接的响应均为二进制' : '默认 JSON 安全回归保持文本响应',
    clients.every(client => client.transports.length > 0 && client.transports.every(type => type === (binaryResponses ? 'binary' : 'text'))));
  console.log('[reconnect-security] PASS ' + passed + '/' + passed);
} catch (error) {
  console.error('[reconnect-security] FAIL', error.stack); process.exitCode = 1;
} finally {
  for (const client of clients) {
    if (client.socket.readyState === WebSocket.OPEN) client.send({ type: 'LEAVE' });
    client.socket.close();
  }
  if (service && service.exitCode === null) {
    const exited = new Promise(done => service.once('exit', done));
    service.kill();
    await Promise.race([exited, sleep(5000)]);
    if (service.exitCode === null) { service.kill('SIGKILL'); await Promise.race([exited, sleep(3000)]); }
  }
  if (logFd !== undefined) closeSync(logFd);
}

// Real REST/WebSocket social-event boundaries against an isolated packaged JAR.
// No external service, browser, production data or third-party package is needed.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const project = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const jar = resolve(process.env.JAR_PATH || join(project, 'target/gomoku-game-1.0-SNAPSHOT.jar'));
const out = resolve(process.env.OUT_DIR || join(project, 'target/social-analytics-' + randomUUID()));
const adminToken = 'smoke-social-admin-token';
const sockets = new Set();
const results = [];
const sleep = ms => new Promise(resolveSleep => setTimeout(resolveSleep, ms));
const auth = token => ({ Authorization: 'Bearer ' + token });
const post = (body, token) => ({ method: 'POST', headers: { 'Content-Type': 'application/json', ...auth(token) }, body: JSON.stringify(body) });
const empty = { roomChatMessages: 0, duelInvites: 0, duelStarts: 0 };
let service, logFd, rest, wsUrl;

function check(label, ok, detail) {
  assert.ok(ok, label + (detail === undefined ? '' : ' :: ' + JSON.stringify(detail)));
  results.push(label);
  console.log('[social-analytics] PASS ' + label);
}
async function until(test, label, timeout = 12000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) { if (await test()) return; await sleep(70); }
  throw new Error('等待超时: ' + label);
}
async function freePort() {
  const server = createServer();
  await new Promise((ok, fail) => { server.once('error', fail); server.listen(0, '127.0.0.1', ok); });
  const port = server.address().port;
  await new Promise((ok, fail) => server.close(error => error ? fail(error) : ok()));
  return port;
}
async function startService() {
  const requestedHttpPort = Number(process.env.SMOKE_HTTP_PORT || 0);
  const requestedWsPort = Number(process.env.SMOKE_WS_PORT || 0);
  const httpPort = requestedHttpPort > 0 ? requestedHttpPort : await freePort();
  let wsPort = requestedWsPort;
  if (wsPort <= 0) do { wsPort = await freePort(); } while (httpPort === wsPort);
  if (httpPort === wsPort) throw new Error('HTTP 与 WebSocket 测试端口不能相同');
  rest = 'http://127.0.0.1:' + httpPort;
  wsUrl = 'ws://127.0.0.1:' + wsPort;
  report.rest = rest;
  report.ws = wsUrl;
  logFd = openSync(join(out, 'server.log'), 'a');
  service = spawn(process.env.JAVA_BIN || 'java', [
    '-Xms16m', '-Xmx192m', '-XX:ReservedCodeCacheSize=64m', '-XX:MaxDirectMemorySize=96m', '-XX:ActiveProcessorCount=1',
    '-jar', jar, '--server.address=127.0.0.1', '--server.port=' + httpPort, '--netty.port=' + wsPort,
    '--admin.token=' + adminToken, '--coach.enabled=false'
  ], { cwd: out, windowsHide: true, stdio: ['ignore', logFd, logFd] });
  let startupError;
  service.once('error', error => { startupError = error; });
  await until(async () => {
    if (startupError) throw startupError;
    if (service.exitCode !== null) throw new Error('隔离服务退出，见 ' + join(out, 'server.log'));
    try { return (await fetch(rest + '/actuator/health', { signal: AbortSignal.timeout(1000) })).ok; } catch (_) { return false; }
  }, '隔离服务启动', Number(process.env.SERVICE_STARTUP_TIMEOUT_MS || 180000));
}
async function stopService() {
  if (service && service.exitCode === null && service.signalCode === null) {
    const exited = new Promise(done => service.once('exit', () => done(true)));
    service.kill();
    let stopped = await Promise.race([exited, sleep(5000).then(() => false)]);
    if (!stopped) {
      service.kill('SIGKILL');
      stopped = await Promise.race([exited, sleep(5000).then(() => false)]);
    }
    if (!stopped) throw new Error('隔离服务未确认退出，禁止复用数据目录；PID=' + service.pid);
  }
  if (logFd !== undefined) { closeSync(logFd); logFd = undefined; }
}
async function request(path, options = {}) {
  const response = await fetch(rest + path, { ...options, signal: AbortSignal.timeout(10000) });
  let body;
  try { body = await response.json(); } catch (_) { body = null; }
  return { status: response.status, body };
}
async function social() {
  const response = await request('/api/admin/ops?days=7', { headers: { 'X-Admin-Token': adminToken } });
  assert.equal(response.status, 200);
  const value = response.body?.funnel?.social;
  assert.ok(value && Object.keys(empty).every(key => Number.isInteger(value[key]) && value[key] >= 0), '社交计数结构完整');
  return value;
}
async function expectSocial(label, expected) {
  const actual = await social();
  check(label, Object.keys(empty).every(key => actual[key] === expected[key]), { actual, expected });
}
async function guest() {
  const response = await request('/api/guest', { method: 'POST' });
  assert.equal(response.status, 200);
  assert.ok(response.body.id && response.body.token);
  return response.body;
}
async function connectHall(name, token) {
  const ws = new WebSocket(wsUrl); sockets.add(ws);
  const state = { ws, name, token, messages: [], roomLists: 0 };
  ws.onmessage = event => {
    const message = JSON.parse(String(event.data));
    state.messages.push(message);
    if (message.type === 'ROOM_LIST') state.roomLists++;
  };
  await new Promise((ok, bad) => {
    const timer = setTimeout(() => bad(new Error('WebSocket连接超时')), 10000);
    ws.onopen = () => { clearTimeout(timer); ok(); };
    ws.onerror = () => { clearTimeout(timer); bad(new Error('WebSocket连接失败')); };
  });
  ws.send(JSON.stringify({ type: 'HALL_BIND', playerName: name, guestToken: token }));
  await barrier(state);
  return state;
}
// Requests on one channel are processed in order. ROOM_LIST is a barrier after
// earlier CHAT/LEAVE frames, making negative assertions independent of sleeps.
async function barrier(state) {
  const before = state.roomLists;
  state.ws.send(JSON.stringify({ type: 'GET_ROOMS' }));
  await until(() => state.roomLists > before, '同一连接消息处理完成');
}
async function befriend(a, b) {
  const profile = await request('/api/friends', { headers: auth(a.token) });
  assert.equal(profile.status, 200);
  const sent = await request('/api/friends/requests', post({ target: profile.body.me.code }, b.token));
  assert.equal(sent.status, 200);
  const accepted = await request('/api/friends/requests/' + b.id + '/accept', { method: 'POST', headers: auth(a.token) });
  assert.equal(accepted.status, 200);
}
function chats(state) { return state.messages.filter(message => message.type === 'GAME_CHAT'); }

mkdirSync(out, { recursive: true });
const report = { startedAt: new Date().toISOString(), jar, out };
try {
  assert.ok(existsSync(jar), '先执行 mvn package');
  report.jarSha256 = createHash('sha256').update(readFileSync(jar)).digest('hex').toUpperCase();
  await startService();
  check('运营看板拒绝匿名访问', (await request('/api/admin/ops')).status === 403);
  check('运营看板拒绝错误管理令牌', (await request('/api/admin/ops', { headers: { 'X-Admin-Token': 'invalid' } })).status === 403);
  await expectSocial('隔离服务初始社交计数为零', empty);
  const a = await guest(), b = await guest();
  await befriend(a, b);
  const hallA = await connectHall('社交甲', a.token), hallB = await connectHall('社交乙', b.token);

  const invalid = await request('/api/duels', post({ target: b.id, gameType: 'INVALID' }, a.token));
  check('无效玩法邀请被拒绝', invalid.status === 400);
  await expectSocial('被拒邀请不增加任何社交指标', empty);
  const created = await request('/api/duels', post({ target: b.id, gameType: 'GOMOKU' }, a.token));
  check('真实好友约战邀请成功', created.status === 200 && !!created.body?.invite?.id);
  const inviteId = created.body.invite.id;
  const invited = { ...empty, duelInvites: 1 };
  await expectSocial('单次邀请只增加一个邀请事件', invited);
  check('重复邀请被拒绝', (await request('/api/duels', post({ target: b.id, gameType: 'UNO' }, a.token))).status === 409);
  check('发起人不能代替接收人接受', (await request('/api/duels/' + inviteId + '/accept', { method: 'POST', headers: auth(a.token) })).status === 403);
  await expectSocial('重复邀请及越权接受不增加计数', invited);

  const accepted = await request('/api/duels/' + inviteId + '/accept', { method: 'POST', headers: auth(b.token) });
  check('接收人真实接受约战', accepted.status === 200);
  await until(() => [hallA, hallB].every(hall => hall.messages.some(message => message.type === 'GAME_START' && message.roomId === accepted.body.roomId)), '双方实际进入同一局');
  check('双方均收到同一约战房的GAME_START', [hallA, hallB].every(hall => hall.messages.filter(message => message.type === 'GAME_START').length === 1));
  const started = { ...invited, duelStarts: 1 };
  await expectSocial('双人开局只记录一次约战开局事件', started);
  check('同一邀请不能重复接受', (await request('/api/duels/' + inviteId + '/accept', { method: 'POST', headers: auth(b.token) })).status === 404);
  await expectSocial('重复接受不重复记录开局', started);

  for (const message of ['', '   ', '\u0000\u0001\u0002'])
    hallA.ws.send(JSON.stringify({ type: 'CHAT', message }));
  await barrier(hallA);
  await expectSocial('空白及仅控制字符消息不计数', started);
  check('无效聊天未广播给任一玩家', chats(hallA).length === 0 && chats(hallB).length === 0);
  hallA.ws.send(JSON.stringify({ type: 'CHAT', message: '这局一起玩' }));
  hallA.ws.send(JSON.stringify({ type: 'CHAT', message: '限流消息不能被统计' }));
  await barrier(hallA);
  await until(() => chats(hallB).length > 0, '接收人收到真实聊天');
  const chatted = { ...started, roomChatMessages: 1 };
  await expectSocial('成功聊天加一且同秒限流消息不增加计数', chatted);
  check('双方仅收到成功接受的同一条聊天', [hallA, hallB].every(hall => chats(hall).length === 1 && chats(hall)[0].message === '这局一起玩'));
  hallA.ws.send(JSON.stringify({ type: 'LEAVE' }));
  await barrier(hallA);
  hallA.ws.send(JSON.stringify({ type: 'CHAT', message: '离房后不能继续计数' }));
  await barrier(hallA);
  await expectSocial('离房后的聊天不会计入房间指标', chatted);

  // Wait for the service's normal asynchronous flush, then restart the actual
  // packaged service against the same isolated data instead of injecting data.
  const analytics = join(out, 'data/analytics');
  await until(() => existsSync(analytics) && readdirSync(analytics).filter(name => /^\d{4}-\d{2}-\d{2}\.json$/.test(name)).some(name => {
    const day = JSON.parse(readFileSync(join(analytics, name), 'utf8'));
    return Object.keys(chatted).every(key => day[key] === chatted[key]);
  }), '社交统计异步落盘', 20000);
  check('真实社交事件已按日落盘', true);
  for (const socket of sockets) { socket.close(); }
  sockets.clear();
  await stopService();
  await startService();
  await expectSocial('打包服务重启后社交计数完整恢复', chatted);
  report.passed = true;
} catch (error) {
  report.passed = false;
  report.failure = error.stack || String(error);
  console.error('[social-analytics] FAIL ' + report.failure);
  process.exitCode = 1;
} finally {
  for (const socket of sockets) { try { socket.close(); } catch (_) {} }
  await stopService();
  report.assertions = results.length;
  report.checks = results;
  report.finishedAt = new Date().toISOString();
  writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2) + '\n', 'utf8');
  console.log('[social-analytics] ' + (report.passed ? 'PASS' : 'FAIL') + ' (' + results.length + ')');
  console.log('[social-analytics] artifacts: ' + out);
}

// Real Netty mixed transport: binary responses, JSON credentials/versioned
// actions, reconnect, social fallback, invalid frames and natural settlement.
import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdirSync, mkdtempSync, openSync, closeSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { runInNewContext } from 'node:vm';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const project = fileURLToPath(new URL('../../', import.meta.url));
const out = resolve(process.env.OUT_DIR || join(project, 'target/binary-transport-validation'));
mkdirSync(out, { recursive: true });
const run = mkdtempSync(join(out, 'run-'));
const codecPath = resolve(project, 'src/main/resources/static/js/protocol-codec.js');
const sandbox = { ArrayBuffer, DataView, TextDecoder, TextEncoder, Uint8Array };
runInNewContext(readFileSync(codecPath, 'utf8'), sandbox, { filename: 'protocol-codec.js' });

const clients = [];
const sleep = ms => new Promise(done => setTimeout(done, ms));
let service, logFd, restUrl, wsUrl, passed = 0;
function check(label, condition) {
  assert.ok(condition, label);
  passed++;
  console.log('[binary-transport] PASS ' + label);
}
async function until(test, label, timeout = 12000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const parseError = clients.find(client => client.parseError)?.parseError;
    if (parseError) throw parseError;
    if (await test()) return;
    if (service && service.exitCode !== null) throw new Error('隔离服务已退出：' + join(run, 'server.log'));
    await sleep(30);
  }
  throw new Error('等待超时：' + label);
}
async function freePort() {
  const server = createServer();
  await new Promise((done, fail) => {
    server.once('error', fail);
    server.listen(0, '127.0.0.1', done);
  });
  const value = server.address().port;
  await new Promise(done => server.close(done));
  return value;
}
async function startService() {
  const httpPort = await freePort();
  let nettyPort;
  do { nettyPort = await freePort(); } while (nettyPort === httpPort);
  restUrl = 'http://127.0.0.1:' + httpPort;
  wsUrl = 'ws://127.0.0.1:' + nettyPort;
  logFd = openSync(join(run, 'server.log'), 'a');
  service = spawn(process.env.JAVA_BIN || 'java', [
    '-jar', resolve(process.env.JAR_PATH || join(project, 'target/gomoku-game-1.0-SNAPSHOT.jar')),
    '--server.address=127.0.0.1', '--server.port=' + httpPort, '--netty.port=' + nettyPort
  ], { cwd: run, windowsHide: true, stdio: ['ignore', logFd, logFd] });
  let startError;
  service.on('error', error => { startError = error; });
  await until(async () => {
    if (startError) throw startError;
    try {
      const response = await fetch(restUrl + '/actuator/health', { signal: AbortSignal.timeout(1000) });
      return response.ok && (await response.json()).status === 'UP';
    } catch { return false; }
  }, '隔离服务启动', 45000);
}
async function connect() {
  const socket = new WebSocket(wsUrl);
  socket.binaryType = 'arraybuffer';
  const client = { socket, messages: [], transports: [], received: [], closed: false };
  clients.push(client);
  socket.onmessage = event => {
    client.transports.push(typeof event.data === 'string' ? 'text' : 'binary');
    try {
      let message;
      if (typeof event.data === 'string') message = JSON.parse(event.data);
      else if (event.data instanceof ArrayBuffer) {
        const decoded = sandbox.decodeBinary(event.data);
        assert.ok(decoded, '服务端二进制响应必须完整可解析');
        message = JSON.parse(JSON.stringify(decoded));
      } else if (ArrayBuffer.isView(event.data)) {
        const bytes = new Uint8Array(event.data.buffer, event.data.byteOffset, event.data.byteLength);
        const decoded = sandbox.decodeBinary(bytes.slice().buffer);
        assert.ok(decoded, '服务端二进制响应必须完整可解析');
        message = JSON.parse(JSON.stringify(decoded));
      }
      assert.ok(message, '不支持的 WebSocket 响应');
      client.messages.push(message);
      client.received.push({ message, transport: typeof event.data === 'string' ? 'text' : 'binary' });
    } catch (error) {
      client.parseError = error;
    }
  };
  socket.onclose = event => { client.closed = true; client.closeCode = event.code; };
  await new Promise((done, fail) => {
    const timer = setTimeout(() => fail(new Error('WebSocket 握手超时')), 10000);
    socket.onopen = () => { clearTimeout(timer); done(); };
    socket.onerror = () => { clearTimeout(timer); fail(new Error('WebSocket 握手失败')); };
  });
  client.sendBinary = message => {
    const frame = sandbox.encodeBinary(message);
    assert.ok(frame instanceof sandbox.ArrayBuffer, '编码器应为已知消息生成二进制帧');
    socket.send(frame);
  };
  client.sendJson = message => socket.send(JSON.stringify(message));
  return client;
}
const last = (client, type) => client.messages.filter(message => message.type === type).at(-1);
const stateOf = message => JSON.parse(message?.data || '{}');
const versionOf = client => stateOf([...client.messages].reverse().find(message => stateOf(message).actionVersion)).actionVersion;
async function api(path, method = 'POST', token, body) {
  const response = await fetch(restUrl + path, { method, signal: AbortSignal.timeout(10000),
    headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}) });
  const data = await response.json();
  assert.ok(response.ok, path + ': ' + response.status);
  return data;
}
async function negotiate(client) {
  client.sendBinary({ type: 'GET_ROOMS' });
  await until(() => last(client, 'ROOM_LIST'), '二进制响应协商');
  assert.equal(client.received.find(record => record.message.type === 'ROOM_LIST').transport, 'binary');
}
async function naturalFinish(black, white, versioned) {
  const remaining = [[black, 7, 6], [white, 0, 0], [black, 7, 5], [white, 0, 1],
    [black, 7, 4], [white, 0, 2], [black, 7, 3]];
  for (let index = 0; index < remaining.length; index++) {
    const [client, row, col] = remaining[index], seq = index + 3;
    const move = { type: 'MOVE', row, col, moveSeq: seq, ...(versioned ? { actionVersion: versionOf(client) } : {}) };
    if (versioned || client === white) client.sendJson(move); else client.sendBinary(move);
    await until(() => last(black, 'GAME_MOVE')?.moveSeq === seq && last(white, 'GAME_MOVE')?.moveSeq === seq, '自然对局第 ' + seq + ' 手');
  }
  await until(() => last(black, 'GAME_OVER') && last(white, 'GAME_OVER'), '自然五连结算');
  const over = last(black, 'GAME_OVER'), result = stateOf(over);
  assert.equal(last(black, 'GAME_MOVE').moveSeq, 9);
  assert.equal(last(white, 'GAME_MOVE').moveSeq, 9);
  assert.equal(result.moveHistory.length, 9);
  assert.deepEqual(result.moveHistory, stateOf(last(white, 'GAME_OVER')).moveHistory);
  assert.equal(over.winner, last(black, 'GAME_SYNC')?.playerId || last(black, 'GAME_START')?.playerId);
  assert.equal(over.winner, last(white, 'GAME_OVER').winner);
  const board = Array.from({ length: 15 }, () => Array(15).fill(0));
  for (const [row, col, side] of result.moveHistory) board[row][col] = side;
  assert.deepEqual(board[7].slice(3, 8), [1, 1, 1, 1, 1]);
  assert.equal(result.winLine.length, 5);
  const records = await api('/api/games?limit=20', 'GET');
  const summary = records.find(record => record.roomId === over.roomId);
  assert.ok(summary, '自然对局应进入历史索引');
  const recordPath = join(run, 'data/games', summary.id + '.json');
  await until(() => existsSync(recordPath), '自然对局棋谱实际落盘');
  const saved = JSON.parse(readFileSync(recordPath, 'utf8'));
  assert.equal(saved.moveCount, 9);
  assert.deepEqual(saved.moveHistory, result.moveHistory);
}

try {
  await startService();
  const first = await connect();
  first.sendBinary({ type: 'GET_ROOMS' });
  await until(() => last(first, 'ROOM_LIST'), '二进制 GET_ROOMS 响应');
  check('真实服务接收二进制 GET_ROOMS 并回传可解析大厅列表', Array.isArray(JSON.parse(last(first, 'ROOM_LIST').data)));

  first.sendBinary({ type: 'JOIN', playerName: '二进制甲', roomId: null, gameType: 'GOMOKU',
    deck: null, deckCards: null, createRoom: true, playerCount: 2, entryMode: 'PUBLIC' });
  await until(() => last(first, 'WAITING')?.sessionId, '二进制建房并收到会话');
  const roomId = last(first, 'WAITING').roomId;
  assert.ok(roomId, '建房应分配房间号');

  const second = await connect();
  second.sendJson({ type: 'JOIN', playerName: 'JSON乙', roomId, gameType: 'GOMOKU', createRoom: false, playerCount: 2 });
  await until(() => last(first, 'GAME_START') && last(second, 'GAME_START'), '双方开局');
  assert.equal(last(first, 'GAME_START').roomId, roomId);
  assert.equal(last(second, 'GAME_START').roomId, roomId);
  check('二进制 JOIN 与默认 JSON JOIN 客户端进入同一真人房', true);

  first.sendBinary({ type: 'MOVE', row: 7, col: 7, moveSeq: 1 });
  await until(() => last(second, 'GAME_MOVE')?.moveSeq === 1, '首手广播');
  assert.equal(last(second, 'GAME_MOVE').row, 7);
  assert.equal(last(second, 'GAME_MOVE').col, 7);
  await sleep(350);
  second.sendJson({ type: 'MOVE', row: 7, col: 8, moveSeq: 2 });
  await until(() => last(first, 'GAME_MOVE')?.moveSeq === 2, '第二手广播');
  assert.equal(last(first, 'GAME_MOVE').row, 7);
  assert.equal(last(first, 'GAME_MOVE').col, 8);
  check('二进制与 JSON MOVE 混合对局并同步正确手数与坐标', true);

  check('二进制协商仅作用于二进制连接，JSON 对端保持文本帧',
    first.transports.length > 0 && first.transports.every(type => type === 'binary')
      && second.transports.length > 0 && second.transports.every(type => type === 'text'));
  check('协议链路无解析异常或服务端错误',
    !first.parseError && !second.parseError && !last(first, 'ERROR') && !last(second, 'ERROR'));
  await naturalFinish(first, second, false);
  check('二进制与 JSON 客户端自然完成五连并收到一致结算', true);

  const account = await api('/api/account/register', 'POST', undefined, {
    username: 'bin' + Date.now().toString(36), password: 'BinarySmoke!123', nickname: '二进制账号' });
  const guest = await api('/api/guest');
  const authenticated = await connect(); await negotiate(authenticated);
  authenticated.sendJson({ type: 'HALL_BIND', playerName: '二进制账号', guestToken: account.token });
  authenticated.sendJson({ type: 'JOIN', playerName: '二进制账号', gameType: 'GOMOKU', createRoom: true, guestToken: account.token });
  await until(() => last(authenticated, 'WAITING')?.sessionId, '协商后带凭证 JSON JOIN');
  const waiting = last(authenticated, 'WAITING');
  assert.ok(waiting.sessionId); assert.equal(waiting.gameType, 'GOMOKU');
  const foe = await connect();
  foe.sendJson({ type: 'JOIN', playerName: 'JSON账号对手', roomId: waiting.roomId, gameType: 'GOMOKU', guestToken: guest.token });
  await until(() => last(authenticated, 'GAME_START') && last(foe, 'GAME_START'), '持久身份双人开局');
  const originalVersion = versionOf(authenticated); assert.ok(originalVersion);
  authenticated.sendJson({ type: 'MOVE', row: 7, col: 7, moveSeq: 1, actionVersion: originalVersion });
  await until(() => last(foe, 'GAME_MOVE')?.moveSeq === 1, '版本化首手');
  foe.sendJson({ type: 'MOVE', row: 7, col: 8, moveSeq: 2, actionVersion: versionOf(foe) });
  await until(() => last(authenticated, 'GAME_MOVE')?.moveSeq === 2, '版本化第二手');
  check('协商连接通过 JSON 保留身份与行动版本，正常广播二进制响应',
    authenticated.transports.every(type => type === 'binary') && foe.transports.every(type => type === 'text'));

  authenticated.sendJson({ type: 'MOVE', row: 7, col: 6, moveSeq: 3, actionVersion: originalVersion });
  await until(() => last(authenticated, 'GAME_SYNC'), '旧行动版本拒绝并同步');
  assert.equal(stateOf(last(authenticated, 'GAME_SYNC')).moveSeq, 2);
  assert.equal(stateOf(last(authenticated, 'GAME_SYNC')).board[7][6], 0);
  check('旧行动版本不会重复执行，二进制 GAME_SYNC 校准真实局面', last(foe, 'GAME_MOVE').moveSeq === 2);
  authenticated.socket.close(); await until(() => authenticated.closed, '持久身份真实断线');

  for (const [label, token] of [['缺少凭证', undefined], ['其他身份', guest.token]]) {
    const intruder = await connect(); await negotiate(intruder);
    intruder.sendJson({ type: 'RECONNECT', sessionId: waiting.sessionId, ...(token ? { guestToken: token } : {}) });
    await until(() => last(intruder, 'ERROR'), label + '重连拒绝');
    check(label + '不能凭 sessionId 获取身份席位或棋盘', !last(intruder, 'GAME_SYNC')
      && !intruder.messages.some(message => message.playerId || message.sessionId || message.type === 'ROOM_INFO'));
    intruder.socket.close(); await until(() => intruder.closed, '拒绝连接清理');
  }
  const resumed = await connect(); await negotiate(resumed);
  resumed.sendJson({ type: 'RECONNECT', sessionId: waiting.sessionId, guestToken: account.token });
  await until(() => last(resumed, 'GAME_SYNC'), '带凭证恢复二进制响应连接');
  const sync = last(resumed, 'GAME_SYNC');
  check('合法重连恢复原房间、玩家、棋色、会话及两手盘面', sync.roomId === waiting.roomId
    && sync.playerId === waiting.playerId && sync.sessionId === waiting.sessionId && sync.stone === 1
    && stateOf(sync).moveSeq === 2 && stateOf(sync).board[7][7] === 1 && stateOf(sync).board[7][8] === 2
    && resumed.received.find(record => record.message.type === 'GAME_SYNC').transport === 'binary');

  const friends = await api('/api/friends', 'GET', account.token);
  await api('/api/friends/requests', 'POST', guest.token, { target: friends.me.code });
  await until(() => last(resumed, 'FRIEND_EVENT'), '二进制连接上的社交文本回退');
  check('同一连接的 FRIEND_EVENT 保持 JSON，其他响应继续使用二进制',
    resumed.received.find(record => record.message.type === 'FRIEND_EVENT').transport === 'text'
    && resumed.received.filter(record => record.message.type !== 'FRIEND_EVENT').every(record => record.transport === 'binary'));
  await naturalFinish(resumed, foe, true);
  check('身份重连后继续版本化走棋至自然结算，两端棋盘一致',
    !last(resumed, 'ERROR') && !last(foe, 'ERROR') && !resumed.parseError && !foe.parseError);

  for (const [label, bytes] of [
    ['错误版本', [0xca, 0xfe, 2, 1]], ['服务端类型', [0xca, 0xfe, 1, 50]],
    ['残缺落子', [0xca, 0xfe, 1, 5, 7, 7]], ['尾随字节', [0xca, 0xfe, 1, 1, 0]]
  ]) {
    const invalid = await connect(); invalid.socket.send(new Uint8Array(bytes));
    await until(() => invalid.closed, label + '协议关闭');
    check(label + '在真实服务上以1002关闭且不返回业务消息', invalid.closeCode === 1002 && invalid.messages.length === 0);
  }
  console.log('[binary-transport] PASS ' + passed + '/' + passed);
} catch (error) {
  console.error('[binary-transport] FAIL ' + error.stack);
  process.exitCode = 1;
} finally {
  for (const client of clients) {
    if (client.socket.readyState === WebSocket.OPEN) client.sendJson({ type: 'LEAVE' });
    client.socket.close();
  }
  if (service && service.exitCode === null) {
    const exited = new Promise(done => service.once('exit', done));
    service.kill();
    await Promise.race([exited, sleep(5000)]);
    if (service.exitCode === null) {
      service.kill('SIGKILL');
      await Promise.race([exited, sleep(3000)]);
    }
  }
  if (logFd !== undefined) closeSync(logFd);
}

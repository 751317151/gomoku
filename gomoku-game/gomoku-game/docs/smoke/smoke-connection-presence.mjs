// 真实 HTTP + WebSocket：公开连接快照、独立重连期限与不中断的原有棋钟。
// 只连接隔离服务，不自行启动 Java；REST_URL / WS_URL 可覆盖默认测试端口。
import assert from 'node:assert/strict';

const REST = process.env.REST_URL || 'http://127.0.0.1:19220';
const WS = process.env.WS_URL || 'ws://127.0.0.1:19221';
const clients = [], snapshotProblems = [];
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let passed = 0, snapshotCount = 0;
function check(label, condition) { assert.ok(condition, label); passed++; console.log('[connection-presence] PASS ' + label); }
async function until(test, label, timeout = 12000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) { if (await test()) return; await sleep(30); }
  throw new Error('等待超时: ' + label);
}
const last = (client, type) => client.messages.filter(event => event.message.type === type).at(-1);
const seat = (snapshot, id) => snapshot?.seats?.find(item => item.playerId === id);
const hasDeadline = item => item?.reconnectDeadline != null;
const clearDeadlines = snapshot => !!snapshot && snapshot.seats.every(item => !hasDeadline(item));
const statuses = client => client.messages.filter(event => event.message.type === 'PLAYER_STATUS');
function publicSeats(snapshot) {
  return snapshot.seats.map(item => ({ playerId: item.playerId, side: item.side, connected: item.connected,
    ...(hasDeadline(item) ? { reconnectDeadline: item.reconnectDeadline } : {}) })).sort((a, b) => a.side - b.side);
}
function recordSnapshot(client, source, snapshot) {
  snapshotCount++;
  try {
    assert.ok(snapshot && typeof snapshot === 'object');
    assert.deepEqual(Object.keys(snapshot).sort(), ['seats', 'serverTime']);
    assert.ok(Number.isSafeInteger(snapshot.serverTime) && snapshot.serverTime > 1e12);
    assert.ok(Array.isArray(snapshot.seats));
    assert.equal(new Set(snapshot.seats.map(item => item.playerId)).size, snapshot.seats.length);
    assert.equal(new Set(snapshot.seats.map(item => item.side)).size, snapshot.seats.length);
    for (const item of snapshot.seats) {
      assert.ok(Object.keys(item).every(key => ['playerId', 'side', 'connected', 'reconnectDeadline'].includes(key)), '快照只能含公开连接字段');
      assert.equal(typeof item.playerId, 'string'); assert.ok(item.playerId.length > 0);
      assert.ok(Number.isInteger(item.side) && item.side >= 1 && item.side <= 8);
      assert.equal(typeof item.connected, 'boolean');
      if (hasDeadline(item)) { assert.ok(Number.isSafeInteger(item.reconnectDeadline)); assert.equal(item.connected, false); }
    }
  } catch (error) { snapshotProblems.push({ source, room: client.room, message: error.message }); }
  client.connection = snapshot;
  client.snapshots.push({ source, snapshot });
}
async function connect(token) {
  const socket = new WebSocket(WS);
  const client = { socket, token, room: null, id: null, session: null, side: 0, seq: 0, version: null,
    state: null, view: null, timers: null, timerCount: 0, connection: null, messages: [], snapshots: [], errors: [], closed: false };
  clients.push(client);
  client.send = message => { assert.equal(socket.readyState, WebSocket.OPEN, '发送时连接应在线'); socket.send(JSON.stringify(message)); };
  socket.onclose = () => { client.closed = true; };
  socket.onmessage = event => {
    const message = JSON.parse(String(event.data));
    let data = {}; try { data = JSON.parse(message.data || '{}'); } catch {}
    client.messages.push({ message, data, receivedAt: Date.now() });
    if (message.type === 'ERROR') client.errors.push({ message: message.message, data: message.data });
    if (message.roomId) client.room = message.roomId;
    if (message.sessionId) client.session = message.sessionId;
    if (message.playerId && ['WAITING', 'GAME_START', 'GAME_SYNC'].includes(message.type)) client.id = message.playerId;
    if (Number(message.stone) > 0 && ['GAME_START', 'GAME_SYNC'].includes(message.type)) client.side = message.stone;
    if (message.type === 'WAITING') client.state = 'WAITING';
    if (message.type === 'GAME_START') { client.state = 'PLAYING'; client.seq = 0; }
    if (message.type === 'GAME_SYNC') { client.state = data.state; client.seq = data.moveSeq; }
    if (message.type === 'GAME_MOVE') client.seq = message.moveSeq;
    if (message.type === 'GAME_OVER') client.state = 'FINISHED';
    if (data.view || data.roomData?.view) client.view = data.view || data.roomData.view;
    if (data.actionVersion || data.roomData?.actionVersion) client.version = data.actionVersion || data.roomData.actionVersion;
    if (data.players && data.connectionState) client.roomData = data;
    if (data.roomData) client.roomData = data.roomData;
    if (message.type === 'TIMER_SYNC') { client.timers = data; client.timerCount++; }
    else if (data.timers) client.timers = data.timers;
    if (data.connectionState) recordSnapshot(client, message.type + '.connectionState', data.connectionState);
    if (data.roomData?.connectionState) recordSnapshot(client, message.type + '.roomData', data.roomData.connectionState);
    if (data.timers?.connectionState) recordSnapshot(client, message.type + '.timers', data.timers.connectionState);
    if (message.type === 'PLAYER_STATUS') recordSnapshot(client, 'PLAYER_STATUS', data);
  };
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('WebSocket 握手超时')), 10000);
    socket.onopen = () => { clearTimeout(timer); resolve(); };
    socket.onerror = () => { clearTimeout(timer); reject(new Error('WebSocket 握手失败')); };
  });
  client.heartbeat = setInterval(() => { if (socket.readyState === WebSocket.OPEN) client.send({ type: 'PING' }); }, 20000);
  return client;
}
async function guest(name, type, room, count) {
  const response = await fetch(REST + '/api/guest', { method: 'POST', signal: AbortSignal.timeout(10000) });
  assert.ok(response.ok, '创建独立游客'); const identity = await response.json();
  const client = await connect(identity.token);
  client.send({ type: 'JOIN', gameType: type, playerName: name, guestToken: identity.token, playerCount: count,
    ...(room ? { roomId: room } : { createRoom: true }) });
  await until(() => !!client.id && !!client.room, name + ' 入座');
  return client;
}
async function table(type, count) {
  const result = [];
  for (let i = 0; i < count; i++) result.push(await guest('连接验收' + type + i, type, result[0]?.room, count));
  await until(() => result.every(client => client.state === 'PLAYING' && client.connection?.seats.length === count), type + ' 开局与快照');
  return result.sort((a, b) => a.side - b.side);
}
async function watch(room) {
  const client = await connect(); client.spectator = true;
  client.send({ type: 'SPECTATE', roomId: room, playerName: '连接快照观众' });
  await until(() => last(client, 'GAME_SYNC')?.data.roomData?.connectionState, '新观众完整同步');
  return client;
}
async function drop(client) { client.socket.close(); await until(() => client.closed, '真实关闭连接'); }
async function restore(previous) {
  const client = await connect(previous.token);
  client.send({ type: 'RECONNECT', sessionId: previous.session, guestToken: previous.token });
  await until(() => last(client, 'GAME_SYNC') || client.errors.length, '重连响应');
  assert.equal(client.errors.length, 0, JSON.stringify(client.errors));
  assert.equal(client.id, previous.id); assert.equal(client.session, previous.session);
  if (previous.side) assert.equal(client.side, previous.side);
  return client;
}
async function cleanup(group) {
  for (const client of group.filter(item => item.spectator)) {
    if (client.socket.readyState === WebSocket.OPEN) client.send({ type: 'LEAVE' });
    if (!client.closed) await drop(client);
  }
  for (const client of group.filter(item => !item.spectator)) {
    if (client.socket.readyState === WebSocket.OPEN) client.send({ type: 'LEAVE' });
    if (!client.closed) await drop(client);
  }
}
async function action(client, value) {
  const seq = client.seq; client.send({ type: 'MOVE', action: value, actionVersion: client.version, moveSeq: seq });
  await until(() => client.seq > seq || client.errors.length, '有效行动推进');
  assert.equal(client.errors.length, 0, JSON.stringify(client.errors));
}

try {
  const health = await fetch(REST + '/actuator/health', { signal: AbortSignal.timeout(5000) });
  check('隔离服务健康可用', health.ok && (await health.json()).status === 'UP');

  // 当前行动者真实掉线：宽限期限稳定，原有步时/总时照常流逝。
  let [a, b] = await table('GOMOKU', 2);
  check('开局两席均在线且没有重连倒计时', a.connection.seats.length === 2
    && a.connection.seats.every(item => item.connected) && clearDeadlines(a.connection));
  const beforeDrop = b.messages.length; await drop(a);
  await until(() => b.messages.slice(beforeDrop).some(event => event.message.type === 'PLAYER_STATUS' && seat(event.data, a.id)?.connected === false), '对手收到掉线推送');
  const disconnected = statuses(b).at(-1), firstDeadline = seat(disconnected.data, a.id).reconnectDeadline;
  check('PLAYER_STATUS直接下发公开快照及约60秒的服务器期限', Number.isSafeInteger(firstDeadline)
    && firstDeadline - disconnected.data.serverTime > 55000 && firstDeadline - disconnected.data.serverTime <= 60000);
  check('进行中掉线文案说明原有棋钟仍继续', /计时|棋钟|步时|总时/.test(disconnected.message.message) && !/暂停/.test(disconnected.message.message));
  await until(() => b.timers?.connectionState && seat(b.timers.connectionState, a.id)?.connected === false, '计时广播持续附带掉线快照');
  const firstTick = structuredClone(b.timers), oldTimerCount = b.timerCount;
  await until(() => b.timerCount >= oldTimerCount + 2, '掉线后两个原始时钟节拍');
  check('掉线后步时和总时继续扣减', b.timers.seatSteps[a.side - 1] <= firstTick.seatSteps[a.side - 1] - 2
    && b.timers.seatTotals[a.side - 1] <= firstTick.seatTotals[a.side - 1] - 2);
  check('每次计时广播沿用同一截止时间而非重新延长', seat(b.timers.connectionState, a.id).reconnectDeadline === firstDeadline
    && b.timers.connectionState.serverTime > disconnected.data.serverTime);
  const observer = await watch(a.room), observerSync = last(observer, 'GAME_SYNC').data;
  check('晚进观众恢复同一离线席位和原始期限', seat(observerSync.roomData.connectionState, a.id)?.reconnectDeadline === firstDeadline
    && seat(observerSync.roomData.connectionState, a.id)?.connected === false);
  check('观众同步的房间与计时连接快照一致', JSON.stringify(publicSeats(observerSync.roomData.connectionState)) === JSON.stringify(publicSeats(observerSync.timers.connectionState)));
  check('观众不出现在参战连接席位中', observer.connection.seats.length === 2
    && observer.connection.seats.every(item => [a.id, b.id].includes(item.playerId)));
  const disconnectedA = a, beforeRestore = b.messages.length; a = await restore(a);
  await until(() => b.messages.slice(beforeRestore).some(event => event.message.type === 'PLAYER_STATUS' && seat(event.data, a.id)?.connected === true), '对手收到恢复推送');
  check('同凭证恢复原玩家和座位并清除全部重连期限', a.id === disconnectedA.id && a.side === disconnectedA.side
    && a.connection.seats.every(item => item.connected) && clearDeadlines(a.connection));
  a.send({ type: 'MOVE', row: 7, col: 7, moveSeq: 1, actionVersion: a.version });
  await until(() => a.seq === 1 && b.seq === 1, '恢复后真实落子');
  check('恢复后仍能落子且双方收到同一合法走棋', last(b, 'GAME_MOVE').message.row === 7 && last(b, 'GAME_MOVE').message.col === 7);
  await until(() => b.timers?.awaitingSides.includes(b.side) && b.timers.seatSteps[b.side - 1] <= 28, '恢复后轮到另一席继续扣时');
  check('重连后新行动者的原有棋钟继续运行', b.timers.seatTotals[b.side - 1] < 600 && clearDeadlines(b.timers.connectionState));
  const beforeSecondDrop = a.messages.length; await drop(b);
  await until(() => a.messages.slice(beforeSecondDrop).some(event => event.message.type === 'PLAYER_STATUS' && hasDeadline(seat(event.data, b.id))), '终局前出现有效掉线警示');
  a.send({ type: 'SURRENDER' });
  await until(() => last(a, 'GAME_OVER') && clearDeadlines(a.connection) && clearDeadlines(observer.connection), '终局清理全部掉线期限');
  check('终局中仍离线的对手也不再携带判负倒计时', seat(a.connection, b.id)?.connected === false && clearDeadlines(a.connection));
  b = await restore(b);
  check('终局恢复保留结算且不重新生成掉线警示', b.state === 'FINISHED' && clearDeadlines(b.connection) && !!last(b, 'GAME_SYNC').data.gameOver);
  await cleanup([observer, a, b]);

  // 多人房两席同时掉线：一个人的恢复不能清除另一个人的警示。
  let [one, two, three] = await table('HIGH_CARD', 3);
  await Promise.all([drop(two), drop(three)]);
  await until(() => seat(one.connection, two.id)?.connected === false && seat(one.connection, three.id)?.connected === false, '两席独立掉线');
  const twoDeadline = seat(one.connection, two.id).reconnectDeadline, threeDeadline = seat(one.connection, three.id).reconnectDeadline;
  check('多人房同时保存两席各自的重连期限', Number.isSafeInteger(twoDeadline) && Number.isSafeInteger(threeDeadline) && one.connection.seats.length === 3);
  two = await restore(two);
  await until(() => seat(one.connection, two.id)?.connected === true, '第二席独立恢复');
  check('只恢复一席时另一席保持离线及原始期限', !hasDeadline(seat(one.connection, two.id))
    && seat(one.connection, three.id)?.connected === false && seat(one.connection, three.id).reconnectDeadline === threeDeadline);
  three = await restore(three);
  await until(() => one.connection.seats.every(item => item.connected), '第三席独立恢复');
  check('所有席位分别恢复后才清空全部重连期限', clearDeadlines(one.connection) && clearDeadlines(two.connection) && clearDeadlines(three.connection));
  check('连接状态同步没有泄露其他席位的暗选与手牌', one.view.players.filter(item => item.side !== one.side).every(item => !('hand' in item) && !('choice' in item)));
  two.send({ type: 'LEAVE' });
  await until(() => one.view.players.find(item => item.side === two.side)?.active === false, '多人显式离场');
  check('显式离场的历史席位不留下重连倒计时', !hasDeadline(seat(one.connection, two.id)));
  one.send({ type: 'SURRENDER' }); await until(() => last(three, 'GAME_OVER'), '多人房收尾');
  await cleanup([one, two, three]);

  // 自然淘汰的席位已经没有参赛资格，掉线不能产生新的判负警示。
  let liars = await table('LIARS_DICE', 3), eliminated = liars[0];
  for (let round = 0; round < 5; round++) {
    await until(() => liars.every(client => client.seq === eliminated.seq), '吹牛状态对齐');
    const dice = eliminated.view.players.find(item => item.side === eliminated.side).dice;
    await action(eliminated, eliminated.view.totalDice * 10 + dice[0] % 6 + 1);
    // The acting client can observe its own move before the other sockets have
    // applied the broadcast; wait for every view/version to advance before
    // selecting and submitting the next actor's challenge.
    await until(() => liars.every(client => client.seq === eliminated.seq), '吹牛叫牌广播对齐');
    const challenger = liars.find(client => client.side === eliminated.view.turn);
    await action(challenger, 0);
    await until(() => liars.every(client => client.seq === challenger.seq), '开盅结果对齐');
  }
  check('自然失去五颗骰后其余两席仍在对局', eliminated.view.players.find(item => item.side === eliminated.side).active === false
    && liars[1].state === 'PLAYING' && liars[1].view.players.filter(item => item.active).length === 2);
  await drop(eliminated);
  await until(() => seat(liars[1].connection, eliminated.id)?.connected === false, '淘汰席真实掉线');
  check('自然淘汰席掉线只标记离线而没有判负期限', !hasDeadline(seat(liars[1].connection, eliminated.id)) && liars[1].state === 'PLAYING');
  eliminated = await restore(eliminated); liars[0] = eliminated;
  check('淘汰席恢复仅可观看且不会重新获得行动权', clearDeadlines(eliminated.connection) && !eliminated.view.canBid && !eliminated.view.canChallenge);
  liars[1].send({ type: 'SURRENDER' }); await until(() => last(liars[2], 'GAME_OVER'), '吹牛淘汰场景收尾');
  await cleanup(liars);

  // 等待房没有开始比赛；电脑席位没有真实网络连接但应显示在线。
  let host = await guest('连接等待房', 'HIGH_CARD', undefined, 3);
  const waitingObserver = await watch(host.room);
  await drop(host);
  await until(() => seat(waitingObserver.connection, host.id)?.connected === false, '等待房掉线快照');
  const waitingStatus = statuses(waitingObserver).at(-1);
  check('等待房离线没有60秒判负倒计时或误导文案', clearDeadlines(waitingObserver.connection) && !/判负/.test(waitingStatus.message.message));
  host = await restore(host);
  check('等待房恢复原席位仍是WAITING且没有期限', host.state === 'WAITING' && seat(host.connection, host.id)?.connected === true && clearDeadlines(host.connection));
  host.send({ type: 'ADD_AI', data: '4' }); await until(() => host.connection?.seats.length === 2, '等待房补一台电脑');
  check('等待房电脑席位显示在线且不创建虚假宽限期限', host.connection.seats.filter(item => item.playerId !== host.id).every(item => item.connected && !hasDeadline(item)));
  host.send({ type: 'ADD_AI', data: '4' }); await until(() => host.state === 'PLAYING' && host.connection?.seats.length === 3, '补满电脑开局');
  check('多人开局的电脑仍全部在线且观众不占席位', host.connection.seats.every(item => item.connected)
    && clearDeadlines(host.connection) && host.connection.seats.length === 3);
  await cleanup([waitingObserver, host]);

  // 未提交方掉线、另一方已答题停表：25秒棋钟先于60秒重连宽限到期。
  let [pending, answered] = await table('QUIZ', 2);
  await action(answered, 0);
  await until(() => answered.timers?.awaitingSides.length === 1 && answered.timers.awaitingSides[0] === pending.side, '已答题席停表');
  const droppedAt = Date.now(); await drop(pending);
  await until(() => hasDeadline(seat(answered.connection, pending.id)), '答题未提交方掉线');
  const quizDeadline = seat(answered.connection, pending.id).reconnectDeadline;
  const quizTick = structuredClone(answered.timers), quizTimerCount = answered.timerCount;
  await until(() => answered.timerCount >= quizTimerCount + 2, '离线答题棋钟继续两个节拍');
  check('答题离线者继续扣时，已提交者保持停表', answered.timers.seatSteps[pending.side - 1] <= quizTick.seatSteps[pending.side - 1] - 2
    && answered.timers.seatSteps[answered.side - 1] === quizTick.seatSteps[answered.side - 1]);
  await until(() => last(answered, 'GAME_OVER') && clearDeadlines(answered.connection), '原始25秒步时优先终局', 28000);
  const timeout = last(answered, 'GAME_OVER');
  check('不到30秒即按步时TIMEOUT结束而非等待60秒断线宽限', Date.now() - droppedAt < 30000
    && timeout.data.finishReason === 'TIMEOUT' && timeout.message.winner === answered.id
    && quizDeadline - answered.connection.serverTime > 25000);
  check('步时终局后的离线席不再保留警示期限', seat(answered.connection, pending.id)?.connected === false && clearDeadlines(answered.connection));
  const finishedObserver = await watch(answered.room);
  check('新进终局观众同步结算时也不会恢复过期警示', finishedObserver.state === 'FINISHED' && clearDeadlines(finishedObserver.connection));
  pending = await restore(pending); await cleanup([finishedObserver, answered, pending]);

  check('全部连接快照字段合法且无session、token、身份或私有手牌', snapshotCount > 40 && snapshotProblems.length === 0);
  const errors = clients.flatMap(client => client.errors.map(error => ({ room: client.room, side: client.side, ...error })));
  check('全部真实协议交互没有非预期错误', errors.length === 0 || (assert.fail(JSON.stringify(errors)), false));
  console.log('[connection-presence] observed ' + JSON.stringify({ snapshotCount, snapshotProblems, clients: clients.length }));
  console.log('[connection-presence] PASS ' + passed + '/' + passed);
} catch (error) {
  console.error('[connection-presence] FAIL', error.stack);
  if (snapshotProblems.length) console.error('[connection-presence] snapshot problems ' + JSON.stringify(snapshotProblems));
  const errors = clients.flatMap(client => client.errors.map(error => ({ room: client.room, side: client.side, ...error })));
  if (errors.length) console.error('[connection-presence] protocol errors ' + JSON.stringify(errors));
  process.exitCode = 1;
} finally {
  for (const client of clients) {
    clearInterval(client.heartbeat);
    if (client.socket.readyState === WebSocket.OPEN) { try { client.send({ type: 'LEAVE' }); } catch {} }
    if (client.socket.readyState < WebSocket.CLOSING) client.socket.close();
  }
}

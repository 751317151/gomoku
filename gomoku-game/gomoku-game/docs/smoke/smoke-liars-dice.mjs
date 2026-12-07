import assert from 'node:assert/strict';

const REST = process.env.REST_URL || 'http://127.0.0.1:19000';
const WS = process.env.WS_URL || 'ws://127.0.0.1:19001';
const clients = [];
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let passed = 0;
function check(label, condition) { assert.ok(condition, label); passed++; console.log('[liars-dice] PASS ' + label); }
async function until(test, label, timeout = 15000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) { if (await test()) return; await sleep(30); }
  throw new Error('等待超时: ' + label);
}
function publicState(view) {
  return { turn: view.turn, round: view.round, over: view.over, winner: view.winner, totalDice: view.totalDice,
    quantity: view.quantity, face: view.face, bidder: view.bidder, lastReveal: view.lastReveal,
    players: view.players.map(({ side, name, diceCount, active, departed }) => ({ side, name, diceCount, active, departed })) };
}
function privacyProblems(client) {
  const view = client.view;
  if (!view?.players) return [];
  const problems = [];
  for (const player of view.players) {
    if (Object.hasOwn(player, 'dice') !== (player.side === client.side)) problems.push('骰子视角错误 ' + client.side + '/' + player.side);
    if (player.dice && (player.dice.length !== player.diceCount || player.dice.some(face => face < 1 || face > 6))) problems.push('骰子内容错误');
  }
  if ((!client.side || !view.players.find(p => p.side === client.side)?.active)
      && (view.canBid || view.canChallenge || view.legalBids.length)) problems.push('旁观或淘汰者仍可行动');
  return problems;
}
async function connect() {
  const socket = new WebSocket(WS);
  const client = { socket, room: null, session: null, id: null, side: 0, seq: 0, version: null, starts: 0,
    view: null, result: null, errors: [], syncs: 0, privacy: [], messageCount: 0, lastMessageAt: Date.now(), closed: null, heartbeat: null, retired: false };
  clients.push(client);
  socket.onmessage = event => {
    client.messageCount++; client.lastMessageAt = Date.now();
    const message = JSON.parse(String(event.data));
    let data = {}; try { data = JSON.parse(message.data || '{}'); } catch {}
    if (message.roomId) client.room = message.roomId;
    if (message.sessionId) client.session = message.sessionId;
    if (message.playerId && ['WAITING', 'GAME_START', 'GAME_SYNC'].includes(message.type)) client.id = message.playerId;
    if (['GAME_START', 'GAME_SYNC'].includes(message.type) && Number(message.stone) > 0) client.side = message.stone;
    if (message.type === 'GAME_START') { client.starts++; client.seq = 0; client.result = null; client.privacy = []; }
    if (data.view) client.view = data.view;
    if (data.actionVersion) client.version = data.actionVersion;
    if (data.roomData?.actionVersion) client.version = data.roomData.actionVersion;
    if (message.type === 'GAME_MOVE') client.seq = message.moveSeq;
    if (message.type === 'GAME_SYNC') {
      client.syncs++; client.seq = data.moveSeq;
      if (data.gameOver) client.result = { ...JSON.parse(data.gameOver.data), winner: data.gameOver.winner };
    }
    if (message.type === 'GAME_OVER') client.result = { ...data, winner: message.winner, message: message.message };
    if (message.type === 'ERROR') {
      client.errors.push(message.message);
      console.error('[liars-dice] protocol error ' + JSON.stringify({ side: client.side, room: client.room, seq: client.seq, message: message.message, data: message.data }));
    }
    // ROOM_INFO 可能与重开前的排队消息交错到达；以带当前局面序列的同步/走子消息做隐私断言。
    if (data.view && ['GAME_START', 'GAME_SYNC', 'GAME_MOVE'].includes(message.type)) client.privacy.push(...privacyProblems(client));
  };
  socket.onclose = event => { client.closed = { code: event.code, reason: event.reason }; };
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  client.send = message => socket.send(JSON.stringify(message));
  // 八席 AI 局可能持续数分钟；服务端读空闲保护为 120 秒，烟测必须像真实客户端一样保活。
  client.heartbeat = setInterval(() => {
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'PING' }));
  }, 30000);
  return client;
}
async function join(client, name, room, count = 4) {
  const response = await fetch(REST + '/api/guest', { method: 'POST' }); assert.ok(response.ok);
  const identity = await response.json();
  client.token = identity.token;
  client.send({ type: 'JOIN', gameType: 'LIARS_DICE', playerName: name, guestToken: identity.token, playerCount: count,
    ...(room ? { roomId: room } : { createRoom: true }) });
  await until(() => !!client.room, '入座');
}
async function move(client, action) {
  await sleep(350);
  client.send({ type: 'MOVE', action, actionVersion: client.version, moveSeq: client.seq });
}
async function rejected(client, action, label) {
  const before = publicState(client.view), seq = client.seq, syncs = client.syncs;
  await move(client, action);
  await until(() => client.syncs > syncs, label);
  assert.deepEqual(publicState(client.view), before); assert.equal(client.seq, seq);
}
function verifyReveal(before, after, challenger) {
  const reveal = after.lastReveal; assert.ok(reveal);
  assert.equal(reveal.round, before.round);
  assert.equal(reveal.quantity, before.quantity); assert.equal(reveal.face, before.face);
  assert.equal(reveal.bidder, before.bidder); assert.equal(reveal.challenger, challenger);
  const expectedPlayers = before.players.filter(p => p.active);
  assert.deepEqual(reveal.players.map(p => p.side).sort((a, b) => a - b), expectedPlayers.map(p => p.side).sort((a, b) => a - b));
  let actual = 0;
  for (const player of reveal.players) {
    assert.equal(player.dice.length, before.players.find(p => p.side === player.side).diceCount);
    for (const face of player.dice) { assert.ok(face >= 1 && face <= 6); if (face === before.face) actual++; }
  }
  assert.equal(reveal.actual, actual);
  const loser = actual >= before.quantity ? challenger : before.bidder;
  assert.equal(reveal.loser, loser);
  for (const player of after.players) assert.equal(player.diceCount, before.players.find(p => p.side === player.side).diceCount - (player.side === loser ? 1 : 0));
  assert.equal(reveal.remaining, after.players.find(p => p.side === loser).diceCount);
  assert.equal(after.totalDice, before.totalDice - 1);
  if (!after.over) {
    assert.equal(after.round, before.round + 1); assert.equal(after.quantity, 0);
    const expected = after.players.find(p => p.side === loser).active ? loser
      : Array.from({ length: after.players.length }, (_, i) => loser % after.players.length + i)
        .map(index => index % after.players.length + 1).find(side => after.players.find(p => p.side === side).active);
    assert.equal(after.turn, expected);
  }
  return actual >= before.quantity;
}
function verifyHistory(history) {
  for (const action of history) {
    assert.ok([0, 1, 2].includes(action[1]));
    if (action[1] === 0) assert.equal(action.length, 5);
    if (action[1] === 1) {
      let index = 9, actual = 0; const seen = new Set();
      while (index < action.length) {
        const side = action[index++], count = action[index++]; assert.ok(!seen.has(side)); seen.add(side);
        assert.ok(count > 0 && count <= 5 && index + count <= action.length);
        for (const face of action.slice(index, index + count)) { assert.ok(face >= 1 && face <= 6); if (face === action[4]) actual++; }
        index += count;
      }
      assert.equal(index, action.length); assert.equal(actual, action[6]);
      assert.equal(action[7], actual >= action[3] ? action[0] : action[5]);
    }
  }
}

try {
  let players = [];
  for (let i = 0; i < 4; i++) { const client = await connect(); players.push(client); await join(client, '吹牛联机' + i, players[0].room); }
  await until(() => players.every(p => p.view?.kind === 'LIARS_DICE'), '四人开局');
  check('四席开局各有五骰且只收到本人的私有骰子', players.every(p => p.view.players.length === 4 && p.view.totalDice === 20
    && p.view.players.find(s => s.side === p.side).dice.length === 5 && privacyProblems(p).length === 0));
  const spectator = await connect(); spectator.send({ type: 'SPECTATE', roomId: players[0].room, playerName: '吹牛观众' });
  await until(() => !!spectator.view, '观众入场');
  check('观众看到骰数但看不到本轮骰面和任何可操作项', spectator.side === 0 && privacyProblems(spectator).length === 0);
  const first = players.find(p => p.side === players[0].view.turn), other = players.find(p => p !== first);
  await rejected(first, 0, '无叫注不能开盅');
  await rejected(first, 207, '非法点数不能叫注');
  await rejected(other, 11, '非行动席不能叫注');
  await rejected(spectator, 11, '观众不能行动');
  check('开局挑战、非法点数、越权座位及观众请求均原子拒绝', players.every(p => p.seq === 0));
  let truthful = 0, bluff = 0, eliminated = false, reconnected = false, staleChecked = false;
  const deadline = Date.now() + 120000;
  while (!players[0].result && Date.now() < deadline) {
    const base = players[0], actor = players.find(p => p.side === base.view.turn); assert.ok(actor);
    const mine = actor.view.players.find(p => p.side === actor.side).dice; assert.ok(mine.length);
    // 只根据本人的一颗骰子构造确定成立/不成立的叫注，不依赖读取对手私有骰面。
    const truthfulBid = base.view.round % 2 === 1;
    const quantity = truthfulBid ? 1 : base.view.totalDice, face = truthfulBid ? mine[0] : mine[0] % 6 + 1;
    const oldVersion = actor.version, seq = actor.seq;
    await move(actor, quantity * 10 + face);
    await until(() => [...players, spectator].every(p => p.seq === seq + 1), '叫注广播');
    const challenger = players.find(p => p.side === base.view.turn);
    if (!staleChecked) {
      const syncs = challenger.syncs;
      await sleep(350); challenger.send({ type: 'MOVE', action: 0, actionVersion: oldVersion, moveSeq: seq });
      await until(() => challenger.syncs > syncs, '旧版本请求恢复');
      check('旧叫注版本不能开盅并回传当前权威局面', challenger.seq === seq + 1 && challenger.version !== oldVersion); staleChecked = true;
      await rejected(challenger, quantity * 10 + face, '同一叫注不能重叫');
      check('叫注必须数量增加或同数量提高点数', challenger.seq === seq + 1);
    }
    if (!reconnected) {
      const index = players.indexOf(challenger), before = publicState(challenger.view), dice = challenger.view.players.find(p => p.side === challenger.side).dice;
      challenger.retired = true; challenger.socket.close(); await until(() => challenger.socket.readyState === WebSocket.CLOSED, '真实断开');
      const restored = await connect(); restored.token = challenger.token;
      restored.send({ type: 'RECONNECT', sessionId: challenger.session, guestToken: restored.token });
      await until(() => restored.view && restored.side === challenger.side, '恢复私有骰子与当前叫注');
      assert.deepEqual(publicState(restored.view), before); assert.deepEqual(restored.view.players.find(p => p.side === restored.side).dice, dice);
      players[index] = restored; reconnected = true;
      check('真实断线重连保留私有骰面、叫注与行动权', restored.view.canChallenge && restored.seq === seq + 1);
    }
    const current = players.find(p => p.side === base.view.turn), before = structuredClone(base.view);
    await move(current, 0);
    await until(() => [...players, spectator].every(p => p.seq === seq + 2), '开盅广播');
    const success = verifyReveal(before, players[0].view, current.side);
    if (success) truthful++; else bluff++;
    for (const client of [...players, spectator]) { assert.deepEqual(publicState(client.view), publicState(players[0].view)); assert.deepEqual(privacyProblems(client), []); }
    if (!eliminated && !players[0].view.over) {
      const out = players.find(p => !players[0].view.players.find(s => s.side === p.side).active);
      if (out) { await rejected(out, 11, '淘汰席不能行动'); eliminated = true; }
    }
  }
  await until(() => [...players, spectator].every(p => p.result), '自然终局');
  check('真实经历叫注成立和吹牛失败并逐轮独立核数核失骰', truthful > 0 && bluff > 0);
  check('零骰玩家不能行动且其余玩家继续自然完局', eliminated && players[0].view.players.filter(p => p.active).length === 1);
  check('四席与观众获得同一唯一胜者', players[0].view.over && players.every(p => p.result.winner === spectator.result.winner));
  const result = players[0].result, history = result.moveHistory; verifyHistory(history);
  check('公开叫注与揭晓骰面进入等长棋谱和效果', history.length === players[0].seq && result.moveEffects.length === history.length
    && history.filter(m => m[1] === 1).length === truthful + bluff);
  const records = await (await fetch(REST + '/api/games?gameType=LIARS_DICE&limit=10')).json();
  const record = records.find(r => r.roomId === players[0].room); assert.ok(record);
  const detail = await (await fetch(REST + '/api/games/' + record.id)).json();
  check('持久化保留四席与完整逐轮揭晓而不含未公开新骰', detail.gameType === 'LIARS_DICE' && detail.participants.length === 4
    && JSON.stringify(detail.moveHistory) === JSON.stringify(history) && detail.moveEffects.length === history.length);
  check('多人局不计双人ELO且唯一存活席获胜', detail.participants.every(p => p.eloChange === 0
    && p.result === (p.side === players[0].view.winner ? 'WIN' : 'LOSE')));
  const starts = players.map(p => p.starts);
  for (const client of players) client.send({ type: 'RESTART' });
  await until(() => players.every((p, i) => p.starts === starts[i] + 1 && p.seq === 0 && p.view.round === 1), '全员再开');
  check('全员再开恢复每席五骰并清空叫注与上轮揭晓', players.every(p => p.view.totalDice === 20 && p.view.quantity === 0
    && !p.view.lastReveal && p.view.players.every(s => s.active && s.diceCount === 5)));
  const leaving = players.find(p => p.side === players[0].view.turn);
  await move(leaving, 11); await until(() => players.every(p => p.seq === 1), '再开首叫');
  leaving.send({ type: 'LEAVE' }); const remaining = players.filter(p => p !== leaving);
  await until(() => remaining.every(p => p.seq === 2 && !p.view.players.find(s => s.side === leaving.side).active), '中途退出');
  check('中途退出会废弃旧叫注并重摇，其余三席继续', remaining.every(p => !p.result && p.view.quantity === 0 && p.view.round === 2
    && p.view.totalDice === 15 && p.view.players.find(s => s.side === leaving.side).departed));
  const next = remaining.find(p => p.side === remaining[0].view.turn); await move(next, 11);
  await until(() => remaining.every(p => p.seq === 3), '退出后叫注继续');
  // 不同连接的 LEAVE 没有全局顺序；先让观众完成退房，避免最后一席先离开时
  // 正常的「房间解散」通知被下面的零协议错误断言误报成产品失败。
  spectator.send({ type: 'LEAVE' }); spectator.socket.close();
  await until(() => spectator.socket.readyState === WebSocket.CLOSED, '观众完成退房');
  for (const client of remaining) client.send({ type: 'LEAVE' });
  const human = await connect(); await join(human, '吹牛八席人机', null, 8);
  for (let i = 0; i < 7; i++) { human.send({ type: 'ADD_AI', data: '4' }); await sleep(400); }
  await until(() => human.view?.players?.length === 8, '八席困难人机开局');
  check('真人加七台中档电脑按八席完整开局且按本人视角裁骰', human.view.totalDice === 40
    && human.view.players.length === 8 && human.view.players.every(p => p.active && p.diceCount === 5) && privacyProblems(human).length === 0);
  const aiDeadline = Date.now() + 600000;
  let nextAIProgressAt = Date.now() + 15000;
  let lastAISeq = human.seq, lastAIProgressAt = Date.now();
  while (!human.result && Date.now() < aiDeadline) {
    assert.equal(human.socket.readyState, WebSocket.OPEN, '八席人机连接已断开: ' + JSON.stringify(human.closed));
    if (human.view.turn === human.side && human.view.players.find(p => p.side === human.side).active) {
      const seq = human.seq;
      await move(human, human.view.canChallenge ? 0 : human.view.legalBids[0]);
      await until(() => human.seq > seq || human.result, '人机局真人行动');
    } else await sleep(60);
    if (human.seq !== lastAISeq) { lastAISeq = human.seq; lastAIProgressAt = Date.now(); }
    // 总局可能持续数分钟，但每手电脑只等待 600ms；心跳/计时消息不能掩盖真正卡局。
    assert.ok(human.result || Date.now() - lastAIProgressAt < 30000, '八席人机连续30秒没有有效行动: '
      + JSON.stringify({ seq: human.seq, round: human.view.round, turn: human.view.turn, totalDice: human.view.totalDice,
        socketState: human.socket.readyState, closed: human.closed, errors: human.errors }));
    if (Date.now() >= nextAIProgressAt) {
      console.log('[liars-dice] AI progress ' + JSON.stringify({ seq: human.seq, round: human.view.round, turn: human.view.turn,
        totalDice: human.view.totalDice, alive: human.view.players.filter(p => p.active).length, humanActive: human.view.players.find(p => p.side === human.side).active,
        room: human.room, socketState: human.socket.readyState, closed: human.closed, messageCount: human.messageCount,
        messageAgeMs: Date.now() - human.lastMessageAt, actor: human.view.players.find(p => p.side === human.view.turn) }));
      nextAIProgressAt = Date.now() + 15000;
    }
  }
  const aiFinalSnapshot = { result: human.result && { finishReason: human.result.finishReason, winner: human.result.winner },
    seq: human.seq, round: human.view.round, turn: human.view.turn, totalDice: human.view.totalDice,
    alive: human.view.players.filter(p => p.active).map(p => ({ side: p.side, diceCount: p.diceCount })),
    errors: human.errors, room: human.room, socketState: human.socket.readyState, closed: human.closed,
    messageCount: human.messageCount, messageAgeMs: Date.now() - human.lastMessageAt };
  check('八席人机以最后存活者自然结束而非等待超时' + (human.result ? '' : ': ' + JSON.stringify(aiFinalSnapshot)), human.result && human.view.over
    && human.result.finishReason === 'NORMAL' && human.view.players.filter(p => p.active).length === 1);
  verifyHistory(human.result.moveHistory);
  check('八席完整棋谱与效果同样对齐', human.result.moveHistory.length === human.seq && human.result.moveEffects.length === human.seq);
  const privacyFailures = clients.filter(client => !client.retired).flatMap((client, index) => client.privacy.map(problem => ({ index, side: client.side, room: client.room, problem })));
  check('所有同步均未泄露其他玩家本轮骰面' + (privacyFailures.length ? ': ' + JSON.stringify(privacyFailures) : ''), privacyFailures.length === 0);
  const protocolErrors = clients.filter(client => client.errors.length).map(client => ({ side: client.side, room: client.room, errors: client.errors }));
  check('全程除预期非法请求外没有协议错误' + (protocolErrors.length ? ': ' + JSON.stringify(protocolErrors) : ''), protocolErrors.length === 0);
  console.log('[liars-dice] observed ' + JSON.stringify({ truthful, bluff, eliminated, reconnected }));
  console.log('[liars-dice] PASS ' + passed + '/' + passed);
} catch (error) { console.error('[liars-dice] FAIL', error.stack); process.exitCode = 1; }
finally { for (const client of clients) { if (client.heartbeat) clearInterval(client.heartbeat); if (client.socket.readyState === WebSocket.OPEN) client.send({ type: 'LEAVE' }); client.socket.close(); } }

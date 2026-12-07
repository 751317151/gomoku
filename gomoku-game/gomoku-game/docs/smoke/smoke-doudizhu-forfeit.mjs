// Real authenticated REST/WebSocket forfeit contracts. Never inject cards or shorten clocks.
// Credentials remain in memory so the isolated launcher can verify a genuine restart.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const sleep = ms => new Promise(done => setTimeout(done, ms));
const details = message => typeof message?.data === 'string' ? JSON.parse(message.data) : message?.data || {};
async function until(test, label, timeout = 15000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) { if (await test()) return; await sleep(25); }
  throw new Error('Timeout: ' + label);
}
async function request(rest, path, token, options = {}) {
  const response = await fetch(rest + path, { ...options, signal: AbortSignal.timeout(10000),
    headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), ...options.headers } });
  assert.ok(response.ok, path + ' HTTP ' + response.status);
  return response.json();
}

function verifyPrivateView(view, side, bidding) {
  assert.ok(view && view.kind === 'DOUDIZHU');
  assert.equal(view.bidding, bidding);
  assert.equal(view.players.length, 3);
  assert.equal(view.bottom.length, bidding ? 0 : 3);
  for (const player of view.players) assert.equal(Object.hasOwn(player, 'hand'), player.side === side);
  if (bidding || view.over) { assert.deepEqual(view.hintIndices, []); assert.equal(view.hintPass, false); }
}
function assertRecord(record, expected) {
  assert.equal(record.roomId, expected.roomId);
  assert.equal(record.gameType, 'DOUDIZHU');
  assert.equal(record.ranked, false);
  assert.equal(record.moveCount, expected.seq);
  assert.equal(record.participants.length, 3);
  for (const player of record.participants) {
    assert.equal(player.result, expected.winners.includes(player.side) ? 'WIN' : 'LOSE');
    assert.equal(player.ai, false); assert.equal(player.eloChange, 0);
  }
  if (expected.bidding) { assert.match(record.reason, /叫分阶段退出/); assert.doesNotMatch(record.reason, /地主|农民|底牌/); }
  // An archive contains only public actions, never a hidden current/bottom-card snapshot.
  assert.equal(Object.hasOwn(record, 'view'), false);
  assert.equal(Object.hasOwn(record, 'bottom'), false);
  assert.equal(Object.hasOwn(record, 'hands'), false);
  assert.equal(record.moveHistory?.length || 0, expected.seq);
  for (const move of record.moveHistory || []) assert.ok([101, 102].includes(move[1]));
}
async function derivedState(rest, player, won) {
  const [stats, daily, quests, season, weekly] = await Promise.all([
    request(rest, '/api/me/stats?gameType=DOUDIZHU', player.token),
    request(rest, '/api/me/daily-progress', player.token),
    request(rest, '/api/quests', player.token),
    request(rest, '/api/season?limit=100', player.token),
    request(rest, '/api/leaderboard/weekly?limit=100')
  ]);
  assert.equal(stats.total, 1); assert.equal(stats.wins, won ? 1 : 0);
  assert.equal(stats.losses, won ? 0 : 1); assert.equal(stats.draws, 0);
  assert.equal(stats.casualTotal, 1); assert.equal(stats.rankedTotal, 0);
  assert.equal(daily.todayGames, 1); assert.equal(daily.todayWins, won ? 1 : 0);
  assert.equal(daily.todayGameTypes, 1); assert.equal(daily.winsDone, won);
  assert.equal(quests.todayGames, 1); assert.equal(quests.todayWins, won ? 1 : 0);
  assert.equal(quests.todayMultiplayerGames, 1);
  const winQuest = quests.quests.find(quest => quest.id === 'win-1');
  assert.equal(winQuest.progress, won ? 1 : 0); assert.equal(winQuest.claimable, won);
  assert.equal(season.me.games, 1); assert.equal(season.me.wins, won ? 1 : 0);
  assert.equal(season.me.losses, won ? 0 : 1); assert.equal(season.me.points, won ? 3 : 0);
  const weeklyRow = weekly.find(row => row.name === player.name);
  assert.ok(weeklyRow, 'The persisted identity must appear in the weekly activity board');
  assert.equal(weeklyRow.games, 1); assert.equal(weeklyRow.wins, won ? 1 : 0);
  return { side: player.side, wins: stats.wins, losses: stats.losses, casualTotal: stats.casualTotal,
    dailyGames: daily.todayGames, dailyWins: daily.todayWins, winQuestProgress: winQuest.progress,
    winQuestClaimable: winQuest.claimable, weeklyGames: weeklyRow.games, weeklyWins: weeklyRow.wins,
    seasonGames: season.me.games, seasonWins: season.me.wins, seasonPoints: season.me.points };
}

export async function verifyForfeitPersistence({ rest, checkpoint, out }) {
  const report = { startedAt: new Date().toISOString(), passed: 0, failed: false, scenarios: [] };
  try {
    for (const expected of checkpoint.games) {
      const list = await request(rest, '/api/games?gameType=DOUDIZHU&limit=100');
      assert.equal(list.filter(item => item.roomId === expected.roomId).length, 1);
      const record = await request(rest, '/api/games/' + expected.recordId); assertRecord(record, expected);
      const players = [];
      for (const player of expected.players) players.push(await derivedState(rest, player, expected.winners.includes(player.side)));
      report.scenarios.push({ label: expected.label, recordId: expected.recordId, participants: players,
        publicMoveCount: record.moveHistory?.length || 0, bidding: expected.bidding });
      report.passed++;
    }
  } catch (error) { report.failed = true; report.error = error.stack || String(error); throw error; }
  finally {
    report.finishedAt = new Date().toISOString(); mkdirSync(out, { recursive: true });
    writeFileSync(join(out, 'doudizhu-forfeit-restart.json'), JSON.stringify(report, null, 2));
  }
  return report;
}

export async function runForfeitSuite({ rest, wsUrl, out }) {
  assert.ok(rest && wsUrl, 'Explicit isolated REST_URL and WS_URL are required');
  mkdirSync(out, { recursive: true });
  const report = { startedAt: new Date().toISOString(), passed: 0, failed: false, scenarios: [] };
  const checkpoint = { games: [], timeout: null };
  const all = new Set(); let serial = 0;
  const save = () => writeFileSync(join(out, 'doudizhu-forfeit-wire.json'), JSON.stringify(report, null, 2));
  const stage = label => { writeFileSync(join(out, 'progress.json'), JSON.stringify({ stage: label, at: new Date().toISOString() }, null, 2)); console.log('[doudizhu-forfeit] STAGE ' + label); };
  const check = (label, condition) => { assert.ok(condition, label); report.passed++; console.log('[doudizhu-forfeit] PASS ' + label); save(); };
  const heartbeat = setInterval(() => { for (const client of all) if (client.socket.readyState === WebSocket.OPEN) client.send({ type: 'PING' }); }, 20000);
  heartbeat.unref();

  async function connect(name, token) {
    const socket = new WebSocket(wsUrl);
    const client = { socket, token, name, side: 0, seq: 0, moves: [], ends: [], syncs: [], errors: [], statuses: [], timerCount: 0, closed: false };
    client.send = message => { assert.equal(socket.readyState, WebSocket.OPEN); socket.send(JSON.stringify(message)); };
    all.add(client);
    socket.onclose = () => { client.closed = true; };
    socket.onmessage = event => {
      const message = JSON.parse(String(event.data)), data = details(message), receivedAt = Date.now();
      if (message.roomId) client.roomId = message.roomId;
      if (message.sessionId) client.session = message.sessionId;
      if (['WAITING', 'GAME_START', 'GAME_SYNC'].includes(message.type) && message.playerId) client.id = message.playerId;
      if (['GAME_START', 'GAME_SYNC'].includes(message.type) && message.stone > 0) client.side = message.stone;
      if (message.type === 'GAME_MOVE') { client.seq = message.moveSeq; client.moves.push(message); }
      if (message.type === 'GAME_SYNC') { client.seq = data.moveSeq; client.syncs.push(data); }
      if (message.type === 'GAME_OVER') client.ends.push({ message, receivedAt });
      if (message.type === 'ERROR') client.errors.push(message.message);
      if (data.view || data.roomData?.view) client.view = data.view || data.roomData.view;
      if (data.actionVersion || data.roomData?.actionVersion) client.version = data.actionVersion || data.roomData.actionVersion;
      if (message.type === 'TIMER_SYNC') { client.timers = data; client.timerCount++; }
      else if (data.timers) client.timers = data.timers;
      const connection = message.type === 'PLAYER_STATUS' ? data : data.connectionState || data.roomData?.connectionState || data.timers?.connectionState;
      if (connection?.seats) client.connection = connection;
      if (message.type === 'PLAYER_STATUS') client.statuses.push({ message: message.message, connection: data, receivedAt });
    };
    await new Promise((ok, bad) => {
      const timer = setTimeout(() => { socket.close(); bad(new Error('WebSocket open timeout')); }, 10000);
      socket.onopen = () => { clearTimeout(timer); ok(); }; socket.onerror = () => { clearTimeout(timer); bad(new Error('WebSocket connection failed')); };
    });
    return client;
  }
  async function guest(name) { const identity = await request(rest, '/api/guest', null, { method: 'POST' }); return connect(name, identity.token); }
  async function table(label) {
    stage(label + ': creating authenticated table');
    const number = ++serial, players = [];
    for (let side = 1; side <= 3; side++) {
      const player = await guest('退场' + number + '席' + side); players.push(player);
      player.send({ type: 'JOIN', playerName: player.name, gameType: 'DOUDIZHU', guestToken: player.token,
        ...(side === 1 ? { createRoom: true, playerCount: 3, entryMode: 'PRIVATE' } : { roomId: players[0].roomId, entryMode: 'CODE' }) });
      await until(() => player.roomId && player.id && player.session, 'authenticated seat ' + side);
    }
    await until(() => players.every(player => player.side > 0 && player.view), 'three private starting views');
    players.sort((a, b) => a.side - b.side);
    const spectator = await connect('退场观战' + number);
    spectator.send({ type: 'SPECTATE', roomId: players[0].roomId, playerName: spectator.name });
    await until(() => spectator.view, 'spectator public sync');
    const game = { label, roomId: players[0].roomId, players, spectator, seq: 0, bidding: true, recipients: [...players, spectator] };
    game.evidence = { label, roomId: game.roomId, viewsChecked: 0 }; report.scenarios.push(game.evidence);
    for (const client of game.recipients) { verifyPrivateView(client.view, client.side, true); game.evidence.viewsChecked++; }
    check(label + ': all three private hands and spectator public view are correctly cropped', true);
    return game;
  }
  async function move(game, action) {
    const actor = game.players.find(player => player.side === game.players[0].view.turn), seq = game.seq; assert.ok(actor);
    actor.send({ type: 'MOVE', action, moveSeq: seq + 1, actionVersion: actor.version });
    const online = game.recipients.filter(client => client.socket.readyState === WebSocket.OPEN);
    await until(() => online.every(client => client.seq === seq + 1), game.label + ': accepted public action');
    game.seq++; game.bidding = game.players[0].view.bidding;
    for (const client of online) { verifyPrivateView(client.view, client.side, game.bidding); game.evidence.viewsChecked++; }
  }
  async function syncAfterEnd(game) {
    const player = game.players.find(item => item.socket.readyState === WebSocket.OPEN && !game.left?.includes(item.side));
    const count = player.syncs.length;
    player.send({ type: 'MOVE', action: 102, moveSeq: game.seq + 1, actionVersion: player.version });
    await until(() => player.syncs.length > count, 'authoritative terminal sync');
    const sync = player.syncs.at(-1);
    assert.equal(sync.state, 'FINISHED'); assert.equal(sync.moveSeq, game.seq);
    verifyPrivateView(sync.view, player.side, game.bidding);
    assert.deepEqual(details(sync.gameOver).winningSides, game.winners);
    assert.equal(details(sync.gameOver).finishReason, game.reason);
    game.evidence.terminalSync = { viewerSide: player.side, state: sync.state, seq: sync.moveSeq, bottomCount: sync.view.bottom.length,
      winners: details(sync.gameOver).winningSides, finishReason: details(sync.gameOver).finishReason };
    player.send({ type: 'SURRENDER' }); player.send({ type: 'SURRENDER' });
    await sleep(100);
  }
  async function finish(game, { quitter, winners, reason, left = [], offline = [] }) {
    Object.assign(game, { winners, reason, left });
    const recipients = game.recipients.filter(client => !left.includes(client.side) && !offline.includes(client.side));
    await until(() => recipients.every(client => client.ends.length > 0), game.label + ': terminal broadcast');
    game.evidence.terminal = recipients.map(client => {
      assert.equal(client.ends.length, 1); assert.deepEqual(client.errors, []);
      const event = client.ends[0], message = event.message, data = details(message);
      assert.deepEqual(data.winningSides, winners); assert.equal(data.finishReason, reason);
      assert.deepEqual(data.forfeitedPlayerIds, [game.players[quitter - 1].id]);
      assert.equal(data.moveHistory.length, game.seq); assert.equal(Object.hasOwn(data, 'view'), false);
      assert.equal(winners.includes(quitter), false); assert.notEqual(message.winner, game.players[quitter - 1].id);
      assert.ok(winners.some(side => game.players[side - 1].id === message.winner));
      if (game.bidding) { assert.match(data.scoreSummary, /叫分阶段退出/); assert.doesNotMatch(data.scoreSummary, /地主|农民|底牌/); }
      return { viewerSide: client.side, winningSides: data.winningSides, finishReason: data.finishReason, scoreSummary: data.scoreSummary,
        publicMoveCount: data.moveHistory.length, receivedAt: event.receivedAt };
    });
    game.evidence.quitterSide = quitter; game.evidence.bidding = game.bidding;
    game.evidence.acceptedActions = game.seq; game.evidence.connectedTerminalRecipients = recipients.length;
    check(game.label + ': each connected remaining player and spectator receives one correct terminal result', true);
    await syncAfterEnd(game);
    for (const client of recipients) assert.equal(client.ends.length, 1);
    const list = await request(rest, '/api/games?gameType=DOUDIZHU&limit=100');
    assert.equal(list.filter(record => record.roomId === game.roomId).length, 1);
    const recordId = list.find(record => record.roomId === game.roomId).id;
    const expected = { label: game.label, roomId: game.roomId, recordId, seq: game.seq, winners, bidding: game.bidding,
      players: game.players.map(player => ({ token: player.token, session: player.session, name: player.name, side: player.side })) };
    const record = await request(rest, '/api/games/' + recordId); assertRecord(record, expected);
    const stats = []; for (const player of game.players) stats.push(await derivedState(rest, player, winners.includes(player.side)));
    game.evidence.recordId = recordId; game.evidence.derived = stats; checkpoint.games.push(expected);
    check(game.label + ': history, identity stats, daily wins, quest eligibility, weekly wins and season points agree exactly once', true);
    return expected;
  }
  async function drop(player) { player.socket.close(); await until(() => player.closed, 'real WebSocket close'); }
  function close(game) { for (const client of game.recipients) if (client.socket.readyState === WebSocket.OPEN) client.socket.close(); }
  async function reconnect(game, index) {
    const old = game.players[index], fresh = await connect(old.name, old.token);
    fresh.send({ type: 'RECONNECT', sessionId: old.session, guestToken: old.token });
    await until(() => fresh.syncs.length || fresh.errors.length, 'real authenticated reconnect');
    assert.deepEqual(fresh.errors, []); assert.equal(fresh.id, old.id); assert.equal(fresh.side, old.side);
    game.players[index] = fresh; game.recipients[game.recipients.indexOf(old)] = fresh; return fresh;
  }
  async function expiry() {
    const game = await table('real-sixty-second-off-turn-disconnect'), quitter = game.players[2];
    const closedAt = Date.now(); await drop(quitter);
    await until(() => game.players[0].connection?.seats.find(seat => seat.side === 3)?.reconnectDeadline, 'published real grace deadline');
    const snapshot = structuredClone(game.players[0].connection), seat = snapshot.seats.find(item => item.side === 3), deadline = seat.reconnectDeadline;
    assert.equal(seat.connected, false); assert.ok(deadline - snapshot.serverTime > 55000 && deadline - snapshot.serverTime <= 60000);
    game.evidence.realClock = { closedAt, publishedServerTime: snapshot.serverTime, reconnectDeadline: deadline,
      note: 'Real unmodified 60-second grace is pending; no synthetic deadline or clock.' }; save();
    stage(game.label + ': waiting on the unmodified 60-second deadline');
    const actionReceiptOffsetsMs = [];
    await sleep(Math.max(0, closedAt + 23000 - Date.now())); await move(game, 102);
    actionReceiptOffsetsMs.push(Date.now() - closedAt);
    assert.equal(game.players[0].view.turn, 2); assert.ok(game.players[0].timers.seatSteps[1] > 20);
    await sleep(Math.max(0, closedAt + 46000 - Date.now())); await move(game, 102);
    actionReceiptOffsetsMs.push(Date.now() - closedAt);
    assert.equal(game.players[0].view.turn, 3);
    const beforeEnd = structuredClone(game.players[0].timers);
    assert.ok(beforeEnd.seatSteps[2] > 20);
    assert.equal(beforeEnd.connectionState.seats.find(item => item.side === 3).reconnectDeadline, deadline);
    const expected = await finish(game, { quitter: 3, winners: [1, 2], reason: 'TIMEOUT', offline: [3] });
    const endedAt = game.evidence.terminal[0].receivedAt;
    assert.ok(endedAt >= deadline - 150, 'Grace expiry must not happen before its published server deadline');
    assert.ok(endedAt - closedAt >= 59500, 'This must wait real elapsed time, without injected clock/deadline');
    assert.ok(endedAt < closedAt + 70000, 'The 60-second grace must settle before the current seat 30-second clock at ~76 seconds');
    game.evidence.realClock = { closedAt, publishedServerTime: snapshot.serverTime, reconnectDeadline: deadline, endedAt,
      elapsedMs: endedAt - closedAt, beforeEndStepTime: beforeEnd.seatSteps[2], actionReceiptOffsetsMs,
      note: 'Unmodified 60s reconnect grace; two real no-bid actions keep each 30s step clock alive. Existing DISCONNECT timeout reason is TIMEOUT.' };
    const restored = await reconnect(game, 2), sync = restored.syncs.at(-1);
    assert.equal(sync.state, 'FINISHED'); assert.deepEqual(details(sync.gameOver).winningSides, [1, 2]);
    assert.equal(details(sync.gameOver).finishReason, 'TIMEOUT'); verifyPrivateView(sync.view, 3, true);
    assert.equal(restored.ends.length, 0, 'Offline player receives the cached terminal only inside authoritative SYNC');
    game.evidence.offlineRecovery = { viewerSide: 3, state: sync.state, winningSides: details(sync.gameOver).winningSides, bottomCount: sync.view.bottom.length, cachedTerminal: true };
    checkpoint.timeout = expected;
    check(game.label + ': real 60-second expiry beats the step clock and reconnect recovers the same private losing result', true);
    close(game);
  }
  async function cancelled() {
    const game = await table('real-reconnect-cancels-original-deadline'), quitter = game.players[2];
    await drop(quitter);
    await until(() => game.players[0].connection?.seats.find(seat => seat.side === 3)?.reconnectDeadline, 'cancellation original deadline');
    const originalDeadline = game.players[0].connection.seats.find(seat => seat.side === 3).reconnectDeadline;
    const restored = await reconnect(game, 2);
    assert.equal(restored.syncs.at(-1).state, 'PLAYING'); verifyPrivateView(restored.view, 3, true);
    await until(() => game.recipients.every(client => client.connection?.seats.every(seat => seat.connected && seat.reconnectDeadline == null)), 'cleared reconnect deadline at every perspective');
    stage(game.label + ': original timer cancelled; playing beyond original deadline');
    while (Date.now() < originalDeadline + 1200) {
      await move(game, 102);
      await sleep(Math.min(9000, Math.max(100, originalDeadline + 1200 - Date.now())));
    }
    assert.ok(game.recipients.every(client => client.ends.length === 0 && !client.view.over));
    assert.equal((await request(rest, '/api/me/stats?gameType=DOUDIZHU', restored.token)).total, 0);
    game.evidence.cancelledDeadline = { originalDeadline, observedAliveAt: Date.now(),
      allConnected: game.recipients.every(client => client.connection.seats.every(seat => seat.connected)), acceptedPublicActions: game.seq };
    check(game.label + ': no forfeit or archive occurs after the original 60-second deadline', true);
    game.players[1].send({ type: 'SURRENDER' });
    await finish(game, { quitter: 2, winners: [1, 3], reason: 'SURRENDER' }); close(game);
  }
  try {
    let game = await table('initial-bidding-surrender');
    game.players[0].send({ type: 'SURRENDER' });
    await finish(game, { quitter: 1, winners: [2, 3], reason: 'SURRENDER' }); close(game);

    game = await table('positive-bid-before-landlord-leave');
    await move(game, 1); assert.equal(game.players[0].view.landlord, 0);
    game.players[1].send({ type: 'LEAVE' });
    await finish(game, { quitter: 2, winners: [1, 3], reason: 'LEFT', left: [2] });
    assert.equal(game.players[1].ends.length, 0, 'Explicit leaver is removed from room recipients before settlement'); close(game);

    game = await table('two-all-no-bid-redeals-surrender');
    for (let action = 0; action < 6; action++) await move(game, 102);
    assert.equal(game.players[0].view.landlord, 0); assert.equal(game.players[0].view.turn, 1);
    game.players[2].send({ type: 'SURRENDER' });
    await finish(game, { quitter: 3, winners: [1, 2], reason: 'SURRENDER' }); close(game);

    game = await table('awarded-landlord-surrender'); await move(game, 3);
    assert.equal(game.players[0].view.landlord, 1);
    game.players[0].send({ type: 'SURRENDER' });
    await finish(game, { quitter: 1, winners: [2, 3], reason: 'SURRENDER' }); close(game);

    game = await table('awarded-farmer-surrender'); await move(game, 3);
    game.players[1].send({ type: 'SURRENDER' });
    await finish(game, { quitter: 2, winners: [1], reason: 'SURRENDER' }); close(game);

    const boundaries = await Promise.allSettled([expiry(), cancelled()]);
    const failures = boundaries.filter(result => result.status === 'rejected');
    if (failures.length) throw new AggregateError(failures.map(result => result.reason), 'Real disconnect/reconnect boundary failed');
    check('all seven real tables are archived once and the original default clocks were exercised', checkpoint.games.length === 7);
    return checkpoint;
  } catch (error) {
    report.failed = true; report.error = error.stack || String(error);
    if (error instanceof AggregateError) report.boundaryErrors = error.errors.map(item => item.stack || String(item));
    throw error;
  }
  finally {
    clearInterval(heartbeat); for (const client of all) client.socket.close();
    report.finishedAt = new Date().toISOString(); save();
    console.log('[doudizhu-forfeit] ' + (report.failed ? 'FAIL' : 'PASS') + ' (' + report.passed + ' checks)');
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await runForfeitSuite({ rest: process.env.REST_URL, wsUrl: process.env.WS_URL, out: resolve(process.env.OUT_DIR || 'target/doudizhu-forfeit-wire') });
}

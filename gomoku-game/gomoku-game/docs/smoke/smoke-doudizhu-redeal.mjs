// Three authenticated players and a spectator against an explicit isolated service.
// No card injection; private hands and guest tokens never enter public evidence.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const rest = process.env.REST_URL, wsUrl = process.env.WS_URL;
assert.ok(rest && wsUrl, 'Run with the isolated Doudizhu launcher or supply REST_URL and WS_URL');
const out = resolve(process.env.OUT_DIR || 'target/doudizhu-redeal-wire');
mkdirSync(out, { recursive: true });
const report = { startedAt: new Date().toISOString(), passed: 0, failed: false, scenarios: [] };
const stage = label => {
  const progress = { stage: label, at: new Date().toISOString() };
  writeFileSync(join(out, 'progress.json'), JSON.stringify(progress, null, 2));
  console.log('[doudizhu-redeal] STAGE ' + label);
};
const sockets = new Set();
const heartbeat = setInterval(() => {
  for (const socket of sockets) if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'PING' }));
}, 25000);
heartbeat.unref();
const sleep = ms => new Promise(done => setTimeout(done, ms));
const details = message => typeof message.data === 'string' ? JSON.parse(message.data) : message.data || {};
const check = (label, condition) => { assert.ok(condition, label); report.passed++; console.log('[doudizhu-redeal] PASS ' + label); };
async function until(test, label) {
  const end = Date.now() + 15000;
  while (Date.now() < end) { if (test()) return; await sleep(15); }
  throw new Error('Timeout: ' + label);
}
async function client(name) {
  const response = await fetch(rest + '/api/guest', { method: 'POST', signal: AbortSignal.timeout(10000) });
  assert.equal(response.status, 200);
  const guest = await response.json();
  const ws = new WebSocket(wsUrl); sockets.add(ws);
  const state = { ws, name, token: guest.token, side: 0, seq: 0, moves: [], ends: [], syncs: 0, errors: [] };
  ws.onmessage = event => {
    const message = JSON.parse(String(event.data)), data = details(message);
    if (message.roomId) state.roomId = message.roomId;
    if (message.type === 'ERROR') state.errors.push(message.message);
    if (message.type === 'GAME_START') state.side = message.stone;
    if (message.type === 'GAME_SYNC') { state.syncs++; state.sync = data; }
    if (message.type === 'GAME_MOVE') { state.seq = message.moveSeq; state.moves.push(message); }
    if (message.type === 'GAME_OVER') state.ends.push(message);
    if (data.view) state.view = data.view;
    if (data.actionVersion) state.version = data.actionVersion;
    if (data.roomData?.actionVersion) state.version = data.roomData.actionVersion;
  };
  await new Promise((ok, bad) => {
    const timer = setTimeout(() => { ws.close(); bad(new Error('WebSocket open timeout')); }, 10000);
    ws.onopen = () => { clearTimeout(timer); ok(); };
    ws.onerror = () => { clearTimeout(timer); bad(new Error('WebSocket connection failed')); };
  });
  return state;
}
async function table(label) {
  stage(label + ': create host');
  const host = await client('重发房主');
  host.ws.send(JSON.stringify({ type: 'JOIN', playerName: host.name, gameType: 'DOUDIZHU',
    createRoom: true, playerCount: 3, entryMode: 'PARTY', guestToken: host.token }));
  await until(() => host.roomId, 'host room');
  stage(label + ': host joined');
  const players = [host];
  for (let i = 1; i < 3; i++) {
    const player = await client('重发玩家' + i); players.push(player);
    player.ws.send(JSON.stringify({ type: 'JOIN', playerName: player.name, gameType: 'DOUDIZHU',
      roomId: host.roomId, entryMode: 'CODE', guestToken: player.token }));
  }
  await until(() => players.every(player => player.side > 0 && player.view), 'three player start');
  stage(label + ': three players started');
  players.sort((a, b) => a.side - b.side);
  const spectator = await client('重发观战');
  spectator.ws.send(JSON.stringify({ type: 'SPECTATE', roomId: host.roomId, playerName: spectator.name }));
  await until(() => spectator.view, 'spectator sync');
  stage(label + ': spectator synchronized');
  const result = { label, seq: 0, recipients: [...players, spectator], players, receipts: [], redeals: 0 };
  report.scenarios.push({ label, receipts: result.receipts });
  result.evidence = report.scenarios.at(-1);
  verifyViews(result);
  check(label + ': three players and spectator have private initial views', true);
  return result;
}
function verifyViews(game) {
  for (const recipient of game.recipients) {
    const view = recipient.view;
    assert.equal(view.players.length, 3);
    assert.equal(view.bottom.length, view.bidding ? 0 : 3);
    for (const player of view.players) {
      assert.equal(Object.hasOwn(player, 'hand'), player.side === recipient.side);
      assert.equal(player.name, game.players[player.side - 1].name);
      if (player.hand) {
        assert.equal(player.hand.length, player.handCount);
        player.hand.forEach((card, index) => {
          assert.equal(card.index, index);
          assert.ok(card.value >= 3 && card.value <= 17);
        });
      }
    }
    if (view.bidding || view.over || view.turn !== recipient.side) {
      assert.deepEqual(view.hintIndices, []);
      assert.equal(view.hintPass, false);
    }
  }
}
async function move(game, command) {
  const before = game.seq, actor = game.players.find(player => player.side === game.players[0].view.turn);
  assert.ok(actor);
  actor.ws.send(JSON.stringify({ type: 'MOVE', moveSeq: before + 1, actionVersion: actor.version, ...command }));
  await until(() => game.recipients.every(player => player.seq === before + 1), 'accepted MOVE ' + (before + 1));
  game.seq++;
  verifyViews(game);
  for (const recipient of game.recipients) {
    assert.equal(recipient.moves.length, game.seq);
    const view = recipient.view;
    game.receipts.push({ seq: game.seq, actorSide: actor.side, viewerSide: recipient.side,
      bidding: view.bidding, over: view.over, turn: view.turn, landlord: view.landlord,
      highestBid: view.highestBid, multiplier: view.multiplier, bottomCount: view.bottom.length,
      players: view.players.map(player => ({ side: player.side, handCount: player.handCount, hasHand: Object.hasOwn(player, 'hand') })) });
  }
  if (command.action === 102 && actor.side === 3 && game.players[0].view.bidding && !game.players[0].view.over) {
    game.redeals++;
    const view = game.players[0].view;
    assert.equal(view.turn, 1); assert.equal(view.landlord, 0); assert.equal(view.highestBid, 0);
    assert.equal(view.multiplier, 1); assert.equal(view.lastPlaySide, 0);
    assert.deepEqual(view.lastPlay, []);
    for (const player of view.players) { assert.equal(player.handCount, 17); assert.equal(player.bid, 0); }
  }
}
async function assertTerminal(game, reason) {
  await until(() => game.recipients.every(player => player.ends.length > 0), 'all four GAME_OVER messages');
  const terminal = game.recipients.map(recipient => {
    assert.equal(recipient.ends.length, 1);
    assert.deepEqual(recipient.errors, []);
    const end = recipient.ends[0], data = details(end);
    assert.equal(data.finishReason, reason);
    assert.equal(data.moveHistory.length, game.seq);
    assert.equal(data.moveHistory.filter(item => item[1] === 102).length >= game.evidence.forcedNoBidActions, true);
    assert.equal(Object.hasOwn(data, 'view'), false);
    if (reason === 'DRAW') {
      assert.equal(end.winner, 'draw'); assert.deepEqual(data.winningSides, []);
      assert.match(data.scoreSummary, /平局/); assert.doesNotMatch(data.scoreSummary, /底牌/);
    } else { assert.notEqual(end.winner, 'draw'); assert.ok(data.winningSides.length > 0); }
    return { viewerSide: recipient.side, finishReason: data.finishReason, winnerIsDraw: end.winner === 'draw',
      winningSides: data.winningSides, scoreSummary: data.scoreSummary, publicHistory: data.moveHistory };
  });
  Object.assign(game.evidence, { acceptedActions: game.seq, redeals: game.redeals,
    recipientViewsChecked: game.receipts.length, terminal,
    publicHistorySha256: createHash('sha256').update(JSON.stringify(terminal[0].publicHistory)).digest('hex').toUpperCase() });
  check(game.evidence.label + ': one correct terminal broadcast per recipient', true);
}
function closeTable(game) { for (const recipient of game.recipients) recipient.ws.close(); }
try {
  const normal = await table('two-redeals-normal-game');
  normal.evidence.forcedNoBidActions = 6;
  for (let i = 0; i < 6; i++) await move(normal, { action: 102 });
  check('two complete all-no-bid redeals retain cumulative sequence and names', normal.seq === 6 && normal.redeals === 2);
  await move(normal, { action: 3 });
  while (!normal.players[0].view.over && normal.seq < 500) {
    const actor = normal.players.find(player => player.side === normal.players[0].view.turn);
    assert.equal(actor.view.bidding, false);
    if (actor.view.hintPass) await move(normal, { action: 100 });
    else {
      assert.ok(actor.view.hintIndices.length > 0);
      await move(normal, { handIndices: actor.view.hintIndices.join(',') });
    }
  }
  await assertTerminal(normal, 'NORMAL');
  stage('two-redeals-normal-game: terminal verified');
  check('redealt game finishes through real hint and play commands within 500 actions', normal.seq < 500);
  closeTable(normal);

  const limited = await table('positive-bid-on-action-500');
  limited.evidence.forcedNoBidActions = 499;
  const oldVersion = limited.players[0].version;
  for (let i = 0; i < 3; i++) await move(limited, { action: 102 });
  const current = limited.players.find(player => player.side === limited.players[0].view.turn);
  const beforeSyncs = current.syncs;
  current.ws.send(JSON.stringify({ type: 'MOVE', action: 102, moveSeq: 4, actionVersion: oldVersion }));
  await until(() => current.syncs > beforeSyncs, 'stale-version resync after redeal');
  check('pre-redeal action version is rejected without another accepted move', limited.recipients.every(player => player.seq === 3 && player.moves.length === 3) && current.sync.moveSeq === 3);
  for (let i = 3; i < 499; i++) await move(limited, { action: 102 });
  stage('positive-bid-on-action-500: reached action 499');
  check('499 real no-bid actions keep the game active and bottom hidden', limited.seq === 499 && limited.recipients.every(player => !player.view.over && player.view.bottom.length === 0));
  await move(limited, { action: 3 });
  await assertTerminal(limited, 'DRAW');
  check('500th positive bid draws before awarding landlord or revealing bottom', limited.recipients.every(player => player.view.over && player.view.bidding && player.view.landlord === 0 && player.view.bottom.length === 0));
  const actor = limited.players.find(player => player.side === limited.players[0].view.turn);
  const syncs = actor.syncs;
  actor.ws.send(JSON.stringify({ type: 'MOVE', action: 102, moveSeq: 501, actionVersion: actor.version }));
  await until(() => actor.syncs > syncs, 'terminal resync');
  check('terminal command is rejected and authoritative sync preserves DRAW at sequence 500', actor.sync.moveSeq === 500 && actor.sync.state === 'FINISHED'
    && details(actor.sync.gameOver).finishReason === 'DRAW' && limited.recipients.every(player => player.moves.length === 500 && player.ends.length === 1));
  limited.evidence.staleVersionRejected = true; limited.evidence.terminalCommandRejected = true;
  closeTable(limited);
} catch (error) {
  report.failed = true; report.error = error.stack || String(error); console.error(report.error); process.exitCode = 1;
} finally {
  clearInterval(heartbeat);
  for (const socket of sockets) socket.close();
  report.finishedAt = new Date().toISOString();
  writeFileSync(join(out, 'doudizhu-redeal-wire.json'), JSON.stringify(report, null, 2));
  console.log('[doudizhu-redeal] ' + (report.failed ? 'FAIL' : 'PASS') + ' (' + report.passed + ' checks)');
}

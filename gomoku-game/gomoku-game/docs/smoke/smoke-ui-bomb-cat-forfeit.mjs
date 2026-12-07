// Complete-deck real WS/Chrome exits. Credentials and private card faces stay in memory.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { withGameBrowser, until, sleep } from './lib/browser-harness.mjs';
const data = m => typeof m?.data === 'string' ? JSON.parse(m.data) : m?.data || {};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
async function request(rest, path, token, options = {}) {
  const response = await fetch(rest + path, { ...options, signal: AbortSignal.timeout(15000), headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), ...options.headers } });
  assert.ok(response.ok, path + ' HTTP ' + response.status); return response.json();
}
function cropped(view, side) {
  return view?.kind === 'BOMB_CAT' && view.players.every(p => Object.hasOwn(p, 'hand') === (p.side === side)) && (side > 0 || view.peekCards.length === 0);
}
function publicView(view) {
  return { over: view.over, turn: view.turn, winner: view.winner, pendingReinsertSide: view.pendingReinsertSide,
    players: view.players.map(p => ({ side: p.side, active: p.active, handCount: p.handCount })), log: view.log };
}
async function derived(rest, player, won, ranked) {
  const [stats, daily, quests, season, weekly] = await Promise.all([
    request(rest, '/api/me/stats?gameType=BOMB_CAT', player.token), request(rest, '/api/me/daily-progress', player.token),
    request(rest, '/api/quests', player.token), request(rest, '/api/season?limit=100', player.token), request(rest, '/api/leaderboard/weekly?limit=100')]);
  const quest = quests.quests.find(q => q.id === 'win-1'), row = weekly.find(r => r.name === player.name);
  assert.equal(stats.total, 1); assert.equal(stats.wins, won ? 1 : 0); assert.equal(stats.losses, won ? 0 : 1); assert.equal(stats.draws, 0);
  assert.equal(stats.casualTotal, ranked ? 0 : 1); assert.equal(stats.rankedTotal, ranked ? 1 : 0); assert.equal(daily.todayGames, 1); assert.equal(daily.todayWins, won ? 1 : 0);
  assert.equal(quests.todayGames, 1); assert.equal(quests.todayWins, won ? 1 : 0); assert.equal(quests.todayMultiplayerGames, ranked ? 0 : 1);
  assert.equal(quest.progress, won ? 1 : 0); assert.equal(quest.claimable, won); assert.equal(season.me.games, 1);
  assert.equal(season.me.wins, won ? 1 : 0); assert.equal(season.me.points, won ? 3 : 0); assert.equal(row?.games, 1); assert.equal(row?.wins, won ? 1 : 0);
  return { side: player.side, total: stats.total, wins: stats.wins, losses: stats.losses, dailyGames: daily.todayGames, questGames: quests.todayGames,
    questMultiplayerGames: quests.todayMultiplayerGames, winClaimable: quest.claimable, weeklyGames: row.games, weeklyWins: row.wins, seasonPoints: season.me.points };
}
function recordMatches(record, expected) {
  assert.equal(record.roomId, expected.roomId); assert.equal(record.gameType, 'BOMB_CAT'); assert.equal(record.ranked, expected.players.length === 2);
  assert.equal(record.moveCount, expected.count); assert.equal(record.moveHistory?.length || 0, expected.count); assert.equal(record.participants.length, expected.players.length);
  for (const p of record.participants) { assert.equal(p.result, p.side === expected.winner ? 'WIN' : 'LOSE'); assert.equal(p.eloChange, expected.players.length === 2 ? p.side === expected.winner ? 16 : -16 : 0); assert.equal(p.ai, false); }
  assert.equal(record.participants.reduce((sum, p) => sum + p.eloChange, 0), 0);
  for (const key of ['view', 'hands', 'deck']) assert.equal(Object.hasOwn(record, key), false);
}
export async function verifyBombCatPersistence({ rest, checkpoint, out }) {
  const report = { startedAt: new Date().toISOString(), passed: 0, failed: false, scenarios: [] }; mkdirSync(out, { recursive: true });
  try {
    for (const game of checkpoint.games) {
      const list = await request(rest, '/api/games?gameType=BOMB_CAT&limit=100'); assert.equal(list.filter(r => r.roomId === game.roomId).length, 1);
      recordMatches(await request(rest, '/api/games/' + game.recordId), game);
      const participants = []; for (const p of game.players) participants.push(await derived(rest, p, p.side === game.winner, game.players.length === 2));
      report.scenarios.push({ label: game.label, recordId: game.recordId, participants, count: game.count }); report.passed++;
    }
  } catch (error) { report.failed = true; report.error = error.stack || String(error); throw error; }
  finally { report.finishedAt = new Date().toISOString(); writeFileSync(join(out, 'bomb-cat-forfeit-restart.json'), JSON.stringify(report, null, 2)); }
  return report;
}
export async function runBombCatNetwork({ rest, wsUrl, out }) {
  assert.ok(rest && wsUrl, 'Explicit isolated REST_URL and WS_URL required'); mkdirSync(out, { recursive: true });
  const report = { startedAt: new Date().toISOString(), passed: 0, failed: false, failures: [], scenarios: [] }, checkpoint = { games: [] }, clients = new Set();
  const save = () => writeFileSync(join(out, 'bomb-cat-forfeit-wire.json'), JSON.stringify(report, null, 2));
  const check = (label, ok) => { if (ok) report.passed++; else { report.failed = true; report.failures.push({ label }); } console.log('[cat-wire] ' + (ok ? 'PASS ' : 'FAIL ') + label); save(); };
  async function connect(name, identity) {
    const account = identity || await request(rest, '/api/guest', null, { method: 'POST' });
    const socket = new WebSocket(wsUrl), p = { name, token: account.token, socket, frames: [], syncs: [], ends: [], seq: 0, side: 0, errors: [] };
    clients.add(p); p.send = m => socket.send(JSON.stringify(m));
    socket.onmessage = event => {
      const m = JSON.parse(String(event.data)), d = data(m); p.frames.push(m);
      if (m.sessionId) p.session = m.sessionId; if (m.roomId) p.roomId = m.roomId;
      if (['WAITING', 'GAME_START', 'GAME_SYNC'].includes(m.type) && m.playerId) p.id = m.playerId;
      if (['GAME_START', 'GAME_SYNC'].includes(m.type) && m.stone > 0) p.side = m.stone;
      // Match the browser reducer: ROOM_INFO updates the roster, not the engine panel.
      if (['GAME_START', 'GAME_MOVE', 'GAME_SYNC'].includes(m.type) && (d.view || d.roomData?.view)) p.view = d.view || d.roomData.view;
      if (d.actionVersion || d.roomData?.actionVersion) p.version = d.actionVersion || d.roomData.actionVersion;
      if (m.type === 'GAME_MOVE') p.seq = m.moveSeq;
      if (m.type === 'GAME_SYNC') { p.syncs.push(d); p.seq = d.moveSeq; }
      if (m.type === 'GAME_OVER') p.ends.push(m); if (m.type === 'ERROR') p.errors.push(m.message);
    };
    await new Promise((ok, bad) => { socket.onopen = ok; socket.onerror = bad; }); return p;
  }
  async function sync(p) {
    const n = p.syncs.length; p.send({ type: 'MOVE', action: 9999, actionVersion: 'forfeit-deliberately-stale' });
    await until(() => p.syncs.length > n, 'authoritative rejected-command sync'); return p.syncs.at(-1);
  }
  const heartbeat = setInterval(() => { for (const p of clients) if (p.socket.readyState === 1) p.send({ type: 'PING' }); }, 20000); heartbeat.unref();
  try {
    const scenarios = [
      { label: 'two-surrender-seat1', count: 2, quits: [[1, 'SURRENDER']], winner: 2 },
      { label: 'two-leave-seat2', count: 2, quits: [[2, 'LEAVE']], winner: 1 },
      { label: 'three-surrender-twice', count: 3, quits: [[1, 'SURRENDER'], [2, 'SURRENDER']], winner: 3 },
      { label: 'three-leave-then-surrender', count: 3, quits: [[3, 'LEAVE'], [1, 'SURRENDER']], winner: 2 },
      { label: 'real-draw-before-terminal', count: 2, quits: [[1, 'SURRENDER']], winner: 2, draw: true }];
    for (let number = 0; number < scenarios.length; number++) {
      const spec = scenarios[number], players = [], left = new Set(), evidence = { label: spec.label, phases: [] }; report.scenarios.push(evidence);
      for (let side = 1; side <= spec.count; side++) {
        const p = await connect('猫退出' + (number + 1) + '席' + side); players.push(p);
        p.send({ type: 'JOIN', playerName: p.name, gameType: 'BOMB_CAT', guestToken: p.token,
          ...(side === 1 ? { createRoom: true, playerCount: spec.count, entryMode: 'PRIVATE' } : { roomId: players[0].roomId, entryMode: 'CODE' }) });
        await until(() => p.roomId && p.session && p.id, 'authenticated seat ' + side);
      }
      await until(() => players.every(p => p.view && p.side > 0), 'complete-deck starting views'); players.sort((a, b) => a.side - b.side);
      const observer = await connect('猫退出观战' + number); observer.send({ type: 'SPECTATE', roomId: players[0].roomId, playerName: observer.name });
      await until(() => observer.view, 'public spectator view'); const recipients = [...players, observer];
      check(spec.label + ': initial DEFUSE and cropped hands', players.every(p => cropped(p.view, p.side) && p.view.players.find(v => v.side === p.side).hand.some(c => c.type === 'DEFUSE')) && cropped(observer.view, 0));
      let count = 0;
      if (spec.draw) {
        const actor = players.find(p => p.side === players[0].view.turn); actor.send({ type: 'MOVE', action: 100, actionVersion: actor.version });
        await until(() => recipients.every(p => p.seq === 1), 'real complete-deck draw'); count++;
        if (actor.view.pendingReinsertSide) { actor.send({ type: 'MOVE', action: 110, actionVersion: actor.version });
          await until(() => recipients.every(p => p.seq === 2), 'real DEFUSE reinsert if bomb drawn'); count++; }
      }
      for (let index = 0; index < spec.quits.length; index++) {
        const [side, action] = spec.quits[index], p = players[side - 1], terminal = index === spec.quits.length - 1;
        const before = new Map(recipients.map(c => [c, c.frames.length])); if (action === 'LEAVE') left.add(side); p.send({ type: action });
        const online = recipients.filter(c => !left.has(c.side));
        if (terminal) await until(() => online.every(c => c.ends.length), 'real terminal broadcast');
        else await until(() => online.every(c => c.frames.slice(before.get(c)).some(m => m.type === 'GAME_MOVE')), 'non-terminal exit refresh');
        const phase = { side, action, terminal, viewers: [] }; evidence.phases.push(phase);
        for (const client of online) {
          const frames = client.frames.slice(before.get(client)), move = frames.filter(m => m.type === 'GAME_MOVE').at(-1), live = structuredClone(client.view);
          check(spec.label + ': exit side' + side + ' viewer' + client.side + ' final MOVE before OVER', !!move && (!terminal || frames.indexOf(move) < frames.findIndex(m => m.type === 'GAME_OVER')));
          check(spec.label + ': viewer' + client.side + ' unchanged authoritative count/seq', !!move && data(move).moveCount === count && move.moveSeq === count);
          check(spec.label + ': viewer' + client.side + ' private cards cropped', cropped(live, client.side));
          check(spec.label + ': viewer' + client.side + ' no false missing-DEFUSE claim', !live.log.some(line => /没有拆弹器，出局/.test(line)));
          let authoritative;
          if (client.side) authoritative = await sync(client);
          else { const fresh = await connect('猫同步观战'); fresh.send({ type: 'SPECTATE', roomId: players[0].roomId, playerName: fresh.name });
            await until(() => fresh.syncs.length, 'fresh spectator authoritative sync'); authoritative = fresh.syncs.at(-1); fresh.socket.close(); }
          check(spec.label + ': viewer' + client.side + ' exact live/SYNC view', same(live, authoritative.view));
          check(spec.label + ': viewer' + client.side + ' SYNC counters', authoritative.moveCount === count && authoritative.moveSeq === count);
          phase.viewers.push({ side: client.side, hasFinalMove: !!move, liveMatchesSync: same(live, authoritative.view), count: move ? data(move).moveCount ?? null : null, seq: move?.moveSeq ?? null, state: publicView(live) });
        }
        if (!terminal) {
          check(spec.label + ': first exit keeps game playing', online.every(c => c.ends.length === 0 && !c.view.over));
          for (const player of players) assert.equal((await request(rest, '/api/me/stats?gameType=BOMB_CAT', player.token)).total, 0);
        }
      }
      for (const p of recipients.filter(c => !left.has(c.side))) {
        const over = data(p.ends[0]); check(spec.label + ': viewer' + p.side + ' one correct settlement', p.ends.length === 1 && same(over.winningSides, [spec.winner]) && over.finishReason === (spec.quits.at(-1)[1] === 'LEAVE' ? 'LEFT' : 'SURRENDER'));
        check(spec.label + ': terminal does not expose private view', !Object.hasOwn(over, 'view'));
      }
      for (const side of left) check(spec.label + ': leaver excluded from terminal recipients', players[side - 1].ends.length === 0);
      const survivor = players[spec.winner - 1], beforeReconnect = structuredClone(survivor.view); survivor.socket.close();
      const restored = await connect(survivor.name, survivor); restored.send({ type: 'RECONNECT', sessionId: survivor.session, guestToken: survivor.token });
      await until(() => restored.syncs.length || restored.errors.length, 'genuine authenticated terminal reconnect');
      check(spec.label + ': genuine reconnect final view/cached result', restored.errors.length === 0 && restored.syncs[0]?.state === 'FINISHED' && same(beforeReconnect, restored.view) && same(data(restored.syncs[0]?.gameOver).winningSides, [spec.winner]));
      for (const p of players.filter(p => !left.has(p.side) && p !== survivor)) { p.send({ type: 'SURRENDER' }); p.send({ type: 'SURRENDER' }); }
      restored.send({ type: 'SURRENDER' }); restored.send({ type: 'SURRENDER' }); await sleep(120);
      const list = await request(rest, '/api/games?gameType=BOMB_CAT&limit=100'), matches = list.filter(r => r.roomId === survivor.roomId); assert.equal(matches.length, 1);
      const expected = { label: spec.label, roomId: survivor.roomId, recordId: matches[0].id, winner: spec.winner, count, players: players.map(p => ({ name: p.name, side: p.side, token: p.token })) };
      recordMatches(await request(rest, '/api/games/' + expected.recordId), expected);
      evidence.participants = []; for (const p of players) evidence.participants.push(await derived(rest, p, p.side === spec.winner, players.length === 2));
      evidence.recordId = expected.recordId; checkpoint.games.push(expected);
      check(spec.label + ': one archive/all participants/quests/weekly/season after duplicate requests', true);
      for (const p of [...recipients, restored]) p.socket.close();
    }
  } catch (error) { report.failed = true; report.error = error.stack || String(error); throw error; }
  finally { clearInterval(heartbeat); for (const p of clients) p.socket.close(); report.finishedAt = new Date().toISOString(); save(); }
  return { report, checkpoint };
}

export async function runBombCatBrowser() {
  assert.ok(process.env.APP_URL && process.env.REST_URL && process.env.WS_URL, 'Explicit isolated APP_URL, REST_URL and WS_URL required');
  let evidence;
  await withGameBrowser('ui-bomb-cat-forfeit', async ({ browser, app, ws, out, check, guest }) => {
    const contexts = []; evidence = { startedAt: new Date().toISOString(), passed: 0, failed: false, failures: [], scenarios: [],
      screenshotPrivacy: { hiddenOnlyWhileCapturing: ['#bomb-cat-hand', '#bomb-cat-peek'], restoredInFinally: true, privateViewsSaved: false } };
    const save = () => writeFileSync(join(out, 'bomb-cat-forfeit-ui.json'), JSON.stringify(evidence, null, 2));
    function test(label, ok, detail) {
      if (ok) evidence.passed++; else { evidence.failed = true; evidence.failures.push({ label, ...(detail ? { detail } : {}) }); }
      console.log('[cat-ui] ' + (ok ? 'PASS ' : 'FAIL ') + label); save();
    }
    class Page {
      constructor(session) { this.session = session; }
      send(method, params = {}) { return browser.send(method, params, this.session); }
      async eval(expression) { const r = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result?.value; }
      async click(selector) {
        const pos = await this.eval('(()=>{const e=document.querySelector(' + JSON.stringify(selector) + ');if(!e||!e.getClientRects().length||e.disabled)throw Error("not clickable");e.scrollIntoView({block:"center"});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
        for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await this.send('Input.dispatchMouseEvent', { type, ...pos, ...(type === 'mouseMoved' ? {} : { button: 'left', clickCount: 1 }) });
      }
      async shot(name) {
        await this.send('Page.bringToFront');
        if (/board|nonterminal/.test(name)) await this.eval('document.getElementById("bomb-cat-panel").scrollIntoView({block:"start"});true');
        await this.eval('(()=>{const s=document.createElement("style");s.id="cat-shot-mask";s.textContent="#bomb-cat-hand,#bomb-cat-peek{visibility:hidden!important}";document.head.append(s)})()');
        try { await this.eval('document.fonts.ready.then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))');
          const r = await this.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(out, 'shots', name + '.png'), Buffer.from(r.data, 'base64'));
        } finally { await this.eval('document.getElementById("cat-shot-mask")?.remove()'); }
      }
    }
    async function open(name, width) {
      const identity = await guest(), context = await browser.send('Target.createBrowserContext'); contexts.push(context.browserContextId);
      const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank', browserContextId: context.browserContextId }); browser.targets.push(targetId);
      const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true }), page = new Page(sessionId); browser.pages.push(page);
      await page.send('Page.enable'); await page.send('Runtime.enable');
      await page.send('Emulation.setDeviceMetricsOverride', { width, height: width === 390 ? 844 : 1000, mobile: width === 390, deviceScaleFactor: 1 });
      await page.send('Page.addScriptToEvaluateOnNewDocument', { source: 'localStorage.setItem("gomoku_guest",' + JSON.stringify(identity.token) + ');localStorage.setItem("gomoku_onboarded","1");window.__catFrames=[];window.__catRequests=[];const seen=new WeakSet(),nativeSend=WebSocket.prototype.send;WebSocket.prototype.send=function(raw){if(!seen.has(this)){seen.add(this);this.addEventListener("message",e=>{try{const m=JSON.parse(e.data);if(["GAME_MOVE","GAME_SYNC","GAME_OVER"].includes(m.type))window.__catFrames.push(m)}catch(_){}})}try{const m=JSON.parse(raw);if(["RECONNECT","JOIN"].includes(m.type))window.__catRequests.push({type:m.type,hasSession:!!m.sessionId})}catch(_){}return nativeSend.call(this,raw)};' });
      await page.send('Page.navigate', { url: app }); await until(() => page.eval('typeof joinGame==="function"&&restoreAccountDone'), 'scripts ready');
      await page.eval('document.getElementById("ws-url").value=' + JSON.stringify(ws) + ';document.getElementById("player-name").value=' + JSON.stringify(name));
      await page.click('#join-button'); await until(() => page.eval('gameState==="LOBBY"&&!!progressSnapshot&&!!lastQuestStatus'), 'authenticated browser lobby'); page.name = name; return page;
    }
    const state = p => p.eval('({state:gameState,side:myStone,count:moveCount,seq:moveSeq,countText:document.getElementById("move-count").textContent,view:rpgView,turnText:document.getElementById("bomb-cat-turn").textContent,hint:document.getElementById("bomb-cat-hint").textContent,drawDisabled:document.getElementById("bomb-cat-draw").disabled,players:[...document.querySelectorAll(".bomb-cat-player")].map(p=>({text:p.textContent,out:p.classList.contains("is-out")})),frames:window.__catFrames.map(m=>({type:m.type,seq:m.moveSeq,moveCount:JSON.parse(m.data||"{}").moveCount}))})');
    async function surrender(p) { await p.click('#surrender-btn'); await until(() => p.eval('document.getElementById("confirm-dialog").classList.contains("show")'), 'surrender confirmation'); await p.click('#confirm-ok'); }
    try {
      for (const size of [2, 3]) {
        const pages = []; for (let s = 1; s <= size; s++) pages.push(await open('猫界面' + size + '席' + s, s === size ? 390 : 1280));
        const observer = await open('猫界面观战' + size, 390), survivor = pages.at(-1);
        await pages[0].eval('selectedGameType="BOMB_CAT";updatePlayerCountSelector();document.getElementById("room-player-count").value="' + size + '";createRoom()');
        await until(() => pages[0].eval('gameState==="WAITING"&&!!roomId'), 'browser private room'); const room = await pages[0].eval('roomId');
        for (const p of pages.slice(1)) await p.eval('selectedGameType="BOMB_CAT";updatePlayerCountSelector();document.getElementById("join-code").value=' + JSON.stringify(room) + ';joinByCode()');
        await until(async () => (await Promise.all(pages.map(p => p.eval('gameState==="PLAYING"&&rpgView?.kind==="BOMB_CAT"')))).every(Boolean), 'browser complete-deck start');
        await observer.eval('spectateRoom(' + JSON.stringify(room) + ',"BOMB_CAT")'); await until(() => observer.eval('rpgView?.kind==="BOMB_CAT"&&myId==="SPECTATOR"'), 'browser spectator');
        const scenario = { size, phases: [] }; evidence.scenarios.push(scenario);
        const initial = await state(survivor); test(size + ' players initial DEFUSE', initial.view.players.find(p => p.side === initial.side).hand.some(c => c.type === 'DEFUSE'));
        if (size === 3) {
          await surrender(pages[0]); await until(() => survivor.eval('rpgView.players[0].active===false'), 'first non-terminal exit');
          for (const [label, p] of [['survivor', survivor], ['observer', observer]]) {
            const s = await state(p); test('three ' + label + ' non-terminal no ghost move', s.count === 0 && s.seq === 0, { count: s.count, seq: s.seq });
            test('three ' + label + ' accurate exit log', !s.view.log.some(l => /没有拆弹器，出局/.test(l)));
            scenario.phases.push({ label: 'first-' + label, count: s.count, seq: s.seq, state: publicView(s.view) });
          }
          await survivor.shot('three-nonterminal-survivor-390'); await surrender(pages[1]);
        } else await surrender(pages[0]);
        await until(async () => (await Promise.all([...pages, observer].map(p => p.eval('gameState==="OVER"')))).every(Boolean), 'all browser terminal results');
        for (const [label, p] of [['survivor', survivor], ['observer', observer]]) {
          const s = await state(p), last = s.frames.filter(f => f.type === 'GAME_MOVE').at(-1), endIndex = s.frames.findIndex(f => f.type === 'GAME_OVER');
          test(size + ' ' + label + ' final MOVE before settlement', !!last && s.frames.indexOf(last) < endIndex
            && s.frames.slice(0, endIndex).filter(f => f.type === 'GAME_MOVE').length === size - 1);
          // BombCat retains its final acting seat; terminal live/SYNC equality is checked separately.
          test(size + ' ' + label + ' final active/turn/controls', s.view.over && s.view.turn >= 1 && s.view.turn <= size && s.view.players.filter(p => p.active).length === 1 && s.turnText === '对局结束' && s.hint === '本局已结束' && s.drawDisabled);
          test(size + ' ' + label + ' zero moves preserved', s.count === 0 && s.seq === 0 && last?.moveCount === 0, { count: s.count, seq: s.seq, serverCount: last?.moveCount ?? null });
          test(size + ' ' + label + ' private hands cropped', cropped(s.view, label === 'observer' ? 0 : s.side));
          test(size + ' ' + label + ' no false missing-DEFUSE log', !s.view.log.some(l => /没有拆弹器，出局/.test(l)));
          const layout = await p.eval('(()=>{const o=document.getElementById("gameover-overlay");return {width:innerWidth,scroll:document.documentElement.scrollWidth,overlayWidth:o.clientWidth,overlayScroll:o.scrollWidth,buttons:[...o.querySelectorAll(".gameover-btns button")].filter(e=>e.getClientRects().length).map(e=>({label:e.textContent,height:e.getBoundingClientRect().height}))}})()');
          test(size + ' ' + label + ' 390px settlement and 44px actions', layout.width === 390 && layout.scroll <= 391 && layout.overlayScroll <= layout.overlayWidth + 1 && layout.buttons.length > 0 && layout.buttons.every(b => b.height >= 44), layout);
          await p.shot(size + '-terminal-' + label + '-390'); await p.click('[onclick="dismissOverlay()"]'); await p.shot(size + '-board-' + label + '-390');
          const board = await p.eval('({width:innerWidth,scroll:document.documentElement.scrollWidth,panel:document.getElementById("bomb-cat-players").scrollWidth,client:document.getElementById("bomb-cat-players").clientWidth})');
          test(size + ' ' + label + ' final 390px table fits', board.scroll <= board.width + 1 && board.panel <= board.client + 1, board);
          scenario.phases.push({ label: 'terminal-' + label, count: s.count, seq: s.seq, finalMove: !!last, state: publicView(s.view), layout });
        }
        const before = await state(survivor); await survivor.eval('window.__catOldContext=true');
        await survivor.send('Page.reload', { ignoreCache: true });
        // CDP can acknowledge reload before the previous execution context disappears.
        await until(() => survivor.eval('!window.__catOldContext&&typeof joinGame==="function"&&restoreAccountDone'), 'new reloaded browser context and scripts');
        // The login control owns the connection URL; reload requires the same normal entry action.
        await survivor.eval('document.getElementById("ws-url").value=' + JSON.stringify(ws) + ';document.getElementById("player-name").value=' + JSON.stringify(survivor.name));
        await survivor.click('#join-button');
        await until(() => survivor.eval('gameState==="OVER"&&window.__catFrames.some(m=>m.type==="GAME_SYNC")'), 'genuine Chrome terminal session reconnect', 20000);
        const after = await state(survivor); test(size + ' genuine reload identical private view/counters', same(before.view, after.view) && before.count === after.count && before.seq === after.seq, { beforeCount: before.count, afterCount: after.count });
        const requests = await survivor.eval('window.__catRequests'); test(size + ' reload sends authenticated RECONNECT and no JOIN', requests.length === 1 && requests[0].type === 'RECONNECT' && requests[0].hasSession, requests);
        await survivor.shot(size + '-reconnected-survivor-390');
        for (const p of [...pages, observer]) { try { await p.eval('leaveRoom();true'); } catch (_) {} }
        for (const context of contexts.splice(0)) await browser.send('Target.disposeBrowserContext', { browserContextId: context });
      }
      check('Chrome runtime has no script or console errors', browser.errors.length === 0, browser.errors);
    } catch (error) { evidence.failed = true; evidence.error = error.stack || String(error); throw error; }
    finally { evidence.finishedAt = new Date().toISOString(); save(); }
  }); return evidence;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) { const result = await runBombCatBrowser(); if (result?.failed) process.exitCode = 1; }

// Real browser actions against an isolated packaged JAR, with a public WS observer and reconnect.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { withGameBrowser, until, sleep } from './lib/browser-harness.mjs';

const payload = message => JSON.parse(message.data || '{}');
await withGameBrowser('ui-final-action-forfeit', async ({ browser, ws, out, api, check, guest }) => {
  const report = { passed: 0, failures: [], scenarios: [] }, observers = [];
  const save = () => writeFileSync(join(out, 'assertions.json'), JSON.stringify(report, null, 2));
  function test(label, ok, detail) {
    if (ok) report.passed++; else report.failures.push({ label, detail });
    console.log('[final-action] ' + (ok ? 'PASS ' : 'FAIL ') + label); save();
  }
  async function click(page, selector) {
    await page.send('Page.bringToFront');
    const point = await page.eval('(()=>{const e=document.querySelector(' + JSON.stringify(selector) + ');'
      + 'if(!e||e.disabled||!e.getClientRects().length)throw Error("Cannot click "+' + JSON.stringify(selector) + ');'
      + 'e.scrollIntoView({block:"center",behavior:"instant"});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
      await page.send('Input.dispatchMouseEvent', { type, ...point, ...(type === 'mouseMoved' ? {} : { button: 'left', clickCount: 1 }) });
    }
  }
  async function open(name, width) {
    const identity = await guest(), context = await browser.send('Target.createBrowserContext');
    const page = await browser.page(identity.token, context.browserContextId);
    page.name = name;
    const track = 'window.__finalRequests=[];window.__finalSync=false;const finalSeen=new WeakSet(),finalSend=WebSocket.prototype.send;'
      + 'WebSocket.prototype.send=function(raw){if(!finalSeen.has(this)){finalSeen.add(this);this.addEventListener("message",e=>{'
      + 'try{if(JSON.parse(e.data).type==="GAME_SYNC")window.__finalSync=true}catch(_){}})}'
      + 'try{const m=JSON.parse(raw);if(["RECONNECT","JOIN"].includes(m.type))window.__finalRequests.push({type:m.type,hasSession:!!m.sessionId})}'
      + 'catch(_){}return finalSend.call(this,raw)};';
    await page.send('Page.addScriptToEvaluateOnNewDocument', { source: track });
    await page.eval(track);
    await page.viewport(width); await page.send('Page.bringToFront'); await page.login(name);
    return page;
  }
  async function observer(room) {
    const socket = new WebSocket(ws), client = { socket, frames: [], seq: 0, errors: [] }; observers.push(client);
    socket.onmessage = event => {
      const message = JSON.parse(String(event.data)), data = payload(message); client.frames.push(message);
      if (data.view) client.view = data.view;
      if (message.type === 'GAME_MOVE') client.seq = message.moveSeq;
      if (message.type === 'GAME_OVER') client.result = message;
      if (message.type === 'ERROR') client.errors.push(message.message);
    };
    await new Promise((ok, bad) => { socket.onopen = ok; socket.onerror = bad; });
    socket.send(JSON.stringify({ type: 'SPECTATE', roomId: room, playerName: '终局观察员' }));
    await until(() => client.view, 'observer receives starting view'); return client;
  }
  async function state(page) {
    await page.send('Page.bringToFront');
    return page.eval('({state:gameState,count:moveCount,seq:moveSeq,side:myStone,view:rpgView,'
      + 'countText:document.getElementById("move-count").textContent,sub:document.getElementById("gameover-sub").textContent,'
      + 'guideLabel:document.querySelector(".gameover-insight-label")?.textContent,tip:document.querySelector(".gameover-insight-tip")?.textContent})');
  }
  async function waitCount(pages, count) {
    await until(async () => (await Promise.all(pages.map(page => page.eval('moveCount===' + count + '&&moveSeq===' + count)))).every(Boolean), 'accepted action ' + count);
  }
  async function deploy(page, ship, pages, count) {
    await click(page, '#bs-own-grid [data-row="' + (ship * 2) + '"][data-col="0"].is-legal');
    await click(page, '#bs-deploy-confirm'); await waitCount(pages, count);
  }
  const first = await open('终局桌面', 1280), second = await open('终局手机', 390), pages = [first, second];
  try {
    for (const scenario of [
      { name: 'battleship-deploy-surrender', type: 'BATTLESHIP', action: 'SURRENDER' },
      { name: 'battleship-fire-leave', type: 'BATTLESHIP', action: 'LEAVE', fire: true },
      { name: 'blackjack-final-surrender', type: 'BLACKJACK', action: 'SURRENDER' }
    ]) {
      for (const page of pages) {
        await page.send('Page.bringToFront');
        if (await page.eval('gameState!=="LOBBY"')) await page.eval('leaveRoom()');
        await until(() => page.eval('gameState==="LOBBY"'), 'ready for next game');
      }
      let room, started = false;
      // Two natural blackjacks can end before any player has an action. Use a fresh real table.
      for (let attempt = 0; attempt < 4 && !started; attempt++) {
        await click(first, '[data-game-type="' + scenario.type + '"]');
        await first.eval('document.getElementById("room-player-count").value="2"');
        await click(first, 'button[onclick="createRoom()"]');
        await until(() => first.eval('gameState==="WAITING"&&!!roomId'), 'private game created'); room = await first.eval('roomId');
        await second.eval('joinSpecificRoom(' + JSON.stringify(room) + ',' + JSON.stringify(scenario.type) + ')');
        await until(async () => (await Promise.all(pages.map(p => p.eval('gameState==="PLAYING"||gameState==="OVER"')))).every(Boolean), 'real game starts');
        started = (await state(first)).state === 'PLAYING';
        if (!started) for (const page of pages) await page.eval('leaveRoom()');
      }
      assert.ok(started, 'table with an available final action');
      const watch = await observer(room), entry = { name: scenario.name, room }; report.scenarios.push(entry);
      let count = 0, exiting = second;
      if (scenario.type === 'BATTLESHIP') {
        await deploy(first, 0, pages, ++count);
        if (scenario.fire) {
          await deploy(second, 0, pages, ++count);
          for (let ship = 1; ship < 5; ship++) for (const page of pages) await deploy(page, ship, pages, ++count);
          const actorSide = await first.eval('rpgView.turn');
          const actor = (await first.eval('myStone')) === actorSide ? first : second;
          await click(actor, '#bs-target-grid [data-row="9"][data-col="9"]');
          await waitCount(pages, ++count); exiting = actor === first ? second : first;
        }
        test(scenario.name + ': hidden deployment remains private', !watch.view.ownGrid && !watch.view.revealedFleets
          && (await Promise.all(pages.map(p => p.eval('!!rpgView.ownGrid&&!rpgView.enemyFleet&&!rpgView.revealedFleets')))).every(Boolean));
      } else {
        let pending = (await state(first)).view.players.filter(p => !p.stood && p.active);
        while (pending.length > 1) {
          const turn = await first.eval('rpgView.turn');
          const actor = (await first.eval('myStone')) === turn ? first : second;
          await click(actor, '#bj-stand'); await waitCount(pages, ++count);
          pending = (await state(first)).view.players.filter(p => !p.stood && p.active);
        }
        exiting = (await first.eval('myStone')) === pending[0].side ? first : second;
        test(scenario.name + ': dealer hole card stays hidden', watch.view.dealer[1].hidden
          && (await Promise.all(pages.map(p => p.eval('rpgView.dealer[1].hidden===true')))).every(Boolean));
      }
      const survivor = exiting === first ? second : first;
      watch.frames.length = 0;
      if (scenario.action === 'SURRENDER') {
        await click(exiting, '#surrender-btn'); await click(exiting, '#confirm-ok');
      } else await click(exiting, '#game-screen button.leave-btn[onclick="leaveRoom()"]');
      await until(async () => (await survivor.eval('gameState==="OVER"')) && watch.result, 'terminal browser and observer result');
      await until(() => !!watch.result, 'observer settlement');
      const expected = count + 1, online = scenario.action === 'SURRENDER' ? pages : [survivor];
      entry.expectedCount = expected; entry.online = [];
      for (const page of online) {
        // ROOM_INFO follows settlement and restores each seated player's own view.
        await until(() => page.eval('rpgView?.over===true' + (scenario.type === 'BATTLESHIP' ? '&&!!rpgView.ownGrid&&!!rpgView.enemyFleet' : '')), 'terminal seat view');
        const live = await state(page), label = scenario.name + ' seat ' + live.side;
        entry.online.push({ side: live.side, count: live.count, seq: live.seq, sub: live.sub, countText: live.countText });
        test(label + ': live counter includes final recorded departure', live.count === expected && live.seq === expected
          && Number(live.countText.split(/[:：]/).at(-1).trim()) === expected, { count: live.count, seq: live.seq, expected });
        test(label + ': final table is revealed', live.view.over === true && (scenario.type === 'BATTLESHIP'
          ? !!live.view.ownGrid && !!live.view.enemyFleet : live.view.dealer.every(card => !card.hidden)));
        if (scenario.type === 'BATTLESHIP') {
          test(label + ': truthful departure description', live.sub.includes('退出对局') && !live.sub.includes('击沉'));
          test(label + ': next-game advice matches naval search', live.guideLabel?.startsWith('战舰') && /命中.*相邻/.test(live.tip)
            && !/五子|活三|斜线/.test(live.tip), { label: live.guideLabel, tip: live.tip });
        }
      }
      const moves = watch.frames.filter(m => m.type === 'GAME_MOVE'), endings = watch.frames.filter(m => m.type === 'GAME_OVER');
      test(scenario.name + ': observer final action precedes single settlement', moves.length === 1 && endings.length === 1
        && watch.frames.indexOf(moves[0]) < watch.frames.indexOf(endings[0]) && moves[0].moveSeq === expected
        && payload(moves[0]).moveCount === expected, { moves: moves.length, endings: endings.length });
      const result = payload(watch.result);
      test(scenario.name + ': history and effects align', result.moveHistory.length === expected && result.moveEffects.length === expected);
      test(scenario.name + ': correct explicit finish reason', result.finishReason === (scenario.action === 'LEAVE' ? 'LEFT' : 'SURRENDER'));
      test(scenario.name + ': observer final table is revealed', watch.view.over === true && (scenario.type === 'BATTLESHIP'
        ? !!watch.view.revealedFleets && !watch.view.ownGrid : watch.view.dealer.every(card => !card.hidden)));
      const live = await state(survivor);
      await survivor.shot(scenario.name + '-live');
      await survivor.eval('window.__finalOldContext=true');
      await survivor.send('Page.reload', { ignoreCache: true });
      await until(() => survivor.eval('!window.__finalOldContext&&typeof joinGame==="function"&&restoreAccountDone'), 'new reloaded browser context and scripts');
      await survivor.eval('document.getElementById("ws-url").value=' + JSON.stringify(ws)
        + ';document.getElementById("player-name").value=' + JSON.stringify(survivor.name));
      await click(survivor, '#join-button');
      await until(() => survivor.eval('gameState==="OVER"&&rpgView?.over===true&&window.__finalSync'), 'genuine terminal session reconnect', 30000);
      const restored = await state(survivor);
      test(scenario.name + ': reload restores identical final state and counts', restored.count === expected && restored.seq === expected
        && live.count === restored.count && live.seq === restored.seq && JSON.stringify(live.view) === JSON.stringify(restored.view),
      { liveCount: live.count, restoredCount: restored.count, expected });
      if (scenario.type === 'BATTLESHIP') test(scenario.name + ': reload keeps the naval advice', restored.tip === live.tip
        && /命中.*相邻/.test(restored.tip), { tip: restored.tip });
      const requests = await survivor.eval('window.__finalRequests');
      test(scenario.name + ': reload sends authenticated RECONNECT without JOIN', requests.length === 1
        && requests[0].type === 'RECONNECT' && requests[0].hasSession, requests);
      await survivor.shot(scenario.name + '-restored');
      const list = await api('/api/games?gameType=' + scenario.type + '&limit=100'), summary = list.find(r => r.roomId === room);
      assert.ok(summary, 'persisted table appears in public list');
      const record = await api('/api/games/' + summary.id); entry.recordId = record.id;
      test(scenario.name + ': persisted final history matches counters', record.moveCount === expected
        && record.moveHistory.length === expected && record.moveEffects.length === expected);
      if (scenario.type === 'BATTLESHIP') test(scenario.name + ': archive describes departure', record.reason.includes('退出对局') && !record.reason.includes('击沉'));
      // Jackson may retain cleared fields as null; neither shape exposes an identifier.
      test(scenario.name + ': public archive hides internal participant identifiers', record.participants.every(p => p.identityId == null && p.playerId == null));
      test(scenario.name + ': observer has no protocol error', watch.errors.length === 0);
      watch.socket.close(); save();
    }
    check('all terminal action contracts pass', report.failures.length === 0, report.failures);
  } finally {
    for (const client of observers) { if (client.socket.readyState === WebSocket.OPEN) client.socket.close(); }
    await sleep(50); save();
  }
});

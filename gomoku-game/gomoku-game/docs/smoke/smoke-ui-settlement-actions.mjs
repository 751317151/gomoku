// Real games and real profile responses. CDP delays response delivery only;
// no game state, history, rewards, or relationship data is fabricated.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { withGameBrowser, until } from './lib/browser-harness.mjs';

await withGameBrowser('ui-settlement-actions', async ({ browser, guest, out, check }) => {
  const script = readFileSync(fileURLToPath(import.meta.url));
  const jar = resolve(process.env.JAR_PATH || fileURLToPath(new URL('../../target/gomoku-game-1.0-SNAPSHOT.jar', import.meta.url)));
  const evidence = { provenance: { scriptSha256: createHash('sha256').update(script).digest('hex'),
    jar, jarSha256: createHash('sha256').update(readFileSync(jar)).digest('hex') }, scenarios: [], failures: [] };
  writeFileSync(join(out, 'smoke-ui-settlement-actions.mjs'), script);
  const save = () => writeFileSync(join(out, 'settlement-actions.json'), JSON.stringify(evidence, null, 2));
  const contexts = [], held = new Map();
  const listener = event => {
    const frame = JSON.parse(String(event.data));
    if (frame.method === 'Fetch.requestPaused') {
      const rows = held.get(frame.sessionId);
      if (rows) rows.push({ id: frame.params.requestId, url: new URL(frame.params.request.url).pathname });
    }
  };
  browser.socket.addEventListener('message', listener);
  async function open(name, width) {
    const identity = await guest();
    const context = await browser.send('Target.createBrowserContext'); contexts.push(context.browserContextId);
    const page = await browser.page(identity.token, context.browserContextId);
    await page.viewport(width); await page.login(name);
    await until(() => page.eval('!!progressSnapshot&&!!lastQuestStatus'), 'initial progress loaded');
    return page;
  }
  async function geometry(page) {
    return page.eval('(()=>{const b=document.getElementById("btn-enter-replay"),r=b.getBoundingClientRect(),o=document.getElementById("gameover-overlay");return {x:r.x,y:r.y,width:r.width,height:r.height,overlay:o.classList.contains("show"),scrollWidth:document.documentElement.scrollWidth,viewport:innerWidth,replay:replayMode,step:document.getElementById("replay-step-text").textContent,rewardChips:document.querySelectorAll("#gameover-rewards .reward-chip").length,profileRows:document.querySelectorAll("#gameover-social-list .gameover-social-row").length,loading:document.getElementById("gameover-social-list").textContent.includes("正在读取")}})()');
  }
  function expect(label, run) {
    try { run(); check(label, true); }
    catch (error) { evidence.failures.push({ label, error: error.message }); console.error('[ui-settlement-actions] PRODUCT FAILURE ' + label + ': ' + error.message); }
    save();
  }
  async function pointer(page, type, point) {
    await page.send('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount: 1 });
  }
  try {
    const first = await open('结算布局甲', 390), second = await open('结算布局乙', 390);
    for (const width of [390, 320, 1280]) {
      await second.viewport(width);
      await first.eval('selectedGameType="FLIGHT_CHESS";updatePlayerCountSelector();document.getElementById("room-player-count").value="2";createRoom()');
      await until(() => first.eval('gameState==="WAITING"&&!!roomId'), 'waiting room');
      const room = await first.eval('roomId');
      await second.eval('joinSpecificRoom(' + JSON.stringify(room) + ',"FLIGHT_CHESS")');
      await until(async () => (await Promise.all([first, second].map(p => p.eval('gameState==="PLAYING"')))).every(Boolean), 'real flight game');
      held.set(second.session, []);
      await second.send('Fetch.enable', { patterns: ['*/api/players/*', '*/api/me/progress', '*/api/quests'].map(urlPattern => ({ urlPattern, requestStage: 'Response' })) });
      await second.click('#surrender-btn');
      await until(() => second.eval('document.getElementById("confirm-dialog").classList.contains("show")'), 'confirm surrender');
      await second.click('#confirm-ok');
      await until(() => second.eval('gameState==="OVER"&&document.getElementById("gameover-overlay").classList.contains("show")'), 'real settlement');
      await until(() => held.get(second.session).some(row => row.url.startsWith('/api/players/'))
        && held.get(second.session).some(row => row.url === '/api/me/progress')
        && held.get(second.session).some(row => row.url === '/api/quests'), 'real profile and reward responses held');
      await second.send('Page.bringToFront');
      await second.eval('document.fonts.ready');
      await second.eval('document.getElementById("btn-enter-replay").scrollIntoView({block:"center",behavior:"instant"})');
      await second.eval('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
      const row = { width, room, before: await geometry(second) }; evidence.scenarios.push(row);
      // An ordinary press near the top edge stays inside the old 44px target;
      // a 14px content shift would move the entire button below this point.
      const point = { x: row.before.x + row.before.width / 2, y: row.before.y + 6 };
      await pointer(second, 'mousePressed', point);
      row.responses = held.get(second.session).map(row => row.url);
      for (const request of held.get(second.session).splice(0)) await second.send('Fetch.continueRequest', { requestId: request.id });
      await until(() => second.eval('!document.getElementById("gameover-social-list").textContent.includes("正在读取")'), 'real social response rendered');
      await until(() => second.eval('document.querySelectorAll("#gameover-rewards .reward-chip").length>0'), 'real reward response rendered');
      await second.eval('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
      row.afterLoad = await geometry(second);
      await pointer(second, 'mouseReleased', point);
      await second.eval('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
      row.afterClick = await geometry(second); save();
      expect(width + 'px settlement Replay stays under the pointer while real social data and rewards load', () => {
        assert.ok(Math.abs(row.afterLoad.x - row.before.x) <= 1 && Math.abs(row.afterLoad.y - row.before.y) <= 1, JSON.stringify({ before: row.before, after: row.afterLoad }));
      });
      expect(width + 'px pointer down/up across asynchronous settlement rendering enters zero-action replay', () => {
        assert.equal(row.afterClick.replay, true); assert.equal(row.afterClick.step, '0/0'); assert.equal(row.afterClick.overlay, false);
      });
      expect(width + 'px settlement has no horizontal overflow and a 44px Replay target', () => {
        assert.ok(row.before.scrollWidth <= width + 1); assert.ok(row.before.height >= 44 && row.before.width >= 44);
      });
      await second.shot('settlement-replay-' + width);
      await second.send('Fetch.disable'); held.delete(second.session);
      for (const page of [first, second]) await page.eval('if(replayMode)exitReplay();leaveRoom()');
      await until(async () => (await Promise.all([first, second].map(p => p.eval('gameState==="LOBBY"')))).every(Boolean), 'return lobby');
    }
    assert.equal(evidence.failures.length, 0, JSON.stringify(evidence.failures));
  } finally {
    browser.socket.removeEventListener('message', listener);
    for (const [sessionId, requests] of held) {
      for (const request of requests) try { await browser.send('Fetch.continueRequest', { requestId: request.id }, sessionId); } catch (_) {}
      try { await browser.send('Fetch.disable', {}, sessionId); } catch (_) {}
    }
    for (const browserContextId of contexts) try { await browser.send('Target.disposeBrowserContext', { browserContextId }); } catch (_) {}
    save();
  }
});

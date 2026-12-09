// Actual Chrome UI against the isolated packaged service. Only public settlement text is saved.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { withGameBrowser, until } from './lib/browser-harness.mjs';

export async function runForfeitBrowser({ timeoutCheckpoint } = {}) {
  await withGameBrowser('ui-doudizhu-forfeit', async ({ browser, app, ws, out, check, guest }) => {
    const doudizhuFooter = '3 人 · 叫地主 · 地主获得底牌 · 农民协作对抗地主';
    const contexts = [], layoutFailures = [], metadataFailures = [], scrollResetFailures = [];
    const script = readFileSync(fileURLToPath(import.meta.url));
    const evidence = { startedAt: new Date().toISOString(), failed: false,
      scriptSha256: createHash('sha256').update(script).digest('hex'),
      scenarios: [], mobileLayout: [], terminalMetadata: [], repeatedSettlement: [] };
    writeFileSync(join(out, 'smoke-ui-doudizhu-forfeit.mjs'), script);
    const save = () => writeFileSync(join(out, 'doudizhu-forfeit-ui.json'), JSON.stringify(evidence, null, 2));
    class Page {
      constructor(session) { this.session = session; }
      send(method, params = {}) { return browser.send(method, params, this.session); }
      async eval(expression) {
        const result = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
        if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
        return result.result?.value;
      }
      async click(selector) {
        const point = await this.eval('(()=>{const element=document.querySelector(' + JSON.stringify(selector) + ');'
          + 'if(!element||!element.getClientRects().length||element.disabled)throw Error("Not clickable");'
          + 'element.scrollIntoView({block:"center"});const r=element.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()');
        for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await this.send('Input.dispatchMouseEvent', {
          type, ...point, ...(type === 'mouseMoved' ? {} : { button: 'left', clickCount: 1 }) });
      }
      async shot(name) {
        await this.send('Page.bringToFront');
        // Privacy filter applies only while capturing: underlying private hand faces are never evidence.
        await this.eval('(()=>{const s=document.createElement("style");s.id="forfeit-privacy-mask";s.textContent="#ddz-hand{visibility:hidden!important}";document.head.append(s);})()');
        try {
          await this.eval('document.fonts.ready.then(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))');
          const result = await this.send('Page.captureScreenshot', { format: 'png' });
          writeFileSync(join(out, 'shots', name + '.png'), Buffer.from(result.data, 'base64'));
        } finally { await this.eval('document.getElementById("forfeit-privacy-mask")?.remove()'); }
      }
    }
    async function open(name, width, credentials) {
      const identity = credentials || await guest();
      const context = await browser.send('Target.createBrowserContext'); contexts.push(context.browserContextId);
      const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank', browserContextId: context.browserContextId });
      browser.targets.push(targetId);
      const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
      const page = new Page(sessionId); browser.pages.push(page);
      await page.send('Page.enable'); await page.send('Runtime.enable');
      await page.send('Emulation.setDeviceMetricsOverride', { width, height: width < 600 ? 844 : 1000, deviceScaleFactor: 1, mobile: width < 600 });
      await page.send('Page.addScriptToEvaluateOnNewDocument', { source:
        'localStorage.setItem("gomoku_guest",' + JSON.stringify(identity.token) + ');localStorage.setItem("gomoku_onboarded","1");'
        + (identity.session ? 'sessionStorage.setItem("gomoku_session",' + JSON.stringify(identity.session) + ');' : '')
        + 'window.__forfeitWire=[];const watched=new WeakSet();const nativeSend=WebSocket.prototype.send;'
        + 'WebSocket.prototype.send=function(raw){if(!watched.has(this)){watched.add(this);this.addEventListener("message",event=>{'
        + 'try{const m=JSON.parse(event.data);const d=JSON.parse(m.data||"{}");const end=m.type==="GAME_OVER"?m:d.gameOver;'
        + 'if(end){const e=JSON.parse(end.data||"{}");window.__forfeitWire.push({direction:"received",type:m.type,gameType:m.gameType,dataGameType:d.gameType,roomGameType:d.roomData?.gameType,state:d.state,hasGameOver:!!end,winningSides:e.winningSides,finishReason:e.finishReason,scoreSummary:e.scoreSummary});}}catch(_){}});}'
        + 'try{const m=JSON.parse(raw);if(["JOIN","RECONNECT","SURRENDER","MOVE"].includes(m.type))window.__forfeitWire.push({direction:"sent",type:m.type,action:m.action,gameType:m.gameType,...(m.type==="RECONNECT"?{hasSessionId:typeof m.sessionId==="string"&&m.sessionId.length>0}:{})});}catch(_){}return nativeSend.call(this,raw);};' });
      await page.send('Page.navigate', { url: app });
      await until(() => page.eval('typeof joinGame==="function"&&restoreAccountDone'), 'browser scripts and identity initialization');
      await page.eval('document.getElementById("ws-url").value=' + JSON.stringify(ws)
        + ';document.getElementById("player-name").value=' + JSON.stringify(name));
      await page.click('#join-button');
      await until(() => page.eval(identity.session ? 'gameState==="OVER"&&ws&&ws.readyState===WebSocket.OPEN'
        : 'gameState==="LOBBY"&&ws&&ws.readyState===WebSocket.OPEN&&document.getElementById("lobby-screen").style.display==="block"&&!!progressSnapshot&&!!lastQuestStatus'),
      identity.session ? 'actual terminal reconnect' : 'actual connected lobby login and genuine initial progress snapshots');
      page.token = identity.token; return page;
    }
    async function table(label) {
      const pages = [];
      for (let side = 1; side <= 3; side++) pages.push(await open('界面' + label + side, side === 2 ? 390 : 1280));
      await pages[0].eval('selectedGameType="DOUDIZHU";updatePlayerCountSelector();createRoom();');
      await until(() => pages[0].eval('gameState==="WAITING"&&!!roomId'), 'three-seat private room creation');
      const roomId = await pages[0].eval('roomId');
      for (const page of pages.slice(1)) {
        await page.eval('selectedGameType="DOUDIZHU";updatePlayerCountSelector();document.getElementById("join-code").value=' + JSON.stringify(roomId) + ';joinByCode();');
      }
      await until(async () => (await Promise.all(pages.map(page => page.eval('gameState==="PLAYING"&&rpgView.bidding&&rpgView.landlord===0')))).every(Boolean), 'three real players receive private bidding views');
      return pages;
    }
    async function surrender(page) {
      await page.click('#surrender-btn');
      await until(() => page.eval('document.getElementById("confirm-dialog").classList.contains("show")'), 'visible surrender confirmation');
      await page.click('#confirm-ok');
    }
    async function state(page) {
      return page.eval('(()=>{const overlay=document.getElementById("gameover-overlay");const insight=document.getElementById("gameover-insight");const r=insight.getBoundingClientRect();'
        + 'return {state:gameState,side:myStone,gameType:currentGameType,moduleFooter:mod().footer,footer:document.getElementById("board-footer").textContent,'
        + 'status:{text:document.getElementById("status-msg").textContent,className:document.getElementById("status-msg").className},panelHint:document.getElementById("ddz-hint").textContent,'
        + 'viewOver:rpgView?.over===true,viewHandCounts:rpgView?.players?.map(seat=>seat.handCount)||[],viewHandSides:rpgView?.players?.filter(seat=>Object.hasOwn(seat,"hand")).map(seat=>seat.side)||[],localMoveCount:moveCount,'
        + 'title:document.getElementById("gameover-result").textContent,className:document.getElementById("gameover-result").className,'
        + 'summary:document.getElementById("gameover-sub").textContent,reason:document.querySelector("#gameover-insight .gameover-insight-text")?.textContent,'
        + 'visible:overlay.classList.contains("show"),pageWidth:innerWidth,pageScroll:document.documentElement.scrollWidth,overlayOverflow:overlay.scrollWidth>overlay.clientWidth+1,'
        + 'insightLeft:r.left,insightRight:r.right,buttons:[...overlay.querySelectorAll(".gameover-btns button")].filter(e=>e.getClientRects().length).map(e=>({label:e.textContent,height:e.getBoundingClientRect().height})),'
        + 'wire:window.__forfeitWire};})()');
    }
    async function terminalMetadata(page, label, winners, finishReason, before, reconnect = false) {
      await page.send('Page.bringToFront');
      // Observe another real compositor turn without calling renderers or changing production state.
      await page.eval('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
      const after = await state(page), won = winners.includes(before.side), failures = [];
      const equal = (field, actual, expected) => {
        if (JSON.stringify(actual) !== JSON.stringify(expected)) failures.push({ field, actual, expected });
      };
      const terminal = view => ({ state: view.state, side: view.side, title: view.title, className: view.className,
        summary: view.summary, reason: view.reason, visible: view.visible, status: view.status, panelHint: view.panelHint });
      for (const [phase, view] of [['before', before], ['after', after]]) {
        equal(phase + '.gameType', view.gameType, 'DOUDIZHU');
        equal(phase + '.moduleFooter', view.moduleFooter, doudizhuFooter);
        equal(phase + '.footer', view.footer, doudizhuFooter);
        equal(phase + '.state', view.state, 'OVER');
        equal(phase + '.visible', view.visible, true);
        equal(phase + '.title', view.title, won ? '胜  利' : '失  败');
        equal(phase + '.className', view.className, 'gameover-result ' + (won ? 'win' : 'lose'));
        equal(phase + '.status', view.status, { text: won ? '你赢了！' : '你输了', className: 'status-area ' + (won ? 'win' : 'lose') });
      }
      equal('terminal remains unchanged after compositor turns', terminal(after), terminal(before));
      const frames = after.wire.filter(event => event.direction === 'received' && event.type === (reconnect ? 'GAME_SYNC' : 'GAME_OVER'));
      equal('terminal protocol frame count', frames.length, 1);
      if (frames[0]) {
        equal('protocol.gameType', frames[0].gameType, 'DOUDIZHU');
        equal('protocol.winningSides', frames[0].winningSides, winners);
        equal('protocol.finishReason', frames[0].finishReason, finishReason);
        if (reconnect) {
          equal('protocol.dataGameType', frames[0].dataGameType, 'DOUDIZHU');
          equal('protocol.roomGameType', frames[0].roomGameType, 'DOUDIZHU');
          equal('protocol.state', frames[0].state, 'FINISHED');
          equal('protocol.hasGameOver', frames[0].hasGameOver, true);
        }
      }
      if (reconnect) {
        const requests = after.wire.filter(event => event.direction === 'sent' && event.type === 'RECONNECT');
        equal('one genuine RECONNECT with original session', requests.map(event => event.hasSessionId), [true]);
        equal('recovery never sends JOIN', after.wire.filter(event => event.direction === 'sent' && event.type === 'JOIN').length, 0);
      }
      const contract = { label, side: before.side, expectedFooter: doudizhuFooter, before, after, passed: failures.length === 0, failures };
      evidence.terminalMetadata.push(contract);
      if (failures.length) metadataFailures.push({ label, side: before.side, failures });
      save();
    }
    async function mobileLayout(page, label, { width = 390, height = 844, keyboard = false } = {}) {
      await page.send('Page.bringToFront');
      await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true });
      // Wait for genuine asynchronous rewards and both fetched social profiles. Never synthesize tall content.
      await until(() => page.eval('(()=>{const rows=[...document.querySelectorAll("#gameover-social-list .gameover-social-row")];'
        + 'return document.querySelectorAll("#gameover-rewards .reward-chip").length>0&&rows.length===2&&rows.every(row=>{'
        + 'const relation=row.querySelector(".gameover-social-relation");return relation&&relation.classList.length>1&&!relation.classList.contains("unknown");});})()'),
      label + ': genuine reward chips and two fetched social opponents', 20000);
      const sample = () => page.eval('(()=>{const overlay=document.getElementById("gameover-overlay"),title=document.getElementById("gameover-result");'
        + 'const rect=e=>{const r=e.getBoundingClientRect();return {top:r.top,right:r.right,bottom:r.bottom,left:r.left,width:r.width,height:r.height};};'
        + 'const content=document.getElementById("gameover-content")||overlay,css=getComputedStyle(overlay),titleCss=getComputedStyle(title);return {viewport:{width:innerWidth,height:innerHeight},pageScrollY:scrollY,'
        + 'overlay:rect(overlay),title:rect(title),content:rect(content),scrollTop:content.scrollTop,scrollHeight:content.scrollHeight,clientHeight:content.clientHeight,'
        + 'justifyContent:css.justifyContent,overflowY:css.overflowY,overflowAnchor:css.overflowAnchor,paddingTop:parseFloat(css.paddingTop),paddingBottom:parseFloat(css.paddingBottom),'
        + 'titleMarginTop:titleCss.marginTop,titleFlexShrink:titleCss.flexShrink,rewardChips:[...document.querySelectorAll("#gameover-rewards .reward-chip")].map(e=>e.textContent),'
        + 'socialOpponents:[...document.querySelectorAll("#gameover-social-list .gameover-social-row")].map(e=>({relation:e.querySelector(".gameover-social-relation")?.textContent,actions:e.querySelectorAll("button").length})),'
        + 'buttons:[...overlay.querySelectorAll(".gameover-btns button")].filter(e=>e.getClientRects().length).map(e=>({label:e.textContent,...rect(e)}))};})()');
      const scroll = async position => {
        await page.eval('(()=>{const overlay=document.getElementById("gameover-overlay"),content=document.getElementById("gameover-content")||overlay;content.scrollTop=' + position + ';return new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));})()');
      };
      const natural = await sample();
      // The fixed settlement keeps actions visible while its genuine summary content scrolls.
      await page.eval('document.getElementById("gameover-overlay").scrollIntoView({block:"start",behavior:"instant"});new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
      await scroll('0'); const top = await sample(); await page.shot(label + '-top-' + width + 'x' + height);
      await scroll('content.scrollHeight'); const bottom = await sample(); await page.shot(label + '-bottom-' + width + 'x' + height);
      await scroll('0'); const restoredTop = await sample();
      const visibleTitle = view => Math.abs(view.scrollTop) <= 1
        && view.title.top >= Math.max(0, view.overlay.top) + view.paddingTop - 1
        && view.title.bottom <= Math.min(view.viewport.height, view.overlay.bottom) - view.paddingBottom + 1;
      const titleVisibleAtTop = visibleTitle(top), titleVisibleAfterRestore = visibleTitle(restoredTop);
      const visibleButtons = view => view.buttons.length >= 3 && view.buttons.every(button => button.height >= 44 && button.width >= 44
        && button.left >= -1 && button.right <= view.viewport.width + 1
        && button.top >= Math.max(0, view.overlay.top) - 1
        && button.bottom <= Math.min(view.viewport.height, view.overlay.bottom) + 1);
      const bottomButtonsVisible = visibleButtons(bottom);
      const reachedBottom = Math.abs(bottom.scrollHeight - bottom.clientHeight - bottom.scrollTop) <= 1;
      const findings = { label, natural, top, bottom, restoredTop, titleVisibleAtTop, titleVisibleAfterRestore, bottomButtonsVisible, reachedBottom };
      if (keyboard) {
        // Focus the actual tabindex-enabled scroll region, then use native Chrome keys.
        // Content, rewards, relationships and all handlers remain the real service output.
        await page.send('Page.bringToFront');
        const focused = await page.eval('(()=>{const content=document.getElementById("gameover-content");content?.focus({preventScroll:true});return !!content&&document.activeElement===content;})()');
        const key = async (name, value) => {
          for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', {
            type, key: name, code: name, windowsVirtualKeyCode: value });
        };
        await key('End', 35);
        await until(async () => { const view = await sample(); return Math.abs(view.scrollHeight - view.clientHeight - view.scrollTop) <= 1; }, label + ': native End reaches the summary bottom');
        const keyBottom = await sample(); await page.shot(label + '-keyboard-end');
        await key('Home', 36);
        await until(async () => (await sample()).scrollTop <= 1, label + ': native Home restores the summary top');
        const keyTop = await sample();
        const fixed = view => view.buttons.length === top.buttons.length && view.buttons.every((button, index) => {
          const original = top.buttons[index];
          return button.label === original.label && Math.abs(button.top - original.top) <= 1 && Math.abs(button.left - original.left) <= 1;
        });
        const passed = focused && top.scrollHeight > top.clientHeight + 1 && visibleTitle(keyTop)
          && [top, bottom, restoredTop, keyBottom, keyTop].every(view => visibleButtons(view) && fixed(view));
        findings.keyboard = { focused, keyBottom, keyTop, passed };
        if (!passed) layoutFailures.push({ label, keyboard: findings.keyboard, top, bottom });
      }
      evidence.mobileLayout.push(findings);
      if (!titleVisibleAtTop || !titleVisibleAfterRestore || !bottomButtonsVisible || !reachedBottom) layoutFailures.push({
        label, titleVisibleAtTop, titleVisibleAfterRestore, bottomButtonsVisible, reachedBottom,
        topScroll: top.scrollTop, titleTop: top.title.top, overlayTop: top.overlay.top, justifyContent: top.justifyContent,
      });
      save();
    }
    async function verify(pages, label, winners, quitter, bidding) {
      await until(async () => (await Promise.all(pages.map(page => page.eval('gameState==="OVER"&&document.getElementById("gameover-overlay").classList.contains("show")')))).every(Boolean), label + ': visible terminal settlement');
      const views = [];
      for (let side = 1; side <= pages.length; side++) {
        const view = await state(pages[side - 1]), won = winners.includes(side); views.push(view);
        assert.equal(view.visible, true); assert.ok(view.className.includes(won ? 'win' : 'lose'));
        assert.equal(view.viewOver, true, 'Live Doudizhu table must render the terminal engine view before settlement');
        assert.equal(view.viewHandCounts[quitter - 1], 0, 'Quitter hand count must be current in the live table');
        assert.deepEqual(view.viewHandSides, [side], 'The final view must retain only the viewer hand');
        assert.match(view.title, won ? /胜/ : /败/);
        if (bidding) { assert.match(view.summary, /叫分阶段退出/); assert.doesNotMatch(view.summary, /地主|农民|底牌/); }
        if (side === quitter) assert.match(view.reason, /你主动认输/);
        else {
          assert.match(view.reason, /有玩家认输/); assert.doesNotMatch(view.reason, /你主动认输|你因超时|你方用完/);
          assert.match(view.reason, won ? /你获得.*胜利/ : /本局结束/);
        }
        const terminal = view.wire.filter(event => event.direction === 'received' && event.type === 'GAME_OVER');
        assert.equal(terminal.length, 1); assert.deepEqual(terminal[0].winningSides, winners);
        assert.equal(terminal[0].finishReason, 'SURRENDER');
        await terminalMetadata(pages[side - 1], label, winners, 'SURRENDER', view);
      }
      const mobile = views[1];
      assert.ok(mobile.pageScroll <= mobile.pageWidth + 1 && !mobile.overlayOverflow);
      assert.ok(mobile.insightLeft >= 0 && mobile.insightRight <= 391);
      assert.ok(mobile.buttons.length >= 3 && mobile.buttons.every(button => button.height >= 44));
      evidence.scenarios.push({ label, views, screenshotPrivacyMask: 'Only underlying #ddz-hand faces hidden while capturing; settlement itself unmodified.' }); save();
      check(label + ': actual winners, quitter and non-quitting losing teammate receive truthful participant-specific reasons', true);
      check(label + ': live table renders terminal view, zero quitter hand count, and private hand per viewer', true);
      check(label + ': 390px settlement fits and visible actions meet 44px touch targets', true);
      await mobileLayout(pages[1], label);
    }
    async function disposePages(pages) {
      for (const page of pages) { try { await page.eval('if(ws)ws.close();'); } catch (_) {} }
      // Dispose only contexts created by this suite, never another task's browser.
      for (const context of contexts.splice(0)) await browser.send('Target.disposeBrowserContext', { browserContextId: context });
      for (const page of pages) { const index = browser.pages.indexOf(page); if (index >= 0) browser.pages.splice(index, 1); }
    }
    async function repeatedSettlement(pages) {
      const page = pages[1];
      await page.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 400, deviceScaleFactor: 1, mobile: true });
      const sample = () => page.eval('(()=>{const overlay=document.getElementById("gameover-overlay"),content=document.getElementById("gameover-content"),title=document.getElementById("gameover-result").getBoundingClientRect();'
        + 'return {state:gameState,visible:overlay.classList.contains("show"),scrollTop:content.scrollTop,scrollHeight:content.scrollHeight,clientHeight:content.clientHeight,titleTop:title.top,titleBottom:title.bottom,contentTop:content.getBoundingClientRect().top,'
        + 'gameOverFrames:window.__forfeitWire.filter(event=>event.direction==="received"&&event.type==="GAME_OVER").length};})()');
      await page.eval('(()=>{const content=document.getElementById("gameover-content");content.scrollTop=content.scrollHeight;return new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));})()');
      const before = await sample();
      for (const player of pages) {
        await player.send('Page.bringToFront');
        await player.click('#gameover-restart');
      }
      await until(async () => (await Promise.all(pages.map(player => player.eval('gameState==="PLAYING"&&rpgView.bidding&&!document.getElementById("gameover-overlay").classList.contains("show")')))).every(Boolean), 'three real rematch votes start a new bidding game');
      await surrender(pages[0]);
      await until(() => page.eval('gameState==="OVER"&&document.getElementById("gameover-overlay").classList.contains("show")'), 'second real surrender reopens settlement');
      await page.eval('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))');
      const after = await sample();
      const passed = before.scrollTop > 1 && after.gameOverFrames === before.gameOverFrames + 1
        && Math.abs(after.scrollTop) <= 1 && after.titleTop >= after.contentTop - 1
        && after.titleBottom <= after.contentTop + after.clientHeight + 1;
      const findings = { label: 'real-rematch-reopens-summary-at-top', before, after, passed };
      evidence.repeatedSettlement.push(findings);
      if (!passed) scrollResetFailures.push(findings);
      await page.shot('rematch-second-settlement-natural-320x400');
      save();
    }
    try {
      if (timeoutCheckpoint) {
        const winner = await open('断线胜者恢复', 390, timeoutCheckpoint.players[0]);
        const loser = await open('断线败者恢复', 1280, timeoutCheckpoint.players[2]);
        const winnerState = await state(winner), loserState = await state(loser);
        assert.ok(winnerState.className.includes('win')); assert.match(winnerState.reason, /有玩家超时.*你获得.*胜利/);
        assert.doesNotMatch(winnerState.reason, /你因超时|你方用完/);
        assert.ok(loserState.className.includes('lose')); assert.match(loserState.reason, /你因超时.*判负/);
        for (const view of [winnerState, loserState]) { assert.match(view.summary, /叫分阶段退出/); assert.doesNotMatch(view.summary, /地主|农民|底牌/); }
        evidence.scenarios.push({ label: 'real-sixty-second-timeout-reconnect', views: [winnerState, loserState] }); save();
        check('real 60-second expiry restores truthful winning and losing reasons in Chrome', true);
        await terminalMetadata(winner, 'real-sixty-second-timeout-reconnect', [1, 2], 'TIMEOUT', winnerState, true);
        await terminalMetadata(loser, 'real-sixty-second-timeout-reconnect', [1, 2], 'TIMEOUT', loserState, true);
        await winner.shot('forfeit-real-timeout-winner-390'); await loser.shot('forfeit-real-timeout-loser-desktop');
        await disposePages([winner, loser]);
      }
      let pages = await table('叫分');
      await surrender(pages[0]); await verify(pages, 'bidding-surrender', [2, 3], 1, true);
      for (const width of [390, 320]) await mobileLayout(pages[1], 'bidding-surrender-short-' + width, { width, height: 568, keyboard: true });
      await pages[1].send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
      await pages[0].shot('forfeit-bidding-loser-desktop'); await pages[1].shot('forfeit-bidding-winner-390');
      await repeatedSettlement(pages);
      await disposePages(pages);

      pages = await table('地主');
      await pages[0].click('#ddz-bids [data-ddz-bid="3"]');
      await until(async () => (await Promise.all(pages.map(page => page.eval('rpgView.landlord===1&&!rpgView.bidding')))).every(Boolean), 'actual landlord award');
      await surrender(pages[0]); await verify(pages, 'landlord-surrender', [2, 3], 1, false);
      await pages[1].shot('forfeit-landlord-quits-farmer-winner-390'); await disposePages(pages);

      pages = await table('农民');
      await pages[0].click('#ddz-bids [data-ddz-bid="3"]');
      await until(async () => (await Promise.all(pages.map(page => page.eval('rpgView.landlord===1&&!rpgView.bidding')))).every(Boolean), 'second actual landlord award');
      await surrender(pages[1]); await verify(pages, 'farmer-surrender', [1], 2, false);
      await pages[2].send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
      await mobileLayout(pages[2], 'non-quitting-teammate');
      await pages[2].shot('forfeit-non-quitting-teammate-loses-390'); await pages[0].shot('forfeit-landlord-winner-desktop');
      await disposePages(pages);
      check('390px tall settlements and 390/320x568px short screens keep titles reachable, native keyboard scrolling usable, and all 44px footer actions fixed and visible', layoutFailures.length === 0, layoutFailures);
      // Keep every original scenario/layout assertion active before reporting new metadata regressions.
      evidence.runtimeErrorsBeforeMetadataGate = [...browser.errors]; save();
      assert.equal(browser.errors.length, 0, 'No script or console error may be hidden by the new metadata gate');
      check('terminal metadata uses the real DOUDIZHU footer and preserves OVER results/status after genuine reconnect or surrender', metadataFailures.length === 0, metadataFailures);
      check('a genuinely scrolled settlement returns to the title after three rematch votes, a new GAME_START and a second surrender', scrollResetFailures.length === 0, scrollResetFailures);
    } catch (error) { evidence.failed = true; evidence.error = error.stack || String(error); throw error; }
    finally { evidence.finishedAt = new Date().toISOString(); save(); }
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await runForfeitBrowser();

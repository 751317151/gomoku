// Real Java + two Chrome sessions. Physical UI actions are attempted first;
// a recorded legal fallback allows old-build replay diagnostics.
// Network and Canvas hooks observe public data without modifying board, dice, or history.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { withGameBrowser, until } from './lib/browser-harness.mjs';

await withGameBrowser('ui-flight-chess-stacks', async ({ browser, app, ws, out, check, guest, api }) => {
  const contexts = [], pages = [], failures = [];
  const script = readFileSync(fileURLToPath(import.meta.url));
  const jarPath = resolve(process.env.JAR_PATH || fileURLToPath(new URL('../../target/gomoku-game-1.0-SNAPSHOT.jar', import.meta.url)));
  const evidence = { provenance: { script: 'docs/smoke/smoke-ui-flight-chess-stacks.mjs',
    scriptSha256: createHash('sha256').update(script).digest('hex'), jarPath,
    jarSha256: createHash('sha256').update(readFileSync(jarPath)).digest('hex'),
    command: 'node --max-old-space-size=128 docs/smoke/smoke-ui-flight-chess-stacks.mjs',
    environment: { JAR_PATH: process.env.JAR_PATH, OUT_DIR: process.env.OUT_DIR } }, actions: [], fallbacks: [], checks: [], replays: [] };
  writeFileSync(join(out, 'smoke-ui-flight-chess-stacks.mjs'), script);
  const save = () => writeFileSync(join(out, 'flight-chess-stacks-ui.json'), JSON.stringify(evidence, null, 2));
  function expect(label, test) {
    try { test(); evidence.checks.push({ label, passed: true }); check(label, true); }
    catch (error) { failures.push(label); evidence.checks.push({ label, passed: false, error: error.message }); console.error('[ui-flight-chess-stacks] PRODUCT FAILURE ' + label + ': ' + error.message); }
    save();
  }

  class Page {
    constructor(session) { this.session = session; }
    send(method, params = {}) { return browser.send(method, params, this.session); }
    async eval(expression) {
      const result = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
      return result.result?.value;
    }
    async point(point) {
      for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await this.send('Input.dispatchMouseEvent', {
        type, ...point, ...(type === 'mouseMoved' ? {} : { button: 'left', clickCount: 1 })
      });
    }
    async click(selector) {
      const point = await this.eval('(()=>{const e=document.querySelector(' + JSON.stringify(selector) + ');'
        + 'if(!e||!e.getClientRects().length||e.disabled)throw Error("Not clickable: "+' + JSON.stringify(selector) + ');'
        + 'e.scrollIntoView({block:"center",behavior:"instant"});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()');
      await this.point(point);
    }
    async cell(row, col) {
      await this.eval('canvas.scrollIntoView({block:"center",behavior:"instant"})');
      await this.point(await this.eval('(()=>{const r=canvas.getBoundingClientRect(),m=mod();return {'
        + 'x:r.left+(m.padding+(' + col + '+.5)*m.cell)*r.width/canvas.width,'
        + 'y:r.top+(m.padding+(' + row + '+.5)*m.cell)*r.height/canvas.height};})()'));
    }
    async key(key, code, value) {
      for (const type of ['keyDown', 'keyUp']) await this.send('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode: value });
    }
    async seek(kind, index, total) {
      const selector = kind === 'room' ? '#replay-slider' : '#rm-slider';
      await this.eval('document.querySelector(' + JSON.stringify(selector) + ').focus()');
      if (index === total) await this.key('End', 'End', 35);
      else {
        await this.key('Home', 'Home', 36);
        for (let i = 0; i < index; i++) await this.key('ArrowRight', 'ArrowRight', 39);
      }
      await this.settle();
    }
    viewport(width) { return this.send('Emulation.setDeviceMetricsOverride', { width, height: width < 600 ? 844 : 1000, deviceScaleFactor: 1, mobile: width < 600 }); }
    settle() { return this.eval('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))'); }
    async shot(name, selector = '#board-canvas') {
      await this.send('Page.bringToFront');
      await this.eval('document.querySelector(' + JSON.stringify(selector) + ').scrollIntoView({block:"center",behavior:"instant"});document.fonts.ready');
      await this.settle();
      const result = await this.send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(join(out, 'shots', name + '.png'), Buffer.from(result.data, 'base64'));
    }
  }

  async function open(name, width) {
    const identity = await guest();
    const context = await browser.send('Target.createBrowserContext'); contexts.push(context.browserContextId);
    const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank', browserContextId: context.browserContextId });
    browser.targets.push(targetId);
    const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
    const page = new Page(sessionId); pages.push(page); browser.pages.push(page);
    await page.send('Runtime.enable'); await page.send('Page.enable'); await page.viewport(width);
    const source = 'localStorage.setItem("gomoku_guest",' + JSON.stringify(identity.token) + ');localStorage.setItem("gomoku_onboarded","1");(function(){'
      + 'window.__stackFrames=[];window.__stackSent=[];window.__stackInk={labels:[],arcs:[]};window.__stackArchiveInk={labels:[],arcs:[]};const seen=new WeakSet(),send=WebSocket.prototype.send;'
      + 'WebSocket.prototype.send=function(raw){if(!seen.has(this)){seen.add(this);this.addEventListener("message",event=>{try{const m=JSON.parse(event.data);'
      + 'if(!["GAME_START","GAME_MOVE","GAME_OVER","GAME_SYNC"].includes(m.type))return;const d=typeof m.data==="string"?JSON.parse(m.data||"{}"):m.data||{};'
      + 'const data={};for(const key of ["moveHistory","moveEffects","effects","finishReason","view","currentTurn","moveCount","targetPlayers"])if(d[key]!==undefined)data[key]=d[key];'
      + 'window.__stackFrames.push({type:m.type,roomId:m.roomId,gameType:m.gameType,seq:m.moveSeq,row:m.row,col:m.col,data});}catch(_){}});}'
      + 'try{const m=JSON.parse(raw);if(["MOVE","PASS","SURRENDER"].includes(m.type))window.__stackSent.push({type:m.type,row:m.row,col:m.col,fromRow:m.fromRow,fromCol:m.fromCol,seq:m.moveSeq});}catch(_){}return send.call(this,raw);};'
      + 'const fill=CanvasRenderingContext2D.prototype.fillRect,text=CanvasRenderingContext2D.prototype.fillText,arc=CanvasRenderingContext2D.prototype.arc;'
      + 'const inkKey=canvas=>canvas.id==="board-canvas"?"__stackInk":canvas.id==="rm-canvas"?"__stackArchiveInk":null;'
      + 'CanvasRenderingContext2D.prototype.fillRect=function(x,y,w,h){const key=inkKey(this.canvas);if(key&&x===0&&y===0&&w===this.canvas.width&&h===this.canvas.height)window[key]={labels:[],arcs:[]};return fill.call(this,x,y,w,h);};'
      + 'CanvasRenderingContext2D.prototype.fillText=function(value,...args){const key=inkKey(this.canvas);if(key)window[key].labels.push({value:String(value),x:args[0],y:args[1]});return text.call(this,value,...args);};'
      + 'CanvasRenderingContext2D.prototype.arc=function(x,y,radius,...args){const key=inkKey(this.canvas);if(key)window[key].arcs.push({x,y,radius,fill:String(this.fillStyle)});return arc.call(this,x,y,radius,...args);};})();';
    await page.send('Page.addScriptToEvaluateOnNewDocument', { source }); await page.send('Page.navigate', { url: app });
    await until(() => page.eval('typeof joinGame==="function"&&restoreAccountDone'), name + ': scripts ready');
    await page.eval('document.getElementById("ws-url").value=' + JSON.stringify(ws) + ';document.getElementById("player-name").value=' + JSON.stringify(name));
    await page.click('#join-button');
    await until(() => page.eval('gameState==="LOBBY"&&ws&&ws.readyState===WebSocket.OPEN'), name + ': lobby');
    return page;
  }

  const colors = ['#e74c3c', '#f1c40f', '#3498db', '#2ecc71'];
  const bases = [[[1,1],[1,2],[2,1],[2,2]], [[1,13],[1,12],[2,13],[2,12]]];
  const jumps = { 6: 17, 19: 30, 33: 45, 48: 54 };
  function ringCell(pos) {
    const n = pos - 1;
    return n < 15 ? [0,n] : n < 29 ? [n-14,14] : n < 43 ? [14,42-n] : [56-n,0];
  }
  const pieces = ink => ink.arcs.filter(arc => Math.abs(arc.radius - 8.4) < .01).map(({ x, y, fill }) => ({ color: fill, x, y }));
  const sorted = dots => dots.map(dot => ({ color: dot.color, x: dot.x, y: dot.y })).sort((a,b) => a.color.localeCompare(b.color) || a.x-b.x || a.y-b.y);
  function expectedPieces(players, sides = [1,2]) {
    const cells = new Map(), dots = [];
    for (const player of players) if (sides.includes(player.side)) for (const [piece,pos] of player.positions.entries()) {
      const [row,col] = pos === 0 ? bases[player.side-1][piece] : pos >= 57 ? [7,7] : ringCell(pos);
      const key = row + ',' + col, offset = cells.get(key) || 0; cells.set(key, offset + 1);
      dots.push({ color: colors[player.side-1], x: 18+col*30+(offset%2)*6, y: 18+row*30+Math.floor(offset/2)*6 });
    }
    return sorted(dots);
  }
  function assertRendered(ink, players, sides) {
    const actual = pieces(ink);
    for (let side = 1; side <= 2; side++) assert.equal(actual.filter(dot => dot.color === colors[side-1]).length, sides.includes(side) ? 4 : 0, 'side ' + side + ' actual Canvas count');
    assert.deepEqual(sorted(actual), expectedPieces(players,sides), 'actual Canvas coordinates must match authoritative per-piece positions');
  }
  function stacks(players) {
    return players.flatMap(player => [...new Set(player.positions)].filter(pos => pos > 0 && player.positions.filter(p => p === pos).length >= 2)
      .map(pos => ({ side: player.side, pos, pieces: player.positions.map((p,i) => p === pos ? i : -1).filter(i => i >= 0) })));
  }
  async function state(page) {
    await page.settle();
    return page.eval('({state:gameState,room:roomId,side:myStone,turn:currentTurn,count:moveCount,seq:moveSeq,view:rpgView,ink:window.__stackInk,'
      + 'frame:window.__stackFrames.filter(frame=>frame.roomId===roomId).at(-1),sent:window.__stackSent.at(-1),selected:selectedFrom,width:innerWidth,scrollWidth:document.documentElement.scrollWidth})');
  }
  async function replayState(page, kind) {
    await page.settle();
    return page.eval(kind === 'room'
      ? '({kind:"room",index:replayIndex,total:replayMoves.length,playing:replayPlaying,mode:replayMode,step:document.getElementById("replay-step-text").textContent,ink:window.__stackInk,width:innerWidth,scrollWidth:document.documentElement.scrollWidth})'
      : '({kind:"archive",index:rmIndex,total:rmMoves.length,playing:rmPlaying,mode:document.getElementById("replay-modal").classList.contains("show"),step:document.getElementById("rm-step-text").textContent,ink:window.__stackArchiveInk,width:innerWidth,scrollWidth:document.documentElement.scrollWidth})');
  }

  try {
    const first = await open('叠子留场验证甲',1280), second = await open('叠子留场验证乙',390), pair = [first,second];
    await first.eval('selectedGameType="FLIGHT_CHESS";updatePlayerCountSelector();document.getElementById("room-player-count").value="2";createRoom()');
    await until(() => first.eval('gameState==="WAITING"&&!!roomId'), 'two-seat Flight Chess waiting room');
    const room = await first.eval('roomId'); evidence.roomId = room;
    await second.eval('joinSpecificRoom(' + JSON.stringify(room) + ',"FLIGHT_CHESS")');
    await until(async () => (await Promise.all(pair.map(page => page.eval('gameState==="PLAYING"&&rpgView?.players?.length===2')))).every(Boolean), 'two real players started');
    const bySide = new Map(await Promise.all(pair.map(async page => [await page.eval('myStone'),page])));
    const initial = await state(first); evidence.initial = initial;
    assertRendered(initial.ink,initial.view.players,[1,2]); save();
    let historicalStack;
    for (let i = 1; i <= 240; i++) {
      const before = await state(first), actor = bySide.get(before.turn); assert.ok(actor,'server current actor');
      await until(() => actor.eval('currentTurn===myStone&&(rpgView.canSkip||rpgView.legalMoves?.length>0)'), 'server-provided legal action');
      const legal = await actor.eval('({side:myStone,dice:rpgView.dice,skip:rpgView.canSkip,moves:rpgView.legalMoves,players:rpgView.players})');
      const own = legal.players.find(player => player.side === legal.side);
      const priorStacks = stacks(legal.players);
      const ranked = legal.moves.map(move => {
        const from = own.positions[move.piece], raw = from === 0 ? (legal.side-1)*14+1 : from+legal.dice, to = jumps[raw] || raw;
        const breaking = priorStacks.some(stack => stack.side === legal.side && stack.pos === from && stack.pieces.length === 2);
        return { move,score: (breaking ? -10000 : 0) + (own.positions.some((pos,piece) => piece !== move.piece && pos > 0 && pos === to) ? 1000 : 0) + (from === 0 && legal.dice === 6 ? 100 : 0) };
      }).sort((a,b) => b.score-a.score);
      const chosen = ranked[0]?.move;
      evidence.pendingAction = { index:i,actor:legal.side,dice:legal.dice,legalMoves:legal.moves,selected:chosen,canSkip:legal.skip }; save();
      if (legal.skip) { assert.equal(legal.moves.length,0); await actor.click('#pass-btn'); }
      else {
        assert.ok(chosen,'only choose a supplied legal move'); await actor.cell(chosen.fromRow,chosen.fromCol); await actor.cell(chosen.toRow,chosen.toCol);
        try { await until(() => actor.eval('moveSeq===' + i),'physical UI move acknowledged',1200); }
        catch (error) {
          const blocked = await state(actor);
          // Preserve the old UI failure, then issue the same server-authorized legal
          // MOVE through the ordinary client command so replay assertions still run.
          assert.equal(blocked.seq,i-1,'never resend an action already acknowledged');
          assert.deepEqual(blocked.selected,{row:chosen.toRow,col:chosen.toCol},'fallback only for observed occupied-target reselection');
          assert.ok(legal.moves.some(move => move.fromRow === chosen.toRow && move.fromCol === chosen.toCol));
          evidence.fallbacks.push({ index:i,actor:legal.side,selected:chosen,blocked,reason:error.message }); save();
          console.error('[ui-flight-chess-stacks] UI FAILURE occupied-target reselection requires legal MOVE fallback at action ' + i);
          await actor.eval('sendMove(' + [chosen.toRow,chosen.toCol,chosen.fromRow,chosen.fromCol].join(',') + ')');
        }
      }
      await until(async () => (await Promise.all(pair.map(page => page.eval('moveSeq===' + i + '&&moveCount===' + i + '&&window.__stackFrames.some(frame=>frame.roomId===' + JSON.stringify(room) + '&&frame.type==="GAME_MOVE"&&frame.seq===' + i + ')')))).every(Boolean), 'both clients acknowledged real action ' + i);
      const clients = await Promise.all(pair.map(page => state(page)));
      for (const client of clients) {
        assert.equal(client.frame.type,'GAME_MOVE'); assert.equal(client.frame.seq,i);
        assert.deepEqual(client.view.players,client.frame.data.view.players);
        assertRendered(client.ink,client.frame.data.view.players,[1,2]);
      }
      assert.deepEqual(clients[0].view.players,clients[1].view.players);
      evidence.actions.push({ index:i,actor:legal.side,dice:legal.dice,type:legal.skip?'PASS':'MOVE',legalMoves:legal.moves,selected:chosen,canSkip:legal.skip,clients }); save();
      const preserved = priorStacks.find(stack => clients[0].view.players.find(player => player.side === stack.side).positions.filter(pos => pos === stack.pos).length >= 2);
      if (preserved) { historicalStack = { ...preserved,index:i-1,finalIndex:i }; break; }
      if (i % 20 === 0) console.log('[ui-flight-chess-stacks] real legal actions ' + i + ', stacks ' + stacks(clients[0].view.players).length);
    }
    assert.ok(historicalStack,'legal play must produce a nonterminal own-side stack within 240 actual actions');
    evidence.stack = historicalStack;
    const survivor = bySide.get(historicalStack.side), departedSide = historicalStack.side === 1 ? 2 : 1, quitter = bySide.get(departedSide);
    const stackIndex = historicalStack.index, total = historicalStack.finalIndex;
    assert.ok(stackIndex > 0 && stackIndex < total);
    expect('real legal UI moves create a preserved historical own-side stack',() => assert.ok(historicalStack.pieces.length >= 2));
    expect('all legal stacked landings are sent by physical UI without protocol fallback',() => assert.equal(evidence.fallbacks.length,0));
    await survivor.viewport(1280); await survivor.shot('live-real-stack-desktop');
    await survivor.viewport(390); await survivor.shot('live-real-stack-mobile');
    await quitter.click('#surrender-btn');
    await until(() => quitter.eval('document.getElementById("confirm-dialog").classList.contains("show")'),'real surrender confirmation');
    await quitter.click('#confirm-ok');
    await until(async () => (await Promise.all(pair.map(page => page.eval('gameState==="OVER"&&document.getElementById("gameover-overlay").classList.contains("show")')))).every(Boolean),'real terminal state');
    evidence.terminal = await Promise.all(pair.map(page => state(page)));
    expect('surrender preserves survivor stack and authoritative move history',() => {
      for (const client of evidence.terminal) {
        assert.equal(client.count,total); assert.equal(client.frame.type,'GAME_OVER');
        assert.equal(client.frame.data.moveHistory.length,total);
        assert.equal(client.view.players.find(player => player.side === departedSide).eliminated,true);
        assertRendered(client.ink,client.view.players,[historicalStack.side]);
      }
    });
    const playersAt = index => index === 0 ? initial.view.players : evidence.actions[index-1].clients[0].frame.data.view.players;
    async function capture(page,kind,label,index) {
      const snapshot = await replayState(page,kind); evidence.replays.push({label,...snapshot});
      expect(kind + ': ' + label,() => {
        assert.equal(snapshot.mode,true); assert.equal(snapshot.index,index); assert.equal(snapshot.step,index+'/'+total);
        assertRendered(snapshot.ink,playersAt(index),index === total ? [historicalStack.side] : [1,2]);
        assert.equal(snapshot.ink.labels.filter(label => label.value.includes('退出')).length,index === total ? 1 : 0);
        if (snapshot.width === 390) assert.ok(snapshot.scrollWidth <= 391,'390px layout has no horizontal page overflow');
      });
      return snapshot;
    }
    async function journey(page,kind) {
      const next = kind === 'room' ? '#replay-next-btn' : '.replay-modal-ctrl button[onclick="rmStep(1)"]';
      const play = kind === 'room' ? '#replay-play-btn' : '#rm-play-btn';
      await capture(page,kind,'frame zero retains both complete seats',0);
      await page.seek(kind,stackIndex-1,total); await capture(page,kind,'frame preceding the real stack',stackIndex-1);
      await page.click(next); await capture(page,kind,'stack frame retains every piece and offset coordinate',stackIndex);
      await page.viewport(1280); await page.shot(kind+'-real-stack-desktop',kind==='room'?'#board-canvas':'#rm-canvas');
      await page.viewport(390); await page.shot(kind+'-real-stack-mobile',kind==='room'?'#board-canvas':'#rm-canvas');
      await capture(page,kind,'390px stack frame remains complete',stackIndex);
      await page.seek(kind,stackIndex-1,total); await capture(page,kind,'seek backwards restores the preceding frame',stackIndex-1);
      await page.click(play);
      await until(() => page.eval((kind==='room'?'replayIndex':'rmIndex')+'==='+stackIndex),'real playback reaches historical stack');
      if (await page.eval(kind==='room'?'replayPlaying':'rmPlaying')) await page.click(play);
      await capture(page,kind,'playback after backwards seek restores the same stack',stackIndex);
      await page.seek(kind,total,total); await capture(page,kind,'terminal frame filters departed side while preserving stack',total);
      await page.shot(kind+'-terminal-survivor-stack-mobile',kind==='room'?'#board-canvas':'#rm-canvas');
      await page.seek(kind,0,total); await capture(page,kind,'seeking back to zero removes future departure metadata',0);
    }
    await survivor.click('#btn-enter-replay'); await journey(survivor,'room');
    await survivor.click('.replay-controls button[onclick="exitReplay()"]');
    const restored = await state(survivor); evidence.restored = restored;
    expect('room Exit restores the actual terminal survivor positions',() => {
      assert.deepEqual(restored.view,evidence.terminal.find(client => client.side === historicalStack.side).view);
      assertRendered(restored.ink,restored.view.players,[historicalStack.side]);
    });
    let record;
    await until(async () => { record = (await api('/api/games?gameType=FLIGHT_CHESS&limit=50')).find(item => item.roomId === room); return !!record; },'public archive for actual completed game');
    const detail = await api('/api/games/'+encodeURIComponent(record.id)); evidence.archive = detail;
    expect('public archive retains exactly the real history and terminal departure',() => {
      assert.equal(detail.moveCount,total); assert.equal(detail.moveHistory.length,total); assert.equal(detail.moveEffects.length,total);
      assert.deepEqual(detail.terminalInactiveSides,[departedSide]);
      assert.deepEqual(detail.moveHistory,evidence.terminal[0].frame.data.moveHistory);
    });
    await survivor.eval('openRecordReplay('+JSON.stringify(detail.id)+',"FLIGHT_CHESS")');
    await until(() => survivor.eval('document.getElementById("replay-modal").classList.contains("show")'),'actual public archive modal');
    await journey(survivor,'archive');
    await survivor.click('.replay-modal-head button[onclick="closeRecordReplay()"]');
    evidence.browserErrors = browser.errors; save();
    assert.equal(failures.length,0,'product checks failed: '+failures.join('; '));
  } catch (error) {
    evidence.journeyError = error.stack || error.message;
    evidence.failureStates = [];
    for (const [index,page] of pages.entries()) {
      try { evidence.failureStates.push(await state(page)); await page.shot('journey-failure-'+index); } catch (_) {}
    }
    save(); throw error;
  }
  finally {
    for (const page of pages) { try { await page.eval('if(ws)ws.close()'); } catch (_) {} }
    for (const context of contexts) { try { await browser.send('Target.disposeBrowserContext',{ browserContextId:context }); } catch (_) {} }
    for (const page of pages) { const index = browser.pages.indexOf(page); if (index >= 0) browser.pages.splice(index,1); }
  }
});

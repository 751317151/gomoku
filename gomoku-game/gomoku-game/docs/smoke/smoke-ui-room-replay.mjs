// Real room replay journeys. Normal game commands and physical UI input drive the app.
// Network frames, globals, and canvas calls are observed without state/history fixtures.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { withGameBrowser, until } from './lib/browser-harness.mjs';

await withGameBrowser('ui-room-replay', async ({ browser, app, ws, out, check, guest, api }) => {
  const contexts = [], pages = [], failures = [];
  const script = readFileSync(fileURLToPath(import.meta.url));
  const jarPath = resolve(process.env.JAR_PATH || fileURLToPath(new URL('../../target/gomoku-game-1.0-SNAPSHOT.jar', import.meta.url)));
  const evidence = { provenance: { script: 'docs/smoke/smoke-ui-room-replay.mjs',
    scriptSha256: createHash('sha256').update(script).digest('hex'), jarPath,
    jarSha256: createHash('sha256').update(readFileSync(jarPath)).digest('hex') }, checks: [], scenarios: [] };
  writeFileSync(join(out, 'smoke-ui-room-replay.mjs'), script);
  const save = () => writeFileSync(join(out, 'room-replay-ui.json'), JSON.stringify(evidence, null, 2));
  function expect(label, test) {
    try { test(); evidence.checks.push({ label, passed: true }); check(label, true); }
    catch (error) { failures.push(label); evidence.checks.push({ label, passed: false, error: error.message }); console.error('[ui-room-replay] PRODUCT FAILURE ' + label + ': ' + error.message); }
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
    async cell(row, col, kind = 'grid') {
      await this.eval('canvas.scrollIntoView({block:"center",behavior:"instant"})');
      const point = await this.eval('(()=>{const r=canvas.getBoundingClientRect(),m=mod();return {'
        + 'x:r.left+(m.padding+(' + col + (kind === 'center' ? '+.5' : '') + ')*m.cell)*r.width/canvas.width,'
        + 'y:r.top+(' + (kind === 'dots' ? 'm.top' : 'm.padding') + '+(' + row + (kind === 'center' ? '+.5' : '') + ')*m.cell)*r.height/canvas.height};})()');
      await this.point(point);
    }
    async seek(end) {
      await this.eval('document.getElementById("replay-slider").focus()');
      for (const type of ['keyDown', 'keyUp']) await this.send('Input.dispatchKeyEvent', {
        type, key: end ? 'End' : 'Home', code: end ? 'End' : 'Home', windowsVirtualKeyCode: end ? 35 : 36
      });
      await this.settle();
    }
    settle() { return this.eval('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))'); }
    async shot(name) {
      await this.send('Page.bringToFront');
      await this.eval('document.fonts.ready'); await this.settle();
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
    await page.send('Runtime.enable'); await page.send('Page.enable');
    await page.send('Emulation.setDeviceMetricsOverride', { width, height: width < 600 ? 844 : 1000, deviceScaleFactor: 1, mobile: width < 600 });
    const source = 'localStorage.setItem("gomoku_guest",' + JSON.stringify(identity.token) + ');localStorage.setItem("gomoku_onboarded","1");(function(){'
      + 'window.__roomFrames=[];window.__roomSent=[];window.__roomInk={labels:[],arcs:[]};window.__roomArchiveInk={labels:[],arcs:[]};const seen=new WeakSet(),send=WebSocket.prototype.send;'
      + 'WebSocket.prototype.send=function(raw){if(!seen.has(this)){seen.add(this);this.addEventListener("message",event=>{try{const m=JSON.parse(event.data);'
      + 'if(!["GAME_START","GAME_MOVE","GAME_OVER","GAME_SYNC"].includes(m.type))return;const d=typeof m.data==="string"?JSON.parse(m.data||"{}"):m.data||{};'
      + 'const data={};for(const key of ["moveHistory","moveEffects","effects","initialBoard","winLine","finishReason","view","currentTurn","moveCount","targetPlayers"])if(d[key]!==undefined)data[key]=d[key];'
      + 'window.__roomFrames.push({type:m.type,roomId:m.roomId,gameType:m.gameType,seq:m.moveSeq,row:m.row,col:m.col,data});}catch(_){}});}'
      + 'try{const m=JSON.parse(raw);if(["MOVE","PASS","SURRENDER","RESTART"].includes(m.type))window.__roomSent.push({type:m.type,row:m.row,col:m.col,seq:m.moveSeq});}catch(_){}return send.call(this,raw);};'
      + 'const fill=CanvasRenderingContext2D.prototype.fillRect,text=CanvasRenderingContext2D.prototype.fillText,arc=CanvasRenderingContext2D.prototype.arc;'
      + 'const inkKey=canvas=>canvas.id==="board-canvas"?"__roomInk":canvas.id==="rm-canvas"?"__roomArchiveInk":null;'
      + 'CanvasRenderingContext2D.prototype.fillRect=function(x,y,w,h){const key=inkKey(this.canvas);if(key&&x===0&&y===0&&w===this.canvas.width&&h===this.canvas.height)window[key]={labels:[],arcs:[]};return fill.call(this,x,y,w,h);};'
      + 'CanvasRenderingContext2D.prototype.fillText=function(value,...args){const key=inkKey(this.canvas);if(key)window[key].labels.push(String(value));return text.call(this,value,...args);};'
      + 'CanvasRenderingContext2D.prototype.arc=function(x,y,radius,...args){const key=inkKey(this.canvas);if(key)window[key].arcs.push({x,y,radius,fill:String(this.fillStyle),stroke:String(this.strokeStyle)});return arc.call(this,x,y,radius,...args);};})();';
    await page.send('Page.addScriptToEvaluateOnNewDocument', { source });
    await page.send('Page.navigate', { url: app });
    await until(() => page.eval('typeof joinGame==="function"&&restoreAccountDone'), name + ': scripts ready');
    await page.eval('document.getElementById("ws-url").value=' + JSON.stringify(ws) + ';document.getElementById("player-name").value=' + JSON.stringify(name));
    await page.click('#join-button');
    await until(() => page.eval('gameState==="LOBBY"&&ws&&ws.readyState===WebSocket.OPEN'), name + ': lobby');
    return page;
  }

  async function state(page) {
    return page.eval('(()=>({state:gameState,type:currentGameType,room:roomId,side:myStone,turn:currentTurn,count:moveCount,countText:document.getElementById("move-count").textContent,seq:moveSeq,'
      + 'board,initial:replayInitialBoard,history:replayMoves,effects:replayEffects,lastMove,winLine,players:targetPlayers,view:rpgView,'
      + 'replay:replayMode,index:replayIndex,playing:replayPlaying,bar:document.getElementById("replay-bar").style.display,'
      + 'step:document.getElementById("replay-step-text").textContent,overlay:document.getElementById("gameover-overlay").classList.contains("show"),'
      + 'controls:[...document.querySelectorAll(".replay-controls button,.replay-controls input,.replay-controls select")].map(e=>({id:e.id,action:e.getAttribute("onclick"),disabled:e.disabled,visible:!!e.getClientRects().length})),'
      + 'ink:window.__roomInk,frames:window.__roomFrames.filter(frame=>frame.roomId===roomId),sent:window.__roomSent,'
      + 'width:innerWidth,scrollWidth:document.documentElement.scrollWidth}))()');
  }
  const terminal = snapshot => snapshot.frames.filter(frame => frame.type === 'GAME_OVER').at(-1)?.data;
  const exits = snapshot => snapshot.ink.labels.filter(label => /退出/.test(label));
  const pieces = snapshot => snapshot.ink.arcs.filter(arc => Math.abs(arc.radius - 8.4) < .01);
  const highlights = snapshot => snapshot.ink.arcs.filter(arc => Math.abs(arc.radius - 20.6) < .01 && arc.stroke.replace(/\s/g, '') === 'rgba(255,60,60,0.9)');

  async function createRoom(group, type) {
    await group[0].eval('selectedGameType=' + JSON.stringify(type) + ';updatePlayerCountSelector();document.getElementById("room-player-count").value=' + JSON.stringify(String(group.length)) + ';createRoom()');
    await until(() => group[0].eval('gameState==="WAITING"&&!!roomId'), type + ': waiting room');
    const room = await group[0].eval('roomId');
    for (const page of group.slice(1)) await page.eval('joinSpecificRoom(' + JSON.stringify(room) + ',' + JSON.stringify(type) + ')');
    await until(async () => (await Promise.all(group.map(page => page.eval('gameState==="PLAYING"&&currentGameType===' + JSON.stringify(type))))).every(Boolean), type + ': started');
    return { room, bySide: new Map(await Promise.all(group.map(async page => [await page.eval('myStone'), page]))) };
  }
  async function actionAck(group, room, count) {
    await until(async () => (await Promise.all(group.map(page => page.eval('window.__roomFrames.some(frame=>frame.roomId===' + JSON.stringify(room) + '&&frame.type==="GAME_MOVE"&&frame.seq===' + count + ')&&moveCount===' + count)))).every(Boolean), 'all pages acknowledged actual action ' + count);
  }
  async function surrender(page) {
    await page.click('#surrender-btn');
    await until(() => page.eval('document.getElementById("confirm-dialog").classList.contains("show")'), 'surrender confirmation');
    await page.click('#confirm-ok');
  }
  async function finished(group) {
    await until(async () => (await Promise.all(group.map(page => page.eval('gameState==="OVER"&&document.getElementById("gameover-overlay").classList.contains("show")')))).every(Boolean), 'real GAME_OVER settlement');
  }
  async function enter(page) { await page.click('#btn-enter-replay'); await page.settle(); return state(page); }
  async function exit(page) { await page.click('.replay-controls button[onclick="exitReplay()"]'); await page.settle(); return state(page); }
  async function lobby(group) {
    for (const page of group) {
      try { await page.eval('if(replayMode)exitReplay();if(gameState!=="LOBBY")leaveRoom()'); } catch (_) {}
    }
    await until(async () => (await Promise.all(group.map(page => page.eval('gameState==="LOBBY"')))).every(Boolean), 'return to lobby');
  }
  async function scenario(name, group, run) {
    const row = { name }; evidence.scenarios.push(row); save();
    try { await run(row); }
    catch (error) { failures.push(name + ': journey'); row.journeyError = error.stack || error.message; console.error('[ui-room-replay] JOURNEY FAILURE ' + name + ': ' + row.journeyError); }
    finally { save(); await lobby(group); }
  }

  try {
    const first = await open('房内复盘桌面', 1280), second = await open('房内复盘手机', 390);
    const third = await open('房内复盘三席', 390), fourth = await open('房内复盘四席', 390);
    const pair = [first, second], quad = [...pair, third, fourth];

    await scenario('dark-chess-real-flip', pair, async row => {
      const { room, bySide } = await createRoom(pair, 'DARK_CHESS'); row.room = room;
      const actor = bySide.get(await first.eval('currentTurn'));
      const flip = await actor.eval('rpgView.legalFlips[0]');
      await actor.cell(flip.row, flip.col, 'center'); await actionAck(pair, room, 1);
      await surrender(second); await finished(pair); row.final = await state(first);
      const over = terminal(row.final);
      expect('real dark-chess flip produces one server move and saved initial board', () => {
        assert.equal(over.moveHistory.length, 1); assert.ok(Array.isArray(over.initialBoard));
        assert.notDeepEqual(row.final.board, over.initialBoard);
      });
      row.start = await enter(first);
      expect('physical dark-chess Replay retains the actual GAME_OVER initial board', () => {
        assert.equal(row.start.replay, true); assert.equal(row.start.step, '0/1');
        assert.deepEqual(row.start.initial, over.initialBoard); assert.deepEqual(row.start.board, over.initialBoard);
      });
      await first.shot('dark-room-replay-start-desktop');
      if (row.start.replay) {
        await first.click('.replay-controls button[onclick="replayStep(1)"]'); row.end = await state(first);
        expect('dark-chess replay reconstructs the actual revealed terminal board', () => assert.deepEqual(row.end.board, row.final.board));
        row.restored = await exit(first);
        expect('dark-chess physical Exit restores the board and latest flip marker', () => {
          assert.deepEqual(row.restored.board, row.final.board); assert.deepEqual(row.restored.lastMove, row.final.lastMove);
        });
      }
    });

    await scenario('flight-zero-action', [third, fourth], async row => {
      const { room } = await createRoom([third, fourth], 'FLIGHT_CHESS'); row.room = room;
      await surrender(fourth); await finished([third, fourth]); row.final = await state(fourth);
      expect('real zero-action Flight Chess surrender has an empty authoritative history', () => {
        assert.equal(row.final.count, 0); assert.deepEqual(terminal(row.final).moveHistory, []);
      });
      row.start = await enter(fourth);
      expect('390px physical Replay opens a zero-action Flight Chess 0/0 frame', () => {
        assert.equal(row.start.replay, true); assert.equal(row.start.bar, 'block'); assert.equal(row.start.step, '0/0');
        assert.deepEqual(row.start.history, []); assert.ok(row.start.scrollWidth <= 391);
      });
      expect('zero-action room replay disables transport, slider, and speed but keeps Exit usable', () => {
        const transport = row.start.controls.filter(control => control.action !== 'exitReplay()');
        assert.ok(transport.length >= 5); assert.ok(transport.every(control => control.disabled));
        const exitControl = row.start.controls.find(control => control.action === 'exitReplay()');
        assert.ok(exitControl?.visible && !exitControl.disabled);
      });
      await fourth.shot('flight-zero-room-replay-mobile');
      if (row.start.replay) {
        row.restored = await exit(fourth);
        expect('zero-action room replay Exit returns to terminal board with actions available', () => {
          assert.equal(row.restored.replay, false); assert.deepEqual(row.restored.board, row.final.board);
        });
      }
    });

    await scenario('four-seat-dots-terminal-exits', quad, async row => {
      const { room, bySide } = await createRoom(quad, 'DOTS_BOXES'); row.room = room;
      await bySide.get(1).cell(0, 1, 'dots'); await actionAck(quad, room, 1);
      for (const side of [2, 3, 4]) {
        await surrender(bySide.get(side));
        await until(() => bySide.get(1).eval('rpgView.players.find(p=>p.side===' + side + ').active===false'), 'dots surrendered seat ' + side);
      }
      await finished(quad); const viewer = bySide.get(1); row.final = await state(viewer);
      expect('four real dots players finish with one edge and three publicly inactive seats', () => {
        assert.equal(terminal(row.final).moveHistory.length, 1); assert.equal(row.final.view.players.filter(player => !player.active).length, 3);
      });
      row.start = await enter(viewer);
      expect('four-seat dots Replay keeps all four scoreboard seats at frame zero', () => {
        assert.equal(row.start.replay, true); assert.equal(row.start.players, 4);
        for (let side = 1; side <= 4; side++) assert.ok(row.start.ink.labels.includes(side + '号'));
        assert.equal(exits(row.start).length, 0);
      });
      await viewer.shot('dots-four-room-replay-start');
      if (row.start.replay) {
        await viewer.click('.replay-controls button[onclick="replayStep(1)"]'); row.end = await state(viewer);
        expect('dots room replay adds only real terminal exits at the final frame', () => {
          assert.equal(row.end.step, '1/1'); assert.deepEqual(row.end.board, row.final.board);
          for (const side of [2, 3, 4]) assert.ok(row.end.ink.labels.includes(side + '号 · 退出'));
          assert.ok(row.end.ink.labels.includes('1号'));
        });
        await viewer.shot('dots-four-room-replay-terminal'); row.restored = await exit(viewer);
        expect('dots physical Exit preserves four-seat terminal metadata', () => {
          assert.equal(row.restored.players, 4); assert.deepEqual(row.restored.view, row.final.view);
          assert.equal(exits(row.restored).length, 3);
        });
      }
    });

    await scenario('flight-historical-frame-excludes-future-view', pair, async row => {
      const { room, bySide } = await createRoom(pair, 'FLIGHT_CHESS'); row.room = room;
      const actor = bySide.get(await first.eval('currentTurn'));
      const legal = await actor.eval('({skip:rpgView.canSkip,move:rpgView.legalMoves?.[0]})');
      if (legal.skip) await actor.click('#pass-btn');
      else { assert.ok(legal.move); await actor.cell(legal.move.fromRow, legal.move.fromCol, 'center'); await actor.cell(legal.move.toRow, legal.move.toCol, 'center'); }
      await actionAck(pair, room, 1); await surrender(second); await finished(pair); row.final = await state(first);
      row.start = await enter(first);
      expect('Flight Chess historical frame zero renders both seats without future elimination', () => {
        assert.equal(row.start.replay, true); assert.equal(row.start.step, '0/1');
        assert.equal(exits(row.start).length, 0); assert.equal(pieces(row.start).length, 8);
      });
      await first.shot('flight-room-replay-start-desktop');
      if (row.start.replay) {
        await first.seek(true); row.end = await state(first);
        expect('Flight Chess final replay frame includes only the terminal active seat pieces', () => {
          assert.equal(row.end.step, '1/1'); assert.equal(exits(row.end).length, 1); assert.equal(pieces(row.end).length, 4);
        });
        await first.shot('flight-room-replay-terminal-desktop'); await exit(first);
      }
    });

    await scenario('gomoku-win-exit-and-next-empty-game', pair, async row => {
      const { room, bySide } = await createRoom(pair, 'GOMOKU'); row.room = room;
      const moves = [[7,3],[8,3],[7,4],[8,4],[7,5],[8,5],[7,6],[8,6],[7,7]];
      for (const [index, move] of moves.entries()) { await bySide.get(index % 2 + 1).cell(...move); await actionAck(pair, room, index + 1); }
      await finished(pair); const viewer = bySide.get(1); row.final = await state(viewer);
      expect('nine physical Gomoku moves produce a real five-stone winner line', () => {
        assert.equal(terminal(row.final).moveHistory.length, 9); assert.equal(row.final.winLine.length, 5);
        assert.deepEqual(row.final.lastMove, [7,7]); assert.equal(highlights(row.final).length, 5);
      });
      row.start = await enter(viewer);
      expect('Gomoku physical Replay opens an empty historical frame', () => {
        assert.equal(row.start.replay, true); assert.equal(row.start.step, '0/9'); assert.ok(row.start.board.flat().every(value => value === 0));
      });
      if (row.start.replay) {
        await viewer.seek(true); row.end = await state(viewer); await viewer.seek(false); row.beforeExit = await state(viewer); row.restored = await exit(viewer);
        expect('Gomoku physical Exit restores the real terminal board, latest move, and winner line', () => {
          assert.deepEqual(row.restored.board, row.final.board); assert.deepEqual(row.restored.lastMove, row.final.lastMove);
          assert.deepEqual(row.restored.winLine, row.final.winLine); assert.equal(highlights(row.restored).length, 5);
        });
        await viewer.shot('gomoku-room-replay-exit-desktop');
        await viewer.click('#restart-bar-restart');
      } else await viewer.click('#gameover-restart');
      const other = [...bySide.values()].find(page => page !== viewer); await other.click('#gameover-restart');
      await until(async () => (await Promise.all(pair.map(page => page.eval('gameState==="PLAYING"&&moveCount===0')))).every(Boolean), 'real two-player rematch');
      row.rematchStart = await Promise.all(pair.map(page => state(page)));
      await surrender(other); await finished(pair); row.emptyFinal = await state(viewer);
      row.emptyClients = await Promise.all(pair.map(page => state(page)));
      expect('Gomoku rematch and zero-action settlement show zero in both visible move counters', () => {
        for (const snapshot of [...row.rematchStart, ...row.emptyClients]) {
          assert.equal(snapshot.count, 0); assert.match(snapshot.countText, /[:：]\s*0\s*$/);
        }
      });
      expect('new empty Gomoku GAME_OVER replaces the prior nine-move replay history', () => {
        assert.deepEqual(terminal(row.emptyFinal).moveHistory, []); assert.deepEqual(row.emptyFinal.history, []);
      });
      row.emptyStart = await enter(viewer);
      expect('physical Replay after zero-action rematch opens 0/0 without stones from the previous game', () => {
        assert.equal(row.emptyStart.replay, true); assert.equal(row.emptyStart.step, '0/0');
        assert.deepEqual(row.emptyStart.history, []); assert.ok(row.emptyStart.board.flat().every(value => value === 0));
      });
      await viewer.shot('gomoku-rematch-zero-room-replay');
      if (row.emptyStart.replay) await exit(viewer);
    });

    await scenario('go-real-capture-and-pass-replay', pair, async row => {
      const { room, bySide } = await createRoom(pair, 'GO9'); row.room = room;
      for (const [index, move] of [[0,1],[0,0],[1,0]].entries()) {
        await bySide.get(index % 2 + 1).cell(...move); await actionAck(pair, room, index + 1);
      }
      row.live = await Promise.all(pair.map(page => state(page)));
      expect('both live Go browsers remove the white corner after a real three-move capture', () => {
        for (const snapshot of row.live) {
          assert.equal(snapshot.board[0][0], 0); assert.equal(snapshot.board[0][1], 1); assert.equal(snapshot.board[1][0], 1);
        }
      });
      await bySide.get(2).click('#pass-btn'); await actionAck(pair, room, 4);
      await bySide.get(1).click('#pass-btn'); await actionAck(pair, room, 5); await finished(pair);
      row.final = await state(second);
      expect('real Go terminal history contains three stones, one capture effect, and two PASS actions', () => {
        const over = terminal(row.final); assert.equal(over.moveHistory.length, 5); assert.equal(over.moveEffects.length, 5);
        assert.ok(over.moveEffects[2].some(effect => effect[0] === 0 && effect[1] === 0 && effect[2] === 0));
        assert.ok(over.moveHistory[3][0] < 0 && over.moveHistory[4][0] < 0); assert.equal(row.final.count, 5);
      });
      row.start = await enter(second);
      expect('physical Go Replay starts from the actual empty 0/5 board', () => {
        assert.equal(row.start.replay, true); assert.equal(row.start.step, '0/5'); assert.ok(row.start.board.flat().every(value => value === 0));
      });
      for (let step = 0; step < 2; step++) await second.click('.replay-controls button[onclick="replayStep(1)"]');
      row.beforeCapture = await state(second);
      expect('Go room replay frame two still contains the white corner before capture', () => {
        assert.equal(row.beforeCapture.step, '2/5'); assert.equal(row.beforeCapture.board[0][0], 2); assert.equal(row.beforeCapture.board[0][1], 1);
      });
      await second.click('.replay-controls button[onclick="replayStep(1)"]'); row.afterCapture = await state(second);
      expect('Go room replay frame three applies the real corner capture effect', () => {
        assert.equal(row.afterCapture.step, '3/5'); assert.equal(row.afterCapture.board[0][0], 0);
        assert.equal(row.afterCapture.board[0][1], 1); assert.equal(row.afterCapture.board[1][0], 1);
      });
      await second.shot('go-capture-room-third-mobile');
      await second.seek(true); row.afterPasses = await state(second);
      expect('Go room replay keeps the captured corner empty and clears last-move marking after both PASS actions', () => {
        assert.equal(row.afterPasses.step, '5/5'); assert.equal(row.afterPasses.lastMove, null); assert.equal(row.afterPasses.board[0][0], 0);
      });
      await second.shot('go-capture-room-pass-mobile'); row.restored = await exit(second);

      let summary;
      await until(async () => { summary = (await api('/api/games?gameType=GO9&limit=50')).find(record => record.roomId === room); return !!summary; }, 'actual Go archive available');
      row.archive = await api('/api/games/' + encodeURIComponent(summary.id));
      await second.eval('openRecordReplay(' + JSON.stringify(summary.id) + ',"GO9")');
      await until(() => second.eval('document.getElementById("replay-modal").classList.contains("show")&&rmMoves.length===5'), 'actual Go archive modal ready');
      const archiveState = () => second.eval('({index:rmIndex,step:document.getElementById("rm-step-text").textContent,ink:window.__roomArchiveInk})');
      for (let step = 0; step < 2; step++) await second.click('.replay-modal-ctrl button[onclick="rmStep(1)"]');
      row.archiveBefore = await archiveState();
      const cornerArcs = snapshot => snapshot.ink.arcs.filter(arc => Math.abs(arc.x - 34) < .01 && Math.abs(arc.y - 34) < .01 && Math.abs(arc.radius - 22) < .01);
      expect('actual public Go archive frame two renders the white corner before capture', () => {
        assert.equal(row.archiveBefore.step, '2/5'); assert.ok(cornerArcs(row.archiveBefore).length > 0);
      });
      await second.click('.replay-modal-ctrl button[onclick="rmStep(1)"]'); row.archiveAfter = await archiveState();
      expect('actual public Go archive frame three removes the captured corner from the canvas', () => {
        assert.equal(row.archiveAfter.step, '3/5'); assert.equal(cornerArcs(row.archiveAfter).length, 0);
      });
      await second.shot('go-capture-archive-third-mobile');
      await second.click('.replay-modal-head button[onclick="closeRecordReplay()"]');
    });

    evidence.failures = failures; save();
    assert.equal(failures.length, 0, 'room replay product regressions: ' + failures.join('; '));
  } finally {
    evidence.failures = failures; evidence.browserErrors = browser.errors; save();
    for (const page of pages) { try { await page.eval('if(ws)ws.close()'); } catch (_) {} }
    for (const context of contexts) { try { await browser.send('Target.disposeBrowserContext', { browserContextId: context }); } catch (_) {} }
    for (const page of pages) { const index = browser.pages.indexOf(page); if (index >= 0) browser.pages.splice(index, 1); }
  }
});

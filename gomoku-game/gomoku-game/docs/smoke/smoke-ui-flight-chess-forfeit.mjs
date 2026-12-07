// Real two-browser regression for a Flight Chess opponent leaving at terminal time.
// Uses the packaged isolated service and verifies GAME_OVER, reconnect sync, and the rendered page.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { writeFileSync } from 'node:fs';
import { withGameBrowser, until } from './lib/browser-harness.mjs';

await withGameBrowser('ui-flight-chess-forfeit', async ({ browser, app, ws, out, check, guest, api }) => {
  const contexts = [];
  const pages = [];
  const evidence = { scenarios: [], reconnect: null, archives: [], actionCounts: [] };
  const save = () => writeFileSync(join(out, 'flight-chess-forfeit-ui.json'), JSON.stringify(evidence, null, 2));

  class Page {
    constructor(session) { this.session = session; }
    send(method, params = {}) { return browser.send(method, params, this.session); }
    async eval(expression) {
      const result = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
      return result.result?.value;
    }
    async click(selector) {
      const point = await this.eval('(()=>{const e=document.querySelector(' + JSON.stringify(selector) + ');'
        + 'if(!e||!e.getClientRects().length||e.disabled)throw Error("Not clickable: "+' + JSON.stringify(selector) + ');'
        + 'e.scrollIntoView({block:"center"});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()');
      for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await this.send('Input.dispatchMouseEvent', {
        type, ...point, ...(type === 'mouseMoved' ? {} : { button: 'left', clickCount: 1 })
      });
    }
    async shot(name) {
      await this.send('Page.bringToFront');
      await this.eval('document.fonts.ready.then(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))');
      const result = await this.send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(join(out, 'shots', name + '.png'), Buffer.from(result.data, 'base64'));
    }
  }

  async function open(name, width) {
    const identity = await guest();
    const context = await browser.send('Target.createBrowserContext');
    contexts.push(context.browserContextId);
    const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank', browserContextId: context.browserContextId });
    browser.targets.push(targetId);
    const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
    const page = new Page(sessionId);
    pages.push(page);
    browser.pages.push(page);
    await page.send('Runtime.enable');
    await page.send('Page.enable');
    await page.send('Emulation.setDeviceMetricsOverride', {
      width, height: width < 600 ? 844 : 1000, deviceScaleFactor: 1, mobile: width < 600
    });
    const source = 'localStorage.setItem("gomoku_guest",' + JSON.stringify(identity.token) + ');'
      + 'localStorage.setItem("gomoku_onboarded","1");window.__flightFrames=[];window.__flightSent=[];window.__moveFrames=[];'
      + 'const flightSeen=new WeakSet();const flightSend=WebSocket.prototype.send;'
      + 'WebSocket.prototype.send=function(raw){if(!flightSeen.has(this)){flightSeen.add(this);this.addEventListener("message",event=>{'
      + 'try{const m=JSON.parse(event.data);if(m.type==="GAME_MOVE"){const d=JSON.parse(m.data||"{}");window.__moveFrames.push({roomId:m.roomId,row:m.row,col:m.col,seq:m.moveSeq,count:d.moveCount});return;}if(m.type!=="GAME_OVER"&&m.type!=="GAME_SYNC")return;'
      + 'const d=JSON.parse(m.data||"{}");const over=m.type==="GAME_OVER"?m:d.gameOver;'
      + 'const od=over?JSON.parse(over.data||"{}"):{};window.__flightFrames.push({type:m.type,state:d.state||null,'
      + 'gameType:m.type==="GAME_OVER"?m.gameType:d.gameType||null,view:d.view||null,finishReason:od.finishReason||null,'
      + 'winningSides:od.winningSides||[],gameOverView:od.view||null});}catch(_){}});}'
      + 'try{const m=JSON.parse(raw);if(m.type==="RECONNECT"||m.type==="JOIN")window.__flightSent.push({type:m.type,hasSession:typeof m.sessionId==="string"&&m.sessionId.length>0});}catch(_){}'
      + 'return flightSend.call(this,raw);};';
    await page.send('Page.addScriptToEvaluateOnNewDocument', { source });
    await page.send('Page.navigate', { url: app });
    await until(() => page.eval('typeof joinGame==="function"&&restoreAccountDone'), name + ': application scripts ready');
    await page.eval('document.getElementById("ws-url").value=' + JSON.stringify(ws)
      + ';document.getElementById("player-name").value=' + JSON.stringify(name));
    await page.click('#join-button');
    await until(() => page.eval('gameState==="LOBBY"&&ws&&ws.readyState===WebSocket.OPEN'), name + ': connected lobby');
    return page;
  }

  async function pageState(page) {
    return page.eval('(()=>({state:gameState,gameType:currentGameType,side:myStone,moveCount,moveSeq,overlay:'
      + 'document.getElementById("gameover-overlay").classList.contains("show"),pageWidth:innerWidth,'
      + 'viewportHeight:innerHeight,pageScrollTop:window.scrollY,overlayScrollTop:document.getElementById("gameover-overlay").scrollTop,'
      + 'resultTop:document.getElementById("gameover-result").getBoundingClientRect().top,'
      + 'resultBottom:document.getElementById("gameover-result").getBoundingClientRect().bottom,'
      + 'overlayTop:document.getElementById("gameover-overlay").getBoundingClientRect().top,'
      + 'overlayBottom:document.getElementById("gameover-overlay").getBoundingClientRect().bottom,'
      + 'overlayParentTop:document.getElementById("gameover-overlay").parentElement.getBoundingClientRect().top,'
      + 'pageScroll:document.documentElement.scrollWidth,buttons:[...document.querySelectorAll("#gameover-overlay .gameover-btns button")]'
      + '.filter(e=>e.getClientRects().length).map(e=>({label:e.textContent,height:e.getBoundingClientRect().height})),'
      + 'view:rpgView?{over:rpgView.over,winner:rpgView.winner,players:rpgView.players?.map(p=>({side:p.side,eliminated:p.eliminated,positions:p.positions}))}:null,'
      + 'frames:window.__flightFrames,sent:window.__flightSent}))()');
  }

  async function archiveFor(room, type) {
    let record;
    await until(async () => {
      record = (await api('/api/games?gameType=' + type + '&limit=50')).find(item => item.roomId === room);
      return !!record;
    }, type + ': public archived game');
    return { summary: record, detail: await api('/api/games/' + encodeURIComponent(record.id)) };
  }

  async function observeReplay(page) {
    await page.eval('(()=>{if(window.__flightInkInstalled)return;window.__flightInkInstalled=true;window.__flightInk={labels:[],pieces:[]};'
      + 'const text=CanvasRenderingContext2D.prototype.fillText,arc=CanvasRenderingContext2D.prototype.arc;'
      + 'CanvasRenderingContext2D.prototype.fillText=function(value,...args){if(this.canvas.id==="rm-canvas")window.__flightInk.labels.push(String(value));return text.call(this,value,...args);};'
      + 'CanvasRenderingContext2D.prototype.arc=function(x,y,radius,...args){if(this.canvas.id==="rm-canvas"&&Math.abs(radius-8.4)<.01)window.__flightInk.pieces.push({color:this.fillStyle,x,y});return arc.call(this,x,y,radius,...args);};})()');
  }

  async function showArchive(page, id, type) {
    await observeReplay(page);
    await page.eval('document.getElementById("gameover-overlay").classList.remove("show");window.__flightInk={labels:[],pieces:[]};openRecordReplay('
      + JSON.stringify(id) + ',' + JSON.stringify(type) + ')');
    await until(() => page.eval('document.getElementById("replay-modal").classList.contains("show")'), type + ': visible record replay');
  }

  async function replayState(page) {
    return page.eval('(()=>{const box=document.querySelector(".replay-modal-box").getBoundingClientRect(),canvas=document.getElementById("rm-canvas");return {'
      + 'title:document.getElementById("rm-title").textContent,sub:document.getElementById("rm-sub").textContent,step:document.getElementById("rm-step-text").textContent,'
      + 'controls:[...document.querySelectorAll(".replay-modal-ctrl button,.replay-modal-ctrl input")].map(e=>e.disabled),'
      + 'head:[...document.querySelectorAll(".replay-modal-head button")].map(e=>({label:e.textContent,disabled:e.disabled,visible:!!e.getClientRects().length})),'
      + 'canvas:canvas.style.display,log:document.getElementById("rm-rpg-log").style.display,playing:rmPlaying,index:rmIndex,count:rmMoves.length,'
      + 'left:box.left,right:box.right,top:box.top,bottom:box.bottom,width:innerWidth,height:innerHeight,scrollWidth:document.documentElement.scrollWidth,ink:window.__flightInk};})()');
  }

  async function redraw(page, index) {
    await page.eval('window.__flightInk={labels:[],pieces:[]};rmSeek(' + index + ')');
    return replayState(page);
  }

  function assertPieces(state, activeSides, label) {
    const colors = ['#e74c3c', '#f1c40f', '#3498db', '#2ecc71'];
    const actual = state.ink.pieces.map(piece => piece.color);
    assert.equal(actual.length, activeSides.length * 4, label + ': rendered piece count');
    for (const [index, color] of colors.entries()) assert.equal(actual.filter(value => value === color).length,
      activeSides.includes(index + 1) ? 4 : 0, label + ': side ' + (index + 1));
  }

  async function createPair(first, second, type) {
    await first.eval('selectedGameType=' + JSON.stringify(type) + ';updatePlayerCountSelector();document.getElementById("room-player-count").value="2";createRoom()');
    await until(() => first.eval('gameState==="WAITING"&&!!roomId'), type + ': create private pair');
    const room = await first.eval('roomId');
    await second.eval('joinSpecificRoom(' + JSON.stringify(room) + ',' + JSON.stringify(type) + ')');
    await until(async () => (await Promise.all([first, second].map(page => page.eval('gameState==="PLAYING"&&currentGameType===' + JSON.stringify(type))))).every(Boolean), type + ': paired');
    return room;
  }

  async function resign(page, other) {
    await page.click('#surrender-btn');
    await until(() => page.eval('document.getElementById("confirm-dialog").classList.contains("show")'), 'surrender dialog');
    await page.click('#confirm-ok');
    await until(async () => (await Promise.all([page, other].map(item => item.eval('gameState==="OVER"')))).every(Boolean), 'pair finished');
  }

  async function returnPairToLobby(pair) {
    await Promise.all(pair.map(page => page.eval('leaveRoom()')));
    await until(async () => (await Promise.all(pair.map(page => page.eval('gameState==="LOBBY"')))).every(Boolean), 'finished pair returned to lobby');
  }

  async function expectActionCounts(pair, room, expected, kind) {
    await until(async () => (await Promise.all(pair.map(page => page.eval('window.__moveFrames.some(frame=>frame.roomId==='
      + JSON.stringify(room) + '&&frame.seq===' + expected + ')')))).every(Boolean), kind + ': server frame acknowledged');
    const states = await Promise.all(pair.map(page => page.eval('({side:myStone,count:moveCount,seq:moveSeq,text:document.getElementById("move-count").textContent,'
      + 'frame:window.__moveFrames.filter(frame=>frame.roomId===' + JSON.stringify(room) + ').at(-1)})')));
    evidence.actionCounts.push({ roomId: room, kind, expected, states }); save();
    for (const state of states) {
      assert.equal(state.frame.seq, expected, kind + ': authoritative server sequence');
      assert.equal(state.frame.count, expected, kind + ': authoritative server move count');
      assert.equal(state.count, expected, kind + ': both clients display the real history count');
      assert.equal(state.seq, expected, kind + ': both clients retain the server sequence');
      assert.equal(state.text.split(':').at(-1).trim(), String(expected), kind + ': rendered count');
    }
    return states;
  }

  try {
    const survivor = await open('飞行棋留场席', 1280);
    const quitter = await open('飞行棋退出席', 390);
    await survivor.eval('selectedGameType="FLIGHT_CHESS";updatePlayerCountSelector();createRoom();');
    await until(() => survivor.eval('gameState==="WAITING"&&!!roomId'), 'private two-seat Flight Chess room');
    const roomCode = await survivor.eval('roomId');
    await quitter.eval('selectedGameType="FLIGHT_CHESS";updatePlayerCountSelector();'
      + 'document.getElementById("join-code").value=' + JSON.stringify(roomCode) + ';joinByCode();');
    await until(async () => (await Promise.all([survivor, quitter].map(page => page.eval(
      'gameState==="PLAYING"&&currentGameType==="FLIGHT_CHESS"&&rpgView?.players?.length===2')))).every(Boolean),
    'both real browsers entered Flight Chess');

    const before = await Promise.all([survivor, quitter].map(page => pageState(page)));
    assert.equal(before[0].gameType, 'FLIGHT_CHESS');
    assert.equal(before[1].gameType, 'FLIGHT_CHESS');
    assert.ok(before.every(state => state.view && state.view.players.every(player => player.eliminated === false)));
    const survivorSide = before[0].side, quitterSide = before[1].side;
    await quitter.click('#surrender-btn');
    await until(() => quitter.eval('document.getElementById("confirm-dialog").classList.contains("show")'),
      'visible surrender confirmation');
    await quitter.click('#confirm-ok');
    await until(async () => (await Promise.all([survivor, quitter].map(page => page.eval(
      'gameState==="OVER"&&document.getElementById("gameover-overlay").classList.contains("show")'
      + '&&rpgView?.over===true&&rpgView?.players?.some(p=>p.eliminated)')))).every(Boolean),
    'both real browsers received terminal Flight Chess state');

    const settled = await Promise.all([survivor, quitter].map(pageState));
    for (const state of settled) {
      assert.equal(state.gameType, 'FLIGHT_CHESS');
      assert.equal(state.overlay, true);
      assert.equal(state.view.over, true);
      assert.equal(state.view.players.find(player => player.side === survivorSide).eliminated, false);
      assert.equal(state.view.players.find(player => player.side === quitterSide).eliminated, true);
      const terminal = state.frames.filter(frame => frame.type === 'GAME_OVER');
      assert.equal(terminal.length, 1);
      assert.equal(terminal[0].gameType, 'FLIGHT_CHESS');
      assert.equal(terminal[0].finishReason, 'SURRENDER');
      assert.ok(terminal[0].winningSides.includes(survivorSide));
      assert.equal(terminal[0].view?.over, true);
      assert.equal(terminal[0].view.players.find(player => player.side === quitterSide).eliminated, true);
      assert.deepEqual(state.view.players.map(player => player.eliminated),
        terminal[0].view.players.map(player => player.eliminated));
    }
    assert.equal(settled[0].moveCount, before[0].moveCount, 'surrender must not add a fake move');
    assert.equal(settled[0].moveSeq, before[0].moveSeq, 'surrender must not advance the move sequence');
    assert.equal(settled[1].pageWidth, 390);
    assert.ok(settled[1].pageScroll <= 391, 'mobile settlement should not overflow horizontally');
    assert.ok(settled[1].resultTop >= 0 && settled[1].resultBottom <= settled[1].viewportHeight,
      'mobile settlement result should be fully visible without scrolling the page: '
      + JSON.stringify({ pageScrollTop: settled[1].pageScrollTop, overlayScrollTop: settled[1].overlayScrollTop,
        resultTop: settled[1].resultTop, resultBottom: settled[1].resultBottom, viewportHeight: settled[1].viewportHeight,
        overlayTop: settled[1].overlayTop, overlayBottom: settled[1].overlayBottom, overlayParentTop: settled[1].overlayParentTop }));
    assert.ok(settled[1].overlayTop >= -1 && settled[1].overlayTop <= 1
      && settled[1].overlayBottom >= settled[1].viewportHeight - 1,
    'mobile settlement overlay should cover the viewport');
    check('390px settlement title stays visible and overlay covers the viewport', true);
    assert.ok(settled[1].buttons.length >= 2 && settled[1].buttons.every(button => button.height >= 44),
      'mobile settlement buttons should remain touch-sized');
    await survivor.shot('flight-chess-forfeit-desktop');
    await quitter.shot('flight-chess-forfeit-mobile');
    check('real surrender sends final public seat state to both settlement screens', true);
    check('forfeit does not create a fake move or sequence increment', true);
    check('390px settlement fits the viewport and keeps usable actions', true);

    await survivor.eval('ws.close()');
    await until(async () => {
      const state = await pageState(survivor);
      return state.state === 'OVER' && state.overlay && state.view?.over === true
        && state.frames.some(frame => frame.type === 'GAME_SYNC' && frame.state === 'FINISHED'
          && frame.view?.over === true && frame.gameOverView?.over === true);
    }, 'real terminal reconnect restores the final view', 25000);
    const recovered = await pageState(survivor);
    const sync = recovered.frames.filter(frame => frame.type === 'GAME_SYNC' && frame.state === 'FINISHED');
    assert.ok(sync.length >= 1);
    assert.equal(sync[sync.length - 1].view.players.find(player => player.side === quitterSide).eliminated, true);
    assert.equal(sync[sync.length - 1].gameOverView.players.find(player => player.side === quitterSide).eliminated, true);
    assert.ok(recovered.sent.some(frame => frame.type === 'RECONNECT' && frame.hasSession));
    evidence.reconnect = { state: recovered.state, gameType: recovered.gameType, frames: sync.length,
      survivorEliminated: recovered.view.players.find(player => player.side === survivorSide).eliminated,
      quitterEliminated: recovered.view.players.find(player => player.side === quitterSide).eliminated,
      reconnectedWithSession: true };
    evidence.scenarios.push({ before: before.map(state => ({ side: state.side, moveCount: state.moveCount, moveSeq: state.moveSeq })),
      after: settled.map(state => ({ side: state.side, eliminated: state.view.players.map(player => player.eliminated),
        moveCount: state.moveCount, moveSeq: state.moveSeq, viewport: state.pageWidth, scrollWidth: state.pageScroll,
        pageScrollTop: state.pageScrollTop, overlayScrollTop: state.overlayScrollTop,
        resultTop: state.resultTop, resultBottom: state.resultBottom, viewportHeight: state.viewportHeight,
        overlayTop: state.overlayTop, overlayBottom: state.overlayBottom })) });
    save();
    check('real WebSocket reconnect restores GAME_SYNC and cached GAME_OVER with eliminated seat', true);

    const empty = await archiveFor(roomCode, 'FLIGHT_CHESS');
    for (const value of [empty.summary, empty.detail]) {
      assert.equal(value.moveCount, 0);
      assert.deepEqual(value.terminalInactiveSides, [quitterSide]);
    }
    assert.deepEqual(empty.detail.moveHistory, []);
    check('real zero-action Flight Chess list and detail retain only public inactive-seat metadata', true);
    const colors = ['#e74c3c', '#f1c40f', '#3498db', '#2ecc71'];
    for (const [index, page] of [survivor, quitter].entries()) {
      await showArchive(page, empty.detail.id, 'FLIGHT_CHESS');
      const state = await replayState(page);
      assert.match(state.title, /飞行棋.*复盘/);
      assert.match(state.sub, /首次行动前结束/);
      assert.ok(state.sub.includes(empty.detail.reason), 'replay preserves the archived score summary');
      assert.match(state.sub, /WIN/); assert.match(state.sub, /LOSE/);
      assert.equal(state.step, '0/0');
      assert.ok(state.controls.length === 4 && state.controls.every(Boolean));
      assert.ok(state.head.every(button => !button.disabled && button.visible));
      assert.equal(state.canvas, ''); assert.equal(state.log, 'none');
      assertPieces(state, [survivorSide], 'zero-action archive');
      assert.ok(state.ink.labels.some(text => text.includes('退出')));
      assert.ok(state.ink.labels.some(text => text.includes('复盘')));
      assert.ok(state.left >= 0 && state.right <= state.width + 1 && state.scrollWidth <= state.width + 1);
      assert.ok(state.top >= 0 && state.bottom <= state.height + 1);
      await page.eval('rmTogglePlay()'); assert.equal((await replayState(page)).playing, false);
      await page.shot('flight-chess-zero-archive-' + (index ? 'mobile' : 'desktop'));
      await page.click('.replay-modal-head button:last-child');
      assert.equal(await page.eval('document.getElementById("replay-modal").classList.contains("show")'), false);
      check((index ? '390px' : 'desktop') + ' zero-action record shows result, inactive controls and final public board', true);
    }
    evidence.archives.push({ kind: 'real-zero-action', id: empty.detail.id, roomId: roomCode, moveCount: 0, inactive: empty.detail.terminalInactiveSides });
    save();

    await returnPairToLobby([survivor, quitter]);
    const goRoom = await createPair(survivor, quitter, 'GO9');
    const goBySide = new Map(await Promise.all([survivor, quitter].map(async page => [await page.eval('myStone'), page])));
    await goBySide.get(1).eval('sendMove(0,0)');
    await expectActionCounts([survivor, quitter], goRoom, 1, 'GO9 first stone');
    await goBySide.get(2).eval('sendMove(8,8)');
    await expectActionCounts([survivor, quitter], goRoom, 2, 'GO9 second stone');
    check('real GO9 normal moves keep both counters and rendered labels equal to server history', true);
    await goBySide.get(1).eval('sendPass()');
    await until(() => quitter.eval('window.__moveFrames.some(frame=>frame.roomId===' + JSON.stringify(goRoom) + '&&frame.seq===3)'), 'GO9 first PASS server receipt');
    await quitter.shot('go9-first-pass-mobile');
    await expectActionCounts([survivor, quitter], goRoom, 3, 'GO9 first PASS');
    check('real GO9 PASS increments both visible counters exactly once', true);
    await goBySide.get(2).eval('sendPass()');
    await expectActionCounts([survivor, quitter], goRoom, 4, 'GO9 terminal PASS');
    await until(async () => (await Promise.all([survivor, quitter].map(page => page.eval('gameState==="OVER"')))).every(Boolean), 'two consecutive real GO9 passes end the game');
    const goArchive = await archiveFor(goRoom, 'GO9');
    assert.equal(goArchive.detail.moveCount, 4); assert.equal(goArchive.detail.moveHistory.length, 4); assert.equal(goArchive.detail.moveEffects.length, 4);
    assert.deepEqual(goArchive.detail.moveHistory.slice(2).map(move => move.slice(0, 2)), [[-2, -2], [-2, -2]]);
    check('GO9 consecutive PASS settlement and archive retain exactly four real actions', true);
    evidence.archives.push({ kind: 'real-go-pass', roomId: goRoom, id: goArchive.detail.id, moveCount: 4, passCount: 2 }); save();
    await returnPairToLobby([survivor, quitter]);
    const movingFirst = survivor, movingQuit = quitter;
    const movingRoom = await createPair(movingFirst, movingQuit, 'FLIGHT_CHESS');
    const movingQuitSide = await movingQuit.eval('myStone');
    const bySide = new Map(await Promise.all([movingFirst, movingQuit].map(async page => [await page.eval('myStone'), page])));
    let launched = false;
    for (let action = 0; action < 96; action++) {
      const frame = await movingFirst.eval('({turn:currentTurn,seq:moveSeq,players:rpgView.players})');
      if (frame.players.find(player => player.side === movingQuitSide).positions.some(position => position > 0)) { launched = true; break; }
      const actor = bySide.get(frame.turn); assert.ok(actor, 'real current participant');
      await until(() => actor.eval('currentTurn===myStone&&(rpgView.canSkip||rpgView.legalMoves?.length>0)'), 'legal Flight Chess action ready');
      await actor.eval('(()=>{if(rpgView.canSkip){sendPass();return;}const move=rpgView.legalMoves[0];sendMove(move.toRow,move.toCol,move.fromRow,move.fromCol);})()');
      await until(async () => (await Promise.all([movingFirst, movingQuit].map(page => page.eval('moveSeq>' + frame.seq)))).every(Boolean), 'real move sequence acknowledged');
      await expectActionCounts([movingFirst, movingQuit], movingRoom, frame.seq + 1, 'Flight Chess action');
    }
    assert.ok(launched, 'quitting player must launch a real piece before resigning');
    const actualMoves = await movingFirst.eval('moveSeq');
    assert.ok(actualMoves > 0);
    check('real Flight Chess PASS and piece moves keep both visible counters aligned with server history', true);
    await resign(movingQuit, movingFirst);
    const moved = await archiveFor(movingRoom, 'FLIGHT_CHESS');
    assert.equal(moved.detail.moveCount, actualMoves); assert.equal(moved.detail.moveHistory.length, actualMoves);
    assert.equal(moved.detail.moveEffects.length, actualMoves);
    assert.deepEqual(moved.detail.terminalInactiveSides, [movingQuitSide]);
    check('real legal Flight Chess moves and forfeit archive retain aligned history without fake actions', true);
    await showArchive(movingQuit, moved.detail.id, 'FLIGHT_CHESS');
    let state = await redraw(movingQuit, 0);
    assert.equal(state.step, '0/' + actualMoves); assert.ok(state.controls.every(value => !value));
    assertPieces(state, [1, 2], 'initial replay frame');
    assert.ok(!state.ink.labels.some(text => text.includes('退出')));
    state = await redraw(movingQuit, actualMoves - 1);
    assert.ok(!state.ink.labels.some(text => text.includes('退出')));
    check('nonterminal Flight Chess archive frames show historical seats without future exit markers', true);
    state = await redraw(movingQuit, actualMoves);
    assert.equal(state.step, actualMoves + '/' + actualMoves);
    assert.ok(state.ink.labels.some(text => text.includes('退出')));
    assertPieces(state, [movingQuitSide === 1 ? 2 : 1], 'terminal replay frame');
    assert.equal(state.ink.pieces.filter(piece => piece.color === colors[movingQuitSide - 1]).length, 0);
    await movingQuit.shot('flight-chess-moved-archive-final-mobile');
    check('390px real Flight Chess archive final frame removes quitter pieces from base and track', true);
    const legacy = { ...moved.detail }; delete legacy.terminalInactiveSides;
    await movingQuit.eval('window.__legacyFlight=' + JSON.stringify(legacy) + ';window.__flightNativeFetch=window.fetch.bind(window);'
      + 'window.fetch=(url,...args)=>String(url).endsWith("/api/games/LEGACY-FLIGHT")?Promise.resolve(new Response(JSON.stringify(window.__legacyFlight),{status:200})):window.__flightNativeFetch(url,...args);closeRecordReplay()');
    await showArchive(movingQuit, 'LEGACY-FLIGHT', 'FLIGHT_CHESS');
    state = await redraw(movingQuit, actualMoves);
    assert.ok(!state.ink.labels.some(text => text.includes('退出')));
    assertPieces(state, [1, 2], 'legacy fixture');
    await movingQuit.eval('window.fetch=window.__flightNativeFetch;closeRecordReplay()');
    check('legacy archive fixture without exit metadata still plays and does not invent exits', true);
    evidence.archives.push({ kind: 'real-moves', id: moved.detail.id, roomId: movingRoom, moveCount: actualMoves, inactive: moved.detail.terminalInactiveSides, realLaunch: true, legacyFixtureChecked: true });
    save();

    await returnPairToLobby([survivor, quitter]);
    const htmlFirst = survivor, htmlQuit = quitter;
    const htmlRoom = await createPair(htmlFirst, htmlQuit, 'RPG');
    await resign(htmlQuit, htmlFirst);
    const html = await archiveFor(htmlRoom, 'RPG');
    assert.equal(html.detail.moveCount, 0); assert.deepEqual(html.detail.moveHistory, []);
    await showArchive(htmlQuit, html.detail.id, 'RPG');
    state = await replayState(htmlQuit);
    assert.match(state.title, /回合制对战.*复盘/); assert.match(state.sub, /首次行动前结束/);
    assert.match(state.sub, /WIN/); assert.match(state.sub, /LOSE/);
    assert.equal(state.canvas, 'none'); assert.equal(state.log, 'none'); assert.equal(state.step, '0/0');
    assert.ok(state.controls.every(Boolean)); assert.ok(state.head.every(button => !button.disabled && button.visible));
    assert.ok(state.left >= 0 && state.right <= 391 && state.scrollWidth <= 391);
    await htmlQuit.shot('rpg-zero-archive-mobile');
    await htmlQuit.click('.replay-modal-head button:last-child');
    check('390px real zero-action HTML archive explains the result without an empty action log', true);
    evidence.archives.push({ kind: 'real-html-zero-action', id: html.detail.id, roomId: htmlRoom, gameType: 'RPG', moveCount: 0 });
    save();
  } finally {
    for (const page of pages) { try { await page.eval('if(ws)ws.close()'); } catch (_) {} }
    for (const context of contexts) { try { await browser.send('Target.disposeBrowserContext', { browserContextId: context }); } catch (_) {} }
    for (const page of pages) { const index = browser.pages.indexOf(page); if (index >= 0) browser.pages.splice(index, 1); }
  }
});

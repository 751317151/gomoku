// Real isolated packaged server, distinct identities, native UI and persisted games.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { withGameBrowser, until } from './lib/browser-harness.mjs';

await withGameBrowser('ui-blackjack', async ({ browser, ws, guest, api, out, check }) => {
  const peers = [];
  const a = await browser.page((await guest()).token); await a.login('点数验收甲');
  const watcher = await browser.page((await guest()).token); await watcher.login('牌桌观察员');
  async function peer(room, index) {
    const socket = new WebSocket(ws), p = { socket, messages: [], syncs: 0 };
    peers.push(p);
    p.receive = event => {
      const m = JSON.parse(String(event.data)); p.messages.push(m);
      let d = {}; try { d = JSON.parse(m.data || '{}'); } catch {}
      if (['GAME_START', 'GAME_SYNC'].includes(m.type) && m.stone) p.side = m.stone;
      if (m.sessionId) p.session = m.sessionId;
      if (d.view || d.roomData?.view) p.view = d.view || d.roomData.view;
      if (d.actionVersion || d.roomData?.actionVersion) p.version = d.actionVersion || d.roomData.actionVersion;
      if (m.type === 'GAME_SYNC') p.syncs++;
      if (m.type === 'GAME_OVER') p.result = d;
    };
    socket.onmessage = p.receive;
    await new Promise((ok, bad) => { socket.onopen = ok; socket.onerror = bad; });
    p.send = message => p.socket.send(JSON.stringify(message));
    p.timer = setInterval(() => { if (p.socket.readyState === 1) p.send({ type: 'PING' }); }, 15000);
    p.token = (await guest()).token;
    p.send({ type: 'JOIN', gameType: 'BLACKJACK', roomId: room, playerName: '点数牌手' + index, guestToken: p.token });
    await until(() => p.messages.some(m => ['WAITING', 'GAME_START'].includes(m.type)), '真实身份加入');
    return p;
  }
  async function leave(page) {
    await page.eval('leaveRoom();true'); await until(() => page.eval('gameState==="LOBBY"'), '回到大厅');
  }
  async function create(count) {
    await a.eval('selectedGameType="BLACKJACK";updatePlayerCountSelector();document.getElementById("room-player-count").value=' + JSON.stringify(String(count)) + ';true');
    await a.click('button[onclick="createRoom()"]');
    await until(() => a.eval('gameState==="WAITING"&&matchRosterRoomId===roomId'), '私人21点牌桌');
    const room = await a.eval('roomId'), table = [];
    for (let index = 1; index < count; index++) table.push(await peer(room, index));
    await until(() => a.eval('rpgView?.kind==="BLACKJACK"&&["PLAYING","OVER"].includes(gameState)'), '全桌开局');
    return { room, table };
  }
  async function finish(table) {
    for (let guard = 0; guard < 40; guard++) {
      const v = await a.eval('rpgView'); if (v.over) return;
      const own = await a.eval('myStone');
      if (v.turn === own) await a.click('#bj-stand');
      else {
        const p = table.find(p => p.side === v.turn);
        await until(() => p?.view?.turn === v.turn && p.version, '行动者快照就绪');
        p.send({ type: 'MOVE', action: 1, actionVersion: p.version });
      }
      await until(() => a.eval('rpgView.over||rpgView.turn!==' + v.turn), '下席行动或终局');
    }
    throw Error('牌桌未能自然结束');
  }
  async function record(room, finalView) {
    const recent = await api('/api/games?gameType=BLACKJACK&limit=20'), summary = recent.find(r => r.roomId === room);
    check('自然对局进入历史记录 ' + room, !!summary);
    const detail = await api('/api/games/' + encodeURIComponent(summary.id));
    check('每席记录与权威胜平负一致且不计排位', !detail.ranked && detail.participants.every(p => p.result === ({ '-1': 'LOSE', 0: 'DRAW', 1: 'WIN' })[finalView.players.find(v => v.side === p.side).result] && p.eloChange === 0));
    check('公开存档保存21点独立复盘快照', detail.blackjackReplay?.playerHands?.length === detail.participants.length
      && detail.blackjackReplay.playerHands.every(hand => Array.isArray(hand) && hand.length === 2)
      && detail.blackjackReplay.dealerInitial?.length === 2
      && detail.blackjackReplay.dealerFinal?.length >= 2);
    const file = join(out, 'data/games', detail.id + '.json');
    await until(() => existsSync(file), '实际对局文件写入');
    const disk = JSON.parse(readFileSync(file, 'utf8'));
    const publicParticipants = rows => (rows || []).map(({ playerId, identityId, ...publicFields }) => publicFields);
    check('磁盘保存同一棋谱、效果与每席结果', JSON.stringify(disk.moveHistory) === JSON.stringify(detail.moveHistory)
      && JSON.stringify(publicParticipants(disk.participants)) === JSON.stringify(publicParticipants(detail.participants))
      && JSON.stringify(disk.blackjackReplay) === JSON.stringify(detail.blackjackReplay)
      && disk.moveEffects.length === detail.moveHistory.length);
    return detail;
  }
  try {
    // Natural blackjack auto-stands; complete and retry rather than modifying cards.
    let first;
    for (let retry = 0; retry < 8; retry++) {
      first = await create(4);
      if (await a.eval('rpgView.canHit')) break;
      await finish(first.table); await leave(a);
    }
    check('真人首席存在合法行动', await a.eval('blackjackReady()'));
    const { room, table } = first;
    await watcher.eval('send({type:"SPECTATE",roomId:' + JSON.stringify(room) + ',playerName:"牌桌观察员"});true');
    await until(() => watcher.eval('gameState==="SPECTATING"&&rpgView?.kind==="BLACKJACK"'), '真实观战入桌');
    check('庄家暗牌不含点数花色或软点数信息', await a.eval('rpgView.dealerTotal==null&&rpgView.dealerSoft==null&&!rpgView.dealerBlackjack&&JSON.stringify(rpgView.dealer[1])===JSON.stringify({hidden:true,label:"?"})')
      && table.every(p => p.view.dealerTotal == null && p.view.dealer[1].hidden));
    check('观众与非行动席位不能操作', await watcher.eval('!rpgView.canHit&&document.getElementById("bj-hit").disabled&&document.getElementById("bj-stand").disabled') && table.every(p => !p.view.canHit));
    check('桌面观战牌桌保持多列宽度', await watcher.eval('document.getElementById("blackjack-panel").getBoundingClientRect().width>=450&&getComputedStyle(document.getElementById("bj-players")).gridTemplateColumns.split(" ").length>=2'));
    await a.click('.bj-help summary');
    check('原生规则展开解释软点数与天然优先', await a.eval('document.querySelector(".bj-help").open&&document.querySelector(".bj-help").textContent.includes("胜过补牌得到的 21 点")'));
    for (const width of [1280, 390, 320]) {
      await a.viewport(width); await a.eval('document.getElementById("bj-status").scrollIntoView({block:"start"});true');
      const layout = await a.eval('(()=>{const p=document.getElementById("blackjack-panel"),r=p.getBoundingClientRect();return {width:innerWidth,page:document.documentElement.scrollWidth,left:r.left,right:r.right,overflow:p.scrollWidth>p.clientWidth+1,short:[...p.querySelectorAll("button,summary")].some(e=>e.getClientRects().length&&e.getBoundingClientRect().height<44)};})()');
      check(width + 'px牌桌无横向溢出且按钮至少44px', layout.page <= width + 1 && layout.left >= 0 && layout.right <= width + 1 && !layout.overflow && !layout.short, layout);
      await a.shot('table-' + width);
    }
    await a.viewport(1280);
    await a.eval('window.__send=send;window.__held=[];send=function(m){if(m.type==="MOVE")window.__held.push({...m,actionVersion});else window.__send(m);};true');
    await a.eval('document.getElementById("bj-hit").focus();true'); await a.key(' ', 'Space', 32);
    await a.eval('submitBlackjackAction(0);submitBlackjackAction(1);true');
    check('键盘要牌与快速连点只生成一个请求', await a.eval('window.__held.length===1&&blackjackPending.action===0&&document.getElementById("bj-hit").disabled&&document.getElementById("bj-stand").disabled'));
    await until(() => a.eval('blackjackPending?.timedOut'), '真实六秒未确认', 9500);
    check('无确认只允许重试同一动作', await a.eval('!document.getElementById("bj-hit").disabled&&document.getElementById("bj-stand").disabled&&document.getElementById("bj-hint").textContent.includes("不能改选")'));
    await a.click('#bj-hit');
    check('重试保留同一操作与版本', await a.eval('window.__held.length===2&&JSON.stringify(window.__held[0])===JSON.stringify(window.__held[1])'));
    const cardsBefore = await a.eval('rpgView.players.find(p=>p.side===myStone).cards.length');
    await a.eval('send=window.__send;window.__held.forEach(m=>ws.send(JSON.stringify(m)));true');
    await until(() => a.eval('blackjackPending===null&&rpgView.players.find(p=>p.side===myStone).cards.length===3'), '原请求与重复请求确认');
    check('重复到达只多发一张牌', cardsBefore === 2 && await a.eval('moveSeq===1&&rpgView.players.find(p=>p.side===myStone).cards.length===3'));
    await finish(table);
    await until(() => watcher.eval('gameState==="OVER"&&rpgView.over'), '观众收到最终揭牌');
    await until(() => table.every(p => p.result?.view?.over), '四席各连接收到终局');
    const final = await a.eval('rpgView');
    check('四席终局完整公开庄家且关闭动作', final.players.length === 4 && final.dealer.every(c => !c.hidden) && !final.canHit && table.every(p => p.result?.view?.over));
    const outcome = await a.eval('({actual:document.getElementById("gameover-result").textContent.split(" ").join(""),expected:({"-1":"失败",0:"平局",1:"胜利"})[rpgView.players.find(p=>p.side===myStone).result]})');
    check('本人结算面板使用每席结果', outcome.actual === outcome.expected, outcome);
    const four = await record(room, final);
    writeFileSync(join(out, 'natural-four.json'), JSON.stringify({ room, four, final }, null, 2));
    await a.eval('dismissOverlay();openRecordReplay(' + JSON.stringify(four.id) + ',"BLACKJACK");true');
    await until(() => a.eval('document.getElementById("replay-modal").classList.contains("show")&&rmMoves.length===' + four.moveHistory.length), '21点独立存档复盘打开');
    await a.shot('final-four');
    check('21点终局复盘显示完整庄家牌', await a.eval('document.getElementById("rm-blackjack-replay").style.display!=="none"&&document.querySelectorAll("#rm-bj-dealer-cards .bj-card:not(.hidden)").length===' + four.blackjackReplay.dealerFinal.length));
    await a.eval('rmSeek(0);true');
    check('21点复盘回退隐藏庄家暗牌并保留起手牌', await a.eval('document.querySelectorAll("#rm-bj-dealer-cards .bj-card.hidden").length===1&&[...document.querySelectorAll("#rm-bj-players .rm-bj-player")].every((p)=>p.querySelectorAll(".bj-card").length===2)'));
    check('零行动天然黑杰克终局帧直接揭牌且保留双方起手', await a.eval('(()=>{const saved={moves:rmMoves,index:rmIndex,count:rmPlayerCount,names:rmPlayerNames,results:rmPlayerResults,snapshot:rmBlackjackReplay};rmMoves=[];rmIndex=0;rmPlayerCount=2;rmPlayerNames=["天然甲","天然乙"];rmPlayerResults=["DRAW","DRAW"];rmBlackjackReplay={playerHands:[[0,9],[13,22]],dealerInitial:[26,35],dealerFinal:[26,35]};drawBlackjackRecordReplay();const ok=document.getElementById("rm-bj-status").textContent.includes("终局")&&document.querySelectorAll("#rm-bj-dealer-cards .bj-card:not(.hidden)").length===2&&[...document.querySelectorAll("#rm-bj-players .rm-bj-player")].every(p=>p.querySelectorAll(".bj-card").length===2);rmMoves=saved.moves;rmIndex=saved.index;rmPlayerCount=saved.count;rmPlayerNames=saved.names;rmPlayerResults=saved.results;rmBlackjackReplay=saved.snapshot;drawBlackjackRecordReplay();return ok})()'));
    await a.eval('rmSeek(rmMoves.length);true');
    await a.eval('closeRecordReplay();true');
    await leave(watcher); await leave(a);

    // Second real table exercises reconnect with an unacknowledged action and a stood seat leaving.
    let second;
    for (let retry = 0; retry < 8; retry++) {
      second = await create(8); if (await a.eval('rpgView.canHit')) break;
      await finish(second.table); await leave(a);
    }
    const eight = second.table;
    await a.eval('window.__held=[];window.__send=send;send=function(m){if(m.type==="MOVE")window.__held.push(m);else window.__send(m);};window.__syncs=0;window.__syncHandler=handleGameSync;handleGameSync=function(m){window.__syncs++;window.__syncHandler(m);};true');
    await a.click('#bj-stand');
    check('停牌待确认期间锁住要牌与停牌', await a.eval('blackjackPending.action===1&&document.getElementById("bj-hit").disabled&&document.getElementById("bj-stand").disabled'));
    await a.eval('window.__oldSocket=ws;ws.close();true');
    await until(() => a.eval('document.getElementById("bj-hit").disabled'), '断线即时禁用');
    await until(() => a.eval('window.__syncs>0&&ws!==window.__oldSocket&&ws.readyState===1&&blackjackReady()'), '真实重连恢复', 20000);
    check('重连丢弃未确认操作并恢复权威牌面', await a.eval('blackjackPending===null&&moveSeq===0&&!rpgView.players.find(p=>p.side===myStone).stood'));
    await a.eval('send=window.__send;true'); await a.click('#bj-stand');
    await until(() => a.eval('rpgView.players.find(p=>p.side===myStone).stood&&!blackjackPending'), '首席停牌确认');
    for (const width of [390, 320]) {
      await a.viewport(width); await a.eval('document.getElementById("bj-status").scrollIntoView({block:"start"});true');
      check(width + 'px八席牌桌无横向溢出', await a.eval('document.documentElement.scrollWidth<=innerWidth+1&&document.getElementById("blackjack-panel").scrollWidth<=document.getElementById("blackjack-panel").clientWidth+1'));
      await a.shot('eight-' + width);
    }
    await a.viewport(1280);
    await watcher.eval('send({type:"SPECTATE",roomId:' + JSON.stringify(second.room) + ',playerName:"牌桌观察员"});true');
    await until(() => watcher.eval('gameState==="SPECTATING"&&rpgView?.players.length===8'), '八席观战快照');
    const own = await a.eval('myStone'); await leave(a);
    await until(() => watcher.eval('!rpgView.over&&rpgView.players.find(p=>p.side===' + own + ').left'), '已停牌真人离场后整桌继续');
    check('停牌离场单席判负，八人桌继续', eight.every(p => !p.result) && await watcher.eval('rpgView.players.find(p=>p.side===' + own + ').left&&!rpgView.players.find(p=>p.side===' + own + ').busted'));
    for (let guard = 0; guard < 20; guard++) {
      const v = await watcher.eval('rpgView'); if (v.over) break;
      const p = eight.find(p => p.side === v.turn);
      await until(() => p?.view?.turn === v.turn, '八席行动者就绪');
      p.send({ type: 'MOVE', action: 1, actionVersion: p.version });
      await until(() => watcher.eval('rpgView.over||rpgView.turn!==' + v.turn), '八席推进');
    }
    await until(() => watcher.eval('gameState==="OVER"&&rpgView.over'), '八席含离场自然结束');
    await until(() => eight.every(p => p.result?.view?.over), '八席各连接收到终局');
    const finalEight = await watcher.eval('rpgView');
    writeFileSync(join(out, 'eight-final-views.json'), JSON.stringify({ finalEight, peers: eight.map(p => ({ side: p.side, result: p.result, view: p.view })) }, null, 2));
    check('离场席终局仍在完整八人记录中且判负', finalEight.players.length === 8 && finalEight.players.find(p => p.side === own).result === -1 && eight.every(p => p.result?.view?.dealer.every(c => !c.hidden)));
    const reconnecting = eight[0], originalSide = reconnecting.side, syncs = reconnecting.syncs;
    reconnecting.socket.close(); reconnecting.socket = new WebSocket(ws); reconnecting.socket.onmessage = reconnecting.receive;
    await new Promise((ok, bad) => { reconnecting.socket.onopen = ok; reconnecting.socket.onerror = bad; });
    reconnecting.send({ type: 'RECONNECT', sessionId: reconnecting.session, guestToken: reconnecting.token });
    await until(() => reconnecting.syncs > syncs, '有离场席的终局真实重连');
    check('终局重连保持原席位与本人的胜平负', reconnecting.side === originalSide && reconnecting.view.players.find(p => p.side === originalSide).result === finalEight.players.find(p => p.side === originalSide).result);
    await record(second.room, finalEight);
    await watcher.click('#gameover-overlay .btn-review');
    await watcher.eval('document.getElementById("bj-status").scrollIntoView({block:"start"});true');
    check('终局观战保持桌面多列布局', await watcher.eval('document.getElementById("blackjack-panel").getBoundingClientRect().width>=450&&getComputedStyle(document.getElementById("bj-players")).gridTemplateColumns.split(" ").length>=2'));
    await watcher.shot('final-eight');
  } finally {
    for (const p of peers) { clearInterval(p.timer); if (p.socket.readyState === 1) p.send({ type: 'LEAVE' }); p.socket.close(); }
  }
});

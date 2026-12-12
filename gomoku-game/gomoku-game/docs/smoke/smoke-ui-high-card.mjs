// Real packaged server, distinct guests, WebSockets and native browser input.
// Only two outbound submissions are held to exercise acknowledgement recovery.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { withGameBrowser, until } from './lib/browser-harness.mjs';

await withGameBrowser('ui-high-card', async ({ browser, ws, guest, api, out, check }) => {
  const sockets = [];
  async function peer(name, room, spectator = false) {
    const socket = new WebSocket(ws), p = { socket, seq: 0, side: 0, syncs: 0, messages: [], view: null };
    sockets.push(p);
    socket.onmessage = event => {
      const m = JSON.parse(String(event.data)); p.messages.push(m);
      let data = {}; try { data = JSON.parse(m.data || '{}'); } catch {}
      if (m.roomId) p.room = m.roomId;
      if (m.type === 'GAME_START' || m.type === 'GAME_SYNC') p.side = m.stone || 0;
      if (m.type === 'GAME_MOVE') p.seq = m.moveSeq;
      if (m.type === 'GAME_SYNC') { p.syncs++; p.seq = data.moveSeq; }
      if (data.view || data.roomData?.view) p.view = data.view || data.roomData.view;
      if (data.actionVersion || data.roomData?.actionVersion) p.version = data.actionVersion || data.roomData.actionVersion;
      if (m.type === 'GAME_OVER') p.result = data;
    };
    await new Promise((ok, bad) => { socket.onopen = ok; socket.onerror = bad; });
    p.send = message => socket.send(JSON.stringify(message));
    p.timer = setInterval(() => { if (socket.readyState === 1) p.send({ type: 'PING' }); }, 15000);
    if (spectator) p.send({ type: 'SPECTATE', roomId: room, playerName: name });
    else p.send({ type: 'JOIN', gameType: 'HIGH_CARD', roomId: room, playerName: name, guestToken: (await guest()).token });
    await until(() => p.room === room && (spectator ? !!p.view : p.messages.some(m => ['WAITING', 'GAME_START'].includes(m.type))), '真实身份入房 ' + name);
    return p;
  }
  const a = await browser.page((await guest()).token); await a.login('暗选验收甲');
  const b = await browser.page((await guest()).token); await b.login('暗选验收乙');
  async function create(count = 4) {
    await a.eval('selectedGameType="HIGH_CARD";updatePlayerCountSelector();document.getElementById("room-player-count").value=' + JSON.stringify(String(count)) + ';true');
    await a.click('button[onclick="createRoom()"]');
    await until(() => a.eval('gameState==="WAITING"&&matchRosterRoomId===roomId'), '私人比大小房');
    return a.eval('roomId');
  }
  async function choose(page, card, ace = false) {
    await page.click('[data-card="' + card + '"]');
    if (ace) await page.click('#hc-ace');
    await page.click('#hc-confirm');
    await until(() => page.eval('rpgView.players.find(p=>p.side===myStone).answered||rpgView.over'), '本人暗选确认');
  }
  async function leave(page) { await page.eval('leaveRoom();true'); await until(() => page.eval('gameState==="LOBBY"'), '离房回大厅'); }
  const text = (page, id) => page.eval('document.getElementById(' + JSON.stringify(id) + ')?.textContent');
  try {
    const room = await create();
    await b.eval('send({type:"JOIN",gameType:"HIGH_CARD",roomId:' + JSON.stringify(room) + ',playerName:"暗选验收乙"});true');
    await until(() => b.eval('gameState==="WAITING"'), '第二浏览器入座');
    const c = await peer('暗选验收丙', room), d = await peer('暗选验收丁', room);
    await until(async () => await a.eval('gameState==="PLAYING"') && await b.eval('gameState==="PLAYING"') && c.view?.round === 1 && d.view?.round === 1, '四人同步开局');
    const watcher = await peer('公开牌观察员', room, true);
    const ownSide = await a.eval('myStone');
    await a.eval('window.prompt=()=>{throw Error("不应调用数字弹窗")};window.__moves=[];window.__send=send;send=function(m){if(m.type==="MOVE")window.__moves.push({...m});window.__send(m);};true');
    check('开局只向本人发送手牌且无提前公开记录', await a.eval('rpgView.players.every(p=>(p.side===myStone)===Array.isArray(p.hand))&&rpgView.roundResults.length===0')
      && watcher.view.players.every(p => !('hand' in p) && !('choice' in p)));
    await a.eval('[...document.querySelectorAll("[data-card]")].find(b=>b.dataset.card==="3").focus();true');
    await a.key(' ', 'Space', 32);
    check('键盘选牌只生成草稿并保留焦点', await a.eval('highCardDraft.card===3&&window.__moves.length===0&&document.activeElement.dataset.card==="3"'));
    await a.click('#hc-ace');
    check('王牌翻倍可预览且未发送', (await text(a, 'hc-preview')).includes('3 × 2 = 6') && await a.eval('window.__moves.length===0&&document.getElementById("hc-ace").getAttribute("aria-pressed")==="true"'));
    await a.key('Escape', 'Escape', 27);
    check('Esc取消王牌草稿并返回原手牌', await a.eval('highCardDraft===null&&document.activeElement.dataset.card==="3"&&document.getElementById("hc-confirm").disabled&&window.__moves.length===0'));
    await choose(a, 2, true);
    await until(() => watcher.seq === 1, '观众收到暗选状态');
    check('本人确认王牌但对手和观众无法提前推断消耗', await a.eval('rpgView.players.find(p=>p.side===myStone).aceChoice&&!rpgView.players.find(p=>p.side===myStone).aceAvailable')
      && await b.eval('rpgView.players.find(p=>p.side===' + ownSide + ').aceAvailable&&rpgView.roundResults.length===0')
      && watcher.view.players.find(p => p.side === ownSide).aceAvailable && watcher.view.roundResults.length === 0);
    check('提交后禁用本轮换牌与重复提交', await a.eval('highCardDraft===null&&highCardPending===null&&[...document.querySelectorAll("#high-card-panel [data-card]")].every(b=>b.disabled)&&!document.getElementById("hc-confirm")'));
    const firstVersion = c.version;
    await choose(b, 2);
    c.send({ type: 'MOVE', action: 2, actionVersion: firstVersion });
    d.send({ type: 'MOVE', action: 2, actionVersion: firstVersion });
    await until(async () => watcher.view?.round === 2 && await a.eval('rpgView.round===2'), '第一轮揭晓');
    check('整轮揭晓后同时公开王牌、牌值与得分', watcher.view.roundResults.length === 1
      && watcher.view.roundResults[0].players.find(p => p.side === ownSide).effectiveCard === 4
      && watcher.view.roundResults[0].players.find(p => p.side === ownSide).points === 1
      && !watcher.view.players.find(p => p.side === ownSide).aceAvailable
      && (await text(a, 'hc-history')).includes('2 ×2 = 4'));
    const beforeSync = c.syncs;
    c.send({ type: 'MOVE', action: 4, actionVersion: firstVersion });
    await until(() => c.syncs > beforeSync, '旧轮操作返回权威同步');
    check('旧轮暗选不跨入新轮次', c.seq === 4 && c.view.round === 2 && !c.view.players.find(p => p.side === c.side).answered);

    await a.eval('window.__held=[];send=function(m){if(m.type==="MOVE")window.__held.push({...m});else window.__send(m);};true');
    await a.click('[data-card="4"]'); await a.click('#hc-confirm');
    await a.eval('submitHighCardChoice();submitHighCardChoice();true');
    check('等待确认时连点仅产生一条请求', await a.eval('window.__held.length===1&&highCardPending!==null&&document.getElementById("hc-confirm").disabled&&document.getElementById("hc-cancel").disabled'));
    await until(() => a.eval('highCardPending?.timedOut===true'), '真实六秒无确认', 9500);
    check('超时仍锁定原暗选并提供相同请求重试', (await text(a, 'hc-notice')).includes('不能改牌') && await a.eval('!document.getElementById("hc-confirm").disabled&&[...document.querySelectorAll("#high-card-panel [data-card]")].every(e=>e.disabled)'));
    await a.click('#hc-confirm');
    check('重试沿用原牌且不额外消耗王牌', await a.eval('window.__held.length===2&&JSON.stringify(window.__held[0])===JSON.stringify(window.__held[1])&&window.__held[0].action===4'));
    await a.eval('send=window.__send;window.__held.forEach(m=>send(m));true');
    await until(() => a.eval('rpgView.round===2&&rpgView.players.find(p=>p.side===myStone).answered&&highCardPending===null'), '原请求与重复请求权威确认');
    check('重复到达只移除一张手牌', await a.eval('rpgView.players.find(p=>p.side===myStone).hand.length===8&&moveSeq===5'));
    await choose(b, 4); c.send({ type: 'MOVE', action: 4, actionVersion: c.version }); d.send({ type: 'MOVE', action: 4, actionVersion: d.version });
    await until(async () => watcher.view.round === 3 && await a.eval('rpgView.round===3'), '第二轮完成');

    await a.click('[data-card="6"]'); await choose(b, 6);
    await until(() => a.eval('rpgView.players.filter(p=>p.answered).length===1'), '其他玩家暗选更新');
    check('同轮他人暗选保留本地草稿', await a.eval('highCardDraft.card===6&&!highCardDraft.ace&&!document.getElementById("hc-confirm").disabled'));
    await a.eval('window.__syncCount=0;window.__syncHandler=handleGameSync;handleGameSync=function(m){window.__syncCount++;window.__syncHandler(m);};window.__oldSocket=ws;ws.close();true');
    await until(() => a.eval('window.__syncCount>0&&ws!==window.__oldSocket&&ws.readyState===1&&gameState==="PLAYING"'), '真实断线恢复', 20000);
    check('重连清除未提交草稿并恢复真实手牌', await a.eval('highCardDraft===null&&highCardPending===null&&rpgView.players.find(p=>p.side===myStone).hand.includes(6)&&!rpgView.players.find(p=>p.side===myStone).answered'));
    await choose(a, 6); c.send({ type: 'MOVE', action: 6, actionVersion: c.version }); d.send({ type: 'MOVE', action: 6, actionVersion: d.version });
    await until(async () => watcher.view.round === 4 && await a.eval('rpgView.round===4'), '第三轮完成');

    await a.click('[data-card="8"]');
    for (const width of [1280, 390, 320]) {
      await a.viewport(width); await a.eval('document.getElementById("hc-status").scrollIntoView({block:"start"});true');
      const layout = await a.eval('(()=>{const p=document.getElementById("high-card-panel"),r=p.getBoundingClientRect();return {width:innerWidth,page:document.documentElement.scrollWidth,left:r.left,right:r.right,overflow:p.scrollWidth>p.clientWidth+1,short:[...p.querySelectorAll("button,summary")].some(e=>e.getClientRects().length&&(e.getBoundingClientRect().height<44||e.getBoundingClientRect().width<44))};})()');
      check(width + 'px牌桌不横向溢出且操作至少44px', layout.page <= width + 1 && layout.left >= 0 && layout.right <= width + 1 && !layout.overflow && !layout.short, layout);
      await a.shot('choice-' + width);
    }
    await a.viewport(1280); await a.click('#hc-confirm');
    await until(() => a.eval('rpgView.players.find(p=>p.side===myStone).answered'), '第四轮本人已选');
    await a.eval('window.__beforeSync=window.__syncCount;ws.close();true');
    await until(() => a.eval('window.__syncCount>window.__beforeSync&&ws.readyState===1'), '已提交后的真实重连', 20000);
    check('已提交暗选在重连后保持锁定', (await text(a, 'hc-status')).includes('已暗选 8') && await a.eval('!document.getElementById("hc-confirm")&&rpgView.players.find(p=>p.side===myStone).choice===8'));
    await choose(b, 8); c.send({ type: 'MOVE', action: 8, actionVersion: c.version }); d.send({ type: 'MOVE', action: 8, actionVersion: d.version });
    await until(async () => watcher.view.round === 5 && await a.eval('rpgView.round===5'), '进入双倍决胜轮');
    check('决胜轮明确双倍计分且已用王牌不可再用', (await text(a, 'high-card-panel')).includes('决胜轮 · 最大牌得 2 分') && await a.eval('highCardDraft===null&&document.getElementById("hc-ace").disabled'));
    await choose(a, 10); await choose(b, 10, true);
    c.send({ type: 'MOVE', action: 100, targetSide: 1, targetIndex: 10, actionVersion: c.version });
    d.send({ type: 'MOVE', action: 100, targetSide: 1, targetIndex: 10, actionVersion: d.version });
    await until(async () => !!watcher.result && await a.eval('gameState==="OVER"') && await b.eval('gameState==="OVER"'), '五轮自然结算');
    const final = watcher.view;
    check('自然完局保留五轮公开记录并正确计算末轮并列', final.roundResults.length === 5 && final.players.find(p => p.side === ownSide).score === 4
      && final.players.filter(p => p.side !== ownSide).every(p => p.score === 5) && final.roundResults[4].players.filter(p => p.points === 2).length === 3);
    check('结算含20条行动与王牌标志，文字复盘兼容旧记录', watcher.result.moveHistory.length === 20 && watcher.result.moveHistory.filter(m => m[3] === 1).length === 4
      && await a.eval('replayActionText("HIGH_CARD",[1,10,5,1]).includes("20")&&replayActionText("HIGH_CARD",[1,10,5]).includes("暗选 10")'));
    // Record API verifies real persistence, not a fabricated GAME_OVER fixture.
    const list = await api('/api/games?gameType=HIGH_CARD&limit=10');
    const summary = list.find(r => r.roomId === room); check('自然对局进入历史列表', !!summary, list);
    const record = await api('/api/games/' + encodeURIComponent(summary.id));
    check('公开归档保留20步但逐条脱敏暗选牌值和王牌标记', record.moveHistory.length === 20 && !record.ranked
      && record.moveHistory.every(move => move[1] === -2 && move[3] === -1));
    check('归档揭晓快照与真实五轮公开结果逐席一致', record.highCardReplay?.rounds?.length === 5
      && record.highCardReplay.rounds.every((round, index) => {
        const liveRound = final.roundResults[index];
        return round.round === liveRound.round && round.points === liveRound.points
          && round.players.every(seat => {
            const liveSeat = liveRound.players.find(player => player.side === seat.side);
            return liveSeat && seat.active === liveSeat.active && seat.card === liveSeat.card
              && seat.effectiveCard === liveSeat.effectiveCard && seat.ace === liveSeat.ace && seat.points === liveSeat.points;
          });
      }));
    writeFileSync(join(out, 'natural-game.json'), JSON.stringify({ room, ownSide, record, view: final }, null, 2));
    await a.eval('openRecordReplay(' + JSON.stringify(summary.id) + ',"HIGH_CARD");true');
    await until(() => a.eval('document.getElementById("replay-modal").classList.contains("show")&&rmHighCardReplay?.rounds?.length===5'), '公开高牌存档牌桌复盘');
    check('真实存档复盘在末帧显示四席及决胜轮王牌翻倍', await a.eval('rmIndex===20&&document.getElementById("rm-high-card-replay").style.display==="flex"'
      + '&&document.getElementById("rm-hc-round-label").textContent.includes("第 5 轮 · 2 分")'
      + '&&document.querySelectorAll("#rm-hc-cards .rm-hc-card").length===4'
      + '&&document.getElementById("rm-hc-cards").textContent.includes("10 ×2 = 20")'));
    await a.eval('rmSeek(8)');
    check('滑回已揭晓轮显示快照牌面', await a.eval('document.getElementById("rm-hc-round-label").textContent.includes("第 2 轮 · 1 分")'
      + '&&document.getElementById("rm-hc-cards").textContent.includes("4")'));
    await a.eval('rmSeek(0)');
    check('回到开局帧隐藏后续牌面', await a.eval('document.getElementById("rm-hc-round-label").textContent==="尚未完成一轮"'
      + '&&document.getElementById("rm-hc-cards").textContent.includes("本轮所有暗选提交后才会揭晓")'));
    await a.viewport(390); await a.shot('archive-replay-390');
    const replayLayout = await a.eval('(()=>{const r=document.querySelector(".replay-modal-box").getBoundingClientRect();return {width:innerWidth,page:document.documentElement.scrollWidth,left:r.left,right:r.right};})()');
    check('390px存档复盘保持在视口内且无横向溢出', replayLayout.width === 390 && replayLayout.page <= 391
      && replayLayout.left >= 0 && replayLayout.right <= 391, replayLayout);
    await a.viewport(1280); await a.click('#replay-modal .replay-modal-head button:last-child');
    await a.click('#gameover-overlay .btn-review');
    await a.eval('document.getElementById("hc-history").scrollIntoView({block:"start"});true'); await a.shot('final-rounds');
    await leave(b); await leave(a);

    const eightRoom = await create(8), eight = [];
    for (let i = 0; i < 7; i++) eight.push(await peer('八人牌手' + i, eightRoom));
    await until(() => a.eval('gameState==="PLAYING"&&rpgView.players.length===8'), '真实八席开局');
    for (let round = 1; round <= 5; round++) {
      await choose(a, round === 5 ? 10 : round, round === 5);
      for (const p of eight) p.send({ type: 'MOVE', action: round === 5 ? 100 : round, ...(round === 5 ? { targetSide: 1, targetIndex: 10 } : {}), actionVersion: p.version });
      await until(async () => eight.every(p => round === 5 ? p.result : p.view?.round === round + 1) && await a.eval(round === 5 ? 'gameState==="OVER"' : 'rpgView.round===' + (round + 1)), '八人第' + round + '轮');
    }
    check('八人五轮同时暗选自然结束且人人一次王牌', eight.every(p => p.result.moveHistory.length === 40 && p.result.winningSides.length === 8
      && p.view.roundResults.length === 5 && p.view.players.every(seat => seat.score === 6)));
    const eightList = await api('/api/games?gameType=HIGH_CARD&limit=10');
    const eightRecord = await api('/api/games/' + encodeURIComponent(eightList.find(r => r.roomId === eightRoom).id));
    check('八席40步公开行动脱敏且快照保留五轮八席揭晓', eightRecord.moveHistory.length === 40
      && eightRecord.moveHistory.every(move => move[1] === -2 && move[3] === -1)
      && eightRecord.highCardReplay?.rounds?.length === 5
      && eightRecord.highCardReplay.rounds.every(round => round.players.length === 8));
    writeFileSync(join(out, 'eight-game.json'), JSON.stringify(eightRecord, null, 2));
    await leave(a);

    const exitRoom = await create(), survivors = [];
    for (let i = 0; i < 3; i++) survivors.push(await peer('退出验收' + i, exitRoom));
    await until(() => a.eval('gameState==="PLAYING"'), '退出场景开局');
    await b.eval('spectateRoom(' + JSON.stringify(exitRoom) + ',"HIGH_CARD");true');
    await until(() => b.eval('gameState==="SPECTATING"&&rpgView?.kind==="HIGH_CARD"'), '真实浏览器观战');
    check('观众牌桌没有私有手牌和暗选操作', (await text(b, 'hc-status')).includes('观战中')
      && await b.eval('myStone===0&&!document.querySelector("#high-card-panel [data-card]")&&!document.getElementById("hc-confirm")&&rpgView.players.every(p=>!p.hand)'));
    const departedSide = await a.eval('myStone');
    await choose(a, 9, true); await leave(a);
    await until(() => b.eval('rpgView.players.some(p=>p.active===false)'), '暗选后退出同步');
    for (const p of survivors) p.send({ type: 'MOVE', action: 2, actionVersion: p.version });
    await until(() => b.eval('rpgView.round===2'), '退出后的其余三人完成本轮');
    check('暗选后退出不泄露未揭晓牌值与王牌', await b.eval('(()=>{const p=rpgView.roundResults[0].players.find(p=>p.side===' + departedSide + ');return p.card===-1&&p.effectiveCard===-1&&!p.ace&&!p.points&&!p.active;})()'));
    await b.viewport(390); await b.eval('document.getElementById("hc-history").scrollIntoView({block:"center"});true'); await b.shot('spectator-reveal-390');
    survivors[0].send({ type: 'LEAVE' }); survivors[1].send({ type: 'LEAVE' });
    await until(() => !!survivors[2].result, '最后留场者结算');
    check('退出后其余玩家继续且仅剩一人时正常结束', survivors[2].result.winningSides.length === 1
      && survivors[2].result.winningSides[0] === survivors[2].side && survivors[2].view.roundResults.length === 1);
    await leave(b);
  } finally {
    for (const p of sockets) { clearInterval(p.timer); try { p.send({ type: 'LEAVE' }); p.socket.close(); } catch {} }
  }
});

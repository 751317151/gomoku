// 炸弹猫真实桌面/手机交互回归：偷牌目标使用牌桌内选择器，支持取消、Esc 与过期局面作废。
import { withGameBrowser, until } from './lib/browser-harness.mjs';

await withGameBrowser('ui-bomb-cat', async ({ browser, ws, guest, check }) => {
  const host = await browser.page((await guest()).token);
  await host.login('炸弹猫目标选择测试');
  const peers = [];

  async function joinPeer(room, index) {
    const socket = new WebSocket(ws);
    const peer = { socket, messages: [], view: null, side: 0, seq: 0, version: null };
    peers.push(peer);
    socket.onmessage = event => {
      const message = JSON.parse(String(event.data));
      peer.messages.push(message);
      let data = {}; try { data = JSON.parse(message.data || '{}'); } catch (_) {}
      if (message.stone) peer.side = message.stone;
      if (message.moveSeq != null) peer.seq = message.moveSeq;
      if (data.view) peer.view = data.view;
      if (data.actionVersion) peer.version = data.actionVersion;
      if (data.roomData?.actionVersion) peer.version = data.roomData.actionVersion;
    };
    await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
    const token = (await guest()).token;
    peer.send = message => socket.send(JSON.stringify(message));
    peer.send({ type: 'JOIN', gameType: 'BOMB_CAT', roomId: room, playerName: '炸弹猫旁观席' + index, entryMode: 'CODE', guestToken: token });
    await until(() => peer.messages.some(m => m.type === 'WAITING' || m.type === 'GAME_START'), '炸弹猫席位入房');
    return peer;
  }

  async function closePeers() {
    for (const peer of peers.splice(0)) {
      try { if (peer.socket.readyState === 1) peer.send({ type: 'LEAVE' }); } catch (_) {}
      try { peer.socket.close(); } catch (_) {}
    }
  }

  async function leaveHost() {
    await host.eval('leaveRoom();true');
    await until(() => host.eval('gameState === "LOBBY"'), '返回大厅');
  }

  async function createRoom() {
    await host.eval('selectedGameType="BOMB_CAT";updatePlayerCountSelector();document.getElementById("room-player-count").value="4";true');
    await host.click('button[onclick="createRoom()"]');
    await until(() => host.eval('gameState === "WAITING" && matchRosterRoomId === roomId'), '炸弹猫私房创建');
    const room = await host.eval('roomId');
    for (let index = 1; index < 4; index++) await joinPeer(room, index);
    await until(() => host.eval('rpgView?.kind === "BOMB_CAT" && gameState === "PLAYING"'), '炸弹猫四人开局');
    return room;
  }

  try {
    // 手牌随机；重复创建隔离房直到房主拿到偷牌，避免把 UI 回归绑定到概率。
    let room = '';
    let favorIndex = -1;
    for (let attempt = 0; attempt < 20; attempt++) {
      room = await createRoom();
      favorIndex = await host.eval('(()=>{const p=rpgView.players.find(p=>p.side===myStone);return p?.hand?.find(c=>c.type==="FAVOR"&&c.playable)?.index ?? -1})()');
      if (favorIndex >= 0) break;
      await closePeers();
      await leaveHost();
    }
    check('四人牌桌可进入偷牌目标测试分支', favorIndex >= 0, { room, favorIndex });

    await host.eval('window.prompt=()=>{throw Error("不应调用原生 prompt")};window.__bombHeld=[];window.__bombRealSend=send;send=function(m){if(m.type==="MOVE")window.__bombHeld.push({...m});else window.__bombRealSend(m)};true');
    await host.viewport(390);
    await host.click('[data-bomb-index="' + favorIndex + '"]');
    await until(() => host.eval('!document.getElementById("bomb-cat-target-choice").hidden'), '牌桌内目标选择器');
    const targetUi = await host.eval('(()=>{const box=document.getElementById("bomb-cat-target-choice");return {options:box.querySelectorAll("[data-bomb-target]").length,selected:document.querySelector(".bomb-cat-card.is-selected")?.dataset.bombIndex,overflow:document.documentElement.scrollWidth>innerWidth+1,short:[...box.querySelectorAll("button")].some(b=>b.getBoundingClientRect().height<44)}})()');
    check('手机端使用牌桌内目标选择器且无横向溢出', targetUi.options === 3 && String(targetUi.selected) === String(favorIndex) && !targetUi.overflow && !targetUi.short, targetUi);

    await host.click('#bomb-cat-target-choice [data-bomb-target]');
    const held = await host.eval('window.__bombHeld');
    check('偷牌目标请求携带对方席位且只生成一次', held.length === 1 && held[0].action === favorIndex && held[0].targetSide === 2 && Number(held[0].targetIndex) > 0, held);

    await host.click('[data-bomb-index="' + favorIndex + '"]');
    await until(() => host.eval('!document.getElementById("bomb-cat-target-choice").hidden'), '再次打开目标选择器');
    await host.eval('window.__bombVersion=actionVersion;actionVersion=String(actionVersion)+":next";renderBombCatPanel();true');
    check('局面版本变化会自动作废旧偷牌选择', await host.eval('document.getElementById("bomb-cat-target-choice").hidden && bombCatChoice === null'));
    await host.eval('actionVersion=window.__bombVersion;renderBombCatPanel();true');
    await host.eval('window.__bombSavedView=rpgView;rpgView={...rpgView,players:[{side:1,name:"坏数据",handCount:1,active:true,extraTurns:0}],pendingReinsertSide:99};renderBombCatPanel();true');
    check('损坏炸弹猫快照清空旧手牌与偷牌目标', await host.eval('document.getElementById("bomb-cat-turn").textContent==="等待开局…"&&document.querySelectorAll("#bomb-cat-hand .bomb-cat-card,#bomb-cat-players .bomb-cat-player").length===0&&document.getElementById("bomb-cat-target-choice").hidden'));
    await host.eval('rpgView=window.__bombSavedView;delete window.__bombSavedView;renderBombCatPanel();true');
    check('恢复有效炸弹猫快照后重新显示手牌与操作', await host.eval('document.querySelectorAll("#bomb-cat-hand .bomb-cat-card").length>0&&document.getElementById("bomb-cat-turn").textContent!=="等待开局…"'));
    await host.click('[data-bomb-index="' + favorIndex + '"]');
    await until(() => host.eval('!document.getElementById("bomb-cat-target-choice").hidden'), '重新打开目标选择器');
    await host.eval('window.__bombTarget=Number(document.querySelector("#bomb-cat-target-choice [data-bomb-target]").dataset.bombTarget);window.__bombTargetBefore=rpgView.players.find(p=>p.side===window.__bombTarget).handCount;true');
    await host.key('Escape', 'Escape', 27);
    check('Escape 可以取消偷牌目标选择', await host.eval('document.getElementById("bomb-cat-target-choice").hidden && bombCatChoice === null'));

    await host.eval('send=window.__bombRealSend;window.__bombHeld.forEach(m=>send(m));true');
    await until(() => host.eval('rpgView.players.find(p=>p.side===window.__bombTarget)?.handCount < window.__bombTargetBefore'), '偷牌请求真实提交');
    check('取消后重新确认的目标请求能被真实服务端接受', true);
    await host.viewport(1280);
  } finally {
    await closePeers();
    try { if (await host.eval('gameState !== "LOBBY"')) await leaveHost(); } catch (_) {}
  }
});

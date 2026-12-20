// Nim selected-pile drafts must follow the authoritative room/action version.
import { withGameBrowser } from './lib/browser-harness.mjs';

await withGameBrowser('ui-nim-view', async ({ browser, guest, ws, check }) => {
  const identity = await guest();
  const page = await browser.page(identity.token);
  await page.login('取石子状态校验');
  let opponent;
  try {
    await page.eval('selectedGameType="NIM";updatePlayerCountSelector();createRoom();true');
    const waitFor = async (test, label, timeout = 15000) => {
      const end = Date.now() + timeout;
      while (Date.now() < end) { if (await test()) return; await new Promise(resolve => setTimeout(resolve, 80)); }
      throw new Error('等待超时: ' + label);
    };
    await waitFor(() => page.eval('gameState==="WAITING"&&!!roomId'), '创建真实取石子房');
    const room = await page.eval('roomId');
    const rivalIdentity = await guest();
    opponent = new WebSocket(ws);
    const opponentMessages = [];
    opponent.addEventListener('message', event => { try { opponentMessages.push(JSON.parse(String(event.data))); } catch {} });
    await new Promise((resolve, reject) => { opponent.onopen = resolve; opponent.onerror = reject; });
    opponent.send(JSON.stringify({ type: 'JOIN', gameType: 'NIM', roomId: room, playerName: '取石子对手', guestToken: rivalIdentity.token }));
    await waitFor(() => page.eval('gameState==="PLAYING"&&rpgView?.kind==="NIM"'), '双方真实开局');
    const opening = await page.eval('({side:myStone,turn:rpgView.turn,piles:rpgView.piles.slice(),seq:moveSeq})');
    check('真实开局快照通过校验且房主先手', opening.side === 1 && opening.turn === 1 && opening.piles.join(',') === '5,7,9', opening);
    await page.click('#nim-piles .nim-pile[data-pile="2"]');
    await waitFor(() => page.eval('nimSelectedPile===2&&document.querySelectorAll("#nim-take-btns .nim-take").length===9'), '真实选择第三堆');
    const beforeMove = await page.eval('moveSeq');
    await page.click('#nim-take-btns .nim-take[data-take="1"]');
    await waitFor(() => page.eval('rpgView.piles[2]===8&&moveSeq===' + (beforeMove + 1)), '真实取走一颗');
    check('真实取子后服务端快照更新且选堆清除', await page.eval('nimSelectedPile===null&&document.querySelectorAll("#nim-piles .nim-pile.selected").length===0&&document.querySelectorAll("#nim-take-btns .nim-take").length===0'));

    const result = await page.eval('(()=>{'
      + 'const saved={view:rpgView,state:gameState,turn:currentTurn,stone:myStone,id:myId,room:roomId,version:actionVersion,seq:moveSeq,selected:nimSelectedPile,key:nimSelectionKey};'
      + 'const first={kind:"NIM",turn:1,over:false,winner:null,piles:[5,7,9],total:21,nimSum:11,lastPile:-1,lastRemoved:0,'
      + 'players:[{side:1,name:"红方"},{side:2,name:"蓝方"}],maxTake:[5,7,9],log:[]};'
      + 'const next={...first,turn:2,piles:[5,6,9],total:20,nimSum:3,lastPile:1,lastRemoved:1,maxTake:[5,6,9]};'
      + 'try{gameState="PLAYING";currentTurn=1;myStone=1;myId="NIM_FIXTURE";roomId="NIM_FIXTURE_ROOM";actionVersion="nim-v1";moveSeq=12;'
      + 'rpgView=first;renderNimPanel();nimSelectedPile=1;renderNimPanel();'
      + 'const selected={pile:document.querySelector("#nim-piles .nim-pile.selected")?.dataset.pile,takeButtons:document.querySelectorAll("#nim-take-btns .nim-take").length};'
      + 'actionVersion="nim-v2";moveSeq=13;currentTurn=2;rpgView=next;renderNimPanel();'
      + 'const changed={selected:nimSelectedPile,selectedCells:document.querySelectorAll("#nim-piles .nim-pile.selected").length,'
      + 'takeButtons:document.querySelectorAll("#nim-take-btns .nim-take").length,turn:document.getElementById("nim-turn").textContent};'
      + 'rpgView={...next,piles:[5,"6",9]};renderNimPanel();'
      + 'const malformed={piles:document.querySelectorAll("#nim-piles .nim-pile").length,selected:nimSelectedPile,'
      + 'turn:document.getElementById("nim-turn").textContent,take:document.getElementById("nim-take-btns").textContent};'
      + 'rpgView=next;renderNimPanel();const restored={piles:document.querySelectorAll("#nim-piles .nim-pile").length,'
      + 'selected:nimSelectedPile,takeButtons:document.querySelectorAll("#nim-take-btns .nim-take").length};'
      + 'return {selected,changed,malformed,restored};'
      + '}finally{rpgView=saved.view;gameState=saved.state;currentTurn=saved.turn;myStone=saved.stone;myId=saved.id;'
      + 'roomId=saved.room;actionVersion=saved.version;moveSeq=saved.seq;nimSelectedPile=saved.selected;nimSelectionKey=saved.key;renderNimPanel();}})()');

    check('选中石堆后按当前堆数生成取子按钮', result.selected.pile === '1' && result.selected.takeButtons === 7, result.selected);
    check('行动版本和公开堆数改变后清掉旧堆选择', result.changed.selected === null
      && result.changed.selectedCells === 0 && result.changed.takeButtons === 0
      && result.changed.turn.includes('等待对手取子'), result.changed);
    check('损坏堆快照清空旧石子和数量按钮', result.malformed.piles === 0
      && result.malformed.selected === null && result.malformed.take === '正在等待服务器同步', result.malformed);
    check('有效服务端快照恢复三堆并保持对手回合不可操作', result.restored.piles === 3
      && result.restored.selected === null && result.restored.takeButtons === 0, result.restored);
  } finally {
    try { if (await page.eval('gameState!=="LOBBY"')) await page.eval('leaveRoom();true'); } catch {}
    try { opponent?.close(); } catch {}
  }
});

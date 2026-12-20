// RPG panel rejects incomplete fighter/action snapshots and restores when sync recovers.
import { withGameBrowser } from './lib/browser-harness.mjs';

await withGameBrowser('ui-rpg-view', async ({ browser, guest, ws, check }) => {
  const identity = await guest();
  const page = await browser.page(identity.token);
  await page.login('RPG 状态校验');
  let peer;
  try {
    const waitFor = async (test, label, timeout = 15000) => {
      const end = Date.now() + timeout;
      while (Date.now() < end) { if (await test()) return; await new Promise(resolve => setTimeout(resolve, 80)); }
      throw new Error('等待超时: ' + label);
    };
    const peerToken = (await guest()).token;
    const peerMessages = [];
    await page.eval('selectedGameType="RPG";updatePlayerCountSelector();createRoom();true');
    await waitFor(() => page.eval('gameState==="WAITING"&&!!roomId'), '创建真实 RPG 房间');
    const room = await page.eval('roomId');
    peer = new WebSocket(ws);
    peer.addEventListener('message', event => { try { peerMessages.push(JSON.parse(String(event.data))); } catch {} });
    await new Promise((resolve, reject) => { peer.onopen = resolve; peer.onerror = reject; });
    peer.send(JSON.stringify({ type: 'JOIN', gameType: 'RPG', roomId: room, playerName: 'RPG 对手', guestToken: peerToken }));
    await waitFor(() => page.eval('gameState==="PLAYING"&&rpgView?.kind==="RPG"'), '双方真实开局');
    const live = await page.eval('({side:myStone,turn:rpgView.turn,actions:rpgView.actions.length,fighters:rpgView.fighters.length,buttons:document.querySelectorAll("#rpg-actions .rpg-action").length})');
    check('真实 RPG 开局快照通过校验并显示双方技能', live.side === 1 && live.turn === 1
      && live.actions === 6 && live.fighters === 2 && live.buttons === 6, live);
    const beforeMove = await page.eval('moveSeq');
    await page.click('#rpg-actions .rpg-action:not(:disabled)');
    await waitFor(() => page.eval('moveSeq>' + beforeMove + ' && currentTurn!==myStone'), '真实技能行动被服务端接受');
    check('真实 RPG 技能行动后新快照仍通过校验', await page.eval('rpgPanelView(rpgView)&&document.querySelectorAll("#rpg-actions .rpg-action").length===6'));
  const result = await page.eval('(()=>{'
    + 'const saved={view:rpgView,state:gameState,turn:currentTurn,stone:myStone,id:myId,type:currentGameType};'
    + 'const fighter=(side,name)=>({side,name,hp:100,maxHp:100,mp:40,maxMp:40,potions:2,shield:false,burn:0,alive:true});'
    + 'const actions=["普通攻击","强力一击","火球术","治疗术","防御","喝药水"].map((label,index)=>({index,label,desc:"服务端技能状态",mpCost:index===2?12:0,available:index===0}));'
    + 'const valid={kind:"RPG",turn:1,over:false,winner:null,round:2,suddenDeath:false,'
    + 'fighters:[fighter(1,"红方"),fighter(2,"蓝方")],actions,log:["战斗开始"]};'
    + 'try{currentGameType="RPG";gameState="PLAYING";currentTurn=1;myStone=1;myId="RPG_FIXTURE";rpgView=valid;renderRpgPanel();'
    + 'const normal={round:document.getElementById("rpg-round").textContent,actions:document.querySelectorAll("#rpg-actions .rpg-action").length,fighters:document.querySelectorAll("#rpg-fighter-1 .rpg-bar,#rpg-fighter-2 .rpg-bar").length};'
    + 'rpgView={...valid,actions:actions.map(action=>({...action,available:"true"}))};renderRpgPanel();'
    + 'const damaged={round:document.getElementById("rpg-round").textContent,actions:document.querySelectorAll("#rpg-actions .rpg-action").length,'
    + 'f1:document.getElementById("rpg-fighter-1").textContent,f2:document.getElementById("rpg-fighter-2").textContent,log:document.getElementById("rpg-log").textContent};'
    + 'rpgView=valid;renderRpgPanel();const restored={round:document.getElementById("rpg-round").textContent,actions:document.querySelectorAll("#rpg-actions .rpg-action").length};'
    + 'return {normal,damaged,restored};'
    + '}finally{rpgView=saved.view;gameState=saved.state;currentTurn=saved.turn;myStone=saved.stone;myId=saved.id;currentGameType=saved.type;renderRpgPanel();}})()');

  check('有效RPG快照显示双方状态与六个技能', result.normal.actions === 6
    && result.normal.fighters === 4 && result.normal.round.includes('2 回合'), result.normal);
  check('技能状态字段损坏时清空旧RPG面板', result.damaged.round === '等待战斗状态…'
    && result.damaged.actions === 0 && result.damaged.f1.includes('等待中')
    && result.damaged.f2.includes('等待中') && result.damaged.log === '', result.damaged);
  check('有效RPG快照恢复后重建技能按钮', result.restored.actions === 6
    && result.restored.round.includes('2 回合'), result.restored);
  } finally {
    try { peer?.close(); } catch {}
  }
});

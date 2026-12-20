// Card target and attack drafts must not cross authoritative view versions.
import { withGameBrowser } from './lib/browser-harness.mjs';

await withGameBrowser('ui-card-drafts', async ({ browser, guest, ws, check }) => {
  const identity = await guest();
  const page = await browser.page(identity.token);
  await page.login('卡牌目标草稿校验');
  let peer;
  try {
    await page.eval('selectedGameType="CARD";updatePlayerCountSelector();createRoom();true');
    const waitFor = async (test, label, timeout = 15000) => {
      const end = Date.now() + timeout;
      while (Date.now() < end) { if (await test()) return; await new Promise(resolve => setTimeout(resolve, 80)); }
      throw new Error('等待超时: ' + label);
    };
    await waitFor(() => page.eval('gameState==="WAITING"&&!!roomId'), '创建真实卡牌房');
    const room = await page.eval('roomId');
    const peerToken = (await guest()).token;
    peer = new WebSocket(ws);
    await new Promise((resolve, reject) => { peer.onopen = resolve; peer.onerror = reject; });
    peer.send(JSON.stringify({ type: 'JOIN', gameType: 'CARD', roomId: room, playerName: '卡牌对手', guestToken: peerToken }));
    await waitFor(() => page.eval('gameState==="PLAYING"&&rpgView?.kind==="CARD"'), '双方真实开局');
    const live = await page.eval('(()=>{const me=rpgView.players.find(p=>p.side===myStone),foe=rpgView.players.find(p=>p.side!==myStone);return {side:myStone,hand:Array.isArray(me?.hand)?me.hand.length:-1,count:me?.handCount,mana:me?.mana,maxMana:me?.maxMana,foeHand:Object.prototype.hasOwnProperty.call(foe||{},"hand"),cards:document.querySelectorAll("#card-hand .card-item").length,status:document.getElementById("card-turn").textContent,validator:typeof cardBattleView==="function"?cardBattleView(rpgView):"missing"};})()');
    check('真实卡牌快照保留本人手牌并裁剪对手私牌', live.side > 0 && live.hand === live.count
      && !live.foeHand && live.cards === live.hand, live);
    check('首手开局 mana 超出 maxMana 的特殊状态仍可正常出牌', live.side === 1
      && live.mana === 3 && live.maxMana === 2 && live.cards === live.hand, live);
    const keyboardCard = await page.eval('(()=>{const card=rpgView.players.find(player=>player.side===myStone).hand.find(item=>item.playable&&!item.needsTarget);return card?card.index:-1;})()');
    const keyboardSelector = '#card-hand [data-hand="' + keyboardCard + '"]';
    const keyboardFocus = keyboardCard >= 0 && await page.eval('(()=>{const button=document.querySelector('
      + JSON.stringify(keyboardSelector) + ');if(!button)return false;button.focus();return button.tagName==="BUTTON"&&document.activeElement===button;})()');
    check('可出卡牌以原生按钮形式进入键盘焦点顺序', keyboardFocus, keyboardSelector);
    const beforeKeyboardPlay = await page.eval('({seq:moveSeq,hand:rpgView.players.find(player=>player.side===myStone).handCount})');
    await page.key('Enter', 'Enter', 13);
    await waitFor(() => page.eval('moveSeq>' + beforeKeyboardPlay.seq
      + '&&rpgView.players.find(player=>player.side===myStone).handCount===' + (beforeKeyboardPlay.hand - 1)), '原生 Enter 键出牌');
    check('原生 Enter 激活选中手牌并收到真实服务端确认', await page.eval('rpgView.players.find(player=>player.side===myStone).handCount==='
      + (beforeKeyboardPlay.hand - 1) + '&&document.querySelectorAll("#card-hand .card-item").length==='
      + (beforeKeyboardPlay.hand - 1)));

  const result = await page.eval('(()=>{'
    + 'const saved={view:rpgView,state:gameState,turn:currentTurn,stone:myStone,id:myId,type:currentGameType,'
    + 'room:roomId,version:actionVersion,seq:moveSeq,attack:cardAttackFrom,target:cardPendingTarget,key:cardDraftContextKey};'
    + 'const minion=(label,canAttack=true)=>({card:1,label,atk:2,hp:3,canAttack,taunt:false,divineShield:false,charge:false,battlecry:false,deathrattle:false,lifesteal:false,combo:false,comboActive:false,attacked:false});'
    + 'const card={index:0,card:7,label:"火球术",cost:2,desc:"造成伤害",needsTarget:true,playable:true,minion:false,atk:0,hp:0};'
    + 'const view={kind:"CARD",turn:1,over:false,winner:null,deckLeft:25,players:['
    + '{side:1,name:"红方",hp:20,maxHp:30,mana:4,maxMana:4,handCount:1,fatigue:0,deck:"BALANCED",deckLabel:"均衡",hand:[card],board:[minion("己方随从")]},'
    + '{side:2,name:"蓝方",hp:20,maxHp:30,mana:4,maxMana:4,handCount:1,fatigue:0,deck:"BALANCED",deckLabel:"均衡",board:[minion("敌方随从")] }],log:[]};'
    + 'try{gameState="PLAYING";currentTurn=1;myStone=1;myId="CARD_FIXTURE";currentGameType="CARD";roomId="CARD_FIXTURE_ROOM";actionVersion="card-v1";moveSeq=10;'
    + 'rpgView=view;cardAttackFrom=null;cardPendingTarget=null;renderCardPanel();cardPendingTarget=0;renderCardPanel();'
    + 'const target={pending:document.querySelector("#card-hand .pending-target")!==null,hint:document.getElementById("card-attack-hint").textContent,foeTarget:document.querySelector("#card-board-2 .targetable")!==null};'
    + 'actionVersion="card-v2";rpgView={...view,players:[{...view.players[0],hand:[{...card,label:"跳过",needsTarget:false}]},view.players[1]]};renderCardPanel();'
    + 'const staleTarget={pending:cardPendingTarget,hint:document.getElementById("card-attack-hint").textContent,foeTarget:document.querySelector("#card-board-2 .targetable")!==null};'
    + 'cardAttackFrom=0;renderCardPanel();const attack={selected:document.querySelector("#card-board-1 .targetable")!==null};'
    + 'actionVersion="card-v3";rpgView={...rpgView,players:[{...rpgView.players[0],board:[minion("新己方随从")]},rpgView.players[1]]};renderCardPanel();'
    + 'const staleAttack={from:cardAttackFrom,selected:document.querySelector("#card-board-1 .targetable")!==null,ready:document.querySelector("#card-board-1 .attack-ready")!==null};'
    + 'myId="SPECTATOR";myStone=0;rpgView=view;renderCardPanel();const privacy={turn:document.getElementById("card-turn").textContent,hand:document.querySelectorAll("#card-hand .card-item").length,boards:document.querySelectorAll("#card-board-1 .card-minion,#card-board-2 .card-minion").length};'
    + 'myId="CARD_FIXTURE";myStone=1;rpgView={...view,players:[view.players[0],{...view.players[1],hand:[card]}]};renderCardPanel();const leak={turn:document.getElementById("card-turn").textContent,hand:document.querySelectorAll("#card-hand .card-item").length};'
    + 'const publicRed={...view.players[0]};delete publicRed.hand;const sideTwo={...view,turn:2,players:[publicRed,{...view.players[1],hand:[card]}]};'
    + 'myStone=2;myId="CARD_FIXTURE_B";currentTurn=2;actionVersion="card-side2-v1";moveSeq=11;rpgView=sideTwo;cardAttackFrom=null;cardPendingTarget=0;renderCardPanel();'
    + 'const sideTwoTargets={enemyHeroDisabled:document.getElementById("card-hero-1").disabled,ownHeroDisabled:document.getElementById("card-hero-2").disabled,enemyMinionDisabled:document.querySelector("#card-board-1 .card-minion")?.disabled,ownMinionDisabled:document.querySelector("#card-board-2 .card-minion")?.disabled};'
    + 'const realSend=send;const sent=[];send=function(message){sent.push({...message});};try{document.getElementById("card-hero-1").click();cardPendingTarget=0;drawBoard();document.querySelector("#card-board-1 .card-minion").click();cardPendingTarget=0;drawBoard();document.querySelector("#card-board-1 .card-minion").click();cardPendingTarget=null;drawBoard();document.querySelector("#card-board-2 .card-minion").click();document.querySelector("#card-board-1 .card-minion").click();}finally{send=realSend;}'
    + 'const sideTwoActions=sent.map(message=>({action:message.action,targetSide:message.targetSide,targetIndex:message.targetIndex,row:message.row,col:message.col}));'
    + 'rpgView=view;myId="CARD_FIXTURE";myStone=1;currentTurn=1;renderCardPanel();return {target,staleTarget,attack,staleAttack,privacy,leak,sideTwoTargets,sideTwoActions};'
    + '}finally{rpgView=saved.view;gameState=saved.state;currentTurn=saved.turn;myStone=saved.stone;myId=saved.id;currentGameType=saved.type;'
    + 'roomId=saved.room;actionVersion=saved.version;moveSeq=saved.seq;cardAttackFrom=saved.attack;cardPendingTarget=saved.target;cardDraftContextKey=saved.key;renderCardPanel();}})()');

  check('选目标法术显示待选状态和合法目标高亮', result.target.pending && result.target.foeTarget
    && result.target.hint.includes('火球术'), result.target);
  check('行动版本变化后旧手牌下标不能继续代表目标法术', result.staleTarget.pending === null
    && !result.staleTarget.foeTarget && !result.staleTarget.hint.includes('火球术'), result.staleTarget);
  check('选中己方可攻击随从后显示攻击草稿', result.attack.selected, result.attack);
  check('场面和行动版本变化后清除旧攻击者下标并允许重新选', result.staleAttack.from === null
    && !result.staleAttack.selected && result.staleAttack.ready, result.staleAttack);
  check('观战视角收到带手牌快照时清除旧私牌', result.privacy.hand === 0 && result.privacy.boards === 0
    && result.privacy.turn === '等待战斗状态…', result.privacy);
  check('对手视角收到其他席手牌时清除牌桌', result.leak.hand === 0
    && result.leak.turn === '等待战斗状态…', result.leak);
  check('后手目标按钮正确映射到席位一敌方英雄和随从', !result.sideTwoTargets.enemyHeroDisabled
    && result.sideTwoTargets.ownHeroDisabled && result.sideTwoTargets.enemyMinionDisabled === false
    && result.sideTwoTargets.ownMinionDisabled === true, result.sideTwoTargets);
  check('后手目标法术和攻击发送正确的敌方席/英雄目标', result.sideTwoActions.length === 3
    && result.sideTwoActions[0].targetSide === 1 && result.sideTwoActions[0].targetIndex === -1
    && result.sideTwoActions[1].targetSide === 1 && result.sideTwoActions[1].targetIndex === 0
    && result.sideTwoActions[2].action === -2 && result.sideTwoActions[2].row === 0
    && result.sideTwoActions[2].col === 0, result.sideTwoActions);
  } finally {
    try { peer?.close(); } catch {}
  }
});

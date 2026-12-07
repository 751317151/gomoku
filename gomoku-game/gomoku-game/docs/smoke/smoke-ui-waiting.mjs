// Real rooms and identities; only OS clipboard/share and outbound AI delays are controlled.
import { withGameBrowser, until, sleep } from './lib/browser-harness.mjs';

await withGameBrowser('ui-waiting', async ({ browser, ws, guest, check }) => {
  const identity = await guest(), visitor = await guest();
  const page = await browser.page(identity.token); await page.login('等待验收房主');
  const text = id => page.eval('document.getElementById(' + JSON.stringify(id) + ').textContent');
  async function create(type = 'UNO', count = 4) {
    await page.eval('selectedGameType=' + JSON.stringify(type) + ';updatePlayerCountSelector();document.getElementById("room-player-count").value=' + JSON.stringify(String(count)) + ';true');
    await page.click('button[onclick="createRoom()"]');
    await until(() => page.eval('gameState==="WAITING"&&matchRosterRoomId===roomId&&Object.keys(players).length===1'), '权威等待房座位');
    return page.eval('roomId');
  }
  async function leave(target = page) {
    await target.eval('leaveRoom();true');
    await until(() => target.eval('gameState==="LOBBY"'), '返回大厅');
  }
  const firstRoom = await create();
  await page.eval('handleRoomList({data:JSON.stringify([{roomId:"ROOM-XSS",gameType:selectedGameType,state:"WAITING",playerCount:1,targetPlayers:2,spectatorCount:0,players:["<img src=x onerror=window.__roomXss=1>"]}])});true');
  check('房间列表昵称按文本渲染防止DOM注入', await page.eval('document.querySelector("#room-list-container img, #room-list-container script")===null&&document.getElementById("room-list-container").textContent.includes("<img src=x")'));
  check('私人等待区显示玩法、人数与自动开局条件', (await text('match-summary')).includes('UNO') && (await text('match-summary')).includes('1/4')
    && (await text('match-summary')).includes('满员自动开局') && (await text('match-elapsed')).includes('好友房'));
  await page.eval('window.__waitStart=matchWaitStartedAt;startMatchWait();startMatchWait();true');
  check('重复等待通知不重置同房计时', await page.eval('matchWaitStartedAt===window.__waitStart'));
  await page.eval('window.__nativeClipboard=navigator.clipboard;window.__nativeExec=document.execCommand;window.__copies=[];Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async value=>{window.__copies.push(value);}}});true');
  await page.click('#invite-btn');
  const inviteUrl = await page.eval('document.getElementById("room-invite-link").value');
  check('邀请包含正确房号、玩法与无凭证链接', new URL(inviteUrl).searchParams.get('room') === firstRoom.replace('ROOM-', '')
    && new URL(inviteUrl).searchParams.get('game') === 'UNO' && !inviteUrl.includes(identity.token)
    && await page.eval('document.getElementById("room-invite-dialog").open&&document.getElementById("room-invite-code").value===roomId.replace("ROOM-","")'));
  check('不支持系统分享时隐藏入口', await page.eval('typeof navigator.share==="function"||document.getElementById("room-invite-share").hidden'));
  await page.click('#room-invite-copy');
  await until(() => page.eval('!document.getElementById("room-invite-copy").disabled'), '复制完成');
  check('复制成功包含玩法、房号与链接', await page.eval('window.__copies.length===1&&window.__copies[0].includes("UNO")&&window.__copies[0].includes("\\n")&&window.__copies[0].includes(document.getElementById("room-invite-link").value)')
    && (await text('room-invite-status')).includes('邀请已复制'));
  await page.eval('document.getElementById("room-invite-close").focus()');
  await page.key('Tab', 'Tab', 9, 8);
  check('原生对话框约束反向Tab焦点', await page.eval('document.activeElement.id==="room-invite-link"'));
  await page.key('Escape', 'Escape', 27);
  await until(() => page.eval('!document.getElementById("room-invite-dialog").open&&roomInviteContext===null'), 'Esc关闭邀请');
  check('关闭后焦点返回邀请入口', await page.eval('document.activeElement.id==="invite-btn"'));

  await page.eval('Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async()=>{throw new DOMException("blocked","NotAllowedError");}}});document.execCommand=()=>false;true');
  await page.click('#invite-btn'); await page.click('#room-invite-copy');
  await until(() => page.eval('!document.getElementById("room-invite-copy").disabled'), '被拒复制结束');
  check('两种复制均失败时不给虚假成功', (await text('room-invite-status')).includes('未能自动复制') && !(await text('room-invite-status')).includes('已复制'));
  await page.click('#room-invite-link');
  check('失败后可点选完整链接手动复制', await page.eval('(()=>{const e=document.getElementById("room-invite-link");return e.readOnly&&e.selectionStart===0&&e.selectionEnd===e.value.length;})()'));
  for (const width of [1280, 390, 320]) {
    await page.viewport(width);
    const layout = await page.eval('(()=>{const d=document.getElementById("room-invite-dialog"),r=d.getBoundingClientRect();return {width:innerWidth,left:r.left,right:r.right,bottom:r.bottom,overflow:d.scrollWidth>d.clientWidth+1,short:[...d.querySelectorAll("button,input")].filter(e=>e.getClientRects().length&&e.getBoundingClientRect().height<44).length};})()');
    check(width + 'px邀请面板可读且触控至少44px', layout.left >= 0 && layout.right <= layout.width + 1 && !layout.overflow && !layout.short && layout.bottom <= 1000, layout);
    await page.shot('invite-manual-' + width);
  }
  await page.viewport(1280);
  await page.eval('document.execCommand=()=>true;true'); await page.click('#room-invite-copy');
  await until(() => page.eval('!document.getElementById("room-invite-copy").disabled'), '旧式复制结束');
  check('仅旧式复制明确成功时显示成功', (await text('room-invite-status')).includes('邀请已复制'));
  await page.eval('navigator.clipboard.writeText=()=>new Promise(()=>{});document.execCommand=()=>false;true');
  await page.click('#room-invite-copy');
  await until(() => page.eval('!document.getElementById("room-invite-copy").disabled'), '真实六秒剪贴板超时', 9000);
  check('剪贴板无响应按时释放按钮', (await text('room-invite-status')).includes('手动复制'));
  await page.click('#room-invite-close');
  await page.eval('window.__shared=[];Object.defineProperty(navigator,"share",{configurable:true,writable:true,value:async data=>{window.__shared.push(data);throw new DOMException("cancel","AbortError");}});true');
  await page.click('#invite-btn'); await page.click('#room-invite-share');
  await until(() => page.eval('!document.getElementById("room-invite-share").disabled'), '取消系统分享');
  check('取消系统分享保留当前房且不误报发送', (await text('room-invite-status')).includes('已取消分享')
    && await page.eval('window.__shared.length===1&&window.__shared[0].url===document.getElementById("room-invite-link").value&&gameState==="WAITING"'));
  await page.eval('navigator.share=async()=>{throw new Error("unavailable");};true'); await page.click('#room-invite-share');
  await until(() => page.eval('!document.getElementById("room-invite-share").disabled'), '分享失败');
  check('分享失败提示复制替代方案', (await text('room-invite-status')).includes('无法打开系统分享'));
  await page.eval('navigator.share=async data=>{window.__shared.push(data);};true'); await page.click('#room-invite-share');
  await until(() => page.eval('!document.getElementById("room-invite-share").disabled'), '分享返回');
  check('分享接口完成提示在目标应用确认', (await text('room-invite-status')).includes('目标应用确认发送'));

  const other = await browser.page(visitor.token);
  async function follow(url) {
    await other.send('Page.navigate', { url });
    await until(() => other.eval('typeof joinGame==="function"&&restoreAccountDone&&!document.getElementById("invite-landing").hidden'), '真实邀请链接落地');
    await other.eval('document.getElementById("ws-url").value=' + JSON.stringify(ws) + ';document.getElementById("player-name").value="邀请验收访客";true');
    await other.click('#join-button');
  }
  await follow(inviteUrl);
  await until(() => other.eval('gameState==="WAITING"'), '第二身份通过邀请入房');
  await until(() => page.eval('Object.keys(players).length===2&&document.getElementById("room-invite-detail").textContent.includes("2/4")'), '邀请面板实时更新');
  check('第二身份入座后等待区与邀请面板同步人数', (await text('match-summary')).includes('2/4') && await other.eval('currentGameType==="UNO"&&myId!=="SPECTATOR"'));
  await page.eval('sendQuickChat("房间上下文测试");true');
  await until(() => other.eval('document.getElementById("chat-messages").textContent.includes("房间上下文测试")'), '实时聊天送达第二身份');
  check('房间聊天实时送达同房真人', await other.eval('document.getElementById("chat-messages").textContent.includes("房间上下文测试")'));
  await other.eval('addChat("<img src=x onerror=window.__chatXss=1>", "other", "<b>恶意昵称</b>", false);true');
  check('聊天昵称和消息按文本渲染防止DOM注入', await other.eval('(()=>{const c=document.getElementById("chat-messages");return c.querySelector("img,script,b")===null&&c.textContent.includes("恶意昵称")&&c.textContent.includes("<img src=x");})()'));
  await leave(other);
  await until(() => page.eval('Object.keys(players).length===1'), '好友离房更新');
  check('好友离房后人数退回且私人房继续等待', (await text('match-summary')).includes('1/4') && await page.eval('gameState==="WAITING"'));
  await page.click('#room-invite-close');
  const spectator = new WebSocket(ws), messages = [];
  spectator.onmessage = e => { if (typeof e.data === 'string') messages.push(JSON.parse(e.data)); };
  try {
    await new Promise((ok,bad) => { spectator.onopen=ok;spectator.onerror=bad; });
    spectator.send(JSON.stringify({type:'SPECTATE',roomId:firstRoom,playerName:'等待观众'}));
    await until(() => messages.some(m=>m.type==='GAME_SYNC'), '真实观众入房');
    spectator.send(JSON.stringify({type:'ADD_AI',roomId:firstRoom,data:'4'}));
    await until(() => messages.some(m=>m.data==='ADD_AI_REJECTED'), '观众补位拒绝');
    check('真实WebSocket观众不能补电脑', await page.eval('Object.keys(players).length===1&&gameState==="WAITING"'));
  } finally { spectator.close(); }

  await page.eval('window.__originalSend=send;window.__heldAi=[];window.__holdAi=true;send=function(m){if(m.type==="ADD_AI"&&window.__holdAi)window.__heldAi.push({...m});else window.__originalSend(m);};fillSeatsWithAI();fillSeatsWithAI();true');
  check('连点仅请求一席并等待确认', await page.eval('window.__heldAi.length===1&&matchAiFill!==null&&document.getElementById("match-fill-ai").disabled&&window.__heldAi[0].roomId===roomId'));
  await until(() => page.eval('matchAiFill===null'), '六秒无确认停止补位', 9000);
  check('无确认不继续猜测其余座位', (await text('status-msg')).includes('未确认电脑入座') && await page.eval('window.__heldAi.length===1&&!document.getElementById("match-fill-ai").disabled'));
  await page.eval('fillSeatsWithAI();true');
  await leave(); const secondRoom = await create();
  await page.eval('window.__waitingErrors=[];window.__originalHandle=handleMessage;handleMessage=function(m){if(m.data==="ADD_AI_REJECTED")window.__waitingErrors.push(m);window.__originalHandle(m);};useBinary=true;window.__originalSend({type:"PING"});window.__originalSend(window.__heldAi.at(-1));true');
  await until(() => page.eval('window.__waitingErrors.some(m=>m.roomId===window.__heldAi.at(-1).roomId)'), '真实旧房请求被拒且保留房号');
  check('离房取消补位且迟到旧请求不改变新房', await page.eval('matchAiFill===null&&Object.keys(players).length===1&&gameState==="WAITING"&&window.__heldAi.at(-1).roomId!==roomId') && secondRoom !== firstRoom);
  await page.eval('window.__holdAi=false;send=window.__originalSend;true');
  await page.click('#invite-btn');
  await page.eval('window.__copyRelease=null;navigator.clipboard.writeText=()=>new Promise(resolve=>window.__copyRelease=resolve);copyInvite();true');
  await leave(); await create(); await page.click('#invite-btn');
  await page.eval('window.__copyRelease();true'); await sleep(120);
  check('迟到复制结果不覆盖新房邀请', (await text('room-invite-status')).startsWith('把链接发给好友') && await page.eval('!document.getElementById("room-invite-copy").disabled&&roomInviteContext.roomId===roomId'));
  await page.eval('sendQuickChat("断线恢复测试");window.__syncs=0;window.__originalSync=handleGameSync;handleGameSync=function(m){window.__syncs++;window.__originalSync(m);};window.__beforeReconnect={room:roomId,start:matchWaitStartedAt};ws.close();true');
  await until(() => page.eval('window.__syncs>0&&waitingConnectionReady()&&gameState==="WAITING"&&matchRosterRoomId===roomId&&document.getElementById("room-invite-dialog").open===false'), '真实断线后等待房恢复', 20000);
  check('重连恢复邀请补位并保留房号和计时', await page.eval('roomId===window.__beforeReconnect.room&&matchWaitStartedAt===window.__beforeReconnect.start&&!document.getElementById("match-fill-ai").disabled&&document.getElementById("invite-btn").style.display!=="none"'));
  check('断线重连后恢复房间聊天上下文', await page.eval('document.getElementById("chat-messages").textContent.includes("断线恢复测试")'));
  await leave(); await create('DICE_RACE', 8);
  await page.eval('window.__aiWire=[];window.__wireSend=ws.send.bind(ws);ws.send=function(data){window.__aiWire.push(data);window.__wireSend(data);};useBinary=true;send({type:"PING"});true');
  await page.click('#match-fill-ai');
  await until(() => page.eval('gameState==="PLAYING"&&Object.keys(players).length===8'), '真实八席混合人机开局', 18000);
  check('七个电脑逐席确认开局且清理等待任务', await page.eval('Object.values(players).filter(p=>p.ai).length===7&&matchAiFill===null&&matchWaitTimer===null&&document.getElementById("match-helper").style.display==="none"'));
  check('二进制模式下带房号补位保留JSON', await page.eval('window.__aiWire.filter(data=>typeof data==="string"&&JSON.parse(data).type==="ADD_AI").length===7&&window.__aiWire.filter(data=>typeof data==="string"&&JSON.parse(data).type==="ADD_AI").every(data=>JSON.parse(data).roomId===roomId)'));
  await leave(); await create('GOMOKU', 2); await page.click('#invite-btn');
  const duelUrl = await page.eval('document.getElementById("room-invite-link").value');
  await follow(duelUrl);
  await until(async () => await page.eval('gameState==="PLAYING"') && await other.eval('gameState==="PLAYING"'), '真实双浏览器满员开局');
  check('好友满员开局关闭邀请并清理控件', await page.eval('!document.getElementById("room-invite-dialog").open&&roomInviteContext===null&&matchWaitTimer===null&&document.getElementById("invite-btn").style.display==="none"'));
  const black = await page.eval('myStone') === 1 ? page : other, white = black === page ? other : page;
  for (let seq=1;seq<=9;seq++) {
    await (seq%2 ? black : white).eval('sendMove(' + (seq%2 ? 7 : 0) + ',' + (seq%2 ? 7+(seq-1)/2 : seq-2) + ');true');
    await until(async () => await page.eval('moveSeq>=' + seq) && await other.eval('moveSeq>=' + seq), '真实落子' + seq);
  }
  await until(async () => await page.eval('gameState==="OVER"') && await other.eval('gameState==="OVER"'), '自然九手结算');
  await page.click('#gameover-restart'); await other.click('#gameover-restart');
  await until(async () => await page.eval('gameState==="PLAYING"&&moveSeq===0') && await other.eval('gameState==="PLAYING"&&moveSeq===0'), '双方确认连续再开');
  check('邀请进房可自然完局并确认下一局', await page.eval('myStone') !== await other.eval('myStone') && await page.eval('matchAiFill===null&&roomInviteContext===null'));
  await leave(other); await leave(); await create('UNO', 4);
  for (const width of [1280,390,320]) {
    await page.viewport(width);
    await page.eval('document.getElementById("match-helper").scrollIntoView({block:"center"});true');
    const layout=await page.eval('(()=>{const box=document.getElementById("match-helper");return {page:document.documentElement.scrollWidth,overflow:box.scrollWidth>box.clientWidth+1,short:[...box.querySelectorAll("button")].some(e=>e.getBoundingClientRect().height<44)};})()');
    check(width+'px等待区无横向溢出且操作至少44px',layout.page<=width+1&&!layout.overflow&&!layout.short,layout);
    await page.shot('waiting-'+width);
  }
  await leave();
  await page.eval('selectedGameType="GOMOKU";updatePlayerCountSelector();true');
  await page.click('button[onclick="quickMatch()"]');
  await until(() => page.eval('gameState==="WAITING"&&matchRosterRoomId===roomId&&!currentRoomPrivate'), '公开匹配等待房');
  check('公开匹配与私人房使用不同说明', (await text('match-elapsed')).includes('公开匹配') && !(await text('match-hint')).includes('仅凭房号'));
  await until(() => page.eval('document.getElementById("confirm-dialog").classList.contains("show")&&document.getElementById("confirm-msg").textContent.includes("补入电脑")'), '真实20秒低人口提示', 24000);
  check('低人口等待提示不擅自补电脑', await page.eval('gameState==="WAITING"&&Object.keys(players).length===1&&Date.now()-matchWaitStartedAt>=20000'));
  const publicInvite = new URL(browser.app);
  publicInvite.searchParams.set('room', (await page.eval('roomId')).replace('ROOM-',''));
  publicInvite.searchParams.set('game', 'GOMOKU');
  await follow(publicInvite.href);
  await until(async () => await page.eval('gameState==="PLAYING"') && await other.eval('gameState==="PLAYING"'), '等待提示期间真人加入');
  check('真人开局及时收起旧补电脑确认框', await page.eval('!document.getElementById("confirm-dialog").classList.contains("show")&&matchWaitPrompt===null&&Object.values(players).every(p=>!p.ai)'));
  await leave(other); await leave();
});

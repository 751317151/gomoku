import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';

const CDP = process.env.CDP_PORT || 9358;
const APP = process.env.APP_URL || 'http://127.0.0.1:19000/';
const REST = process.env.REST_URL || 'http://127.0.0.1:19000';
const WS = process.env.WS_URL || 'ws://127.0.0.1:19001';
const OUT = process.env.OUT_DIR || 'target/liars-validation/shots';
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let passed = 0;
function check(label, condition, detail) {
  assert.ok(condition, label + (detail ? ' :: ' + JSON.stringify(detail) : ''));
  passed++;
  console.log('[ui-liars-dice] PASS ' + label);
}
async function until(test, label, timeout = 15000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (await test()) return;
    await sleep(100);
  }
  throw new Error('等待超时: ' + label);
}

// Each guest owns an isolated incognito browser context. Never close the user's Chrome.
class Chrome {
  constructor(socket) {
    this.socket = socket;
    this.id = 0;
    this.pending = new Map();
    this.contexts = [];
    this.errors = [];
    this.pages = [];
    socket.onmessage = event => {
      const message = JSON.parse(String(event.data));
      if (message.method === 'Runtime.exceptionThrown') {
        const details = message.params.exceptionDetails;
        this.errors.push(details.exception?.description || details.text);
      }
      if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
        this.errors.push(message.params.args.map(arg => arg.value || arg.description).join(' '));
      }
      const request = this.pending.get(message.id);
      if (!request) return;
      clearTimeout(request.timer);
      this.pending.delete(message.id);
      if (message.error) request.reject(new Error(JSON.stringify(message.error)));
      else request.resolve(message.result);
    };
  }
  send(method, params = {}, sessionId) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error('CDP 超时: ' + method)); }, 15000);
      this.pending.set(id, { resolve, reject, timer });
      this.socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
  }
  async page(name, width, height, mobile) {
    const response = await fetch(REST + '/api/guest', { method: 'POST' });
    assert.ok(response.ok, '创建隔离访客');
    const guest = await response.json();
    const { browserContextId } = await this.send('Target.createBrowserContext');
    this.contexts.push(browserContextId);
    const { targetId } = await this.send('Target.createTarget', { url: 'about:blank', browserContextId });
    const { sessionId } = await this.send('Target.attachToTarget', { targetId, flatten: true });
    const page = { mobile, send: (method, params) => this.send(method, params, sessionId) };
    this.pages.push(page);
    page.eval = async expression => {
      const result = await page.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
      return result.result.value;
    };
    page.shot = async label => {
      mkdirSync(OUT, { recursive: true });
      const result = await page.send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(OUT + '/' + label + '.png', Buffer.from(result.data, 'base64'));
    };
    await page.send('Runtime.enable');
    await page.send('Page.enable');
    await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
    if (mobile) await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    await page.send('Page.addScriptToEvaluateOnNewDocument', {
      source: 'localStorage.setItem("gomoku_guest",' + JSON.stringify(guest.token) + ');'
        + 'localStorage.setItem("gomoku_onboarded","1");window.alert=text=>{window.__alert=String(text)};window.confirm=()=>true;'
        + 'window.__sentMessages=[];window.__sentMoves=[];(()=>{const original=WebSocket.prototype.send;WebSocket.prototype.send=function(data){'
        + 'if(typeof data==="string"){try{const message=JSON.parse(data);window.__sentMessages.push(message);if(message.type==="MOVE")window.__sentMoves.push(message)}catch{}}return original.call(this,data)}})();'
    });
    await page.send('Page.navigate', { url: APP });
    await until(() => page.eval('typeof joinGame === "function"'), name + ' 页面加载');
    await page.eval('document.getElementById("ws-url").value=' + JSON.stringify(WS)
      + ';document.getElementById("player-name").value=' + JSON.stringify(name) + ';joinGame()');
    await until(() => page.eval('gameState === "LOBBY" && ws.readyState === 1'), name + ' 大厅');
    return page;
  }
  async close() {
    for (const browserContextId of this.contexts) {
      try { await this.send('Target.disposeBrowserContext', { browserContextId }); } catch {}
    }
    this.socket.close();
  }
}

async function click(page, selector) {
  const point = await page.eval('(()=>{const e=document.querySelector(' + JSON.stringify(selector) + ');'
    + 'if(!e||e.disabled)throw Error("按钮不可用: "+' + JSON.stringify(selector) + ');'
    + 'e.scrollIntoView({block:"center",behavior:"instant"});const r=e.getBoundingClientRect();'
    + 'if(!r.width||!r.height)throw Error("按钮不可见");return {x:r.left+r.width/2,y:r.top+r.height/2}})()');
  if (page.mobile) {
    await page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    await page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', clickCount: 1, ...point });
    await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, ...point });
  }
}
async function quantity(page, value) {
  await page.eval('(()=>{const select=document.getElementById("ld-quantity"),option=[...select.options].find(o=>Number(o.value)===' + value + ');'
    + 'if(select.disabled||!option||option.disabled)throw Error("数量不可选: ' + value + '");'
    + 'select.value=' + JSON.stringify(String(value)) + ';select.dispatchEvent(new Event("change",{bubbles:true}))})()');
}
async function layout(page, label) {
  const result = await page.eval('(()=>{const p=document.getElementById("liars-dice-panel").getBoundingClientRect();'
    + 'return {width:innerWidth,scroll:document.documentElement.scrollWidth,left:p.left,right:p.right,'
    + 'controls:[...document.querySelectorAll("#ld-faces button,#ld-quantity,#ld-submit,#ld-challenge")].map(e=>{const r=e.getBoundingClientRect();return {width:r.width,height:r.height}})}})()');
  check(label, result.scroll <= result.width + 1 && result.left >= 0 && result.right <= result.width + 1
    && result.controls.length === 9 && result.controls.every(r => r.width >= 44 && r.height >= 44), result);
}
async function privateDice(page, label) {
  const state = await page.eval('(()=>{const own=rpgView.players.find(p=>p.side===myStone);return {side:myStone,'
    + 'ownDice:own?.dice,ownCount:own?.diceCount,opponentsHidden:rpgView.players.filter(p=>p.side!==myStone).every(p=>!("dice" in p)),'
    + 'shown:[...document.querySelectorAll("#ld-hand .ld-die")].map(e=>Number(e.dataset.face)),'
    + 'seatFaces:document.querySelectorAll("#ld-players [data-face]").length}})()');
  check(label, Array.isArray(state.ownDice) && state.ownDice.length === state.ownCount && state.opponentsHidden
    && JSON.stringify(state.shown) === JSON.stringify(state.ownDice) && state.seatFaces === 0, state);
}
async function submitBid(page, encoded, label) {
  const before = await page.eval('({seq:moveSeq,sent:__sentMoves.length})');
  await quantity(page, Math.floor(encoded / 10));
  await click(page, '#ld-faces button[data-ld-face="' + encoded % 10 + '"]');
  check(label + '选择数量与点数不提前发送 MOVE', await page.eval('moveSeq===' + before.seq + '&&__sentMoves.length===' + before.sent));
  await click(page, '#ld-submit');
  await until(() => page.eval('__sentMoves.length===' + (before.sent + 1)), label + '提交');
  check(label + (page.mobile ? '单次触摸' : '单次点击') + '确认仅发送一条 MOVE',
    await page.eval('__sentMoves.length===' + (before.sent + 1) + '&&__sentMoves.at(-1).action===' + encoded));
  return before.seq;
}
async function sync(pages, seq, label) {
  await until(async () => (await Promise.all(pages.map(page => page.eval('moveSeq===' + seq)))).every(Boolean), label);
}
async function states(pages) {
  return Promise.all(pages.map(page => page.eval('({side:myStone,seq:moveSeq,version:actionVersion,view:rpgView})')));
}

// Explicit rendering fixtures cover rare eight-seat / spectator / eliminated states only.
// Real privacy, moves, reconnect, terminal state and replay are exercised against the service below.
async function renderingFixtures(page) {
  await page.eval('window.__ldSaved={view:rpgView,turn:currentTurn,version:actionVersion,side:myStone,id:myId,selection:liarsDiceSelection};');
  try {
    await page.eval('rpgView={kind:"LIARS_DICE",over:false,winner:null,round:4,totalDice:35,quantity:0,face:0,bidder:0,'
      + 'turn:myStone,canBid:true,canChallenge:false,legalBids:Array.from({length:35},(_,i)=>Array.from({length:6},(_,j)=>(i+1)*10+j+1)).flat(),'
      + 'players:Array.from({length:8},(_,i)=>({side:i+1,name:i===2?"<img src=x>离场者":"玩家 "+(i+1),diceCount:i===2?0:5,active:i!==2,departed:i===2,'
      + '...(i+1===myStone?{dice:[1,2,3,4,6]}:{})})),lastReveal:null,log:["八席渲染样例"]};currentTurn=myStone;actionVersion="ld-fixture-eight";renderLiarsDicePanel()');
    await layout(page, '显式八席手机渲染样例不横向溢出且控件至少 44px');
    check('显式八席样例显示全部座位并转义玩家名字', await page.eval('document.querySelectorAll("#ld-players .ld-seat").length===8&&!document.querySelector("#liars-dice-panel img")&&document.getElementById("ld-players").textContent.includes("<img src=x>离场者")'));
    const sentBeforeSelection = await page.eval('__sentMoves.length');
    await quantity(page, 3);
    await click(page, '#ld-faces button[data-ld-face="6"]');
    check('显式样例的本地叫注选择仍不发送 MOVE', await page.eval('__sentMoves.length===' + sentBeforeSelection + '&&!document.getElementById("ld-submit").disabled'));
    await page.eval('rpgView={...rpgView,legalBids:[11]};actionVersion="ld-fixture-new-version";renderLiarsDicePanel()');
    check('显式行动版本变化清除旧叫注选择并采用最新合法选项', await page.eval('document.getElementById("ld-quantity").value==="1"&&document.querySelectorAll("#ld-faces button[aria-pressed=true]").length===0&&document.getElementById("ld-submit").disabled&&[...document.querySelectorAll("#ld-faces button:enabled")].every(b=>b.dataset.ldFace==="1")&&__sentMoves.length===' + sentBeforeSelection));
    await page.eval('myStone=0;myId="SPECTATOR";rpgView={...rpgView,canBid:false,canChallenge:false,legalBids:[],players:rpgView.players.map(({dice,...p})=>p)};actionVersion="ld-fixture-spectator";renderLiarsDicePanel()');
    check('显式观战样例没有私骰且所有行动控件禁用', await page.eval('document.querySelectorAll("#ld-hand .ld-die").length===0&&[...document.querySelectorAll("#ld-faces button,#ld-quantity,#ld-submit,#ld-challenge")].every(e=>e.disabled)'));
    await page.eval('myStone=__ldSaved.side;myId=__ldSaved.id;rpgView={...rpgView,players:rpgView.players.map(p=>p.side===myStone?{...p,dice:[],diceCount:0,active:false}:p)};actionVersion="ld-fixture-eliminated";renderLiarsDicePanel()');
    check('显式淘汰样例不能叫注或质疑且没有残留私骰', await page.eval('document.querySelectorAll("#ld-hand .ld-die").length===0&&[...document.querySelectorAll("#ld-faces button,#ld-quantity,#ld-submit,#ld-challenge")].every(e=>e.disabled)'));
    await page.eval('rpgView={...rpgView,players:rpgView.players.map(p=>p.side===myStone?{...p,diceCount:1}:p)};renderLiarsDicePanel()');
    check('骰子数量与私骰列表不一致时清除旧牌面并锁定操作', await page.eval('document.getElementById("ld-status").textContent==="入座后，每人将获得 5 颗私有骰子"&&document.querySelectorAll("#ld-hand .ld-die,#ld-faces button").length===0&&[...document.querySelectorAll("#ld-quantity,#ld-submit,#ld-challenge")].every(e=>e.disabled)'));
  } finally {
    await page.eval('rpgView=__ldSaved.view;currentTurn=__ldSaved.turn;actionVersion=__ldSaved.version;myStone=__ldSaved.side;myId=__ldSaved.id;liarsDiceSelection=__ldSaved.selection;delete window.__ldSaved;renderLiarsDicePanel()');
  }
}

let chrome;
try {
  const info = await (await fetch('http://127.0.0.1:' + CDP + '/json/version')).json();
  const socket = new WebSocket(info.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  chrome = new Chrome(socket);
  const desktop = await chrome.page('吹牛桌面', 1280, 1000, false);
  const mobile = await chrome.page('吹牛手机', 390, 844, true);
  const pages = [desktop, mobile];
  await desktop.eval('[...document.querySelectorAll("#game-categories button")].find(b=>b.textContent==="派对").click()');
  check('派对分类包含骰盅吹牛', await desktop.eval('selectedCategory==="party"&&!!document.querySelector("[data-game-type=LIARS_DICE]")'));
  await click(desktop, '[data-game-type=LIARS_DICE] [data-rules]');
  check('规则明确私骰、数量优先、开盅失骰及 1 点不万能', await desktop.eval('(()=>{const t=document.getElementById("rules-body").textContent;return t.includes("只有你")&&t.includes("1 点不是万能")&&t.includes("数量更大")&&t.includes("数量相同")&&t.includes("失去 1")&&t.includes("重摇")})()'));
  check('规则展示 2–8 人与每步 30 秒、每方 10 分钟', await desktop.eval('(()=>{const t=document.getElementById("rules-meta").textContent;return t.includes("2–8 人")&&t.includes("30 秒")&&t.includes("10 分钟")})()'));
  await click(desktop, '#rules-close');
  await click(desktop, '[data-game-type=LIARS_DICE]');
  check('大厅人数可选 2 至 8，默认四席', await desktop.eval('document.getElementById("room-player-count").value==="4"&&[...document.getElementById("room-player-count").options].map(o=>Number(o.value)).join(",")==="2,3,4,5,6,7,8"'));
  await desktop.eval('document.getElementById("room-player-count").value="2";document.getElementById("room-player-count").dispatchEvent(new Event("change",{bubbles:true}))');
  await click(desktop, 'button[onclick="createRoom()"]');
  await until(() => desktop.eval('gameState==="WAITING"&&!!roomId'), '创建双人私房');
  const room = await desktop.eval('roomId');
  await mobile.eval('joinSpecificRoom(' + JSON.stringify(room) + ',"LIARS_DICE")');
  await until(async () => (await Promise.all(pages.map(page => page.eval('gameState==="PLAYING"&&rpgView?.kind==="LIARS_DICE"')))).every(Boolean), '双人真实开局');
  await layout(desktop, '桌面真实骰桌无横向溢出且控件至少 44px');
  await layout(mobile, '390px 真实骰桌无横向溢出且控件至少 44px');
  await privateDice(desktop, '桌面当前局面只收到并显示自己的五颗骰子');
  await privateDice(mobile, '手机当前局面只收到并显示自己的五颗骰子');
  await desktop.eval('document.getElementById("liars-dice-panel").scrollIntoView({block:"start",behavior:"instant"})');
  await desktop.shot('liars-desktop');
  await renderingFixtures(mobile);

  // Seat order comes from the authoritative turn, not JOIN arrival order.
  let snapshots = await states(pages);
  let actor = snapshots.findIndex(state => state.side === snapshots[0].view.turn);
  let seq = await submitBid(pages[actor], 24, '首位叫 2 个 4 点：');
  await sync(pages, seq + 1, '首注双端同步');
  check('已提交叫注锁住该玩家行动控件', await pages[actor].eval('document.getElementById("ld-submit").disabled&&document.getElementById("ld-quantity").disabled'));
  snapshots = await states(pages);
  actor = snapshots.findIndex(state => state.side === snapshots[0].view.turn);
  await quantity(pages[actor], 2);
  check('同数量只允许更大点数，较小数量不能选择', await pages[actor].eval('(()=>{const legal=rpgView.legalBids.filter(n=>Math.floor(n/10)===2).map(n=>n%10);const enabled=[...document.querySelectorAll("#ld-faces button:enabled")].map(b=>Number(b.dataset.ldFace));return JSON.stringify(legal)==="[5,6]"&&JSON.stringify(enabled)===JSON.stringify(legal)&&[...document.getElementById("ld-quantity").options].every(o=>Number(o.value)>=2||o.disabled)})()'));
  seq = await submitBid(pages[actor], 25, '下一席同数量升至 5 点：');
  await sync(pages, seq + 1, '升点叫注双端同步');

  const beforeReload = await mobile.eval('({origin:performance.timeOrigin,seq:moveSeq,version:actionVersion,dice:rpgView.players.find(p=>p.side===myStone).dice})');
  await mobile.send('Page.reload');
  await until(() => mobile.eval('performance.timeOrigin!==' + beforeReload.origin + '&&typeof joinGame==="function"'), '手机真实刷新');
  await mobile.eval('document.getElementById("ws-url").value=' + JSON.stringify(WS) + ';joinGame()');
  await until(() => mobile.eval('gameState==="PLAYING"&&rpgView?.kind==="LIARS_DICE"&&moveSeq===' + beforeReload.seq), '手机重新加入当前骰局');
  check('刷新重连恢复同一行动版本与原私骰', await mobile.eval('actionVersion===' + JSON.stringify(beforeReload.version) + '&&JSON.stringify(rpgView.players.find(p=>p.side===myStone).dice)===' + JSON.stringify(JSON.stringify(beforeReload.dice))));
  await privateDice(mobile, '重连仍不暴露对手新骰');

  let challenges = 0;
  while (await desktop.eval('gameState==="PLAYING"') && challenges < 10) {
    snapshots = await states(pages);
    const view = snapshots[0].view;
    actor = snapshots.findIndex(state => state.side === view.turn);
    assert.ok(actor >= 0, '必须存在服务端当前行动席');
    const page = pages[actor], state = snapshots[actor];
    if (!view.bidder) {
      const encoded = state.view.legalBids[0];
      assert.ok(Number.isInteger(encoded));
      seq = await submitBid(page, encoded, '第 ' + view.round + ' 轮最低合法叫注：');
      await sync(pages, seq + 1, '新一轮叫注同步');
      continue;
    }
    const oldDice = snapshots.map(s => ({ side: s.side, dice: s.view.players.find(p => p.side === s.side).dice }));
    const counts = new Map(view.players.map(p => [p.side, p.diceCount]));
    const sent = await page.eval('__sentMoves.length');
    await click(page, '#ld-challenge');
    await sync(pages, state.seq + 1, '真实开盅双端同步');
    check((page.mobile ? '单次触摸' : '单次点击') + '开盅仅发送一条 MOVE', await page.eval('__sentMoves.length===' + (sent + 1) + '&&__sentMoves.at(-1).action===0'));
    challenges++;
    const after = await states(pages), reveal = after[0].view.lastReveal;
    const actual = oldDice.flatMap(p => p.dice).filter(face => face === view.face).length;
    const loser = actual >= view.quantity ? state.side : view.bidder;
    check('第 ' + challenges + ' 次开盅按真实点数判负且恰好失去一骰', reveal.actual === actual && reveal.loser === loser
      && reveal.remaining === counts.get(loser) - 1 && after[0].view.totalDice === view.totalDice - 1
      && JSON.stringify(after[0].view.lastReveal) === JSON.stringify(after[1].view.lastReveal), reveal);
    check('第 ' + challenges + ' 次开盅公开的是刚结束一轮的全部骰子', oldDice.every(p => JSON.stringify(reveal.players.find(r => r.side === p.side)?.dice) === JSON.stringify(p.dice))
      && await mobile.eval('document.querySelectorAll("#ld-reveal .ld-die[data-face]").length===' + view.totalDice + '&&!document.getElementById("ld-reveal").hidden'));
    await privateDice(desktop, '开盅后桌面新骰仍私有，第 ' + challenges + ' 次');
    await privateDice(mobile, '开盅后手机新骰仍私有，第 ' + challenges + ' 次');
    if (challenges === 1) {
      await mobile.eval('document.getElementById("ld-reveal").scrollIntoView({block:"center",behavior:"instant"})');
      await mobile.shot('liars-mobile-reveal');
      await mobile.eval('document.getElementById("liars-dice-panel").scrollIntoView({block:"start",behavior:"instant"})');
      await mobile.shot('liars-mobile');
    }
    // Leave a small human-like pause between rounds without changing game state.
    await sleep(350);
  }
  await until(async () => (await Promise.all(pages.map(page => page.eval('gameState==="OVER"')))).every(Boolean), '双人自然终局');
  check('真实鼠标和触摸自然完成整局，双方胜者一致且恰剩一位存活', await desktop.eval('rpgView.over&&rpgView.players.filter(p=>p.active).length===1')
    && await mobile.eval('rpgView.over') && await desktop.eval('rpgView.winner') === await mobile.eval('rpgView.winner') && challenges <= 9);
  check('终局控件全部锁定且结算解释本玩法', await mobile.eval('[...document.querySelectorAll("#ld-faces button,#ld-quantity,#ld-submit,#ld-challenge")].every(e=>e.disabled)&&document.getElementById("gameover-insight").textContent.includes("骰")'));

  let record;
  await until(async () => {
    const response = await fetch(REST + '/api/games?gameType=LIARS_DICE&limit=10');
    if (!response.ok) return false;
    record = (await response.json()).find(r => r.roomId === room);
    return !!record;
  }, '完整自然对局持久化');
  const detailResponse = await fetch(REST + '/api/games/' + record.id);
  assert.ok(detailResponse.ok);
  const detail = await detailResponse.json();
  check('持久化战报保存全部叫注和完整开盅骰面', detail.moveHistory.length === await desktop.eval('moveSeq')
    && detail.moveHistory.filter(m => m[1] === 1).length === challenges
    && detail.moveHistory.filter(m => m[1] === 1).every(m => m.length > 9));
  await mobile.eval('document.getElementById("gameover-overlay").classList.remove("show");openRecordReplay(' + JSON.stringify(record.id) + ',"LIARS_DICE")');
  await until(() => mobile.eval('document.getElementById("replay-modal").classList.contains("show")&&rmMoves.length===' + detail.moveHistory.length), '实际持久化复盘弹窗');
  await mobile.eval('rmSeek(rmMoves.length)');
  check('实际复盘逐手解释叫注、开盅、失骰与揭晓，无通用行动占位', await mobile.eval('(()=>{const t=document.getElementById("rm-rpg-log").textContent;return document.querySelectorAll("#rm-rpg-log > div").length===' + detail.moveHistory.length + '&&t.includes("叫注")&&t.includes("开盅质疑")&&t.includes("实际")&&t.includes("失去 1")&&t.includes("揭晓")&&!/行动 \\d/.test(t)})()'));
  check('手机实际复盘弹窗无横向裁切且操作按钮至少 44px', await mobile.eval('(()=>{const box=document.querySelector(".replay-modal-box"),r=box.getBoundingClientRect(),ctrl=document.querySelector(".replay-modal-ctrl");return box.scrollWidth<=box.clientWidth+1&&r.left>=0&&r.right<=innerWidth+1&&[...ctrl.children,...document.querySelectorAll(".replay-modal-head .leave-btn")].filter(e=>getComputedStyle(e).display!=="none").every(e=>{const b=e.getBoundingClientRect();return b.left>=r.left&&b.right<=r.right+1&&(e.tagName!=="BUTTON"||(b.width>=44&&b.height>=44))})})()'));
  await mobile.eval('rmSeek(0)');
  check('实际战报可定位起点，起点没有未来开盅记录', await mobile.eval('rmIndex===0&&document.getElementById("rm-rpg-log").textContent.includes("还没有")'));
  await mobile.eval('rmSeek(rmMoves.length)');
  await mobile.shot('liars-mobile-replay');

  // A real LEAVE must deliver the final personalized view before GAME_OVER.
  // Close normal UI layers and use the room's actual leave controls throughout.
  await click(mobile, '#replay-modal button[onclick="closeRecordReplay()"]');
  await click(desktop, '#gameover-overlay button[onclick="dismissOverlay()"]');
  const roomLeaveButton = '.panel-title button.leave-btn[onclick="leaveRoom()"]';
  await click(desktop, roomLeaveButton);
  await click(mobile, roomLeaveButton);
  await until(async () => (await Promise.all(pages.map(page => page.eval('gameState==="LOBBY"')))).every(Boolean), '双方真实离开已结束房间');
  await click(desktop, '[data-game-type=LIARS_DICE]');
  await desktop.eval('document.getElementById("room-player-count").value="2";document.getElementById("room-player-count").dispatchEvent(new Event("change",{bubbles:true}))');
  await click(desktop, 'button[onclick="createRoom()"]');
  await until(() => desktop.eval('gameState==="WAITING"&&!!roomId&&roomId!==' + JSON.stringify(room)), '另建真实双人退出验证房');
  const leaveRoom = await desktop.eval('roomId');
  await mobile.eval('joinSpecificRoom(' + JSON.stringify(leaveRoom) + ',"LIARS_DICE")');
  await until(async () => (await Promise.all(pages.map(page => page.eval('gameState==="PLAYING"&&rpgView?.kind==="LIARS_DICE"')))).every(Boolean), '真实退出验证双人开局');
  const leaveStates = await states(pages);
  const leaverIndex = leaveStates.findIndex(state => state.side === leaveStates[0].view.turn);
  const survivorIndex = 1 - leaverIndex;
  const leaver = pages[leaverIndex], survivor = pages[survivorIndex];
  const leaverSide = leaveStates[leaverIndex].side, survivorSide = leaveStates[survivorIndex].side;
  const leaveSeq = await submitBid(leaver, 26, '真实离开前叫 2 个 6 点：');
  await sync(pages, leaveSeq + 1, '离开前叫注双端同步');
  await survivor.eval('window.__liarsLeaveOver=null;ws.addEventListener("message",event=>{try{const message=typeof event.data==="string"?JSON.parse(event.data):event.data instanceof ArrayBuffer?decodeBinary(event.data):null;if(message?.type==="GAME_OVER")window.__liarsLeaveOver=JSON.parse(message.data||"{}")}catch{}})');
  const leaveMessages = await leaver.eval('__sentMessages.filter(message=>message.type==="LEAVE").length');
  await click(leaver, roomLeaveButton);
  await until(() => survivor.eval('gameState==="OVER"&&document.getElementById("gameover-overlay").classList.contains("show")'), '真实 LEAVE 触发留场者结算');
  check('真实离开按钮发送一条 LEAVE 并让退出者回到大厅', await leaver.eval('gameState==="LOBBY"&&__sentMessages.filter(message=>message.type==="LEAVE").length===' + (leaveMessages + 1)));
  check('实际服务端离开结算原因是 LEFT', await survivor.eval('window.__liarsLeaveOver?.finishReason==="LEFT"'));
  await click(survivor, '#gameover-overlay button[onclick="dismissOverlay()"]');
  const leftFinal = await survivor.eval('({over:rpgView.over,winner:rpgView.winner,active:rpgView.players.filter(player=>player.active).map(player=>player.side),departed:rpgView.players.find(player=>player.side===' + leaverSide + '),quantity:rpgView.quantity,face:rpgView.face,bidder:rpgView.bidder,lastReveal:rpgView.lastReveal,status:document.getElementById("ld-status").textContent,bid:document.getElementById("ld-bid").textContent,disabled:[...document.querySelectorAll("#ld-faces button,#ld-quantity,#ld-submit,#ld-challenge")].every(element=>element.disabled),overlay:document.getElementById("gameover-overlay").classList.contains("show")})');
  check('关闭真实退出结算后面板已是唯一留场者获胜的最终局面', leftFinal.over && leftFinal.winner === survivorSide
    && JSON.stringify(leftFinal.active) === JSON.stringify([survivorSide]) && leftFinal.departed?.diceCount === 0
    && leftFinal.departed?.departed === true && leftFinal.departed?.active === false && !leftFinal.overlay, leftFinal);
  check('真实退出最终面板清除旧叫注且不再提示等待行动，全部控件禁用', leftFinal.quantity === 0 && leftFinal.face === 0 && leftFinal.bidder === 0
    && !leftFinal.lastReveal && leftFinal.status.includes('本局结束') && !/等待|轮到你|加注或开盅/.test(leftFinal.status + leftFinal.bid)
    && !/2\s*个\s*6/.test(leftFinal.bid) && leftFinal.disabled, leftFinal);
  await survivor.eval('document.getElementById("liars-dice-panel").scrollIntoView({block:"start",behavior:"instant"})');
  await survivor.shot('liars-left-final');

  const solo = await chrome.page('吹牛困难人机', 1280, 1000, false);
  await click(solo, '[data-game-type=LIARS_DICE]');
  await solo.eval('document.getElementById("room-player-count").value="2";document.getElementById("room-player-count").dispatchEvent(new Event("change",{bubbles:true}))');
  await click(solo, '[data-solo=LIARS_DICE]');
  await until(() => solo.eval('document.getElementById("difficulty-dialog").classList.contains("show")'), '真实人机难度选择');
  await click(solo, '#difficulty-dialog [data-diff="6"]');
  await until(() => solo.eval('gameState==="PLAYING"&&rpgView?.kind==="LIARS_DICE"&&rpgView.players.length===2'), '困难双人人机开局');
  check('界面先选双人再选困难，实际建房与 ADD_AI 均采用该配置', await solo.eval('__sentMessages.some(m=>m.type==="JOIN"&&m.gameType==="LIARS_DICE"&&m.playerCount===2&&m.entryMode==="AI")&&__sentMessages.some(m=>m.type==="ADD_AI"&&m.data==="6")'));
  await until(() => solo.eval('rpgView.turn===myStone&&rpgView.canBid'), '困难电脑交还行动', 20000);
  const soloState = await solo.eval('({seq:moveSeq,legal:rpgView.legalBids})');
  await submitBid(solo, soloState.legal[0], '真实困难人机叫注：');
  await until(() => solo.eval('moveSeq>=' + (soloState.seq + 2) + '&&(rpgView.turn===myStone||rpgView.over)'), '困难 AI 真实响应', 20000);
  check('困难 AI 接受真实玩家行动后完成合法响应', await solo.eval('moveSeq>=' + (soloState.seq + 2) + '&&rpgView.kind==="LIARS_DICE"'));
  await privateDice(solo, '困难人机局同样只下发自己的当前骰面');
  await solo.eval('document.getElementById("liars-dice-panel").scrollIntoView({block:"start",behavior:"instant"})');
  await solo.shot('liars-hard-ai');
  check('所有隔离页面无脚本异常或控制台错误', chrome.errors.length === 0, chrome.errors);
  console.log('[ui-liars-dice] natural challenges=' + challenges + ', record=' + record.id);
  console.log('[ui-liars-dice] PASS ' + passed + '/' + passed);
} catch (error) {
  console.error('[ui-liars-dice] FAIL', error.stack);
  for (const [index, page] of (chrome?.pages || []).entries()) {
    try {
      console.error('[ui-liars-dice] state', index, await page.eval('({gameState,myStone,moveSeq,currentTurn,actionVersion,view:rpgView,alert:window.__alert})'));
      await page.shot('liars-failure-' + index);
    } catch {}
  }
  process.exitCode = 1;
} finally {
  if (chrome) await chrome.close();
}

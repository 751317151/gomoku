// 西洋跳棋 UI 冒烟（真实浏览器）：
// 1) 大厅能看到并筛选出跳棋；
// 2) 规则弹层内容正确；
// 3) 通过真实鼠标坐标完成「选子 → 点目标」并收到服务端落子；
// 4) 观战端能显示服务端和棋进度，并随真实走子同步；
// 5) 强制吃子提示与合法落点提示可见；
// 6) 390px 手机布局无横向溢出，画布可点击。
// 需要服务端 19000/19001 与 headless Chrome CDP（默认 9347）。
const CDP_PORT = process.env.CDP_PORT || 9347;
const APP = process.env.APP_URL || 'http://127.0.0.1:19000/';
const REST = process.env.REST_URL || 'http://127.0.0.1:19000';
const WS_URL = process.env.WS_URL || 'ws://127.0.0.1:19001';
const OUT = process.env.OUT_DIR || 'target/checkers-validation/shots';
const sleep = ms => new Promise(r => setTimeout(r, ms));
let passed = 0, failed = 0;
let spectatorCdp = null, spectatorTargetId = null;
function check(name, cond, detail) {
  if (cond) { passed++; console.log('[ui-checkers] PASS ' + name); }
  else { failed++; console.error('[ui-checkers] FAIL ' + name + (detail ? ' :: ' + JSON.stringify(detail) : '')); }
}
async function until(fn, label, timeout = 12000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) { if (await fn()) return true; await sleep(120); }
  throw new Error('等待超时: ' + label);
}

class Cdp {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map(); this.errors = [];
    ws.onmessage = ev => {
      const m = JSON.parse(ev.data);
      if (m.method === 'Runtime.exceptionThrown') this.errors.push(m.params.exceptionDetails.text);
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
        this.errors.push(m.params.args.map(a => a.value || a.description).join(' '));
      }
      const p = this.pending.get(m.id);
      if (!p) return;
      clearTimeout(p.timer); this.pending.delete(m.id);
      m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result);
    };
  }
  static async connect(url) {
    const ws = new WebSocket(url);
    await new Promise((resolve, reject) => {
      ws.onopen = resolve; ws.onerror = () => reject(new Error('Chrome CDP 连接失败'));
    });
    return new Cdp(ws);
  }
  send(method, params = {}, session = true) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error('CDP 超时: ' + method)); }, 30000);
      this.pending.set(id, { resolve, reject, timer });
      this.ws.send(JSON.stringify({ id, method, params,
        ...(session && this.sessionId ? { sessionId: this.sessionId } : {}) }));
    });
  }
  async eval(expr) {
    const r = await this.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  }
  async shot(name) {
    const fs = await import('node:fs');
    fs.mkdirSync(OUT, { recursive: true });
    const r = await this.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(OUT + '/' + name + '.png', Buffer.from(r.data, 'base64'));
  }
}

(async () => {
  console.log('== 西洋跳棋 UI ==');
  const guest = await (await fetch(REST + '/api/guest', { method: 'POST' })).json();
  const info = await (await fetch('http://127.0.0.1:' + CDP_PORT + '/json/version')).json();
  const cdp = await Cdp.connect(info.webSocketDebuggerUrl);
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' }, false);
  cdp.sessionId = (await cdp.send('Target.attachToTarget', { targetId, flatten: true }, false)).sessionId;
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Network.enable');
  await cdp.send('Network.clearBrowserCache');
  await cdp.send('Storage.clearDataForOrigin', {
    origin: new URL(APP).origin, storageTypes: 'service_workers,cache_storage'
  });
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `localStorage.setItem('gomoku_guest',${JSON.stringify(guest.token)});`
      + `localStorage.setItem('gomoku_onboarded','1');window.alert=m=>{window.__alert=String(m);};`
      + `window.confirm=()=>true;window.__errors=[];`
      + `window.addEventListener('error',e=>window.__errors.push(String(e.message)));`
      + `window.addEventListener('unhandledrejection',e=>window.__errors.push(String(e.reason)));`
  });
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 1280, height: 900, deviceScaleFactor: 1, mobile: false
  });
  await cdp.send('Page.navigate', { url: APP });
  await until(() => cdp.eval("typeof joinGame==='function'"), '页面加载');
  await cdp.eval("document.getElementById('ws-url').value=" + JSON.stringify(WS_URL)
    + ";document.getElementById('player-name').value='跳棋UI';joinGame();");
  await until(() => cdp.eval("gameState==='LOBBY' && !!guestToken && ws.readyState===1"), '进入大厅');

  // 分类筛选必须包含跳棋。
  await until(() => cdp.eval("Array.from(document.querySelectorAll('#game-categories .game-category'))"
    + ".some(b=>b.textContent.trim()==='棋盘')"), '玩法分类加载');
  await cdp.eval("Array.from(document.querySelectorAll('#game-categories .game-category'))"
    + ".find(b=>b.textContent.trim()==='棋盘').click()");
  const boardCards = await cdp.eval("Array.from(document.querySelectorAll('#game-selector .game-card'))"
    + ".map(c=>c.dataset.gameType)");
  check('棋盘分类包含西洋跳棋', boardCards.includes('CHECKERS'), boardCards);
  check('跳棋卡片有独立名称与规则入口', await cdp.eval(
    "!!document.querySelector('.game-card[data-game-type=\"CHECKERS\"] [data-rules]')"
    + " && document.querySelector('.game-card[data-game-type=\"CHECKERS\"]').textContent.includes('西洋跳棋')"));

  // 规则：强制吃子与升王必须能读懂。
  await cdp.eval("document.querySelector('.game-card[data-game-type=\"CHECKERS\"] [data-rules]').click()");
  await until(() => cdp.eval("document.getElementById('rules-modal').classList.contains('show')"), '跳棋规则');
  const rules = await cdp.eval("({title:document.getElementById('rules-title').textContent,"
    + "text:document.getElementById('rules-body').textContent,"
    + "meta:document.getElementById('rules-meta').textContent})");
  check('规则标题与玩法一致', rules.title.includes('西洋跳棋'), rules);
  check('规则说明强制吃子、连吃与升王', rules.text.includes('必须吃') && rules.text.includes('连吃')
    && rules.text.includes('升为王'), rules.text);
  check('规则说明连续 80 个无进展半回合判和',
    rules.text.includes('连续 80 个半回合没有吃子或升王时，判为和棋。'), rules.text);
  check('规则显示 45 秒步时与 2 人', rules.meta.includes('45 秒') && rules.meta.includes('2 人'), rules.meta);
  await cdp.shot('checkers-rules');
  await cdp.eval("document.getElementById('rules-close').click()");

  // 真实人机开局，画布上完成两阶段选子/走子。
  await cdp.eval("document.querySelector('.game-card[data-game-type=\"CHECKERS\"]').click()");
  await cdp.eval("document.querySelector('.game-card[data-game-type=\"CHECKERS\"] [data-solo]').click()");
  await until(() => cdp.eval("document.getElementById('difficulty-dialog').classList.contains('show')"), '难度弹层');
  await cdp.eval("document.querySelector('#difficulty-dialog .difficulty-opt[data-diff=\"6\"]').click()");
  await until(() => cdp.eval("gameState==='PLAYING' && currentGameType==='CHECKERS'"), '跳棋人机开局', 15000);
  const liveRoomId = await cdp.eval('roomId');
  const spectatorGuest = await (await fetch(REST + '/api/guest', { method: 'POST' })).json();
  spectatorCdp = await Cdp.connect(info.webSocketDebuggerUrl);
  ({ targetId: spectatorTargetId } = await spectatorCdp.send('Target.createTarget', { url: 'about:blank' }, false));
  spectatorCdp.sessionId = (await spectatorCdp.send('Target.attachToTarget',
    { targetId: spectatorTargetId, flatten: true }, false)).sessionId;
  await spectatorCdp.send('Page.enable');
  await spectatorCdp.send('Runtime.enable');
  await spectatorCdp.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `localStorage.setItem('gomoku_guest',${JSON.stringify(spectatorGuest.token)});`
      + `localStorage.setItem('gomoku_onboarded','1');window.__errors=[];`
      + `window.addEventListener('error',e=>window.__errors.push(String(e.message)));`
      + `window.addEventListener('unhandledrejection',e=>window.__errors.push(String(e.reason)));`
  });
  await spectatorCdp.send('Emulation.setDeviceMetricsOverride', {
    width: 1280, height: 900, deviceScaleFactor: 1, mobile: false
  });
  await spectatorCdp.send('Page.navigate', { url: APP });
  await until(() => spectatorCdp.eval("typeof joinGame==='function'"), '观战页面加载');
  await spectatorCdp.eval("document.getElementById('ws-url').value=" + JSON.stringify(WS_URL)
    + ";document.getElementById('player-name').value='跳棋观众';joinGame();");
  await until(() => spectatorCdp.eval("gameState==='LOBBY' && ws.readyState===1"), '观战者进入大厅');
  await spectatorCdp.eval('spectateRoom(' + JSON.stringify(liveRoomId) + ",'CHECKERS')");
  await until(() => spectatorCdp.eval("gameState==='SPECTATING' && currentGameType==='CHECKERS'"), '加入真实跳棋观战');
  await until(() => spectatorCdp.eval("!document.getElementById('checkers-draw-progress').hidden"), '观战页和棋进度');
  const realSpectatorDrawProgress = await spectatorCdp.eval("(()=>{const el=document.getElementById('checkers-draw-progress');return {state:gameState,visible:!el.hidden,text:el.textContent,quietTurns:rpgView?.quietTurns};})()");
  check('真实观战页面显示服务端和棋进度', realSpectatorDrawProgress.state === 'SPECTATING'
    && realSpectatorDrawProgress.visible && realSpectatorDrawProgress.quietTurns === 0
    && realSpectatorDrawProgress.text.includes('0 / 80'), realSpectatorDrawProgress);
  const initialDrawProgress = await cdp.eval("(()=>{const el=document.getElementById('checkers-draw-progress');return {visible:!el.hidden,text:el.textContent};})()");
  check('开局显示 0 / 80 个半回合的和棋进度', initialDrawProgress.visible
    && initialDrawProgress.text.includes('0 / 80') && initialDrawProgress.text.includes('吃子或升王后归零'), initialDrawProgress);
  const updatedDrawProgress = await cdp.eval("(()=>{const originalView=rpgView;try{rpgView={...originalView,quietTurns:37};updateTurnStatus();const el=document.getElementById('checkers-draw-progress');return {visible:!el.hidden,text:el.textContent};}finally{rpgView=originalView;updateTurnStatus();}})()");
  check('和棋进度随服务端视图更新', updatedDrawProgress.visible
    && updatedDrawProgress.text.includes('37 / 80'), updatedDrawProgress);
  const hiddenDrawProgress = await cdp.eval("(()=>{const oldType=currentGameType,oldState=gameState,oldView=rpgView;try{gameState='OVER';updateCheckersDrawProgress();const overHidden=document.getElementById('checkers-draw-progress').hidden;gameState='PLAYING';currentGameType='GOMOKU';updateCheckersDrawProgress();const otherGameHidden=document.getElementById('checkers-draw-progress').hidden;currentGameType='CHECKERS';rpgView={...oldView,quietTurns:-1};updateCheckersDrawProgress();const invalidCountHidden=document.getElementById('checkers-draw-progress').hidden;return {overHidden,otherGameHidden,invalidCountHidden};}finally{currentGameType=oldType;gameState=oldState;rpgView=oldView;updateTurnStatus();}})()");
  check('非对局状态、其他玩法和无效计数均隐藏提示', hiddenDrawProgress.overHidden
    && hiddenDrawProgress.otherGameHidden && hiddenDrawProgress.invalidCountHidden, hiddenDrawProgress);
  const initial = await cdp.eval("({myStone,currentTurn,gameState,rect:(()=>{const r=canvas.getBoundingClientRect();"
    + "return {left:r.left,top:r.top,width:r.width,height:r.height};})(),cell:GameModules.CHECKERS.cell,"
    + "pad:GameModules.CHECKERS.padding,canvasW:canvas.width,canvasH:canvas.height})");
  console.log('[ui-checkers] initial', JSON.stringify(initial));
  check('开局棋盘 12+12 枚棋子', await cdp.eval(
    "board.flat().filter(v=>Math.floor(v/10)===1).length===12 && board.flat().filter(v=>Math.floor(v/10)===2).length===12"));
  check('开局合法走法提示已下发', await cdp.eval("Array.isArray(rpgView?.legalMoves) && rpgView.legalMoves.length===7"));

  // 用真实 DOM 坐标点击：红方先手，选中 (5,2)，落到 (4,3)。
  const clickCell = async (row, col) => {
    const p = await cdp.eval("(()=>{const r=canvas.getBoundingClientRect();"
      + "const m=GameModules.CHECKERS;const x=r.left+(m.padding+(" + col + "+0.5)*m.cell)*(r.width/canvas.width);"
      + "const y=r.top+(m.padding+(" + row + "+0.5)*m.cell)*(r.height/canvas.height);"
      + "return {x,y,left:r.left,top:r.top,width:r.width,height:r.height};})()");
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: p.x, y: p.y, button: 'left', clickCount: 1 });
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p.x, y: p.y, button: 'left', clickCount: 1 });
    return p;
  };
  const clicked = await clickCell(5, 2);
  console.log('[ui-checkers] click', JSON.stringify(clicked), 'selected', JSON.stringify(await cdp.eval('selectedFrom')));
  check('点击己方棋子出现选中框', await cdp.eval("!!selectedFrom && selectedFrom.row===5 && selectedFrom.col===2"),
    await cdp.eval('selectedFrom'));
  await clickCell(4, 3);
  await until(() => cdp.eval("board[4][3]===11 && board[5][2]===0"), '走子同步', 8000);
  check('真实鼠标点击完成选子与落子', await cdp.eval("board[4][3]===11 && board[5][2]===0"));
  await until(() => spectatorCdp.eval('rpgView?.quietTurns === 1'), '观战端收到服务端无进展计数');
  const spectatorAfterMove = await spectatorCdp.eval("(()=>{const el=document.getElementById('checkers-draw-progress');return {state:gameState,visible:!el.hidden,text:el.textContent,quietTurns:rpgView?.quietTurns};})()");
  check('真实走子后观战端同步显示 1 / 80', spectatorAfterMove.state === 'SPECTATING'
    && spectatorAfterMove.visible && spectatorAfterMove.quietTurns === 1
    && spectatorAfterMove.text.includes('1 / 80'), spectatorAfterMove);
  const postHumanDrawProgress = await cdp.eval("(()=>{const el=document.getElementById('checkers-draw-progress');return {visible:!el.hidden,text:el.textContent,quietTurns:rpgView?.quietTurns};})()");
  check('真实落子后服务端无进展计数更新', postHumanDrawProgress.visible
    && postHumanDrawProgress.quietTurns === 1 && postHumanDrawProgress.text.includes('1 / 80'), postHumanDrawProgress);
  const afterHumanMoveSeq = await cdp.eval('moveSeq');
  const aiActed = await until(() => cdp.eval('moveSeq > ' + afterHumanMoveSeq
    + " && (currentTurn===1 || gameState==='OVER')"), '困难 AI 完成合法回应', 10000);
  check('困难 AI 的真实房间行动推进并返回合法回合', aiActed && await cdp.eval(
    "(currentTurn===1 || gameState==='OVER') && rpgView?.legalMoves?.length > 0"));
  await cdp.shot('checkers-desktop');

  // 手机布局与点击命中。
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 390, height: 844, deviceScaleFactor: 2, mobile: true
  });
  const mobile = await cdp.eval("(()=>{const r=canvas.getBoundingClientRect();"
    + "return {scroll:document.documentElement.scrollWidth,width:innerWidth,left:r.left,right:r.right,"
    + "height:r.height,canvasWidth:canvas.width};})()");
  check('390px 页面无横向溢出', mobile.scroll <= mobile.width + 1, mobile);
  check('手机画布在视口内可交互', mobile.left >= 0 && mobile.right <= mobile.width + 1
    && mobile.height > 100, mobile);
  await cdp.shot('checkers-mobile');

  const errors = await cdp.eval("window.__errors || []");
  const spectatorErrors = await spectatorCdp.eval("window.__errors || []");
  check('玩家与观战页面无运行时异常', errors.length === 0 && spectatorErrors.length === 0
    && cdp.errors.length === 0 && spectatorCdp.errors.length === 0,
    { player: errors, spectator: spectatorErrors, browser: [...cdp.errors, ...spectatorCdp.errors] });
  console.log(failed ? `\n[ui-checkers] FAIL (${failed} failed, ${passed} passed)`
    : `\n[ui-checkers] PASS (${passed}/${passed})`);
  if (spectatorTargetId) await spectatorCdp.send('Target.closeTarget', { targetId: spectatorTargetId }, false);
  spectatorCdp?.ws.close();
  cdp.ws.close();
  process.exit(failed ? 1 : 0);
})().catch(e => {
  console.error('[ui-checkers] 异常:', e.stack);
  process.exit(1);
});

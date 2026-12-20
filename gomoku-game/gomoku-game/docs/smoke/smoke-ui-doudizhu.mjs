// 斗地主 UI 冒烟（真实浏览器）：
// 1) 大厅卡牌分类包含斗地主，规则可打开；
// 2) 人机局有三席、17 张手牌、底牌保密；
// 3) 点击叫分后地主获得底牌，手牌可多选；
// 4) 提示按钮只会选牌，不自动出牌；真实出牌经服务端接受，困难 AI 实际应手；
// 5) 公开记牌器、390px 布局、触控高度与无运行时异常；保存脱敏 WS 事件证据。
// 随机发牌只验证真实房间链路，不以浏览器断言证明确定牌组策略。
// 默认服务 19000/19001，Chrome CDP 9351。
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const CDP_PORT = process.env.CDP_PORT || 9351;
const APP = process.env.APP_URL || 'http://127.0.0.1:19000/';
const REST = process.env.REST_URL || 'http://127.0.0.1:19000';
const WS_URL = process.env.WS_URL || 'ws://127.0.0.1:19001';
const OUT = process.env.OUT_DIR || 'target/doudizhu-validation/shots';
const sleep = ms => new Promise(r => setTimeout(r, ms));
let passed = 0, failed = 0;
let activeCdp;
const evidence = {};
function saveEvidence() {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, 'doudizhu-wire.json'), JSON.stringify({
    ...evidence, passed, failed, events: activeCdp?.gameEvents || []
  }, null, 2));
}
function check(name, cond, detail) {
  if (cond) { passed++; console.log('[ui-doudizhu] PASS ' + name); }
  else { failed++; console.error('[ui-doudizhu] FAIL ' + name + (detail ? ' :: ' + JSON.stringify(detail) : '')); }
}
async function until(fn, label, timeout = 12000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) { if (await fn()) return true; await sleep(120); }
  throw new Error('等待超时: ' + label);
}
class Cdp {
  constructor(ws) {
    this.ws = ws; this.id = 0; this.pending = new Map(); this.errors = []; this.gameEvents = [];
    ws.onmessage = ev => {
      const m = JSON.parse(ev.data);
      if (m.method === 'Network.webSocketFrameSent' || m.method === 'Network.webSocketFrameReceived') {
        this.recordGameFrame(m.method.endsWith('Sent') ? 'sent' : 'received', m.params.response?.payloadData);
      }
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
  recordGameFrame(direction, payload) {
    let message;
    try { message = JSON.parse(payload); } catch { return; }
    if (!['JOIN', 'ADD_AI', 'MOVE', 'GAME_START', 'GAME_MOVE', 'GAME_SYNC', 'GAME_OVER', 'ERROR'].includes(message.type)) return;
    let data;
    try { data = JSON.parse(message.data || '{}'); } catch { data = {}; }
    const view = data?.view || data?.roomData?.view;
    // Whitelist protocol/state fields only; never save guest tokens or private hand arrays.
    this.gameEvents.push({
      order: this.gameEvents.length, direction, type: message.type, stone: message.stone,
      moveSeq: message.moveSeq, actionVersion: message.actionVersion || data?.actionVersion,
      action: message.action, handIndices: message.handIndices, gameType: message.gameType,
      aiDifficulty: message.type === 'ADD_AI' ? message.data : undefined,
      error: message.type === 'ERROR' ? message.message : undefined,
      view: view ? { kind: view.kind, turn: view.turn, over: view.over, bidding: view.bidding,
        lastPlaySide: view.lastPlaySide, lastPlay: view.lastPlay, lastCombo: view.lastCombo,
        hintIndices: view.hintIndices, hintPass: view.hintPass, players: (view.players || []).map(player => ({
          side: player.side, handCount: player.handCount
        })) } : undefined
    });
  }
  static async connect(url) {
    const ws = new WebSocket(url);
    await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = () => reject(new Error('Chrome CDP 连接失败')); });
    return new Cdp(ws);
  }
  send(method, params = {}, session = true) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error('CDP 超时: ' + method)); }, 30000);
      this.pending.set(id, { resolve, reject, timer });
      this.ws.send(JSON.stringify({ id, method, params, ...(session && this.sessionId ? { sessionId: this.sessionId } : {}) }));
    });
  }
  async eval(expr) {
    const r = await this.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  }
  async click(selector) {
    const point = await this.eval('(()=>{const element=document.querySelector(' + JSON.stringify(selector) + ');'
      + 'if(!element||!element.getClientRects().length||element.disabled)throw Error("不可点击: "+' + JSON.stringify(selector) + ');'
      + 'element.scrollIntoView({block:"center",inline:"center",behavior:"instant"});const rect=element.getBoundingClientRect();'
      + 'return {x:rect.x+rect.width/2,y:rect.y+rect.height/2};})()');
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
      await this.send('Input.dispatchMouseEvent', { type, ...point,
        ...(type === 'mouseMoved' ? {} : { button: 'left', clickCount: 1 }) });
    }
  }
  async shot(name) {
    mkdirSync(OUT, { recursive: true });
    const r = await this.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(OUT, name + '.png'), Buffer.from(r.data, 'base64'));
  }
}

(async () => {
  console.log('== 斗地主 UI ==');
  const guest = await (await fetch(REST + '/api/guest', { method: 'POST' })).json();
  const info = await (await fetch('http://127.0.0.1:' + CDP_PORT + '/json/version')).json();
  const cdp = activeCdp = await Cdp.connect(info.webSocketDebuggerUrl);
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' }, false);
  cdp.sessionId = (await cdp.send('Target.attachToTarget', { targetId, flatten: true }, false)).sessionId;
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Network.enable');
  await cdp.send('Network.clearBrowserCache');
  await cdp.send('Storage.clearDataForOrigin', { origin: new URL(APP).origin, storageTypes: 'service_workers,cache_storage' });
  await cdp.eval("navigator.serviceWorker && navigator.serviceWorker.getRegistrations().then(rs=>Promise.all(rs.map(r=>r.unregister())))");
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `localStorage.setItem('gomoku_guest',${JSON.stringify(guest.token)});`
      + `localStorage.setItem('gomoku_onboarded','1');window.alert=m=>{window.__alert=String(m);};`
      + `window.confirm=()=>true;window.__errors=[];`
      + `window.addEventListener('error',e=>window.__errors.push(String(e.message)));`
      + `window.addEventListener('unhandledrejection',e=>window.__errors.push(String(e.reason)));`
  });
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Page.navigate', { url: APP });
  await until(() => cdp.eval("typeof joinGame==='function'"), '页面加载');
  await until(() => cdp.eval("(()=>{const link=document.querySelector('link[rel=stylesheet][href*=\"style.css\"]');return link&&[...document.styleSheets].some(s=>s.href===link.href);})()"), '当前页面样式加载', 15000);
  await cdp.eval("document.getElementById('ws-url').value=" + JSON.stringify(WS_URL)
    + ";document.getElementById('player-name').value='斗地主UI';joinGame();");
  await until(() => cdp.eval("gameState==='LOBBY' && !!guestToken && ws.readyState===1"), '进入大厅');
  await until(() => cdp.eval("!!Array.from(document.querySelectorAll('#game-categories .game-category')).find(b=>b.textContent==='卡牌')"), '玩分类渲染', 10000);

  await cdp.eval("Array.from(document.querySelectorAll('#game-categories .game-category')).find(b=>b.textContent==='卡牌').click()");
  const cards = await cdp.eval("Array.from(document.querySelectorAll('#game-selector .game-card')).map(c=>c.dataset.gameType)");
  check('卡牌分类包含斗地主', cards.includes('DOUDIZHU'), cards);
  check('斗地主有规则入口', await cdp.eval("!!document.querySelector('.game-card[data-game-type=\"DOUDIZHU\"] [data-rules]')"));

  await cdp.eval("document.querySelector('.game-card[data-game-type=\"DOUDIZHU\"] [data-rules]').click()");
  await until(() => cdp.eval("document.getElementById('rules-modal').classList.contains('show')"), '规则弹层');
  const rules = await cdp.eval("({title:document.getElementById('rules-title').textContent,text:document.getElementById('rules-body').textContent,meta:document.getElementById('rules-meta').textContent})");
  check('规则包含地主、底牌与牌型', rules.title.includes('斗地主') && rules.text.includes('底牌') && rules.text.includes('炸弹'), rules);
  check('规则显示三人与计时', rules.meta.includes('3 人') && rules.meta.includes('30 秒'), rules.meta);
  await cdp.eval("document.getElementById('rules-close').click()");

  await cdp.eval("document.querySelector('.game-card[data-game-type=\"DOUDIZHU\"]').click()");
  await cdp.eval("document.querySelector('.game-card[data-game-type=\"DOUDIZHU\"] [data-solo]').click()");
  await until(() => cdp.eval("document.getElementById('difficulty-dialog').classList.contains('show')"), '难度弹层');
  await cdp.click('#difficulty-dialog .difficulty-opt[data-diff="6"]');
  await until(() => cdp.eval("gameState==='PLAYING' && currentGameType==='DOUDIZHU' && rpgView"), '斗地主开局', 20000);
  check('真实补位请求使用困难档', cdp.gameEvents.some(event => event.direction === 'sent'
    && event.type === 'ADD_AI' && String(event.aiDifficulty) === '6'));
  const initial = await cdp.eval("({sides:rpgView.players.length,myHand:(rpgView.players.find(p=>p.side===myStone)||{}).hand?.length,bottom:(rpgView.bottom||[]).length,bidding:rpgView.bidding,panel:document.getElementById('doudizhu-panel').style.display})");
  check('斗地主三席并显示面板', initial.sides === 3 && initial.panel === 'flex', initial);
  check('我的起手 17 张', initial.myHand === 17, initial);
  check('叫地主前底牌保密', initial.bottom === 0 && initial.bidding === true, initial);
  await cdp.shot('doudizhu-bidding');

  // 轮到自己时点叫分；若 AI 先叫，则等待轮转。
  await until(() => cdp.eval("rpgView && rpgView.turn===myStone && rpgView.bidding"), '轮到叫地主', 15000);
  await cdp.click('#ddz-bids [data-ddz-bid="3"]');
  await until(() => cdp.eval("rpgView && !rpgView.bidding"), '叫地主完成', 15000);
  const afterBid = await cdp.eval("({landlord:rpgView.landlord,bottom:(rpgView.bottom||[]).length,hand:(rpgView.players.find(p=>p.side===myStone)||{}).hand?.length,counts:document.getElementById('ddz-counts').textContent})");
  check('确定地主后底牌公开', afterBid.landlord > 0 && afterBid.bottom === 3, afterBid);
  check('公开记牌器显示大牌数量', /大王\s*·\s*1/.test(afterBid.counts) && /2\s*·\s*4/.test(afterBid.counts), afterBid.counts);
  check('大小王牌面不换行', await cdp.eval("(()=>{const cards=Array.from(document.querySelectorAll('#ddz-hand .doudizhu-card'));"
    + "return cards.filter(c=>c.textContent.includes('王')||c.textContent.includes('大')).every(c=>c.getBoundingClientRect().width>=48);})()"));
  await until(() => cdp.eval("rpgView.turn===myStone && !rpgView.lastCombo && !document.getElementById('ddz-hint-btn').disabled"), '真人地主可领出并获取服务端提示');
  const desktop = await cdp.eval("(()=>{const p=document.getElementById('doudizhu-panel').getBoundingClientRect();return {scroll:document.documentElement.scrollWidth,width:innerWidth,left:p.left,right:p.right};})()");
  check('1280px 桌面面板无横向溢出', desktop.scroll <= desktop.width + 1 && desktop.left >= 0
    && desktop.right <= desktop.width + 1, desktop);
  await cdp.click('#ddz-hand [data-ddz-index]');
  check('手牌多选后可出牌', await cdp.eval("doudizhuSelected.size===1 && !document.getElementById('ddz-play').disabled"));
  const beforeHint = await cdp.eval("({side:myStone,seq:moveSeq,handCount:rpgView.players.find(p=>p.side===myStone).handCount,hint:rpgView.hintIndices})");
  const movesBeforeHint = cdp.gameEvents.filter(event => event.direction === 'sent' && event.type === 'MOVE').length;
  await cdp.click('#ddz-hint-btn');
  await sleep(200);
  const afterHint = await cdp.eval("({selected:[...doudizhuSelected],seq:moveSeq,turn:rpgView.turn,lastCombo:rpgView.lastCombo,handCount:rpgView.players.find(p=>p.side===myStone).handCount})");
  check('提示选中真实服务端建议', afterHint.selected.length > 0
    && JSON.stringify(afterHint.selected) === JSON.stringify(beforeHint.hint), { beforeHint, afterHint });
  check('提示没有发送出牌或改变服务端牌局', afterHint.seq === beforeHint.seq && afterHint.turn === beforeHint.side
    && !afterHint.lastCombo && afterHint.handCount === beforeHint.handCount
    && cdp.gameEvents.filter(event => event.direction === 'sent' && event.type === 'MOVE').length === movesBeforeHint);
  // A rare deal can make the entire hand one legal combination. Leave one real AI turn
  // to observe by choosing a single through the UI after verifying the full-hand hint.
  if (afterHint.selected.length === beforeHint.handCount) {
    for (const index of afterHint.selected) await cdp.click('#ddz-hand [data-ddz-index="' + index + '"]');
    await cdp.click('#ddz-hand [data-ddz-index]');
    evidence.fullHandHintFallback = true;
  }
  const chosen = await cdp.eval("(()=>{const indices=[...doudizhuSelected].sort((a,b)=>a-b);const hand=rpgView.players.find(p=>p.side===myStone).hand;return {indices,cards:indices.map(index=>hand.find(card=>card.index===index).value).sort((a,b)=>a-b)};})()");
  const beforePlayOrder = cdp.gameEvents.length;
  await cdp.click('#ddz-play');
  const acceptedHumanMove = () => cdp.gameEvents.find(event => event.order >= beforePlayOrder
    && event.direction === 'received' && event.type === 'GAME_MOVE' && event.stone === beforeHint.side
    && event.moveSeq > beforeHint.seq && event.view?.lastPlaySide === beforeHint.side && event.view.lastCombo
    && JSON.stringify([...(event.view.lastPlay || [])].sort((a,b)=>a-b)) === JSON.stringify(chosen.cards)
    && event.view.players.find(player => player.side === beforeHint.side)?.handCount === beforeHint.handCount - chosen.indices.length);
  await until(() => acceptedHumanMove(), '服务端接受真人出牌并扣除对应手牌', 15000);
  const accepted = acceptedHumanMove();
  const sentPlay = cdp.gameEvents.filter(event => event.order >= beforePlayOrder && event.direction === 'sent'
    && event.type === 'MOVE' && event.handIndices != null);
  check('点击出牌只发送一次所选下标', sentPlay.length === 1 && sentPlay[0].handIndices === chosen.indices.join(','), sentPlay);
  check('真实出牌通过服务端牌型校验并推进手数', !!accepted, accepted);
  const acceptedAiMoves = () => cdp.gameEvents.filter(event => event.order > accepted.order
    && event.direction === 'received' && event.type === 'GAME_MOVE' && event.stone !== beforeHint.side
    && [1,2,3].includes(event.stone) && event.moveSeq > accepted.moveSeq && event.view?.bidding === false);
  await until(() => acceptedAiMoves().length > 0, '困难电脑实际出牌或过牌', 20000);
  check('困难电脑实际应手并推进服务端手数', acceptedAiMoves().length > 0, acceptedAiMoves());
  await until(() => cdp.eval("rpgView && (rpgView.turn===myStone || rpgView.over)"), '电脑应手结束并交还回合或正常终局', 20000);
  evidence.play = { beforeHint, afterHint, chosen, acceptedHuman: accepted, acceptedAi: acceptedAiMoves() };
  saveEvidence();
  await cdp.shot('doudizhu-play');

  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await until(() => cdp.eval("(()=>{const e=document.querySelector('.doudizhu-players');return e&&getComputedStyle(e).gridTemplateColumns.split(' ').length===3;})()"), '手机三席布局', 10000);
  const mobile = await cdp.eval("(()=>{const p=document.getElementById('doudizhu-panel').getBoundingClientRect();const b=document.getElementById('ddz-play').getBoundingClientRect();return {scroll:document.documentElement.scrollWidth,width:innerWidth,left:p.left,right:p.right,buttonH:b.height};})()");
  check('390px 无横向溢出', mobile.scroll <= mobile.width + 1, mobile);
  check('斗地主面板在视口内', mobile.left >= 0 && mobile.right <= mobile.width + 1, mobile);
  check('出牌按钮触控高度 ≥44px', mobile.buttonH >= 44, mobile);
  await cdp.shot('doudizhu-mobile');

  // Rendering fixtures are separate from the real room/protocol checks above.
  // They never submit synthetic hands or actions to the server.
  const movesBeforeFixtures = cdp.gameEvents.filter(event => event.direction === 'sent' && event.type === 'MOVE').length;
  try {
    const passHint = await cdp.eval(`(()=>{
      window.__ddzActualView=rpgView;window.__ddzActualSelection=doudizhuSelected;
      const landlord=myStone%3+1;const teammate=[1,2,3].find(side=>side!==landlord&&side!==myStone);
      rpgView={...rpgView,landlord,turn:myStone,bidding:false,over:false,lastCombo:'单张',
        lastPlay:[6],lastPlaySide:teammate,hintIndices:[],hintPass:true,
        players:rpgView.players.map(player=>({...player,landlord:player.side===landlord,bid:player.side===landlord?3:0}))};
      doudizhuSelected=new Set();renderDoudizhuPanel();
      return {text:document.getElementById('ddz-hint').textContent,
        passLabel:document.getElementById('ddz-pass').textContent.trim(),
        passDisabled:document.getElementById('ddz-pass').disabled,
        playDisabled:document.getElementById('ddz-play').disabled,
        hintDisabled:document.getElementById('ddz-hint-btn').disabled};})()`);
    check('渲染边界：服务端过牌建议明确可见且等待玩家确认', passHint.text.includes('建议不出')
      && passHint.passLabel && passHint.text.includes('“' + passHint.passLabel + '”')
      && !passHint.passDisabled && passHint.playDisabled && passHint.hintDisabled, passHint);
    await cdp.click('#ddz-hand [data-ddz-index]');
    check('渲染边界：过牌建议仍允许玩家手动选牌', await cdp.eval("doudizhuSelected.size===1 && !document.getElementById('ddz-play').disabled"));
    const passLayout = await cdp.eval("(()=>{const e=document.getElementById('ddz-hint');const r=e.getBoundingClientRect();return {text:e.textContent,left:r.left,right:r.right,scroll:document.documentElement.scrollWidth,width:innerWidth};})()");
    check('渲染边界：390px 过牌说明完整留在视口内', passLayout.left >= 0 && passLayout.right <= 391
      && passLayout.scroll <= passLayout.width + 1, passLayout);
    await cdp.shot('doudizhu-pass-hint-mobile');
    const fallback = await cdp.eval(`(()=>{delete rpgView.hintPass;renderDoudizhuPanel();
      return document.getElementById('ddz-hint').textContent;})()`);
    check('渲染边界：旧服务缺少过牌建议时仍显示正常选牌说明', fallback.includes('选择能压过') && !fallback.includes('建议不出'), fallback);
    const wrongType = await cdp.eval(`(()=>{rpgView.hintPass='false';renderDoudizhuPanel();
      return document.getElementById('ddz-hint').textContent;})()`);
    check('渲染边界：非布尔过牌字段不会变成建议', !wrongType.includes('建议不出'), wrongType);
    const inactive = await cdp.eval(`(()=>{rpgView.hintPass=true;rpgView.turn=myStone%3+1;renderDoudizhuPanel();
      return {text:document.getElementById('ddz-hint').textContent,disabled:document.getElementById('ddz-pass').disabled};})()`);
    check('渲染边界：非本人回合不展示过牌建议', inactive.text.includes('等待其他') && inactive.disabled, inactive);
    const biddingHint = await cdp.eval(`(()=>{rpgView.turn=myStone;rpgView.bidding=true;renderDoudizhuPanel();
      return {text:document.getElementById('ddz-hint').textContent,disabled:document.getElementById('ddz-pass').disabled};})()`);
    check('渲染边界：叫分阶段不展示过牌建议', biddingHint.text.includes('选择叫分') && biddingHint.disabled, biddingHint);
    const overHint = await cdp.eval(`(()=>{rpgView.bidding=false;rpgView.over=true;renderDoudizhuPanel();
      return {text:document.getElementById('ddz-hint').textContent,disabled:document.getElementById('ddz-pass').disabled};})()`);
    check('渲染边界：终局不展示过牌建议', overHint.text.includes('本局已结束') && overHint.disabled, overHint);
    const selectionReset = await cdp.eval('(()=>{rpgView=window.__ddzActualView;renderDoudizhuPanel();doudizhuSelected=new Set([0]);renderDoudizhuPanel();const before=[...document.querySelectorAll("#ddz-hand .doudizhu-card.is-selected")].length;const old=actionVersion;actionVersion=String(actionVersion)+":next";renderDoudizhuPanel();const after=doudizhuSelected.size;actionVersion=old;renderDoudizhuPanel();return {before,after,selected:doudizhuSelected.size};})()');
    check('渲染边界：同样牌下标遇到新行动版本会清除旧选牌', selectionReset.before === 1
      && selectionReset.after === 0 && selectionReset.selected === 0, selectionReset);
    const damaged = await cdp.eval('(()=>{const actual=window.__ddzActualView;rpgView={...actual,players:actual.players.map(player=>player.side===myStone?{...player,hand:[{index:999,value:17,label:"大王"}]}:player)};renderDoudizhuPanel();return {status:document.getElementById("ddz-status").textContent,cards:document.querySelectorAll("#ddz-hand .doudizhu-card").length,players:document.querySelectorAll("#ddz-players .doudizhu-player").length,bidsHidden:document.getElementById("ddz-bids").hidden,playDisabled:document.getElementById("ddz-play").disabled,passDisabled:document.getElementById("ddz-pass").disabled,hintDisabled:document.getElementById("ddz-hint-btn").disabled};})()');
    check('渲染边界：手牌数量不符时清除旧牌桌与操作', damaged.status === '等待牌桌状态…'
      && damaged.cards === 0 && damaged.players === 0 && damaged.bidsHidden
      && damaged.playDisabled && damaged.passDisabled && damaged.hintDisabled, damaged);
    const recovered = await cdp.eval('(()=>{rpgView=window.__ddzActualView;renderDoudizhuPanel();return {status:document.getElementById("ddz-status").textContent,cards:document.querySelectorAll("#ddz-hand .doudizhu-card").length,ownHand:rpgView.players.find(player=>player.side===myStone)?.hand?.length};})()');
    check('渲染边界：收到完整快照后恢复本人手牌视图', recovered.cards === recovered.ownHand
      && recovered.cards > 0 && recovered.status !== '等待牌桌状态…', recovered);
    evidence.renderFixtures = { passHint, passLayout, fallback, wrongType, inactive, biddingHint, overHint, selectionReset, damaged, recovered };
  } finally {
    await cdp.eval("if(window.__ddzActualView){rpgView=window.__ddzActualView;doudizhuSelected=window.__ddzActualSelection;delete window.__ddzActualView;delete window.__ddzActualSelection;renderDoudizhuPanel();}");
  }
  check('渲染边界未发送任何合成出牌或过牌',
    cdp.gameEvents.filter(event => event.direction === 'sent' && event.type === 'MOVE').length === movesBeforeFixtures);

  const errors = await cdp.eval("window.__errors || []");
  check('页面无运行时异常', errors.length === 0 && cdp.errors.length === 0, { page: errors, browser: cdp.errors });
  saveEvidence();
  console.log(failed ? `\n[ui-doudizhu] FAIL (${failed} failed, ${passed} passed)` : `\n[ui-doudizhu] PASS (${passed}/${passed})`);
  cdp.ws.close();
  process.exit(failed ? 1 : 0);
})().catch(e => { evidence.error = e.stack || String(e); saveEvidence(); console.error('[ui-doudizhu] 异常:', e.stack); process.exit(1); });

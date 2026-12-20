// 真实 Chrome：搜索、本机收藏、键盘/跨页同步、窄屏及筛选后真实双人开局。
// 默认自启隔离服务和独立 Chrome；支持 APP_URL/REST_URL/WS_URL/CDP_PORT/OUT_DIR。
// RUN_RULES=1 同时在该隔离服务上运行既有玩法规则/人机回归。
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, openSync, closeSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const project = fileURLToPath(new URL('../../', import.meta.url));
const jar = resolve(process.env.JAR_PATH || join(project, 'target/gomoku-game-1.0-SNAPSHOT.jar'));
const external = Boolean(process.env.APP_URL || process.env.REST_URL || process.env.WS_URL);
const OUT = resolve(process.env.OUT_DIR || join(project, 'target/game-library-validation'));
const FAVORITES = 'gomoku_game_favorites_v1', sleep = ms => new Promise(r => setTimeout(r, ms));
mkdirSync(join(OUT, 'shots'), { recursive: true });
let passed = 0, failed = false, service, serviceFd, chrome, browser, peer;
function check(label, ok, detail) {
  assert.ok(ok, label + (detail === undefined ? '' : ' :: ' + JSON.stringify(detail)));
  passed++; console.log('[ui-game-library] PASS ' + label);
}
async function until(fn, label, timeout = 15000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    try { if (await fn()) return; }
    catch (error) { if (!/Cannot find context|Execution context.*destroyed|ReferenceError/.test(error.message)) throw error; }
    await sleep(100);
  }
  throw new Error('等待超时: ' + label);
}
const ports = new Set();
async function freePort() {
  const server = createServer();
  // Avoid consecutively allocated ephemeral ports being consumed by a health-check
  // client's outbound connection before the delayed Netty startup binds its port.
  try {
    await new Promise((ok, bad) => { server.once('error', bad); server.listen(20000 + Math.floor(Math.random() * 25000), '127.0.0.1', ok); });
  } catch (error) { if (error.code === 'EADDRINUSE') return freePort(); throw error; }
  const port = server.address().port; await new Promise(ok => server.close(ok));
  if (ports.has(port)) return freePort(); ports.add(port); return port;
}
const httpPort = external ? 0 : await freePort(), wsPort = external ? 0 : await freePort();
const cdpPort = process.env.CDP_PORT ? Number(process.env.CDP_PORT) : await freePort();
const REST = process.env.REST_URL || 'http://127.0.0.1:' + httpPort;
const APP = process.env.APP_URL || REST + '/', WS = process.env.WS_URL || 'ws://127.0.0.1:' + wsPort;
async function stop(child) {
  if (!child || child.exitCode !== null) return;
  const exited = new Promise(ok => child.once('exit', ok)); child.kill();
  await Promise.race([exited, sleep(5000).then(() => { if (child.exitCode === null) child.kill('SIGKILL'); })]);
}
async function guest() {
  const response = await fetch(REST + '/api/guest', { method: 'POST', signal: AbortSignal.timeout(10000) });
  assert.ok(response.ok, '游客 API'); const identity = await response.json(); assert.ok(identity.token); return identity.token;
}
class Browser {
  constructor(socket) {
    this.socket = socket; this.id = 0; this.pending = new Map(); this.errors = []; this.targets = [];
    socket.onmessage = event => {
      const m = JSON.parse(String(event.data));
      if (m.method === 'Runtime.exceptionThrown') this.errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') this.errors.push(m.params.args.map(a => a.value || a.description).join(' '));
      const request = this.pending.get(m.id); if (!request) return;
      clearTimeout(request.timer); this.pending.delete(m.id);
      if (m.error) request.reject(new Error(JSON.stringify(m.error))); else request.resolve(m.result);
    };
  }
  send(method, params = {}, sessionId) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error('CDP 超时: ' + method)); }, 20000);
      this.pending.set(id, { resolve, reject, timer });
      this.socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
  }
  async page(token) {
    const { targetId } = await this.send('Target.createTarget', { url: 'about:blank' }); this.targets.push(targetId);
    const { sessionId } = await this.send('Target.attachToTarget', { targetId, flatten: true });
    const page = new Page(this, sessionId); await page.send('Runtime.enable'); await page.send('Page.enable');
    await page.send('Page.addScriptToEvaluateOnNewDocument', { source:
      'localStorage.setItem("gomoku_guest",' + JSON.stringify(token) + ');localStorage.setItem("gomoku_onboarded","1");'
      + 'window.__joins=[];const nativeSend=WebSocket.prototype.send;WebSocket.prototype.send=function(data){'
      + 'try{const m=JSON.parse(data);if(m.type==="JOIN")window.__joins.push(m);}catch(_){}return nativeSend.call(this,data);};'
    });
    await page.viewport(1280); await page.send('Page.navigate', { url: APP });
    try {
      await until(() => page.eval('typeof joinGame === "function" && restoreAccountDone'), '页面脚本就绪');
    } catch (error) {
      throw new Error((error.message || error) + '；浏览器错误: ' + JSON.stringify(this.errors));
    }
    return page;
  }
}
class Page {
  constructor(browser, session) { this.browser = browser; this.session = session; }
  send(method, params = {}) { return this.browser.send(method, params, this.session); }
  async eval(expression) {
    const r = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result?.value;
  }
  async click(selector) {
    const point = await this.eval('(() => {const e=document.querySelector(' + JSON.stringify(selector) + ');'
      + 'if(!e||!e.getClientRects().length)throw Error("不可点击: "+' + JSON.stringify(selector) + ');'
      + 'e.scrollIntoView({block:"center"});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()');
    await this.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point });
    await this.send('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', clickCount: 1, ...point });
    await this.send('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, ...point });
  }
  async key(key, code, value, modifiers = 0) {
    await this.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: value, modifiers });
    await this.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: value, modifiers });
  }
  async search(text) {
    await this.click('#game-search'); await this.key('a', 'KeyA', 65, 2); await this.key('Backspace', 'Backspace', 8);
    if (text) await this.send('Input.insertText', { text });
    await until(() => this.eval('document.getElementById("game-search").value===' + JSON.stringify(text)
      + '&&gameLibraryQuery===' + JSON.stringify(text)), '搜索过滤完成');
  }
  types() { return this.eval('[...document.querySelectorAll("#game-selector .game-card")].map(c=>c.dataset.gameType)'); }
  async viewport(width) {
    await this.send('Emulation.setDeviceMetricsOverride', {
      width,
      height: width === 1280 ? 1000 : 844,
      deviceScaleFactor: 1,
      mobile: width !== 1280 && width !== 320
    });
    await until(() => this.eval('innerWidth===' + width), width + 'px视口稳定');
  }
  async login() {
    await this.eval('document.getElementById("ws-url").value=' + JSON.stringify(WS)); await this.click('#join-button');
    await until(() => this.eval('gameState==="LOBBY"&&document.getElementById("lobby-screen").style.display==="block"&&!!document.querySelector("#game-selector .game-card")'), '游客进入大厅', 20000);
  }
  async shot(name) {
    // The real storage-event test opened a second tab. Background tabs may stop
    // requestAnimationFrame entirely, so activate this owned page before waiting.
    await this.send('Page.bringToFront');
    await this.eval('document.fonts.ready.then(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))');
    const r = await this.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(OUT, 'shots', name + '.png'), Buffer.from(r.data, 'base64'));
  }
}
async function runRules() {
  const output = openSync(join(OUT, 'rules.log'), 'w');
  try {
    const child = spawn(process.execPath, [join(project, 'docs/smoke/smoke-ui-rules.mjs')], {
      cwd: project, windowsHide: true, stdio: ['ignore', output, output],
      env: { ...process.env, APP_URL: APP, REST_URL: REST, WS_URL: WS, CDP_PORT: String(cdpPort), OUT_DIR: join(OUT, 'shots') }
    });
    const code = await new Promise((ok, bad) => { child.once('error', bad); child.once('exit', ok); });
    console.log(readFileSync(join(OUT, 'rules.log'), 'utf8').trim()); check('既有规则与人机真实浏览器回归', code === 0);
  } finally { closeSync(output); }
}
try {
  if (!external) {
    assert.ok(existsSync(jar), '先执行 mvn package'); serviceFd = openSync(join(OUT, 'server.log'), 'a');
    service = spawn(process.env.JAVA_BIN || 'java', ['-jar', jar, '--server.address=127.0.0.1', '--server.port=' + httpPort,
      '--netty.port=' + wsPort, '--admin.token=smoke-admin-token', '--coach.enabled=false'],
    { cwd: OUT, windowsHide: true, stdio: ['ignore', serviceFd, serviceFd] });
    await until(async () => {
      if (service.exitCode !== null) throw new Error('隔离服务退出，见 ' + join(OUT, 'server.log'));
      try { return (await fetch(REST + '/actuator/health', { signal: AbortSignal.timeout(1000) })).ok; } catch (_) { return false; }
    }, '隔离服务启动', 45000);
  }
  if (!process.env.CDP_PORT) {
    const executable = process.env.CHROME_BIN || 'C:/Program Files/Google/Chrome/Application/chrome.exe'; assert.ok(existsSync(executable));
    chrome = spawn(executable, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
      '--remote-debugging-port=' + cdpPort, '--user-data-dir=' + mkdtempSync(join(OUT, 'chrome-')), 'about:blank'], { windowsHide: true, stdio: 'ignore' });
  }
  // HTTP health can become ready slightly before Netty starts accepting sockets.
  await until(() => new Promise(resolve => {
    const probe = new WebSocket(WS);
    const timer = setTimeout(() => { probe.close(); resolve(false); }, 1000);
    probe.onopen = () => { clearTimeout(timer); probe.close(); resolve(true); };
    probe.onerror = () => { clearTimeout(timer); resolve(false); };
  }), 'Netty WebSocket就绪');
  let debuggerUrl;
  await until(async () => {
    try { debuggerUrl = (await (await fetch('http://127.0.0.1:' + cdpPort + '/json/version')).json()).webSocketDebuggerUrl; return !!debuggerUrl; }
    catch (_) { return false; }
  }, 'Chrome 调试端口');
  const socket = new WebSocket(debuggerUrl); await new Promise((ok, bad) => { socket.onopen = ok; socket.onerror = bad; }); browser = new Browser(socket);
  writeFileSync(join(OUT, 'runtime.json'), JSON.stringify({ APP, WS, cdpPort, servicePid: service?.pid, chromePid: chrome?.pid }, null, 2));
  const token = await guest(), page = await browser.page(token); await page.login();
  check('初始完整展示24种玩法', (await page.types()).length === 24);
  await page.click('[data-category="board"]'); check('棋盘分类包含舰队对决', (await page.types()).includes('BATTLESHIP'));
  await page.click('#game-library-reset'); const selected = await page.eval('selectedGameType'); await page.search('海战');
  check('中文别名搜索命中舰队', JSON.stringify(await page.types()) === '["BATTLESHIP"]');
  check('搜索保持已选玩法且提供找回入口', await page.eval('selectedGameType===' + JSON.stringify(selected)
    + '&&!document.getElementById("game-library-reveal").hidden&&document.getElementById("game-library-selected").textContent.includes(GameModules[selectedGameType].name)'));
  await page.click('[data-favorite="BATTLESHIP"]');
  check('收藏不选择卡片且保留焦点', await page.eval('selectedGameType===' + JSON.stringify(selected)
    + '&&document.activeElement.dataset.favorite==="BATTLESHIP"&&document.activeElement.getAttribute("aria-pressed")==="true"'));
  await page.key(' ', 'Space', 32);
  check('Space只取消收藏一次', await page.eval('!readGameFavorites().includes("BATTLESHIP")&&document.activeElement.dataset.favorite==="BATTLESHIP"'));
  await page.key('Enter', 'Enter', 13);
  check('Enter只收藏一次且不改变所选', await page.eval('readGameFavorites().includes("BATTLESHIP")&&selectedGameType===' + JSON.stringify(selected)));
  await page.click('#game-library-reveal');
  check('显示已选玩法清除筛选并恢复卡片焦点', (await page.types()).length === 24 && await page.eval('document.activeElement.dataset.gameType===selectedGameType&&document.activeElement.classList.contains("selected")'));
  await page.search(' uNo '); check('英文名搜索忽略大小写与空格', JSON.stringify(await page.types()) === '["UNO"]');
  await page.click('[data-favorite="UNO"]'); await page.click('#game-search-clear');
  check('清空搜索恢复列表并回到输入框', (await page.types()).length === 24 && await page.eval('document.activeElement.id==="game-search"'));
  await page.search('２１点'); check('全角数字名称搜索', JSON.stringify(await page.types()) === '["BLACKJACK"]');
  await page.key('Escape', 'Escape', 27);
  await until(() => page.eval('document.getElementById("game-search").value===""&&gameLibraryQuery===""&&document.querySelectorAll("#game-selector .game-card").length===24'), 'Escape清空搜索');
  check('Escape清空搜索且不丢焦点', (await page.types()).length === 24 && await page.eval('document.activeElement.id==="game-search"'));
  await page.click('#game-favorites-filter'); check('仅收藏展示两个常玩玩法', JSON.stringify(await page.types()) === '["BATTLESHIP","UNO"]');
  await page.click('[data-category="board"]'); check('分类与收藏取交集', JSON.stringify(await page.types()) === '["BATTLESHIP"]');
  await page.search('UNO'); check('搜索分类收藏共同过滤并提供空态恢复', (await page.types()).length === 0 && await page.eval('!document.getElementById("game-library-empty").hidden'));
  await page.click('#game-library-empty-reset'); check('空态一键恢复完整玩法库', (await page.types()).length === 24);
  await page.search('<img src=x onerror=alert(1)>');
  check('脚本样式查询仅作文本处理', (await page.types()).length === 0 && await page.eval('!document.querySelector("#game-library-empty img,#game-selector img")'));
  await page.click('#game-library-empty-reset'); check('搜索收藏操作没有发出JOIN请求', await page.eval('window.__joins.length===0'));
  await page.click('#game-favorites-filter'); await page.search('UNO'); const beforeReload = await page.eval('performance.timeOrigin');
  await page.send('Page.reload', { ignoreCache: true });
  await until(() => page.eval('performance.timeOrigin!==' + beforeReload + '&&typeof joinGame==="function"&&restoreAccountDone'), '页面重载'); await page.login();
  check('刷新保留收藏而重置临时筛选', (await page.types()).length === 24 && await page.eval('readGameFavorites().length===2&&!gameLibraryFavoritesOnly&&!gameLibraryQuery'));
  const other = await browser.page(token);
  await other.eval('localStorage.setItem(' + JSON.stringify(FAVORITES) + ',JSON.stringify(["UNO"]))');
  await until(() => page.eval('readGameFavorites().length===1&&readGameFavorites()[0]==="UNO"'), '真实跨标签storage同步');
  check('第二标签页更新同步到首个大厅', await page.eval('document.getElementById("game-favorites-count").textContent==="1"'));
  await other.eval('localStorage.setItem(' + JSON.stringify(FAVORITES) + ',"{invalid")'); await until(() => page.eval('readGameFavorites().length===0'), '损坏收藏同步');
  await page.click('#game-favorites-filter');
  check('损坏存储安全降级且空收藏有说明', await page.eval('!document.getElementById("game-library-empty").hidden&&document.getElementById("game-library-empty-title").textContent.includes("还没有收藏")'));
  await other.eval('localStorage.setItem(' + JSON.stringify(FAVORITES) + ',JSON.stringify(["UNO","__proto__","MISSING","UNO"]))');
  await until(() => page.eval('readGameFavorites().length===1&&readGameFavorites()[0]==="UNO"'), '非法收藏过滤'); check('未知原型键与重复收藏不进入界面', JSON.stringify(await page.types()) === '["UNO"]');
  await page.eval('window.__nativeSetItem=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='
    + JSON.stringify(FAVORITES) + ')throw new DOMException("test quota","QuotaExceededError");return window.__nativeSetItem.call(this,k,v);}');
  await page.click('#game-library-reset'); await page.search('海战');
  await until(() => page.eval('gameLibraryQuery==="海战"&&document.querySelector("#game-selector [data-favorite=\\"BATTLESHIP\\"]")'), '收藏前搜索结果渲染');
  await page.click('[data-favorite="BATTLESHIP"]');
  check('存储不可写时保留本次收藏并明确提示', await page.eval('readGameFavorites().includes("BATTLESHIP")&&document.getElementById("game-library-help").textContent.includes("刷新后可能丢失")'));
  await page.eval('Storage.prototype.setItem=window.__nativeSetItem'); await page.click('#game-search-clear'); await page.click('#game-favorites-filter');
  await page.click('[data-favorite="BATTLESHIP"]');
  check('取消收藏移除卡片后焦点恢复到可用控件', JSON.stringify(await page.types()) === '["UNO"]' && await page.eval('document.activeElement.dataset.favorite==="UNO"'));
  await page.key(' ', 'Space', 32);
  check('移除最后收藏后焦点回到筛选且空态可恢复', (await page.types()).length === 0 && await page.eval('document.activeElement.id==="game-favorites-filter"&&!document.getElementById("game-library-empty").hidden'));
  await page.click('#game-library-empty-reset'); await page.search('UNO'); await page.click('[data-favorite="UNO"]');
  await until(() => page.eval('readGameFavorites().includes("UNO")'), '搜索结果收藏更新');
  await page.click('#game-search-clear'); await page.search('海战'); await page.click('[data-favorite="BATTLESHIP"]');
  await until(() => page.eval('readGameFavorites().includes("BATTLESHIP")'), '搜索结果收藏更新');
  await page.click('#game-search-clear'); await page.click('#game-favorites-filter');
  for (const width of [1280, 390, 320]) {
    await page.viewport(width); await page.eval('document.querySelector(".game-library").scrollIntoView({block:"start"})'); await sleep(150);
    const layoutScript = '(() => {const root=document.querySelector(".game-library"),r=root.getBoundingClientRect();'
      + 'const controls=[...root.querySelectorAll("button,input")].filter(e=>e.getClientRects().length);'
      + 'return {vw:innerWidth,pageWidth:document.documentElement.scrollWidth,left:r.left,right:r.right,'
      + 'small:controls.filter(e=>e.getBoundingClientRect().height<44).map(e=>({id:e.id,cls:e.className,h:e.getBoundingClientRect().height,minHeight:getComputedStyle(e).minHeight,boxSizing:getComputedStyle(e).boxSizing})),'
      + 'overlap:[...root.querySelectorAll(".game-card")].some(c=>{const name=c.querySelector(".game-card-name").getBoundingClientRect();const range=document.createRange();range.selectNodeContents(c.querySelector(".game-card-icon"));const icon=range.getBoundingClientRect();return [...c.querySelectorAll(".btn-rules,.game-card-favorite")].some(b=>{const r=b.getBoundingClientRect();return r.bottom>name.top||(r.left<icon.right&&r.right>icon.left&&r.top<icon.bottom&&r.bottom>icon.top);});})};})()';
    const layout = await page.eval(layoutScript);
    check(width + 'px玩法库与页面没有横向溢出', layout.left >= 0 && layout.right <= width + 1 && layout.pageWidth <= width + 1, layout);
    check(width + 'px新控件触控高度至少44px且图标标题不被遮挡', layout.small.length === 0 && !layout.overlap, layout); await page.shot('game-library-' + width);
    await page.click('#game-favorites-filter');
    const full = await page.eval(layoutScript);
    check(width + 'px完整24卡片含已选人机入口布局正常', (await page.types()).length === 24 && full.small.length === 0 && !full.overlap && full.pageWidth <= width + 1, full);
    await page.eval('document.querySelector(".game-library").scrollIntoView({block:"start"})'); await page.shot('game-library-all-' + width);
    await page.click('#game-favorites-filter');
  }
  await page.viewport(1280); await page.search('UNO'); await page.click('.game-card[data-game-type="UNO"] .game-card-name');
  check('筛选结果可选中UNO且保留人数选项', await page.eval('selectedGameType==="UNO"&&document.querySelector(".game-card.selected").dataset.gameType==="UNO"&&[...document.querySelectorAll("#room-player-count option")].some(o=>o.value==="2")'));
  await page.eval('document.getElementById("room-player-count").value="2"'); await page.click('button[onclick="createRoom()"]');
  // WAITING arrives before authoritative ROOM_INFO and the final session-bearing acknowledgement.
  await until(() => page.eval('gameState==="WAITING"&&!!roomId&&!!mySessionId&&targetPlayers===2&&Object.keys(players).length===1'), 'UNO私房权威人数和会话确认');
  const room = await page.eval('({id:roomId,type:currentGameType,capacity:targetPlayers,joins:window.__joins.map(({type,gameType,createRoom,playerCount})=>({type,gameType,createRoom,playerCount}))})');
  check('筛选后创建实际双人UNO私房', room.type === 'UNO' && room.capacity === 2 && room.joins.length === 1 && room.joins[0].gameType === 'UNO' && room.joins[0].playerCount === 2 && room.joins[0].createRoom === true, room);
  const peerToken = await guest(), messages = []; peer = new WebSocket(WS); peer.onmessage = e => { try { messages.push(JSON.parse(String(e.data))); } catch (_) {} };
  await new Promise((ok, bad) => { peer.onopen = ok; peer.onerror = bad; });
  peer.send(JSON.stringify({ type: 'JOIN', guestToken: peerToken, playerName: '玩法库陪测', roomId: room.id, gameType: 'UNO', playerCount: 2 }));
  await until(() => messages.some(m => m.type === 'GAME_START'), '第二位独立游客开局');
  const start = messages.find(m => m.type === 'GAME_START'); check('独立玩家收到服务端UNO开局', start.gameType === 'UNO', start);
  await until(() => page.eval('gameState==="PLAYING"&&currentGameType==="UNO"'), '浏览器同步真实多人对局'); check('大厅筛选玩法进入真实多人对局', true);
  await page.click('.leave-btn[onclick="leaveRoom()"]'); await until(() => page.eval('gameState==="LOBBY"'), '离房回大厅');
  check('离房后正确显示当前已选玩法', await page.eval('selectedGameType==="UNO"&&document.querySelector(".game-card.selected").dataset.gameType==="UNO"&&document.getElementById("game-library-selected").textContent.includes("UNO")'));
  check('真实浏览器流程无脚本或控制台错误', browser.errors.length === 0, browser.errors);
  if (process.env.RUN_RULES === '1') await runRules(); console.log('[ui-game-library] PASS (' + passed + '/' + passed + ')');
} catch (error) { failed = true; console.error('[ui-game-library] FAIL ' + (error.stack || error)); }
finally {
  try { peer?.close(); } catch (_) {}
  if (browser) {
    for (const targetId of browser.targets) { try { await browser.send('Target.closeTarget', { targetId }); } catch (_) {} }
    try { if (chrome) await browser.send('Browser.close'); } catch (_) {} browser.socket.close();
  }
  await stop(chrome); await stop(service); if (serviceFd !== undefined) closeSync(serviceFd);
  writeFileSync(join(OUT, 'result.json'), JSON.stringify({ passed, failed, APP, WS, cdpPort }, null, 2));
}
process.exit(failed ? 1 : 0);

// 玩家名片真实浏览器冒烟：好友行打开名片、隐私字段、桌面/390px 布局、我的名片与失效码。
// 默认自启隔离服务与 headless Chrome；也支持 APP_URL/REST_URL/WS_URL/CDP_PORT/JAR_PATH/OUT_DIR。
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, openSync, closeSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const project = fileURLToPath(new URL('../../', import.meta.url));
const jar = resolve(process.env.JAR_PATH || join(project, 'target/gomoku-game-1.0-SNAPSHOT.jar'));
const external = Boolean(process.env.APP_URL || process.env.REST_URL || process.env.WS_URL);
const fixedChrome = Boolean(process.env.CDP_PORT);
const OUT = resolve(process.env.OUT_DIR || join(project, 'target/player-profile-ui-validation'));
mkdirSync(join(OUT, 'shots'), { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let passed = 0, failed = 0;
function check(name, ok, detail) {
  if (ok) { passed++; console.log('[ui-profile] PASS ' + name); }
  else { failed++; console.error('[ui-profile] FAIL ' + name + (detail ? ' :: ' + detail : '')); }
}
async function until(fn, label, timeout = 15000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    try { if (await fn()) return true; } catch (_) {}
    await sleep(120);
  }
  console.error('[ui-profile] 等待超时: ' + label);
  return false;
}
async function freePort() {
  const s = createServer();
  await new Promise((ok, bad) => { s.once('error', bad); s.listen(0, '127.0.0.1', ok); });
  const port = s.address().port;
  await new Promise(ok => s.close(ok));
  return port;
}
let httpPort = 0, wsPort = 0, cdpPort = fixedChrome ? Number(process.env.CDP_PORT) : 0;
if (!external) { httpPort = await freePort(); do { wsPort = await freePort(); } while (wsPort === httpPort); }
if (!fixedChrome) cdpPort = await freePort();
const APP = process.env.APP_URL || 'http://127.0.0.1:' + httpPort + '/';
const REST = process.env.REST_URL || 'http://127.0.0.1:' + httpPort;
const WS = process.env.WS_URL || 'ws://127.0.0.1:' + wsPort;

let service = null, serviceFd = null, chrome = null, host = null;
async function startService() {
  if (external) return;
  if (!existsSync(jar)) throw new Error('先执行 mvn package，找不到 ' + jar);
  const log = join(OUT, 'server.log');
  serviceFd = openSync(log, 'a');
  service = spawn(process.env.JAVA_BIN || 'java', ['-jar', jar,
    '--server.address=127.0.0.1', '--server.port=' + httpPort, '--netty.port=' + wsPort,
    '--admin.token=smoke-admin-token', '--coach.enabled=false', '--gomoku.records.directory=' + join(OUT, 'data/games'),
    '--gomoku.analytics.directory=' + join(OUT, 'data/analytics')], { cwd: OUT, windowsHide: true, stdio: ['ignore', serviceFd, serviceFd] });
  const ok = await until(async () => {
    if (service.exitCode !== null) throw new Error('服务退出码 ' + service.exitCode);
    const r = await fetch(REST + '/actuator/health', { signal: AbortSignal.timeout(1000) });
    return r.ok;
  }, '隔离服务启动', 90000);
  if (!ok) throw new Error('隔离服务未启动，日志 ' + log + '\n' + readFileSync(log, 'utf8').slice(-1200));
}
async function stopService() {
  if (!service || service.exitCode !== null) return;
  service.kill();
  await Promise.race([new Promise(ok => service.once('exit', ok)), sleep(5000).then(() => {
    if (service.exitCode === null) service.kill('SIGKILL');
  })]);
  if (serviceFd !== null) { try { closeSync(serviceFd); } catch (_) {} serviceFd = null; }
}
async function startChrome() {
  if (fixedChrome) return;
  const executable = process.env.CHROME_BIN || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  if (!existsSync(executable)) throw new Error('找不到 Chrome，可用 CHROME_BIN 指定');
  const profile = mkdtempSync(join(OUT, 'chrome-'));
  chrome = spawn(executable, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--remote-debugging-port=' + cdpPort, '--user-data-dir=' + profile, 'about:blank'], { windowsHide: true, stdio: 'ignore' });
}
async function stopChrome() {
  if (!chrome || chrome.exitCode !== null) return;
  chrome.kill();
  await Promise.race([new Promise(ok => chrome.once('exit', ok)), sleep(5000).then(() => {
    if (chrome.exitCode === null) chrome.kill('SIGKILL');
  })]);
}
async function getCdpUrl() {
  for (let i = 0; i < 80; i++) {
    try {
      const info = await (await fetch('http://127.0.0.1:' + cdpPort + '/json/version')).json();
      if (info.webSocketDebuggerUrl) return info.webSocketDebuggerUrl;
    } catch (_) {}
    await sleep(125);
  }
  throw new Error('Chrome 调试端口未就绪');
}
class Cdp {
  constructor(socket) {
    this.socket = socket; this.nextId = 0; this.pending = new Map(); this.sessionId = null;
    socket.onmessage = event => {
      const m = JSON.parse(String(event.data));
      const p = this.pending.get(m.id);
      if (!p) return;
      this.pending.delete(m.id);
      if (m.error) p.reject(new Error(JSON.stringify(m.error))); else p.resolve(m.result);
    };
  }
  send(method, params = {}, useSession = true) {
    const id = ++this.nextId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.socket.send(JSON.stringify({ id, method, params, ...(useSession && this.sessionId ? { sessionId: this.sessionId } : {}) }));
      setTimeout(() => { if (this.pending.delete(id)) reject(new Error('CDP 超时: ' + method)); }, 30000);
    });
  }
  async eval(expression) {
    const r = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result ? r.result.value : undefined;
  }
  async shot(name) {
    const r = await this.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(OUT, 'shots', name + '.png'), Buffer.from(r.data, 'base64'));
  }
}
async function request(path, token, options = {}) {
  const headers = Object.assign({}, options.headers || {});
  if (token) headers.Authorization = 'Bearer ' + token;
  const r = await fetch(REST + path, Object.assign({}, options, { headers }));
  let body = null;
  try { body = await r.json(); } catch (_) {}
  return { status: r.status, body };
}
async function newGuest() { return (await request('/api/guest', null, { method: 'POST' })).body; }
/** B 保持大厅在线，让名片能看到在线状态。 */
function hallBind(name, token) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(WS);
    const state = { socket, bound: false };
    socket.onopen = () => {
      socket.send(JSON.stringify({ type: 'HALL_BIND', playerName: name, guestToken: token }));
      socket.send(JSON.stringify({ type: 'GET_ROOMS' }));
    };
    socket.onmessage = event => {
      let m; try { m = JSON.parse(String(event.data)); } catch (_) { return; }
      if (m.type === 'ROOM_LIST' && !state.bound) { state.bound = true; resolve(state); }
    };
    socket.onerror = reject;
    setTimeout(() => resolve(state), 15000);
  });
}
let cdp = null;
try {
  console.log('== 玩家名片（真实浏览器）==');
  await startService();
  const a = await newGuest();
  const b = await newGuest();
  const listA = await request('/api/friends', a.token);
  const listB = await request('/api/friends', b.token);
  const codeA = listA.body.me.code;
  const codeB = listB.body.me.code;
  const req = await request('/api/friends/requests', b.token, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ target: codeA })
  });
  await request('/api/friends/requests/' + b.id + '/accept', a.token, { method: 'POST' });
  host = await hallBind('名片UI乙', b.token);
  check('好友关系准备完成', req.status === 200 && !!codeA && !!codeB);

  await startChrome();
  const browserSocket = new WebSocket(await getCdpUrl());
  await new Promise((ok, bad) => { browserSocket.onopen = ok; browserSocket.onerror = bad; });
  cdp = new Cdp(browserSocket);
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' }, false);
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true }, false);
  cdp.sessionId = sessionId;
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source:
    'try{localStorage.setItem("gomoku_guest",' + JSON.stringify(a.token) + ');localStorage.setItem("gomoku_onboarded","1");}catch(_){};'
    + 'window.alert=()=>{};window.confirm=()=>true;window.__errors=[];'
    + 'window.addEventListener("error",e=>window.__errors.push(String(e.message)));'
    + 'window.addEventListener("unhandledrejection",e=>window.__errors.push(String(e.reason)));'
  });
  await cdp.send('Page.navigate', { url: APP });
  check('登录页就绪', await until(() => cdp.eval("typeof joinGame === 'function'"), '登录页', 20000));
  await cdp.eval("document.getElementById('ws-url').value = " + JSON.stringify(WS) + "; document.getElementById('player-name').value = '名片UI甲'; joinGame(); true");
  check('登录后进入大厅', await until(() => cdp.eval("gameState === 'LOBBY' && document.getElementById('lobby-screen').style.display === 'block' && ws && ws.readyState === WebSocket.OPEN"), '大厅', 20000));
  check('好友列表渲染', await until(() => cdp.eval("!!document.querySelector('.friend-name-btn')"), '好友行', 15000));

  const friendText = await cdp.eval("document.querySelector('.friend-name-btn').textContent");
  check('好友行显示名片入口', friendText.includes('名片UI乙'), friendText);
  await cdp.eval("document.querySelector('.friend-name-btn').click(); true");
  check('点击好友打开名片', await until(() => cdp.eval("document.getElementById('profile-modal').classList.contains('show') && document.getElementById('profile-body').textContent.includes('最近对局')"), '名片弹窗', 15000));
  const desktop = await cdp.eval("(() => { const box=document.querySelector('.profile-box'), r=box.getBoundingClientRect(); return {left:r.left,right:r.right,width:r.width,vw:innerWidth,scroll:document.documentElement.scrollWidth, name:document.getElementById('profile-name').textContent, sub:document.getElementById('profile-sub').textContent, hasStats:!!document.querySelector('.profile-stats'), actions:[...document.querySelectorAll('.profile-actions button')].map(b=>b.textContent)}; })()");
  check('名片展示名字与好友码', desktop.name.includes('名片UI乙') && desktop.sub.includes('好友码'), JSON.stringify(desktop));
  check('名片展示统计与最近对局', desktop.hasStats && (await cdp.eval("document.querySelectorAll('.profile-section').length >= 2")));
  check('好友名片动作含私聊/约战', desktop.actions.includes('私聊') && desktop.actions.includes('约战'), JSON.stringify(desktop.actions));
  check('桌面名片不横向溢出', desktop.left >= 0 && desktop.right <= desktop.vw + 1 && desktop.scroll <= desktop.vw + 1, JSON.stringify(desktop));
  await cdp.shot('profile-desktop');

  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await cdp.eval("closePlayerProfile(); openPlayerProfile(" + JSON.stringify(codeB) + "); true");
  await until(() => cdp.eval("document.getElementById('profile-modal').classList.contains('show') && document.querySelector('.profile-stats')"), '手机名片', 15000);
  const mobile = await cdp.eval("(() => { const box=document.querySelector('.profile-box').getBoundingClientRect(), btn=document.querySelector('.profile-actions button'); return {left:box.left,right:box.right,width:box.width,vw:innerWidth,page:document.documentElement.scrollWidth>innerWidth+1,btn:btn?btn.getBoundingClientRect().height:0}; })()");
  check('390px 名片不横向溢出', mobile.left >= 0 && mobile.right <= mobile.vw + 1 && !mobile.page, JSON.stringify(mobile));
  check('390px 名片按钮触控高度 ≥44px', mobile.btn >= 44, mobile.btn);
  await cdp.shot('profile-mobile');

  await cdp.eval("closePlayerProfile(); document.getElementById('recent-players-panel').hidden = false; renderRecentPlayers([{code:" + JSON.stringify(codeB) + ",name:'名片UI乙',games:2,gameLabel:'五子棋',gameType:'GOMOKU',result:'WIN',relationship:'friend',online:true}]); true");
  check('最近同玩列表渲染', await cdp.eval("document.querySelectorAll('#recent-players-list .recent-player-row').length === 1 && document.getElementById('recent-players-list').textContent.includes('同玩 2 局')"));
  await cdp.shot('recent-players-mobile');
  await cdp.eval("document.querySelector('#recent-players-list .recent-player-main').click(); true");
  check('最近同玩可直接打开名片', await until(() => cdp.eval("document.getElementById('profile-modal').classList.contains('show') && document.getElementById('profile-name').textContent.includes('名片UI乙')"), '最近同玩名片', 15000));
  await cdp.eval("closePlayerProfile(); true");
  await cdp.eval("closePlayerProfile(); openMyProfile(); true");
  check('我的名片可打开', await until(() => cdp.eval("document.getElementById('profile-modal').classList.contains('show') && document.getElementById('profile-sub').textContent.includes('这是你')"), '我的名片', 15000));
  check('我的名片不暴露陌生人限制', await cdp.eval("document.querySelectorAll('.profile-actions').length === 0"));

  await cdp.eval("openPlayerProfile('ZZZZZZZZ'); true");
  check('未知好友码显示失败提示', await until(() => cdp.eval("document.getElementById('profile-body').textContent.includes('找不到该玩家名片')"), '失效名片', 15000));
  await cdp.eval("closePlayerProfile(); true");
  check('关闭后名片隐藏', await cdp.eval("!document.getElementById('profile-modal').classList.contains('show')"));
  check('页面无脚本异常', await cdp.eval("(window.__errors||[]).length === 0"), JSON.stringify(await cdp.eval("window.__errors||[]")));
  console.log(failed === 0 ? '[ui-profile] PASS (' + passed + '/' + passed + ')' : '[ui-profile] FAIL (' + failed + ' failed, ' + passed + ' passed)');
} catch (error) {
  failed++;
  console.error('[ui-profile] FAIL 异常 :: ' + (error && (error.stack || error.message)));
} finally {
  try { if (host) host.socket.close(); } catch (_) {}
  try { if (cdp) cdp.socket.close(); } catch (_) {}
  await stopChrome();
  await stopService();
}
process.exit(failed === 0 ? 0 : 1);
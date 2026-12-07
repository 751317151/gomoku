// 邀请链接真实浏览器冒烟：落地说明、取消、自动进房与失效回退。
// 默认自启隔离服务与 Chrome；也支持 APP_URL/REST_URL/WS_URL/CDP_PORT/JAR_PATH/CHROME_BIN/OUT_DIR。
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, openSync, closeSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const project = fileURLToPath(new URL('../../', import.meta.url));
const jar = resolve(process.env.JAR_PATH || join(project, 'target/gomoku-game-1.0-SNAPSHOT.jar'));
const external = Boolean(process.env.APP_URL || process.env.REST_URL || process.env.WS_URL);
const fixedChrome = Boolean(process.env.CDP_PORT);
const OUT = resolve(process.env.OUT_DIR || join(project, 'target/invite-validation'));
mkdirSync(join(OUT, 'shots'), { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let passed = 0, failed = 0;
function check(name, ok, detail) {
  if (ok) { passed++; console.log('[ui-invite] PASS ' + name); }
  else { failed++; console.error('[ui-invite] FAIL ' + name + (detail ? ' :: ' + detail : '')); }
}
async function until(fn, label, timeout = 15000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    try { if (await fn()) return true; } catch (_) {}
    await sleep(120);
  }
  console.error('[ui-invite] 等待超时: ' + label);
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
if (!external) {
  httpPort = await freePort();
  do { wsPort = await freePort(); } while (wsPort === httpPort);
}
if (!fixedChrome) cdpPort = await freePort();
const APP = process.env.APP_URL || 'http://127.0.0.1:' + httpPort + '/';
const REST = process.env.REST_URL || 'http://127.0.0.1:' + httpPort;
const WS = process.env.WS_URL || 'ws://127.0.0.1:' + wsPort;

let service = null, serviceFd = null, chrome = null, host = null, browser = null, cdp = null;
async function startService() {
  if (external) return;
  if (!existsSync(jar)) throw new Error('先执行 mvn package，找不到 ' + jar);
  const log = join(OUT, 'server.log');
  serviceFd = openSync(log, 'a');
  service = spawn(process.env.JAVA_BIN || 'java', ['-jar', jar,
    '--server.address=127.0.0.1', '--server.port=' + httpPort, '--netty.port=' + wsPort,
    '--admin.token=smoke-admin-token', '--coach.enabled=false'], { cwd: OUT, windowsHide: true, stdio: ['ignore', serviceFd, serviceFd] });
  const ready = await until(async () => {
    if (service.exitCode !== null) throw new Error('服务退出码 ' + service.exitCode);
    const r = await fetch(REST + '/actuator/health', { signal: AbortSignal.timeout(1000) });
    return r.ok;
  }, '隔离服务启动', 45000);
  if (!ready) throw new Error('隔离服务未启动，日志 ' + log + '\n' + readFileSync(log, 'utf8').slice(-1200));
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
    '--remote-debugging-port=' + cdpPort, '--user-data-dir=' + profile, 'about:blank'], {
    windowsHide: true, stdio: 'ignore'
  });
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
async function openHostRoom(gameType, playerCount) {
  const guest = await (await fetch(REST + '/api/guest', { method: 'POST' })).json();
  const socket = new WebSocket(WS);
  const state = { messages: [], roomId: '', ready: false };
  socket.onmessage = event => {
    let m; try { m = JSON.parse(String(event.data)); } catch (_) { return; }
    state.messages.push(m);
    if (m.type === 'WAITING' && m.roomId) { state.roomId = m.roomId; state.ready = true; }
  };
  await new Promise((ok, bad) => { socket.onopen = ok; socket.onerror = bad; });
  socket.send(JSON.stringify({ type: 'HALL_BIND', playerName: '邀请房主', guestToken: guest.token }));
  socket.send(JSON.stringify({ type: 'JOIN', playerName: '邀请房主', gameType, guestToken: guest.token,
    createRoom: true, playerCount, entryMode: 'PRIVATE' }));
  const ok = await until(() => state.ready, '创建邀请房间', 12000);
  if (!ok) { try { socket.close(); } catch (_) {} throw new Error('房主未进入等待房'); }
  return { socket, roomId: state.roomId };
}
async function clickJoinAndWait(expect) {
  await cdp.eval("document.getElementById('join-button').click(); true");
  return until(() => cdp.eval(expect), '登录后进入目标房间', 20000);
}

try {
  console.log('== 邀请链接（真实浏览器）==');
  await startService();
  await startChrome();
  host = await openHostRoom('UNO', 4);
  const hostRoom = host;
  const code = hostRoom.roomId.replace(/^ROOM-/, '');
  const guest = await (await fetch(REST + '/api/guest', { method: 'POST' })).json();
  check('游客身份签发', !!guest.token);

  const browserSocket = new WebSocket(await getCdpUrl());
  await new Promise((ok, bad) => { browserSocket.onopen = ok; browserSocket.onerror = bad; });
  cdp = new Cdp(browserSocket);
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' }, false);
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true }, false);
  cdp.sessionId = sessionId;
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source:
    'try{localStorage.setItem("gomoku_guest",' + JSON.stringify(guest.token) + ');localStorage.setItem("gomoku_onboarded","1");}catch(_){};'
    + 'window.alert=()=>{};window.confirm=()=>true;window.__errors=[];'
    + 'window.addEventListener("error",e=>window.__errors.push(String(e.message)));'
    + 'window.addEventListener("unhandledrejection",e=>window.__errors.push(String(e.reason)));'
  });
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Page.navigate', { url: APP + '?room=' + encodeURIComponent(code) + '&game=UNO' });
  check('登录页脚本就绪', await until(() => cdp.eval('typeof joinGame === "function"'), '登录页', 15000));
  check('邀请上下文可见', await until(() => cdp.eval('!document.getElementById("invite-landing").hidden'), '邀请条', 8000));
  const inviteText = await cdp.eval('(() => ({game:document.getElementById("invite-game-name").textContent,room:document.getElementById("invite-room-code").textContent,text:document.getElementById("invite-landing").textContent,disabled:document.getElementById("join-button").disabled}))()');
  check('邀请条显示玩法与房号', inviteText.game.includes('UNO') && inviteText.room === code, JSON.stringify(inviteText));
  check('邀请条说明自动加入与失效回退', inviteText.text.includes('自动加入') && inviteText.text.includes('返回大厅'), inviteText.text);
  check('进入按钮可用', inviteText.disabled === false);
  await cdp.eval('document.getElementById("ws-url").value = ' + JSON.stringify(WS) + '; true');
  await cdp.shot('invite-landing-desktop');

  check('点击进入后自动加入邀请房', await clickJoinAndWait('gameState === "WAITING" && roomId === ' + JSON.stringify(hostRoom.roomId)));
  check('加入后邀请条隐藏', await cdp.eval('document.getElementById("invite-landing").hidden'));
  check('邀请玩法被正确选中', await cdp.eval('selectedGameType === "UNO" && currentGameType === "UNO"'));
  check('自动加入后进入对局区域', await cdp.eval('document.getElementById("game-screen").style.display === "grid"'));
  await cdp.eval('leaveRoom(); true');
  check('离房后回到大厅', await until(() => cdp.eval('gameState === "LOBBY" && document.getElementById("lobby-screen").style.display === "block"'), '回到大厅', 12000));

  await cdp.send('Page.navigate', { url: APP + '?room=' + encodeURIComponent(code) + '&game=UNO' });
  await until(() => cdp.eval('typeof joinGame === "function" && !document.getElementById("invite-landing").hidden'), '邀请页重载', 15000);
  await cdp.eval('cancelPendingInvite(); document.getElementById("ws-url").value = ' + JSON.stringify(WS) + '; document.getElementById("join-button").click(); true');
  check('取消邀请后按普通大厅进入', await until(() => cdp.eval('gameState === "LOBBY" && document.getElementById("lobby-screen").style.display === "block"'), '取消后大厅', 15000));
  check('取消邀请清除待加入房号与链接参数', await cdp.eval('pendingJoinCode === "" && !location.search.includes("room=")'));
  check('取消后邀请条不遮挡大厅', await cdp.eval('document.getElementById("invite-landing").hidden'));

  await cdp.send('Page.navigate', { url: APP + '?room=ZZZZZZ&game=UNO' });
  await until(() => cdp.eval('typeof joinGame === "function" && !document.getElementById("invite-landing").hidden'), '无效邀请页', 15000);
  await cdp.eval('document.getElementById("ws-url").value = ' + JSON.stringify(WS) + '; document.getElementById("join-button").click(); true');
  check('无效房间回退大厅并给出提示', await until(() => cdp.eval('gameState === "LOBBY" && document.getElementById("lobby-screen").style.display === "block" && document.getElementById("confirm-msg").textContent.includes("邀请房间已失效")'), '无效邀请回退', 15000));
  check('无效邀请不残留加入状态', await cdp.eval('inviteJoinPending === false && pendingJoinCode === "" && document.getElementById("invite-landing").hidden'));
  await cdp.shot('invite-invalid-desktop');

  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await cdp.send('Page.navigate', { url: APP + '?room=' + encodeURIComponent(code) + '&game=UNO' });
  await until(() => cdp.eval('typeof joinGame === "function" && !document.getElementById("invite-landing").hidden'), '手机邀请页', 15000);
  const mobile = await cdp.eval('(() => { const p=document.getElementById("invite-landing"), b=document.querySelector(".invite-landing-cancel"), r=p.getBoundingClientRect(); return {left:r.left,right:r.right,width:r.width,vw:innerWidth,page:document.documentElement.scrollWidth>innerWidth+1,height:b.getBoundingClientRect().height,text:p.textContent}; })()');
  check('390px 邀请条不横向溢出', mobile.left >= 0 && mobile.right <= mobile.vw + 1 && !mobile.page, JSON.stringify(mobile));
  check('390px 取消按钮触控高度至少 44px', mobile.height >= 44, mobile.height);
  check('手机邀请文案完整可读', mobile.text.includes('好友邀请') && mobile.text.includes('自动加入'), mobile.text);
  await cdp.shot('invite-landing-mobile');
  check('页面无脚本异常', await cdp.eval('(window.__errors||[]).length === 0'), JSON.stringify(await cdp.eval('window.__errors||[]')));

  console.log(failed === 0 ? '[ui-invite] PASS (' + passed + '/' + passed + ')' : '[ui-invite] FAIL (' + failed + ' failed, ' + passed + ' passed)');
} catch (error) {
  failed++;
  console.error('[ui-invite] FAIL 异常 :: ' + (error && (error.stack || error.message)));
} finally {
  try { if (host) host.socket.close(); } catch (_) {}
  try { if (cdp) cdp.socket.close(); } catch (_) {}
  await stopChrome();
  await stopService();
}
process.exit(failed === 0 ? 0 : 1);

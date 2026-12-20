// 真实浏览器：重连/刷新保留席位，撤销设备退登录，延迟改密响应不丢局。
// 先启动隔离服务；支持 APP_URL/REST_URL/WS_URL/CDP_PORT/CHROME_BIN/OUT_DIR。
// 未指定 CDP_PORT 时自行启动独立 Chrome profile，仅清理自己创建的进程。
// BINARY_RESPONSES=1 显式启用浏览器二进制探测，覆盖混合响应下的完整安全流程。
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { resolve, join } from 'node:path';

const REST = process.env.REST_URL || 'http://127.0.0.1:19200';
const APP = process.env.APP_URL || REST + '/';
const WS = process.env.WS_URL || 'ws://127.0.0.1:19201';
const binaryResponses = process.env.BINARY_RESPONSES === '1';
const OUT = resolve(process.env.OUT_DIR || 'target/reconnect-security-validation');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
mkdirSync(OUT, { recursive: true });
let passed = 0;
function check(label, condition) { assert.ok(condition, label); passed++; console.log('[ui-reconnect-security] PASS ' + label); }
async function until(test, label, timeout = 15000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) { if (await test()) return; await sleep(100); }
  throw new Error('等待超时: ' + label);
}
async function api(path, body, token) {
  const response = await fetch(REST + path, { method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(15000) });
  assert.ok(response.ok, path + ' 状态 ' + response.status);
  return response.json();
}
async function freePort() {
  const server = createServer();
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return port;
}

class Browser {
  constructor(socket) {
    this.socket = socket; this.id = 0; this.pending = new Map(); this.contexts = []; this.errors = [];
    socket.onmessage = event => {
      const message = JSON.parse(String(event.data));
      if (message.method === 'Runtime.exceptionThrown') {
        const detail = message.params.exceptionDetails;
        this.errors.push(detail.exception?.description || detail.text);
      }
      if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error')
        this.errors.push(message.params.args.map(arg => arg.value || arg.description).join(' '));
      const request = this.pending.get(message.id);
      if (!request) return;
      clearTimeout(request.timer); this.pending.delete(message.id);
      if (message.error) request.reject(new Error(JSON.stringify(message.error))); else request.resolve(message.result);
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
  async page(token, width) {
    const { browserContextId } = await this.send('Target.createBrowserContext'); this.contexts.push(browserContextId);
    const { targetId } = await this.send('Target.createTarget', { url: 'about:blank', browserContextId });
    const { sessionId } = await this.send('Target.attachToTarget', { targetId, flatten: true });
    const page = { send: (method, params) => this.send(method, params, sessionId) };
    page.eval = async expression => {
      const result = await page.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
      return result.result.value;
    };
    page.enter = async () => {
      await until(() => page.eval('typeof joinGame === "function" && restoreAccountDone'), '页面加载');
      await page.eval('useBinary=' + binaryResponses + ';document.getElementById("ws-url").value=' + JSON.stringify(WS) + ';joinGame()');
      await until(() => page.eval('!!ws && ws.readyState===1 && document.getElementById("login-screen").style.display==="none"'), '进入大厅或恢复对局');
    };
    page.click = async selector => {
      const point = await page.eval('(() => {'
        + 'const el=document.querySelector(' + JSON.stringify(selector) + ');'
        + 'if(!el||el.hidden||el.disabled)return null;'
        + 'el.scrollIntoView({block:"center",inline:"center"});'
        + 'const box=el.getBoundingClientRect();'
        + 'if(box.width<=0||box.height<=0)return null;'
        + 'return {x:box.left+box.width/2,y:box.top+box.height/2};'
        + '})()');
      assert.ok(point, '元素不可点击: ' + selector);
      await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: point.x, y: point.y, button: 'left', clickCount: 1 });
      await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: point.x, y: point.y, button: 'left', clickCount: 1 });
    };    page.shot = async name => {
      const result = await page.send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(join(OUT, name + '.png'), Buffer.from(result.data, 'base64'));
    };
    await page.send('Runtime.enable'); await page.send('Page.enable');
    await page.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 600 });
    await page.send('Page.addScriptToEvaluateOnNewDocument', { source:
      'if(!localStorage.getItem("gomoku_guest"))localStorage.setItem("gomoku_guest",' + JSON.stringify(token) + ');'
      + 'localStorage.setItem("gomoku_onboarded","1");window.__pageInstance=Date.now()+Math.random();window.__sent=[];window.__received=[];window.__connections=0;window.alert=m=>{window.__alert=String(m)};'
      + '(()=>{const Original=WebSocket;window.WebSocket=new Proxy(Original,{construct(target,args){window.__connections++;const socket=new target(...args);socket.addEventListener("message",e=>window.__received.push(typeof e.data==="string"?"text":"binary"));return socket}});'
      + 'const send=Original.prototype.send;Original.prototype.send=function(data){if(typeof data==="string"){try{window.__sent.push(JSON.parse(data))}catch{}}return send.call(this,data)}})();' });
    await page.send('Page.navigate', { url: APP }); await page.enter();
    return page;
  }
  async close() {
    for (const browserContextId of this.contexts) try { await this.send('Target.disposeBrowserContext', { browserContextId }); } catch {}
    this.socket.close();
  }
}

let chrome, browser, opponent;
const pages = [];
try {
  const cdp = process.env.CDP_PORT ? Number(process.env.CDP_PORT) : await freePort();
  if (!process.env.CDP_PORT) {
    const executable = process.env.CHROME_BIN || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
    assert.ok(existsSync(executable), 'Chrome 不存在，请指定 CHROME_BIN');
    const profile = mkdtempSync(join(OUT, 'chrome-'));
    chrome = spawn(executable, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
      '--remote-debugging-port=' + cdp, '--user-data-dir=' + profile, 'about:blank'], { windowsHide: true, stdio: 'ignore' });
  }
  let info;
  await until(async () => {
    try { info = await (await fetch('http://127.0.0.1:' + cdp + '/json/version')).json(); return !!info.webSocketDebuggerUrl; } catch { return false; }
  }, '独立 Chrome');
  const socket = new WebSocket(info.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  browser = new Browser(socket);
  const username = 'reconn' + Date.now().toString(36), password = 'ReconnectPass123';
  const account = await api('/api/account/register', { username, password, nickname: '续局桌面' });
  const second = await api('/api/account/login', { username, password });
  const a = await browser.page(account.token, 1280); pages.push(a);
  const b = await browser.page(second.token, 390); pages.push(b);
  // 覆盖真实首次入厅的 600ms 延迟回调：账号弹窗已打开时不能再弹出引导遮挡。
  await a.eval('localStorage.removeItem("gomoku_onboarded");maybeShowOnboarding();openAccountSecurity()');
  await sleep(800);
  check('延迟首次引导不会遮挡账号安全弹窗且保留未读状态', await a.eval('(() => {'
    + 'const modal=document.getElementById("account-security-modal");'
    + 'const box=modal.querySelector(".account-security-box").getBoundingClientRect();'
    + 'const hit=document.elementFromPoint(box.left+box.width/2,box.top+Math.min(80,box.height/2));'
    + 'return modal.classList.contains("show")&&modal.contains(hit)'
    + '&&!document.getElementById("onboard-overlay").classList.contains("show")'
    + '&&!localStorage.getItem("gomoku_onboarded");})()'));
  await a.shot('account-security-delayed-desktop');
  await a.eval('closeAccountSecurity();localStorage.setItem("gomoku_onboarded","1")');
  await a.eval("selectedGameType='GOMOKU';updatePlayerCountSelector();createRoom()");
  await until(() => a.eval("gameState==='WAITING' && !!roomId"), '桌面建房');
  const room = await a.eval('roomId'), guest = await api('/api/guest');
  const ws = new WebSocket(WS); opponent = { ws, side: 0, seq: 0, version: null };
  ws.onmessage = event => {
    const message = JSON.parse(String(event.data));
    let data = {}; try { data = JSON.parse(message.data || '{}'); } catch {}
    if (message.type === 'GAME_START') opponent.side = message.stone;
    if (message.type === 'GAME_MOVE') opponent.seq = message.moveSeq;
    if (data.actionVersion) opponent.version = data.actionVersion;
  };
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  ws.send(JSON.stringify({ type: 'JOIN', playerName: '续局对手', roomId: room, gameType: 'GOMOKU', guestToken: guest.token }));
  await until(async () => await a.eval("gameState==='PLAYING'") && opponent.side, '真人双人开局');
  async function opponentMove(row, col) {
    await sleep(350); ws.send(JSON.stringify({ type: 'MOVE', row, col, moveSeq: opponent.seq + 1, actionVersion: opponent.version }));
  }
  if (await a.eval('myStone===1')) await a.eval('sendMove(7,7)'); else await opponentMove(7, 7);
  await until(async () => await a.eval('moveSeq===1 && board[7][7]===1') && opponent.seq === 1, '真实首手');
  const snapshot = () => a.eval('({roomId,mySessionId,myId,myStone,moveSeq,board})');
  const initial = await snapshot();
  check('开局收到真实盘面和可恢复席位', initial.board[7][7] === 1 && !!initial.mySessionId);
  const heartbeatBefore = await a.eval('heartbeatAckAt');
  await a.eval('sendHeartbeat();true');
  await until(() => a.eval('heartbeatAckAt > ' + heartbeatBefore), '应用层心跳回执');
  check('半开连接检测收到服务端应用层心跳回执', await a.eval('heartbeatAwaiting===false && heartbeatAckAt>' + heartbeatBefore));

  await a.eval('window.__oldSocket=ws;useBinary=true;ws.close()');
  await until(() => a.eval("ws!==window.__oldSocket && ws?.readyState===1 && gameState==='PLAYING' && reconnectAttempts===0"), '真实断连恢复');
  assert.deepEqual(await snapshot(), initial); check('断线恢复同一房间、玩家、棋色和盘面', true);
  check('二进制模式下重连仍发送含身份凭证的JSON', await a.eval('(()=>{const m=window.__sent.findLast(m=>m.type==="RECONNECT");return !!m && m.guestToken===guestToken})()'));

  // 自动重连有上限时不能把仍有有效凭证/席位的玩家误送回登录页；
  // 验证人工重试入口能在同一房间继续恢复。
  await a.eval('reconnectAttempts=MAX_RECONNECT;window.__exhaustedSocket=ws;ws.close()');
  await until(() => a.eval('document.getElementById("reconnect-retry").hidden===false'), '显示人工重试入口');
  check('人工重试入口可见且触控目标至少 44px', await a.eval('(()=>{const e=document.getElementById("reconnect-retry");const b=e.getBoundingClientRect();return !e.hidden&&b.width>0&&b.height>=44;})()'));
  check('自动重连耗尽仍保留对局与会话', await a.eval('gameState==="PLAYING" && !!mySessionId && document.getElementById("login-screen").style.display!=="flex"'));
  await a.click('#reconnect-retry');
  await until(() => a.eval('ws!==window.__exhaustedSocket && ws?.readyState===1 && reconnectAttempts===0'), '人工重试恢复连接');
  check('人工重试恢复同一席位', await a.eval('gameState==="PLAYING" && !!mySessionId && document.getElementById("reconnect-retry").hidden'));

  // 浏览器明确离线时暂停退避；恢复 online 事件后立即重连，不再等下一次退避。
  await a.eval('window.__offlineSocket=ws;Object.defineProperty(Navigator.prototype,"onLine",{configurable:true,get:()=>false});window.dispatchEvent(new Event("offline"));ws.close()');
  await until(() => a.eval('document.getElementById("reconnect-message").textContent.includes("网络已断开")'), '离线提示');
  check('浏览器离线时暂停自动重试并保留对局', await a.eval('gameState==="PLAYING" && !!mySessionId && !reconnectTimer && document.getElementById("reconnect-retry").hidden'));
  await a.eval('Object.defineProperty(Navigator.prototype,"onLine",{configurable:true,get:()=>true});window.dispatchEvent(new Event("online"))');
  await until(() => a.eval('ws!==window.__offlineSocket && ws?.readyState===1 && reconnectAttempts===0'), '网络恢复立即重连');
  assert.deepEqual(await snapshot(), initial);
  check('网络恢复后无需等待退避即回到同一席位', await a.eval('gameState==="PLAYING" && !!mySessionId && !document.getElementById("reconnect-bar").classList.contains("show")'));

  const oldInstance = await a.eval('window.__pageInstance');
  await a.send('Page.reload', { ignoreCache: true });
  await until(async () => { try { return await a.eval('window.__pageInstance') !== oldInstance; } catch { return false; } }, '刷新后的新页面');
  await a.enter();
  await until(() => a.eval("gameState==='PLAYING' && reconnectAttempts===0"), '刷新恢复');
  assert.deepEqual(await snapshot(), initial); check('刷新后仍恢复原座位与首手盘面', true);
  await a.eval('logoutOtherAccountSessions()');
  await until(() => b.eval("!guestToken && !ws && document.getElementById('login-screen').style.display!=='none'"), '另一设备退登录');
  check('被撤销设备清掉凭证、会话备份与计时器', await b.eval('!mySessionId && !sessionStorage.getItem("gomoku_session") && !localStorage.getItem("gomoku_guest") && !localStorage.getItem(SESSION_BACKUP_KEY) && !reconnectTimer && !heartbeatTimer'));
  check('手机登录页解释会话失效且没有横向溢出', await b.eval('document.getElementById("account-hint").textContent.includes("失效") && document.documentElement.scrollWidth<=innerWidth+1'));
  const connections = await b.eval('window.__connections'); await sleep(1800);
  check('失效设备停止后台反复重连', await b.eval('window.__connections') === connections);
  assert.deepEqual(await snapshot(), initial);
  check('退出其他设备不会中断当前设备对局', await a.eval("ws?.readyState===1 && gameState==='PLAYING'"));
  await b.shot('expired-mobile');

  await a.eval('window.__originalToken=guestToken;window.__beforePasswordSent=window.__sent.length;window.__nativeFetch=fetch;window.fetch=async(...args)=>{const r=await window.__nativeFetch(...args);if(String(args[0]).endsWith("/api/account/password"))await new Promise(resolve=>setTimeout(resolve,1400));return r};'
    + 'openAccountSecurity();document.getElementById("account-old-password").value=' + JSON.stringify(password) + ';'
    + 'document.getElementById("account-new-password").value="ReconnectNew456";document.getElementById("account-confirm-password").value="ReconnectNew456";changeAccountPassword()');
  await until(() => a.eval('!accountTokenUpdatePending && guestToken!==window.__originalToken && ws?.readyState===1 && reconnectAttempts===0'), '慢响应改密恢复原局');
  assert.deepEqual(await snapshot(), initial); check('改密响应延迟超过重连间隔仍保留席位和棋盘', true);
  check('改密后重连使用新凭证且保存在本机', await a.eval('(()=>{const reconnects=window.__sent.slice(window.__beforePasswordSent).filter(m=>m.type==="RECONNECT");return localStorage.getItem("gomoku_guest")===guestToken && reconnects.length>0 && reconnects.every(m=>m.guestToken===guestToken)})()'));
  await a.eval('window.fetch=window.__nativeFetch;closeRecoveryCode();closeAccountSecurity()');
  if (await a.eval('currentTurn!==myStone')) { await opponentMove(7, 8); await until(() => a.eval('currentTurn===myStone'), '对手正常走棋'); }
  await sleep(350); const seq = await a.eval('moveSeq'); await a.eval('sendMove(8,7)');
  await until(async () => await a.eval('moveSeq>' + seq + ' && board[8][7]===myStone') && opponent.seq > seq, '换凭证后继续落子');
  check('换凭证后仍可合法落子并实时同步给对手', true);

  // 缓冲服务端真实发出的旧连接错误，模拟网络调度使 HTTP 新凭证先到达。
  // 不伪造 ERROR；通过无效 HALL_BIND 得到真实 AUTH_EXPIRED 后延后分发。
  const afterMove = await snapshot();
  await a.eval('window.__lateSocket=ws;window.__lateMessage=ws.onmessage;window.__lateClose=ws.onclose;'
    + 'window.__lateError=null;window.__lateClosed=false;'
    + 'ws.onmessage=e=>{let m;try{m=typeof e.data==="string"?JSON.parse(e.data):decodeBinary(e.data)}catch{}if(m?.type==="ERROR"&&m.data==="AUTH_EXPIRED")window.__lateError=e;else window.__lateMessage(e)};'
    + 'ws.onclose=()=>{window.__lateClosed=true};send({type:"HALL_BIND",playerName:myName,guestToken:"invalid-smoke-token"})');
  await until(() => a.eval('!!window.__lateError && window.__lateClosed'), '缓冲服务端真实的旧凭证失效通知');
  await a.eval('window.__beforeLateRotation=guestToken;openAccountSecurity();'
    + 'document.getElementById("account-old-password").value="ReconnectNew456";'
    + 'document.getElementById("account-new-password").value="ReconnectLate789";'
    + 'document.getElementById("account-confirm-password").value="ReconnectLate789";changeAccountPassword()');
  await until(() => a.eval('!accountTokenUpdatePending && !!guestToken && guestToken!==window.__beforeLateRotation'), '新凭证先抵达');
  await a.eval('window.__lateMessage(window.__lateError);window.__lateClose()');
  await until(() => a.eval('!!guestToken && ws!==window.__lateSocket && ws?.readyState===1 && reconnectAttempts===0'), '迟到旧错误后仍用新凭证恢复');
  assert.deepEqual(await snapshot(), afterMove);
  check('HTTP先返回新凭证时迟到的旧连接失效消息不会清掉新登录或盘面', true);
  await a.eval('closeRecoveryCode();closeAccountSecurity()');
  await a.shot('continued-desktop');
  if (binaryResponses) check('真实浏览器收到二进制响应且版本化走棋保留JSON字段', await a.eval('window.__received.includes("binary") && window.__sent.some(m=>m.type==="MOVE" && !!m.actionVersion)')) ;
  await a.eval('accountLogout()');
  check('主动退出立即清理网络与房间恢复状态', await a.eval('!ws && !mySessionId && !guestToken && !reconnectTimer && !heartbeatTimer'));
  check('两端没有脚本异常或控制台错误', browser.errors.length === 0);
  console.log('[ui-reconnect-security] PASS ' + passed + '/' + passed);
} catch (error) {
  console.error('[ui-reconnect-security] FAIL ' + error.stack); process.exitCode = 1;
  for (let i = 0; i < pages.length; i++) try { await pages[i].shot('failure-' + i); } catch {}
} finally {
  if (opponent?.ws.readyState === WebSocket.OPEN) opponent.ws.send(JSON.stringify({ type: 'LEAVE' }));
  opponent?.ws.close();
  if (browser) await browser.close();
  if (chrome && chrome.exitCode === null) { chrome.kill(); await Promise.race([new Promise(resolve => chrome.once('exit', resolve)), sleep(5000)]); }
}

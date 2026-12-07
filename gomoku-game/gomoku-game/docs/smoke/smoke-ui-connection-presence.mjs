// 真实浏览器验收：房内玩家掉线状态、重连宽限、棋钟继续与离房清理。
// 默认使用外部 19220/19221 服务；支持 APP_URL/REST_URL/WS_URL/CDP_PORT/CHROME_BIN/OUT_DIR。
// 未指定 CDP_PORT 时启动隔离 Chrome profile，并只清理本次启动的 Chrome。
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { join, resolve } from 'node:path';

const REST = process.env.REST_URL || 'http://127.0.0.1:19220';
const APP = process.env.APP_URL || REST + '/';
const WS = process.env.WS_URL || 'ws://127.0.0.1:19221';
const OUT = resolve(process.env.OUT_DIR || 'target/connection-presence-validation');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
mkdirSync(join(OUT, 'shots'), { recursive: true });
let passed = 0;
function check(label, condition, detail) {
  assert.ok(condition, label + (detail ? ' :: ' + detail : ''));
  passed++;
  console.log('[ui-connection-presence] PASS ' + label);
}
async function until(test, label, timeout = 15000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (await test()) return;
    await sleep(100);
  }
  throw new Error('等待超时: ' + label);
}
async function api(path, body, token) {
  const response = await fetch(REST + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15000)
  });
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
  async page(token, width, name) {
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
      await until(() => page.eval('typeof joinGame === "function" && restoreAccountDone'), name + ' 页面加载');
      await page.eval('document.getElementById("player-name").value=' + JSON.stringify(name)
        + ';document.getElementById("ws-url").value=' + JSON.stringify(WS) + ';joinGame()');
      await until(() => page.eval('!!ws && ws.readyState===1 && document.getElementById("login-screen").style.display==="none"'), name + ' 连接大厅');
    };
    page.shot = async file => {
      const result = await page.send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(join(OUT, 'shots', file + '.png'), Buffer.from(result.data, 'base64'));
    };
    await page.send('Runtime.enable'); await page.send('Page.enable');
    await page.send('Emulation.setDeviceMetricsOverride', { width, height: width < 600 ? 844 : 900, deviceScaleFactor: width < 600 ? 2 : 1, mobile: width < 600 });
    await page.send('Page.addScriptToEvaluateOnNewDocument', { source:
      'if(!localStorage.getItem("gomoku_guest"))localStorage.setItem("gomoku_guest",' + JSON.stringify(token) + ');'
      + 'localStorage.setItem("gomoku_onboarded","1");window.__pageInstance=Date.now()+Math.random();window.alert=m=>{window.__alert=String(m)};window.confirm=()=>true;'
      + '(()=>{const Original=WebSocket;window.WebSocket=new Proxy(Original,{construct(target,args){window.__connections=(window.__connections||0)+1;return new target(...args)}});'
      + 'const send=Original.prototype.send;Original.prototype.send=function(data){if(typeof data==="string"){try{(window.__sent||(window.__sent=[])).push(JSON.parse(data))}catch{}}return send.call(this,data)}})();' });
    await page.send('Page.navigate', { url: APP }); await page.enter();
    return page;
  }
  async close() {
    for (const browserContextId of this.contexts) try { await this.send('Target.disposeBrowserContext', { browserContextId }); } catch (_) {}
    this.socket.close();
  }
}

function connectionPayload(message) {
  if (!message || typeof message !== 'object') return null;
  if (message.type === 'PLAYER_STATUS') {
    try { return JSON.parse(message.data || '{}'); } catch (_) { return null; }
  }
  if (typeof message.data === 'string') {
    try {
      const data = JSON.parse(message.data);
      if (data?.connectionState?.seats) return data.connectionState;
      if (data?.roomData?.connectionState?.seats) return data.roomData.connectionState;
      if (data?.timers?.connectionState?.seats) return data.timers.connectionState;
      if (data?.seats && Number.isFinite(data.serverTime)) return data;
    } catch (_) {}
  }
  return message.connectionState?.seats ? message.connectionState : null;
}
const presenceEval = id => '(() => { const n=document.getElementById("connection-presence"); const c=[...document.querySelectorAll("#player-seats .player-card")].find(x=>x.dataset.playerId===' + JSON.stringify(id) + '); return {notice:n.textContent,hidden:n.hidden,seat:c?.textContent||"",badge:c?.querySelector(".seat-presence")?.textContent||"",state:c?.dataset.connectionState||"",offline:c?.classList.contains("is-offline")||false,timer:(timerData.seatTotals||[timerData.blackTotal,timerData.whiteTotal]).slice()}; })()';

let chrome, browser, observer;
const pages = [];
try {
  const cdp = process.env.CDP_PORT ? Number(process.env.CDP_PORT) : await freePort();
  if (!process.env.CDP_PORT) {
    const executable = process.env.CHROME_BIN || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
    assert.ok(existsSync(executable), 'Chrome 不存在，请指定 CHROME_BIN');
    const profile = mkdtempSync(join(OUT, 'chrome-'));
    chrome = spawn(executable, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=' + cdp, '--user-data-dir=' + profile, 'about:blank'], { windowsHide: true, stdio: 'ignore' });
  }
  let info;
  await until(async () => { try { info = await (await fetch('http://127.0.0.1:' + cdp + '/json/version')).json(); return !!info.webSocketDebuggerUrl; } catch (_) { return false; } }, '独立 Chrome');
  const socket = new WebSocket(info.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  browser = new Browser(socket);
  const stamp = Date.now().toString(36), password = 'PresencePass123';
  const accountA = await api('/api/account/register', { username: 'presencea' + stamp, password, nickname: '桌面连接观察者' });
  const accountB = await api('/api/account/register', { username: 'presenceb' + stamp, password, nickname: '手机连接观察者' });
  const desktop = await browser.page(accountA.token, 1280, '桌面连接观察者'); pages.push(desktop);
  const mobile = await browser.page(accountB.token, 390, '手机连接观察者'); pages.push(mobile);

  await desktop.eval('selectedGameType="GOMOKU";updatePlayerCountSelector();createRoom()');
  await until(() => desktop.eval('gameState==="WAITING" && !!roomId'), '创建真实房间');
  const room = await desktop.eval('roomId');
  await mobile.eval('joinSpecificRoom(' + JSON.stringify(room) + ',"GOMOKU")');
  await until(() => desktop.eval('gameState==="PLAYING" && Object.keys(players).length===2'), '双浏览器开局');
  await until(() => mobile.eval('gameState==="PLAYING" && Object.keys(players).length===2'), '手机端开局');
  const before = await desktop.eval('({roomId,myId,myStone,mySessionId,board:board.map(r=>r.slice()),moveSeq})');
  check('正常开局没有掉线提示且两端席位在线', await desktop.eval('document.getElementById("connection-presence").hidden && [...document.querySelectorAll("#player-seats .player-card")].every(c=>c.dataset.connectionState==="online")'));

  if (await desktop.eval('myStone===1')) await desktop.eval('sendMove(7,7)'); else await mobile.eval('sendMove(7,7)');
  await until(() => desktop.eval('moveSeq===1 && board[7][7]!==0'), '真实开局落子');
  await until(() => mobile.eval('moveSeq===1 && board[7][7]!==0'), '手机同步首手');
  const afterMove = await desktop.eval('({roomId,myId,myStone,mySessionId,board:board.map(r=>r.slice()),moveSeq})');
  const mobileId = await mobile.eval('myId'), mobileStone = await mobile.eval('myStone');
  const desktopId = await desktop.eval('myId'), desktopStone = await desktop.eval('myStone');
  const timerBefore = await desktop.eval('({totals:(timerData.seatTotals||[timerData.blackTotal,timerData.whiteTotal]).slice(),steps:(timerData.seatSteps||[]).slice()})');
  await mobile.eval('(() => { const socket=ws; window.__presenceSocket=socket; window.__presenceCloseHandler=socket.onclose; window.__presenceCloseEvent=null; socket.onclose=event=>{window.__presenceCloseEvent=event}; socket.close(); })()');
  await until(() => mobile.eval('!!window.__presenceCloseEvent && ws===window.__presenceSocket'), '缓冲手机断线回调');
  await until(() => { const value = desktop.eval(presenceEval(mobileId)); return value.then(v => !v.hidden && v.state === 'offline' && v.offline); }, '桌面收到真实掉线状态');
  const offlineFirst = await desktop.eval(presenceEval(mobileId));
  check('对手掉线后桌面显示人数、名单和离线席位', offlineFirst.notice.includes('1 位玩家暂时离线') && offlineFirst.notice.includes('第 ' + mobileStone + ' 席') && offlineFirst.seat.includes('离线'));
  check('掉线提示明确棋钟继续且可能提前判负', /行动计时/.test(offlineFirst.notice) && /总用时/.test(offlineFirst.notice) && /可能提前判负/.test(offlineFirst.notice));
  check('掉线席位显示重连宽限秒数', /离线 · 重连 \d+秒/.test(offlineFirst.badge));
  await sleep(2200);
  const offlineLater = await desktop.eval(presenceEval(mobileId));
  const firstDeadline = Number((offlineFirst.badge.match(/重连 (\d+)秒/) || [])[1]);
  const laterDeadline = Number((offlineLater.badge.match(/重连 (\d+)秒/) || [])[1]);
  check('断线期间宽限倒计时持续缩短', Number.isFinite(firstDeadline) && Number.isFinite(laterDeadline) && laterDeadline < firstDeadline);
  check('断线期间棋钟继续递减', offlineLater.timer.some((value, i) => Number(value) < Number(offlineFirst.timer[i])));

  const observerMessages = [];
  observer = new WebSocket(WS);
  observer.onmessage = event => { try { observerMessages.push(JSON.parse(String(event.data))); } catch (_) {} };
  await new Promise((resolve, reject) => { observer.onopen = resolve; observer.onerror = reject; });
  observer.send(JSON.stringify({ type: 'SPECTATE', playerName: '掉线状态观众', roomId: room }));
  await until(() => observerMessages.some(message => { const state = connectionPayload(message); return state?.seats?.some(seat => seat.playerId === mobileId && seat.connected === false); }), '观众收到掉线快照');
  check('新观众协议收到同一离线席位快照', true);

  await mobile.eval('window.__presenceSocket.onclose=window.__presenceCloseHandler;window.__presenceCloseHandler.call(window.__presenceSocket,window.__presenceCloseEvent)');
  await until(() => mobile.eval('ws!==window.__presenceSocket && ws?.readyState===1 && gameState==="PLAYING" && myId===' + JSON.stringify(mobileId)), '手机恢复同席重连');
  await until(() => { const value = desktop.eval(presenceEval(mobileId)); return value.then(v => v.hidden && v.state === 'online' && !v.offline); }, '桌面清除掉线提示');
  check('手机重连恢复同一座位和盘面', await mobile.eval('myId===' + JSON.stringify(mobileId) + ' && myStone===' + mobileStone + ' && moveSeq===' + afterMove.moveSeq + ' && board[7][7]===' + afterMove.board[7][7]));
  check('重连后两端提示消失且手机页面无横向溢出', await mobile.eval('document.getElementById("connection-presence").hidden && document.documentElement.scrollWidth<=innerWidth+1'));
  await desktop.shot('playing-reconnected-desktop'); await mobile.shot('playing-reconnected-mobile');

  // 反向断开桌面端，真实检查离线提示在 390px 手机视口内完整可读。
  await desktop.eval('(() => { const socket=ws; window.__presenceSocket2=socket; window.__presenceCloseHandler2=socket.onclose; window.__presenceCloseEvent2=null; socket.onclose=event=>{window.__presenceCloseEvent2=event}; socket.close(); })()');
  await until(() => desktop.eval('!!window.__presenceCloseEvent2 && ws===window.__presenceSocket2'), '缓冲桌面端断线回调');
  await until(() => mobile.eval('(() => { const n=document.getElementById("connection-presence"); const c=[...document.querySelectorAll("#player-seats .player-card")].find(x=>x.dataset.playerId===' + JSON.stringify(desktopId) + '); return !n.hidden && c?.dataset.connectionState==="offline" && c.classList.contains("is-offline"); })()'), '手机端收到桌面掉线状态');
  const mobileOffline = await mobile.eval('(() => { const n=document.getElementById("connection-presence"); const r=n.getBoundingClientRect(); return {text:n.textContent,width:innerWidth,scrollWidth:document.documentElement.scrollWidth,right:r.right,hidden:n.hidden,seat:[...document.querySelectorAll("#player-seats .player-card")].find(x=>x.dataset.playerId===' + JSON.stringify(desktopId) + ')?.querySelector(".seat-presence")?.textContent||""}; })()');
  check('390px 手机端显示掉线名单、宽限及继续计时提示并保持可读', !mobileOffline.hidden
    && mobileOffline.text.includes('第 ' + desktopStone + ' 席') && mobileOffline.text.includes('重连剩余')
    && mobileOffline.text.includes('行动计时与总用时继续') && mobileOffline.text.includes('可能提前判负')
    && mobileOffline.right <= mobileOffline.width + 1 && mobileOffline.scrollWidth <= mobileOffline.width + 1);
  check('手机端离线席位显示状态标记', mobileOffline.seat.startsWith('离线 · 重连 '));
  await mobile.shot('playing-opponent-offline-mobile');
  await desktop.eval('window.__presenceSocket2.onclose=window.__presenceCloseHandler2;window.__presenceCloseHandler2.call(window.__presenceSocket2,window.__presenceCloseEvent2)');
  await until(() => desktop.eval('ws!==window.__presenceSocket2 && ws?.readyState===1 && gameState==="PLAYING"'), '桌面恢复同席重连');
  await until(() => mobile.eval('document.getElementById("connection-presence").hidden && [...document.querySelectorAll("#player-seats .player-card")].some(c=>c.dataset.playerId===' + JSON.stringify(desktopId) + '&&c.dataset.connectionState==="online")'), '手机清除桌面掉线状态');

  await mobile.eval('surrender();document.getElementById("confirm-ok").click()');
  await until(() => desktop.eval('gameState==="OVER"'), '认输结束对局');
  await until(() => mobile.eval('gameState==="OVER"'), '手机显示结算');
  check('终局后不残留掉线提示', await desktop.eval('document.getElementById("connection-presence").hidden') && await mobile.eval('document.getElementById("connection-presence").hidden'));
  await desktop.eval('leaveRoom()'); await mobile.eval('leaveRoom()');
  check('离房后清理掉线席位和房间提示', await desktop.eval('document.getElementById("connection-presence").hidden && !document.querySelector("#player-seats .is-offline")') && await mobile.eval('document.getElementById("connection-presence").hidden && !document.querySelector("#player-seats .is-offline")'));

  // 等待房断线只显示离线，不伪造 PLAYING 宽限倒计时。
  await desktop.eval('selectedGameType="FLIGHT_CHESS";updatePlayerCountSelector();document.getElementById("room-player-count").value="4";createRoom()');
  await until(() => desktop.eval('gameState==="WAITING" && !!roomId'), '创建四人等待房');
  const waitingRoom = await desktop.eval('roomId');
  await mobile.eval('joinSpecificRoom(' + JSON.stringify(waitingRoom) + ',"FLIGHT_CHESS")');
  await until(() => desktop.eval('gameState==="WAITING" && Object.keys(players).length===2'), '两端进入等待房');
  const waitingMobileId = await mobile.eval('myId');
  await mobile.eval('(() => { const s=ws; window.__waitingSocket=s; window.__waitingClose=s.onclose; window.__waitingEvent=null; s.onclose=e=>window.__waitingEvent=e; s.close(); })()');
  await until(() => mobile.eval('!!window.__waitingEvent'), '缓冲等待房断线');
  await until(() => desktop.eval('document.querySelector("#player-seats .player-card.is-offline")?.dataset.connectionState==="offline" && !document.getElementById("connection-presence").hidden'), '等待房显示离线座位');
  const waitingSeat = await desktop.eval('document.querySelector("#player-seats .player-card.is-offline .seat-presence")?.textContent||""');
  check('等待房离线只显示状态且没有伪造重连倒计时', waitingSeat === '离线' && !/重连 \d+秒/.test(waitingSeat));
  await mobile.eval('window.__waitingSocket.onclose=window.__waitingClose;window.__waitingClose.call(window.__waitingSocket,window.__waitingEvent)');
  await until(() => mobile.eval('ws!==window.__waitingSocket && ws?.readyState===1 && gameState==="WAITING"'), '等待房恢复连接');
  await desktop.eval('leaveRoom()'); await mobile.eval('leaveRoom()');
  check('等待房离房后没有残留状态', await desktop.eval('document.getElementById("connection-presence").hidden') && await mobile.eval('document.getElementById("connection-presence").hidden'));
  check('双端没有运行时异常或控制台错误', browser.errors.length === 0, browser.errors.join(' | '));
  console.log('[ui-connection-presence] PASS ' + passed + '/' + passed);
} catch (error) {
  console.error('[ui-connection-presence] FAIL ' + error.stack); process.exitCode = 1;
  for (let i = 0; i < pages.length; i++) try { await pages[i].shot('failure-' + i); } catch (_) {}
} finally {
  if (observer && observer.readyState === WebSocket.OPEN) observer.close();
  if (browser) await browser.close();
  if (chrome && chrome.exitCode === null) { chrome.kill(); await Promise.race([new Promise(resolve => chrome.once('exit', resolve)), sleep(5000)]); }
}

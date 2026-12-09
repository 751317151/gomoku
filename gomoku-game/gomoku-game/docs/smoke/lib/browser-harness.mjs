// Isolated packaged-service + Chrome harness for lobby browser regressions.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, openSync, closeSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { randomUUID } from 'node:crypto';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
export const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
export async function until(test, label, timeout = 15000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    try { if (await test()) return; }
    catch (error) { if (!/Cannot find context|Execution context.*destroyed|ReferenceError/.test(error.message)) throw error; }
    await sleep(80);
  }
  throw new Error('等待超时: ' + label);
}
async function stop(child) {
  if (!child || child.exitCode !== null) return;
  const exited = new Promise(resolve => child.once('exit', resolve)); child.kill();
  await Promise.race([exited, sleep(5000).then(() => { if (child.exitCode === null) child.kill('SIGKILL'); })]);
}
class Browser {
  constructor(socket, app, ws, out) {
    Object.assign(this, { socket, app, ws, out, id: 0, pending: new Map(), targets: [], pages: [], errors: [] });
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
  async page(token, browserContextId) {
    const { targetId } = await this.send('Target.createTarget', { url: 'about:blank', ...(browserContextId ? { browserContextId } : {}) }); this.targets.push(targetId);
    const { sessionId } = await this.send('Target.attachToTarget', { targetId, flatten: true });
    const page = new Page(this, sessionId); this.pages.push(page); await page.send('Runtime.enable'); await page.send('Page.enable');
    await page.send('Page.addScriptToEvaluateOnNewDocument', { source:
      'localStorage.setItem("gomoku_guest",' + JSON.stringify(token) + ');localStorage.setItem("gomoku_onboarded","1");'
      + 'window.__joins=[];const nativeSend=WebSocket.prototype.send;WebSocket.prototype.send=function(data){'
      + 'try{const m=JSON.parse(data);if(m.type==="JOIN")window.__joins.push({type:m.type,gameType:m.gameType});}catch(_){}return nativeSend.call(this,data);};'
    });
    await page.viewport(1280); await page.send('Page.navigate', { url: this.app });
    await until(() => page.eval('typeof joinGame==="function"&&restoreAccountDone'), '页面脚本就绪', 30000); return page;
  }
}
class Page {
  constructor(browser, session) { Object.assign(this, { browser, session }); }
  send(method, params = {}) { return this.browser.send(method, params, this.session); }
  async eval(expression) {
    const r = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result?.value;
  }
  async click(selector) {
    const point = await this.eval('(() => {const e=document.querySelector(' + JSON.stringify(selector) + ');'
      + 'if(!e||!e.getClientRects().length||e.disabled)throw Error("不可点击: "+' + JSON.stringify(selector) + ');'
      + 'e.scrollIntoView({block:"center"});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()');
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased'])
      await this.send('Input.dispatchMouseEvent', { type, ...(type === 'mouseMoved' ? {} : { button: 'left', clickCount: 1 }), ...point });
  }
  async key(key, code, value, modifiers = 0) {
    // Native Enter activation needs the printable keypress as well as keydown;
    // custom keydown handlers alone would otherwise give a misleading pass.
    for (const type of ['keyDown', 'keyUp']) await this.send('Input.dispatchKeyEvent', {
      type, key, code, windowsVirtualKeyCode: value, modifiers,
      ...(type === 'keyDown' && !modifiers && (key === 'Enter' || key === ' ')
        ? { text: key === 'Enter' ? String.fromCharCode(13) : ' ', unmodifiedText: key === 'Enter' ? String.fromCharCode(13) : ' ' } : {})
    });
  }
  viewport(width) { return this.send('Emulation.setDeviceMetricsOverride', { width, height: width === 1280 ? 1000 : 844, deviceScaleFactor: 1, mobile: width !== 1280 }); }
  async login(name = '浏览器验收') {
    await this.eval('document.getElementById("ws-url").value=' + JSON.stringify(this.browser.ws)
      + ';document.getElementById("player-name").value=' + JSON.stringify(name));
    await this.click('#join-button');
    await until(() => this.eval('gameState==="LOBBY"&&document.getElementById("lobby-screen").style.display==="block"&&!!document.querySelector("#game-selector .game-card")'), '登录进入可见大厅', 20000);
  }
  async shot(name) {
    // CDP scroll/viewport acknowledgements can precede a compositor repaint.
    // Capture the settled page, not an off-screen layer's transient blank frame.
    await this.send('Page.bringToFront');
    await this.eval('document.fonts.ready.then(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))');
    const r = await this.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(this.browser.out, 'shots', name + '.png'), Buffer.from(r.data, 'base64'));
  }
}
export async function withGameBrowser(name, run) {
  const project = fileURLToPath(new URL('../../../', import.meta.url));
  const out = resolve(process.env.OUT_DIR || join(project, 'target', name + '-' + randomUUID())); mkdirSync(join(out, 'shots'), { recursive: true });
  const ports = new Set();
  async function freePort() {
    const server = createServer();
    try { await new Promise((ok, bad) => { server.once('error', bad); server.listen(20000 + Math.floor(Math.random() * 25000), '127.0.0.1', ok); }); }
    catch (error) { if (error.code === 'EADDRINUSE') return freePort(); throw error; }
    const port = server.address().port; await new Promise(ok => server.close(ok));
    if (ports.has(port)) return freePort(); ports.add(port); return port;
  }
  const external = Boolean(process.env.APP_URL || process.env.REST_URL || process.env.WS_URL);
  const httpPort = external ? 0 : await freePort(), wsPort = external ? 0 : await freePort();
  const cdpPort = process.env.CDP_PORT ? Number(process.env.CDP_PORT) : await freePort();
  const rest = process.env.REST_URL || 'http://127.0.0.1:' + httpPort;
  const app = process.env.APP_URL || rest + '/', ws = process.env.WS_URL || 'ws://127.0.0.1:' + wsPort;
  let service, fd, chrome, browser, passed = 0, failed = false;
  const check = (label, ok, detail) => { assert.ok(ok, label + (detail === undefined ? '' : ' :: ' + JSON.stringify(detail))); passed++; console.log('[' + name + '] PASS ' + label); };
  const api = async (path, options) => {
    const response = await fetch(rest + path, { ...options, signal: AbortSignal.timeout(15000) }); assert.ok(response.ok, path + ' HTTP ' + response.status); return response.json();
  };
  try {
    if (!external) {
      const jar = resolve(process.env.JAR_PATH || join(project, 'target/gomoku-game-1.0-SNAPSHOT.jar')); assert.ok(existsSync(jar), '先执行 mvn package');
      fd = openSync(join(out, 'server.log'), 'a');
      service = spawn(process.env.JAVA_BIN || 'java', ['-Xms16m', '-Xmx192m', '-XX:ReservedCodeCacheSize=64m', '-XX:MaxDirectMemorySize=96m', '-XX:ActiveProcessorCount=1', '-jar', jar, '--server.address=127.0.0.1', '--server.port=' + httpPort,
        '--netty.port=' + wsPort, '--admin.token=smoke-admin-token', '--coach.enabled=false'], { cwd: out, windowsHide: true, stdio: ['ignore', fd, fd] });
      await until(async () => {
        if (service.exitCode !== null) throw new Error('隔离服务退出，见 ' + join(out, 'server.log'));
        try { return (await fetch(rest + '/actuator/health', { signal: AbortSignal.timeout(1000) })).ok; } catch (_) { return false; }
      }, '隔离服务启动', Number(process.env.SERVICE_STARTUP_TIMEOUT_MS || 180000));
    }
    await until(() => new Promise(resolve => {
      const probe = new WebSocket(ws), timer = setTimeout(() => { probe.close(); resolve(false); }, 1000);
      probe.onopen = () => { clearTimeout(timer); probe.close(); resolve(true); }; probe.onerror = () => { clearTimeout(timer); resolve(false); };
    }), 'Netty WebSocket就绪');
    if (!process.env.CDP_PORT) {
      const executable = process.env.CHROME_BIN || 'C:/Program Files/Google/Chrome/Application/chrome.exe'; assert.ok(existsSync(executable));
      chrome = spawn(executable, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--renderer-process-limit=2',
        '--remote-debugging-port=' + cdpPort, '--user-data-dir=' + mkdtempSync(join(out, 'chrome-')), 'about:blank'], { windowsHide: true, stdio: 'ignore' });
    }
    let debuggerUrl;
    await until(async () => { try { debuggerUrl = (await (await fetch('http://127.0.0.1:' + cdpPort + '/json/version')).json()).webSocketDebuggerUrl; return !!debuggerUrl; } catch (_) { return false; } }, 'Chrome就绪');
    const socket = new WebSocket(debuggerUrl); await new Promise((ok, bad) => { socket.onopen = ok; socket.onerror = bad; }); browser = new Browser(socket, app, ws, out);
    writeFileSync(join(out, 'runtime.json'), JSON.stringify({ app, rest, ws, cdpPort, servicePid: service?.pid, chromePid: chrome?.pid }, null, 2));
    await run({ browser, app, rest, ws, cdpPort, out, api, check, guest: () => api('/api/guest', { method: 'POST' }) });
    check('浏览器无脚本或控制台错误', browser.errors.length === 0, browser.errors);
    console.log('[' + name + '] PASS (' + passed + '/' + passed + ')');
  } catch (error) {
    failed = true; console.error('[' + name + '] FAIL ' + (error.stack || error));
    for (const [index, page] of (browser?.pages || []).entries()) {
      try {
        await page.shot('failure-' + index);
        const state = await page.eval('({mode:typeof leaderboardMode==="undefined"?null:leaderboardMode,status:document.getElementById("lb-status")?.textContent,banner:document.getElementById("season-banner")?.textContent,busy:document.getElementById("leaderboard-list")?.getAttribute("aria-busy"),history:["my-stats","recent-games"].map(prefix=>({prefix,state:document.getElementById(prefix==="my-stats"?prefix:prefix+"-list")?.dataset.loadState,status:document.getElementById(prefix+"-status")?.textContent})),focus:document.activeElement?.outerHTML.slice(0,400)})');
        writeFileSync(join(out, 'failure-' + index + '.json'), JSON.stringify(state, null, 2));
      } catch (_) {}
    }
  }
  finally {
    if (browser) {
      for (const targetId of browser.targets) { try { await browser.send('Target.closeTarget', { targetId }); } catch (_) {} }
      try { if (chrome) await browser.send('Browser.close'); } catch (_) {} browser.socket.close();
    }
    await stop(chrome); await stop(service); if (fd !== undefined) closeSync(fd);
    writeFileSync(join(out, 'result.json'), JSON.stringify({ passed, failed, app, ws, cdpPort }, null, 2));
    console.log('[' + name + '] artifacts: ' + out);
  }
  if (failed) process.exitCode = 1;
}

import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';

const CDP = process.env.CDP_PORT || 9359;
const APP = process.env.APP_URL || 'http://127.0.0.1:19100/';
const REST = process.env.REST_URL || 'http://127.0.0.1:19100';
const WS = process.env.WS_URL || 'ws://127.0.0.1:19101';
const OUT = process.env.OUT_DIR || 'gomoku-game/gomoku-game/target/battleship-smoke-isolated/shots';
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let passed = 0;
function check(label, condition, detail) {
  assert.ok(condition, label + (detail ? ' :: ' + JSON.stringify(detail) : ''));
  passed++;
  console.log('[ui-battleship] PASS ' + label);
}
async function until(test, label, timeout = 15000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (await test()) return;
    await sleep(80);
  }
  throw new Error('等待超时: ' + label);
}

class Chrome {
  constructor(socket) {
    this.socket = socket;
    this.id = 0;
    this.pending = new Map();
    this.contexts = [];
    this.pages = [];
    this.errors = [];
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
      const timer = setTimeout(() => { this.pending.delete(id); reject(new Error('CDP 超时: ' + method)); }, 20000);
      this.pending.set(id, { resolve, reject, timer });
      this.socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
  }
  async page(name, width, height, mobile) {
    const response = await fetch(REST + '/api/guest', { method: 'POST' });
    assert.ok(response.ok, '创建隔离游客身份');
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
      await page.send('Page.bringToFront');
      await page.eval('document.fonts.ready.then(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))');
      const result = await page.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
      writeFileSync(OUT + '/' + label + '.png', Buffer.from(result.data, 'base64'));
    };
    await page.send('Runtime.enable');
    await page.send('Page.enable');
    await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
    if (mobile) await page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    await page.send('Page.addScriptToEvaluateOnNewDocument', {
      source: 'localStorage.setItem("gomoku_guest",' + JSON.stringify(guest.token) + ');'
        + 'localStorage.setItem("gomoku_onboarded","1");window.alert=text=>{window.__alert=String(text)};window.confirm=()=>true;'
        + 'window.__sentMoves=[];(()=>{const originalSend=WebSocket.prototype.send;WebSocket.prototype.send=function(data){'
        + 'if(typeof data==="string"){try{const message=JSON.parse(data);if(message.type==="MOVE"){'
        + 'if(window.__rejectNextBattleshipPlace&&message.action===100){window.__rejectNextBattleshipPlace=false;message.targetIndex=99;data=JSON.stringify(message)}'
        + 'window.__sentMoves.push({...message})}}catch{}}return originalSend.call(this,data)}})();'
    });
    await page.send('Page.bringToFront');
    await page.send('Page.navigate', { url: APP });
    await until(() => page.eval('typeof joinGame === "function" && restoreAccountDone'), name + ' 页面加载');
    await page.eval('document.getElementById("ws-url").value=' + JSON.stringify(WS)
      + ';document.getElementById("player-name").value=' + JSON.stringify(name) + ';joinGame()');
    await until(() => page.eval('gameState === "LOBBY" && ws.readyState === 1 && !!document.querySelector("#game-selector .game-card")'), name + ' 大厅');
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
  await page.send('Page.bringToFront');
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
async function layout(page, label) {
  const result = await page.eval('(()=>{const p=document.getElementById("battleship-panel").getBoundingClientRect();'
    + 'const grids=[...document.querySelectorAll(".battleship-grid")].map(e=>{const r=e.getBoundingClientRect();return {width:r.width,left:r.left,right:r.right}});'
    + 'const controls=[...document.querySelectorAll("#bs-deploy-tools button")].filter(e=>e.getClientRects().length>0).map(e=>{const r=e.getBoundingClientRect();return {width:r.width,height:r.height}});'
    + 'return {width:innerWidth,scroll:document.documentElement.scrollWidth,phase:rpgView?.phase,panel:{left:p.left,right:p.right,width:p.width},grids,controls}})()');
  check(label, result.scroll <= result.width + 1 && result.panel.left >= 0 && result.panel.right <= result.width + 1
    && result.grids.length === 2 && result.grids.every(g => g.width > 200 && g.left >= 0 && g.right <= result.width + 1)
    && (result.phase !== 'DEPLOY' || result.controls.length >= 2)
    && result.controls.every(c => c.width >= 44 && c.height >= 44), result);
}
async function sync(pages, seq, label) {
  await until(async () => (await Promise.all(pages.map(page => page.eval('moveSeq === ' + seq)))).every(Boolean), label);
}
async function actByUi(page, pages, selector, label) {
  const before = await page.eval('({seq:moveSeq,sent:__sentMoves.length})');
  await click(page, selector);
  await until(() => page.eval('__sentMoves.length === ' + (before.sent + 1)), label + ' 发送');
  const move = await page.eval('__sentMoves.at(-1)');
  await sync(pages, before.seq + 1, label + ' 双端同步');
  return { seq: before.seq + 1, move };
}
async function previewDeploymentByUi(page, selector, label) {
  const before = await page.eval('({seq:moveSeq,sent:__sentMoves.length,placed:rpgView.players.find(p=>p.side===myStone).placedCount})');
  await click(page, selector);
  await until(() => page.eval('document.querySelectorAll("#bs-own-grid .bs-cell.is-preview").length === rpgView.nextShipLength && !document.getElementById("bs-deploy-confirm").disabled'), label + ' 预览');
  const after = await page.eval('({seq:moveSeq,sent:__sentMoves.length,placed:rpgView.players.find(p=>p.side===myStone).placedCount,preview:document.querySelectorAll("#bs-own-grid .bs-cell.is-preview").length})');
  check(label + ' 只预览舰位，不发送或推进部署', after.sent === before.sent && after.seq === before.seq && after.placed === before.placed && after.preview === await page.eval('rpgView.nextShipLength'), after);
  return before;
}
async function cancelDeploymentPreview(page, before, label) {
  await click(page, '#bs-deploy-cancel');
  const after = await page.eval('({seq:moveSeq,sent:__sentMoves.length,placed:rpgView.players.find(p=>p.side===myStone).placedCount,preview:document.querySelectorAll("#bs-own-grid .bs-cell.is-preview").length,confirmHidden:document.getElementById("bs-deploy-confirm").hidden})');
  check(label + ' 取消不发送且不推进部署', after.sent === before.sent && after.seq === before.seq && after.placed === before.placed && after.preview === 0 && after.confirmHidden, after);
}
async function confirmDeploymentByUi(page, pages, before, label, keyboard = false) {
  if (keyboard) {
    check(label + ' 键盘焦点位于确认按钮', await page.eval('document.activeElement?.id === "bs-deploy-confirm"'));
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r', unmodifiedText: '\r' });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  } else {
    await click(page, '#bs-deploy-confirm');
  }
  await until(() => page.eval('__sentMoves.length === ' + (before.sent + 1)), label + ' 确认发送');
  const move = await page.eval('__sentMoves.at(-1)');
  await sync(pages, before.seq + 1, label + ' 双端同步');
  check(label + ' 确认仅提交一次并完成舰位', await page.eval('__sentMoves.length === ' + (before.sent + 1)
    + ' && rpgView.players.find(p=>p.side===myStone).placedCount === ' + (before.placed + 1)));
  return { seq: before.seq + 1, move };
}
async function rejectDeploymentThenRetry(page, before, label) {
  await page.eval('window.__rejectNextBattleshipPlace=true');
  await click(page, '#bs-deploy-confirm');
  await until(() => page.eval('__sentMoves.length === ' + (before.sent + 1)
    + ' && !window.__rejectNextBattleshipPlace'), label + ' 无效请求已真实发送');
  await until(() => page.eval('document.body.innerText.includes("操作未生效，已同步最新局面")'), label + ' 收到服务端拒绝同步');
  const details = await page.eval('({move:__sentMoves.at(-1),serverRejected:document.body.innerText.includes("操作未生效，已同步最新局面"),seq:moveSeq,sent:__sentMoves.length,placed:rpgView.players.find(p=>p.side===myStone).placedCount,preview:document.querySelectorAll("#bs-own-grid .bs-cell.is-preview").length,confirmDisabled:document.getElementById("bs-deploy-confirm").disabled,focus:document.activeElement?.id})');
  check(label + ' 真实出站请求携带无效舰序号且收到服务端拒绝同步', details.move?.targetIndex === 99
    && details.move?.actionVersion && details.serverRejected, details);
  const after = details;
  check(label + ' 无效部署不改变舰位，保留预览且解除提交锁', after.seq === before.seq && after.sent === before.sent + 1
    && after.placed === before.placed && after.preview === await page.eval('rpgView.nextShipLength') && !after.confirmDisabled
    && after.focus === 'bs-deploy-confirm', after);
  return after;
}
function cellsFor(fleet) {
  const lengths = [5, 4, 3, 3, 2], cells = [];
  // 航母先沉，随后击沉非末尾的潜艇，不能靠剩余数量推断具体舰名。
  for (const i of [0, 3, 1, 2, 4]) for (let n = 0; n < lengths[i]; n++)
    cells.push([fleet[i][0] + (fleet[i][2] === 2 ? n : 0), fleet[i][1] + (fleet[i][2] === 1 ? n : 0), i]);
  return cells;
}

const shipNames = ['航母', '战列舰', '巡洋舰', '潜艇', '驱逐舰'];
async function fleetBadges(page, side) {
  return page.eval('(()=>{const e=[...document.querySelectorAll("#bs-fleet-status .bs-fleet-player")].find(x=>x.dataset.side===String(' + side + '));return e?[...e.querySelectorAll(".bs-fleet-ship")].map(x=>({index:Number(x.dataset.shipIndex),text:x.textContent,label:x.getAttribute("aria-label"),sunk:x.classList.contains("is-sunk"),afloat:x.classList.contains("is-afloat")})):[];})()');
}
async function assertFleetStatus(pages, expected, label) {
  for (const page of pages) for (const side of [1, 2]) {
    const badges = await fleetBadges(page, side);
    const disclosed = await page.eval('rpgView.players.find(player=>player.side===' + side + ').sunkShips');
    check(label + ' · ' + (page.mobile ? '手机' : '桌面') + ' · 舰队' + side,
      JSON.stringify(disclosed) === JSON.stringify(expected[side]) && badges.length === 5
      && badges.every((badge, index) => badge.index === index && badge.sunk === expected[side][index]
        && badge.afloat === !expected[side][index] && badge.text.includes(shipNames[index])
        && badge.text.includes(expected[side][index] ? '已沉' : '在航')
        && badge.label.includes(shipNames[index]) && badge.label.includes(expected[side][index] ? '已沉' : '在航')), { badges, disclosed, expected: expected[side] });
  }
}
async function assertDeployStatus(pages, label) {
  for (const page of pages) for (const side of [1, 2]) {
    const badges = await fleetBadges(page, side);
    const placed = await page.eval('rpgView.players.find(player=>player.side===' + side + ').placedCount');
    check(label + ' · ' + (page.mobile ? '手机' : '桌面') + ' · 舰队' + side,
      badges.length === 5 && badges.every((badge, index) => badge.index === index && !badge.sunk
        && badge.text.includes(shipNames[index]) && badge.text.includes(index < placed ? '已部署' : '待部署')
        && badge.label.includes(index < placed ? '已部署' : '待部署')), { badges, placed });
  }
}

let chrome;
try {
  const info = await (await fetch('http://127.0.0.1:' + CDP + '/json/version')).json();
  const socket = new WebSocket(info.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  chrome = new Chrome(socket);
  const desktop = await chrome.page('战舰桌面', 1280, 1000, false);
  const mobile = await chrome.page('战舰手机', 390, 844, true);
  const pages = [desktop, mobile];

  check('大厅展示战舰规则入口', await desktop.eval('!!document.querySelector("[data-game-type=BATTLESHIP] [data-rules]")'));
  await click(desktop, '[data-game-type=BATTLESHIP] [data-rules]');
  check('规则说明部署、秘密舰位、轮流射击与击沉目标', await desktop.eval('(()=>{const t=document.getElementById("rules-body").textContent;return t.includes("秘密部署")&&t.includes("未搜索格")&&t.includes("全部五艘")})()'));
  await click(desktop, '#rules-close');
  await click(desktop, '[data-game-type=BATTLESHIP]');
  check('双人私房人数固定为两人', await desktop.eval('document.getElementById("room-player-count").value === "2"'));
  await click(desktop, 'button[onclick="createRoom()"]');
  await until(() => desktop.eval('gameState === "WAITING" && !!roomId'), '创建双人战舰房');
  const room = await desktop.eval('roomId');
  await mobile.eval('joinSpecificRoom(' + JSON.stringify(room) + ',"BATTLESHIP")');
  await until(async () => (await Promise.all(pages.map(page => page.eval('gameState === "PLAYING" && rpgView?.kind === "BATTLESHIP" && rpgView.phase === "DEPLOY"')))).every(Boolean), '桌面和手机同步开局');
  check('真实桌面鼠标与手机触摸进入秘密布舰', await Promise.all(pages.map(page => page.eval('document.getElementById("battleship-panel").style.display !== "none"'))).then(values => values.every(Boolean)));
  await layout(desktop, '1280px 桌面双海域与部署控件布局完整');
  await layout(mobile, '390px 手机海域纵向排布，无横向溢出，控件可触摸');
  await assertDeployStatus(pages, '初始舰船徽章全部待部署，不误报已沉');
  await desktop.eval('window.__bsSavedView=rpgView;rpgView={...rpgView,ownGrid:[[1]]};renderBattleshipPanel()');
  check('舰位网格结构无效时清空旧海图并隐藏部署控件', await desktop.eval('document.getElementById("bs-phase").textContent==="等待舰队情报"&&document.querySelectorAll("#bs-own-grid .bs-cell,#bs-target-grid .bs-cell").length===0&&document.getElementById("bs-deploy-tools").hidden&&document.getElementById("bs-fleet-status").textContent===""'));
  await desktop.eval('rpgView=__bsSavedView;delete window.__bsSavedView;renderBattleshipPanel()');
  check('恢复有效舰队快照后重新显示部署海图', await desktop.eval('document.getElementById("bs-phase").textContent.includes("舰队部署")&&document.querySelectorAll("#bs-own-grid .bs-cell").length===100'));

  const fleets = {
    1: [[0,0,1],[2,0,1],[4,0,1],[6,0,1],[8,0,1]],
    2: [[0,0,2],[0,2,2],[0,4,2],[0,6,2],[0,8,2]]
  };
  for (let ship = 0; ship < 5; ship++) {
    for (const page of pages) {
      const side = await page.eval('myStone');
      const [row, col, orientation] = fleets[side][ship];
      if (await page.eval('battleshipOrientation !== ' + orientation)) await click(page, '#bs-orientation');
      check('舰首方向控件与舰长状态同步 · ' + (page.mobile ? '手机' : '桌面') + ' · 第 ' + (ship + 1) + ' 艘',
        await page.eval('battleshipOrientation === ' + orientation + ' && document.getElementById("bs-ship-label").textContent.includes("' + [5,4,3,3,2][ship] + ' 格")'));
      const cell = '#bs-own-grid .bs-cell.is-legal[data-row="' + row + '"][data-col="' + col + '"]';
      if (ship === 0 && page === mobile) {
        const randomBefore = await previewDeploymentByUi(page, '#bs-random', '手机随机放置');
        await cancelDeploymentPreview(page, randomBefore, '手机随机舰位');
      }
      const previewBefore = await previewDeploymentByUi(page, cell, '实际' + (page.mobile ? '触摸' : '鼠标') + '选择第 ' + (ship + 1) + ' 艘');
      await layout(page, (page.mobile ? '390px 手机' : '1280px 桌面') + ' 部署确认控件可用');
      const retryBefore = ship === 0 && page === desktop
        ? await rejectDeploymentThenRetry(page, previewBefore, '桌面首艘') : previewBefore;
      const result = await confirmDeploymentByUi(page, pages, retryBefore, '实际' + (page.mobile ? '触摸' : '鼠标')
        + '确认部署第 ' + (ship + 1) + ' 艘', ship === 0 && page === desktop);
      check('部署请求按所选舰首与方向提交，行动后个人海域可见己舰', result.move.action === 100
        && result.move.row === row && result.move.col === col && result.move.targetSide === orientation
        && result.move.targetIndex === ship && await page.eval('rpgView.ownGrid.flat().filter(Boolean).length > 0'));
      for (const client of pages) {
        const state = await client.eval('({view:rpgView,side:myStone,ownText:document.getElementById("bs-own-grid").textContent,enemyText:document.getElementById("bs-target-grid").textContent})');
        check('部署中只渲染本人舰位，敌方海域不显示舰船标记', Array.isArray(state.view.ownGrid) && state.view.ownGrid.length === 10
          && !Object.hasOwn(state.view, 'enemyFleet') && !Object.hasOwn(state.view, 'revealedFleets')
          && !state.enemyText.includes('◆'));
      }
      if (await page.eval('rpgView.phase === "DEPLOY"')) await assertDeployStatus(pages, '实际布舰后逐舰部署状态准确');
    }
  }
  await until(() => Promise.all(pages.map(page => page.eval('rpgView.phase === "FIRE"'))).then(values => values.every(Boolean)), '完成十次真实布舰');
  const sides = await Promise.all(pages.map(page => page.eval('myStone')));
  check('双方五艘舰队部署完成并进入射击阶段', await Promise.all(pages.map(page => page.eval('rpgView.phase === "FIRE" && rpgView.placementRound === 5 && rpgView.ownGrid.flat().filter(Boolean).length === 17'))).then(values => values.every(Boolean))
    && sides[0] !== sides[1]);
  await assertFleetStatus(pages, { 1: [false, false, false, false, false], 2: [false, false, false, false, false] }, '布舰完成全部在航');
  await desktop.eval('document.getElementById("battleship-panel").scrollIntoView({block:"start",behavior:"instant"})');
  await mobile.eval('document.getElementById("battleship-panel").scrollIntoView({block:"start",behavior:"instant"})');
  await desktop.shot('battleship-desktop-deploy');
  await mobile.shot('battleship-mobile-deploy');

  const targetCells = { 1: cellsFor(fleets[1]), 2: cellsFor(fleets[2]) };
  const targetIndex = { 1: 0, 2: 0 };
  const receivedHits = { 1: [0, 0, 0, 0, 0], 2: [0, 0, 0, 0, 0] };
  const lengths = [5, 4, 3, 3, 2];
  const captured = new Set();
  let shots = 0;
  const deadline = Date.now() + 90000;
  while (Date.now() < deadline && await desktop.eval('gameState === "PLAYING"')) {
    const turn = await desktop.eval('rpgView.turn');
    const page = await (async () => {
      for (const candidate of pages) if (await candidate.eval('myStone === ' + turn)) return candidate;
      throw new Error('找不到当前行动席');
    })();
    const defenderSide = sides.find(side => side !== turn);
    const [row, col, shipIndex] = targetCells[defenderSide][targetIndex[defenderSide]++];
    const result = await actByUi(page, pages, '#bs-target-grid .bs-cell:not(:disabled)[data-row="' + row + '"][data-col="' + col + '"]', '战舰点击射击 ' + (shots + 1));
    assert.equal(result.move.action, 0);
    shots++;
    receivedHits[defenderSide][shipIndex]++;
    check('坐标标签与射击历史同步显示', await page.eval('document.getElementById("bs-log").textContent.includes(String.fromCharCode(65+' + row + ')+String(' + (col + 1) + '))'));
    const expected = Object.fromEntries([1, 2].map(side => [side, receivedHits[side].map((hits, index) => hits === lengths[index])]));
    if (shots <= 2 || receivedHits[defenderSide][shipIndex] === lengths[shipIndex]) {
      await assertFleetStatus(pages, expected, shots <= 2 ? '部分命中不会误标舰船已沉' : '击沉具体舰船与两端公开状态一致');
    }
    if ([0, 3].includes(shipIndex) && receivedHits[defenderSide][shipIndex] === lengths[shipIndex] && !captured.has(shipIndex)) {
      captured.add(shipIndex);
      for (const client of pages) {
        await client.eval('document.getElementById("bs-fleet-status").scrollIntoView({block:"center",behavior:"instant"});true');
        await client.shot('battleship-' + (client.mobile ? 'mobile' : 'desktop') + (shipIndex === 0 ? '-carrier-sunk' : '-submarine-sunk'));
      }
      await layout(desktop, '逐舰击沉后桌面布局完整');
      await layout(mobile, '逐舰击沉后390px无横向溢出');
    }
    if (shots === 1 || shots === 2) {
      await desktop.shot(shots === 1 ? 'battleship-desktop-shot' : 'battleship-desktop-result');
      await mobile.shot(shots === 1 ? 'battleship-mobile-shot' : 'battleship-mobile-result');
    }
  }
  await until(() => Promise.all(pages.map(page => page.eval('gameState === "OVER" && rpgView.phase === "OVER"'))).then(values => values.every(Boolean)), '点击完成完整海战并结算', 20000);
  const terminal = await Promise.all(pages.map(page => page.eval('({phase:rpgView.phase,winner:rpgView.winner,turn:document.getElementById("bs-turn").textContent,'
    + 'ownShips:document.querySelectorAll("#bs-own-grid .bs-cell.has-ship,#bs-own-grid .bs-cell.is-hit").length,'
    + 'enemyShips:document.querySelectorAll("#bs-target-grid .bs-cell.has-ship,#bs-target-grid .bs-cell.is-hit").length,seq:moveSeq})')));
  check('实浏览器终局公开双方舰队、完整海域并一致显示胜者', shots >= 17
    && terminal.every(state => state.ownShips === 17 && state.enemyShips === 17 && state.turn.includes('舰队'))
    && terminal[0].winner === terminal[1].winner, terminal);
  for (const page of pages) {
    const guide = await page.eval('({won:myStone===rpgView.winner,label:document.querySelector(".gameover-insight-label")?.textContent,'
      + 'text:document.querySelector(".gameover-insight-text")?.textContent,tip:document.querySelector(".gameover-insight-tip")?.textContent})');
    check('自然终局解释与海战胜负和搜索建议一致 · ' + (page.mobile ? '手机' : '桌面'), guide.label?.startsWith('战舰')
      && (guide.won ? /击沉.*五艘/.test(guide.text) : /五艘.*击沉/.test(guide.text))
      && /命中.*相邻/.test(guide.tip) && !/五子|活三|斜线/.test(guide.text + guide.tip), guide);
  }
  await desktop.shot('battleship-desktop-over-summary');
  await mobile.shot('battleship-mobile-over-summary');
  for (const page of pages) await click(page, '#gameover-overlay .btn-review');
  await until(() => Promise.all(pages.map(page => page.eval('!document.getElementById("gameover-overlay").classList.contains("show")'))).then(values => values.every(Boolean)), '关闭结算层并查看终局海图');
  for (const page of pages) await page.eval('document.getElementById("battleship-panel").scrollIntoView({block:"start",behavior:"instant"})');
  const revealedBoards = await Promise.all(pages.map(page => page.eval('(()=>{const boards=[document.getElementById("bs-own-grid"),document.getElementById("bs-target-grid")];return {'
    + 'summaryHidden:!document.getElementById("gameover-overlay").classList.contains("show"),'
    + 'visible:boards.every(board=>{const style=getComputedStyle(board),rect=board.getBoundingClientRect();return style.display!=="none"&&style.visibility==="visible"&&rect.width>0&&rect.height>0}),'
    + 'ownShips:document.querySelectorAll("#bs-own-grid .bs-cell.has-ship,#bs-own-grid .bs-cell.is-hit").length,'
    + 'enemyShips:document.querySelectorAll("#bs-target-grid .bs-cell.has-ship,#bs-target-grid .bs-cell.is-hit").length}})()')));
  check('点击查看棋盘后桌面与手机均可见终局双方舰队', revealedBoards.every(board => board.summaryHidden && board.visible && board.ownShips === 17 && board.enemyShips === 17), revealedBoards);
  await layout(desktop, '终局桌面双方舰队完整显示');
  await layout(mobile, '终局手机双方舰队完整显示且无横向溢出');
  await desktop.eval('window.__realBattleshipView=rpgView;rpgView=structuredClone(rpgView);delete rpgView.players[0].sunkShips;rpgView.players[1].sunkShips=[true,false,"false",false,false];renderBattleshipPanel();true');
  for (const side of [1, 2]) {
    const badges = await fleetBadges(desktop, side);
    check('旧响应缺少或损坏逐舰数据使用未知态，不按数量猜测', badges.length === 5
      && badges.every(badge => !badge.sunk && !badge.afloat && badge.text.includes('未知') && badge.label.includes('未知')), badges);
  }
  await desktop.eval('rpgView=window.__realBattleshipView;delete window.__realBattleshipView;renderBattleshipPanel();true');
  check('结算后移动端无横向溢出且页面错误为零', await mobile.eval('document.documentElement.scrollWidth <= innerWidth + 1') && chrome.errors.length === 0, chrome.errors);
  await desktop.shot('battleship-desktop-over');
  await mobile.shot('battleship-mobile-over');
  console.log('[ui-battleship] ' + passed + ' checks passed; room=' + room + '; shots=' + shots);
} finally {
  if (chrome) {
    for (const page of chrome.pages) { try { await page.eval('if(ws?.readyState===1)send({type:"LEAVE"})'); } catch {} }
    await chrome.close();
  }
}

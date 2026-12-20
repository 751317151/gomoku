import { randomUUID } from 'node:crypto';
import { until, withGameBrowser } from './lib/browser-harness.mjs';

const moveCount = 9;
const sharedFrame = 3;
const rowSelector = '#recent-games-list button.record-row';
const enter = ['Enter', 'Enter', 13];
const escape = ['Escape', 'Escape', 27];

async function archiveGomoku(ws, api, guest, check) {
  const peers = [];
  const suffix = randomUUID().slice(0, 8);
  async function connect(name) {
    const { token } = await guest();
    const socket = new WebSocket(ws), messages = [];
    const peer = { name: name + suffix, token, socket, messages, send: message => socket.send(JSON.stringify(message)) };
    peers.push(peer);
    socket.onmessage = event => messages.push(JSON.parse(String(event.data)));
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('对局连接超时')), 10000);
      socket.onopen = () => { clearTimeout(timeout); resolve(); };
      socket.onerror = () => { clearTimeout(timeout); reject(new Error('对局连接失败')); };
    });
    return peer;
  }
  let black;
  try {
    const host = await connect('复盘甲'), guestPeer = await connect('复盘乙');
    const join = (peer, fields) => peer.send({ type: 'JOIN', gameType: 'GOMOKU', playerName: peer.name, guestToken: peer.token, ...fields });
    join(host, { createRoom: true, playerCount: 2 });
    await until(() => host.messages.some(message => message.type === 'WAITING' && message.roomId), '创建五子棋房间');
    join(guestPeer, { roomId: host.messages.find(message => message.type === 'WAITING' && message.roomId).roomId });
    await until(() => peers.every(peer => peer.messages.some(message => message.type === 'GAME_START')), '双方开局');
    black = peers.find(peer => peer.messages.some(message => message.type === 'GAME_START' && message.stone === 1));
    const white = peers.find(peer => peer !== black);
    for (let sequence = 1; sequence <= moveCount; sequence++) {
      const blackTurn = sequence % 2 === 1;
      (blackTurn ? black : white).send({ type: 'MOVE', moveSeq: sequence,
        row: blackTurn ? 7 : 0, col: blackTurn ? 7 + (sequence - 1) / 2 : sequence - 2 });
      await until(() => peers.every(peer => peer.messages.some(message => message.type === 'GAME_MOVE' && message.moveSeq === sequence)), '真实落子 ' + sequence);
    }
    await until(() => peers.every(peer => peer.messages.some(message => message.type === 'GAME_OVER')), '九手自然终局');
    check('两个真实席位完成五连且无协议错误', peers.every(peer => !peer.messages.some(message => message.type === 'ERROR')));
    for (const peer of peers) peer.send({ type: 'LEAVE' });
  } finally {
    for (const peer of peers) peer.socket.close();
  }
  let summary;
  await until(async () => {
    const records = await api('/api/games?limit=15&gameType=GOMOKU');
    summary = records.find(record => peers.every(peer => record.participants.some(player => player.name === peer.name)));
    return Boolean(summary);
  }, '真实对局进入公开记录');
  const path = '/api/games/' + encodeURIComponent(summary.id);
  const detail = await api(path);
  check('公开详情含胜者及完整九手棋谱', detail.winnerName === black.name && detail.moveCount === moveCount
    && detail.moveHistory?.length === moveCount, { moveCount: detail.moveCount, winner: detail.winnerName });
  return { detail, path, player: black };
}

async function anonymousPage(browser, Page) {
  const { browserContextId } = await browser.send('Target.createBrowserContext', { disposeOnDetach: true });
  const { targetId } = await browser.send('Target.createTarget', { browserContextId, url: 'about:blank' });
  browser.targets.push(targetId);
  const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
  const page = new Page(browser, sessionId);
  browser.pages.push(page);
  await page.send('Runtime.enable');
  await page.send('Page.enable');
  return page;
}

const visibleStones = page => page.eval(`(() => {
  const { rows, cols, cell, padding } = GameModules.GOMOKU;
  const canvas = document.querySelector('#rm-canvas');
  const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  const offset = Math.round(cell * 0.18);
  const stones = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const center = ((padding + row * cell) * canvas.width + padding + col * cell) * 4;
      const sample = center + offset * (canvas.width + 1) * 4;
      const color = pixels.slice(sample, sample + 3);
      const side = Math.max(...color) < 100 ? 1 : Math.min(...color) > 190 ? 2 : 0;
      if (side) stones.push([row, col, side, pixels[center] - pixels[center + 1] > 90]);
    }
  }
  return stones;
})()`);

const dialogOpen = 'document.querySelector("#replay-modal")?.open';
const boardVisible = dialogOpen + ' && !document.querySelector("#rm-content").hidden';
const activeId = 'document.activeElement.id';
const readyAt = (page, frame) => until(() => page.eval(boardVisible
  + ' && document.querySelector("#rm-slider").value === ' + JSON.stringify(String(frame))
  + ' && document.querySelector("#rm-step-text").textContent === ' + JSON.stringify(`${frame}/${moveCount}`)), '复盘就绪并定位第 ' + frame + ' 步');

await withGameBrowser('ui-replay-sharing', async ({ browser, ws, api, guest, check }) => {
  const { detail, path, player } = await archiveGomoku(ws, api, guest, check);
  const page = await browser.page(player.token);
  await page.login(player.name);
  const findOpener = `[...document.querySelectorAll(${JSON.stringify(rowSelector)})].find(node => node.textContent.includes(${JSON.stringify(player.name)}))`;
  await until(() => page.eval(`Boolean(${findOpener})`), '大厅展示对应的公开战报');
  const openWithEnter = async () => {
    await page.eval(`window.__replayOpener = ${findOpener}; window.__replayOpener.focus()`);
    await page.key(...enter);
  };
  const closeWithEscape = async () => {
    await page.key(...escape);
    await until(() => page.eval('!(' + dialogOpen + ')'), 'Escape 关闭复盘');
  };

  await openWithEnter();
  await readyAt(page, 0);
  check('Enter 打开原生模态框并聚焦关闭按钮', await page.eval('document.querySelector("#replay-modal").matches(":modal") && ' + activeId + ' === "rm-close"'));
  await page.key('Tab', 'Tab', 9, 8);
  check('Shift+Tab 从关闭按钮移到分享按钮', await page.eval(activeId) === 'rm-share');
  await page.key('Tab', 'Tab', 9, 8);
  check('Shift+Tab 从第一个控件回绕到进度滑块', await page.eval(activeId) === 'rm-slider');
  await page.key('Tab', 'Tab', 9);
  check('Tab 从末尾回绕且不进入背后的大厅', await page.eval(activeId) === 'rm-share');
  await closeWithEscape();
  check('Escape 将焦点归还给打开复盘的战报按钮', await page.eval('document.activeElement === window.__replayOpener'));

  await openWithEnter();
  await readyAt(page, 0);
  for (let index = 0; index < sharedFrame; index++) await page.click('#replay-modal button[aria-label="下一步"]');
  await readyAt(page, sharedFrame);
  const board = await visibleStones(page);
  const expected = detail.moveHistory.slice(0, sharedFrame).map(([row, col, stone], index) => [row, col, stone, index === sharedFrame - 1])
    .sort((first, second) => first[0] - second[0] || first[1] - second[1]);
  await page.eval(`Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
    async writeText(url) { window.__replayCopiedUrl = url; }
  } })`);
  await page.click('#rm-share');
  await until(() => page.eval('Boolean(window.__replayCopiedUrl) && !document.querySelector("#rm-share-panel").hidden'), '复制结果显示');
  const copied = new URL(await page.eval('window.__replayCopiedUrl'));
  check('复制入口写入当前记录与非首末帧，并显示成功反馈', copied.searchParams.get('replay') === detail.id
    && copied.searchParams.get('frame') === String(sharedFrame)
    && await page.eval(`document.querySelector('#rm-share-url').hidden && document.querySelector('#rm-share-status').textContent.includes('已复制第 ${sharedFrame} 步')`), copied.href);

  const landing = await anonymousPage(browser, page.constructor);
  const navigate = url => landing.send('Page.navigate', { url: url.href });
  await landing.viewport(390);
  await navigate(copied);
  await readyAt(landing, sharedFrame);
  await until(() => landing.eval('restoreAccountDone'), '分享落地页完成身份检查');
  const landingState = await landing.eval(`(() => ({
    url: location.href,
    frame: document.querySelector('#rm-slider').value,
    gameType: rmGameType,
    hasGuest: guestToken !== null,
    hasStoredGuest: localStorage.getItem('gomoku_guest') !== null,
    hasAccount: accountInfo !== null,
    joinVisible: Boolean(document.querySelector('#join-button').getClientRects().length)
  }))()`);
  check('独立会话不预置游客凭证且没有登录身份', !landingState.hasGuest && !landingState.hasStoredGuest
    && !landingState.hasAccount && landingState.joinVisible, landingState);
  check('匿名分享落地页保留原始 URL 与目标帧', landingState.url === copied.href
    && landingState.frame === String(sharedFrame) && landingState.gameType === 'GOMOKU', {
    url: landingState.url, frame: landingState.frame, gameType: landingState.gameType, expectedUrl: copied.href
  });
  const landingBoard = await visibleStones(landing);
  check('匿名落地页和源复盘画布上的棋子、颜色及最后落子标记均匹配真实存档', JSON.stringify(landingBoard) === JSON.stringify(expected)
    && JSON.stringify(board) === JSON.stringify(expected), { expected, source: board, landing: landingBoard });
  await landing.shot('mobile-shared-frame');

  await landing.eval(`Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
    async writeText() { throw new Error('clipboard permission denied'); }
  } }); window.__replayFallbackCalls = []; document.execCommand = command => {
    window.__replayFallbackCalls.push(command); return false;
  }`);
  await landing.click('#rm-share');
  await until(() => landing.eval('!document.querySelector("#rm-share-url").hidden'), '显示手动复制链接');
  const manual = await landing.eval(`(() => {
    const field = document.querySelector('#rm-share-url');
    const dialog = document.querySelector('#replay-modal');
    const box = dialog.querySelector('.replay-modal-box');
    const bounds = box.getBoundingClientRect();
    const width = document.documentElement.clientWidth;
    return { url: field.value, first: field.selectionStart, last: field.selectionEnd, focus: document.activeElement === field,
      fallback: window.__replayFallbackCalls, status: document.querySelector('#rm-share-status').textContent,
      layout: { width, pageScroll: document.documentElement.scrollWidth, dialogLeft: bounds.left, dialogRight: bounds.right,
        boxWidth: box.clientWidth, boxScroll: box.scrollWidth } };
  })()`);
  check('Clipboard 和旧复制接口均失败后，完整链接获焦且被选中', manual.url === copied.href && manual.first === 0
    && manual.last === copied.href.length && manual.focus && manual.fallback.join(',') === 'copy' && manual.status.includes('手动复制'), manual);
  const { layout } = manual;
  check('390px 下复盘与复制反馈没有横向溢出', layout.width === 390 && layout.pageScroll <= layout.width + 1
    && layout.dialogLeft >= -1 && layout.dialogRight <= layout.width + 1 && layout.boxScroll <= layout.boxWidth + 1, layout);
  await landing.shot('mobile-manual-copy');

  const oversized = new URL(copied);
  oversized.searchParams.set('frame', String(moveCount + 100));
  await navigate(oversized);
  await readyAt(landing, moveCount);
  check('超过总手数的分享进度停在最后一帧', await landing.eval('location.href') === oversized.href);

  const expired = new URL(copied);
  expired.searchParams.set('replay', randomUUID());
  await navigate(expired);
  await until(() => landing.eval(dialogOpen + ' && document.querySelector("#rm-message").textContent.includes("已过期")'), '不存在的真实记录显示失效反馈');
  check('真实失效链接没有可用重试或旧盘面', await landing.eval('document.querySelector("#rm-retry").hidden && document.querySelector("#rm-content").hidden'));

  await page.send('Page.bringToFront');
  await closeWithEscape();
  const holdNextDetail = () => page.eval(`(() => {
    const nativeFetch = window.fetch;
    window.__replayPending = null;
    window.fetch = function (input, options) {
      if (String(input) !== ${JSON.stringify(path)}) return nativeFetch.call(this, input, options);
      window.fetch = nativeFetch;
      return new Promise(resolve => { window.__replayPending = { resolve, signal: options.signal }; });
    };
  })()`);
  const openLoading = async () => {
    await holdNextDetail();
    await openWithEnter();
    await until(() => page.eval('Boolean(window.__replayPending)'), '等待被控制的详情请求');
  };

  await openLoading();
  check('请求期间显示加载状态，隐藏旧盘面及重试', await page.eval(dialogOpen
    + ' && document.querySelector("#rm-message").textContent.includes("正在加载") && document.querySelector("#rm-content").hidden && document.querySelector("#rm-retry").hidden'));
  await page.eval('window.__replayPending.resolve(new Response(null, { status: 503 }))');
  await until(() => page.eval('!document.querySelector("#rm-retry").hidden'), '503 显示重试控件');
  check('暂时失败保留模态框，且不显示旧棋谱', await page.eval(dialogOpen
    + ' && document.querySelector("#rm-message").textContent.includes("暂时无法加载") && document.querySelector("#rm-content").hidden'));
  await page.click('#rm-retry');
  await readyAt(page, 0);
  check('点击重试重新读取真实棋谱并清除错误反馈', await page.eval('document.querySelector("#rm-feedback").hidden'));
  await closeWithEscape();

  await openLoading();
  await closeWithEscape();
  check('关闭加载中的复盘会取消请求，并恢复战报按钮焦点', await page.eval('window.__replayPending.signal.aborted && document.activeElement === window.__replayOpener'));
  await page.eval(`(async () => {
    window.__replayPending.resolve({ ok: true, status: 200, async json() { return ${JSON.stringify(detail)}; } });
    await new Promise(resolve => setTimeout(resolve, 0));
  })()`);
  check('已关闭请求的迟到响应不会重开模态框或渲染棋谱', await page.eval('!(' + dialogOpen
    + ') && document.querySelector("#rm-content").hidden && document.activeElement === window.__replayOpener'));
});

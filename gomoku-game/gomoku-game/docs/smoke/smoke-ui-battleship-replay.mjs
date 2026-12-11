// Public Battleship archive replay: chronological shots, terminal fleet reveal,
// and mobile layout. The archive fixture uses the production replay renderer.
import assert from 'node:assert/strict';
import { withGameBrowser, until } from './lib/browser-harness.mjs';

await withGameBrowser('ui-battleship-replay', async ({ browser, guest, check }) => {
  const page = await browser.page((await guest()).token);
  await page.login('海战复盘验证');

  const history = [];
  const lengths = [5, 4, 3, 3, 2];
  for (let ship = 0; ship < lengths.length; ship++) {
    history.push([1, 100, ship === 4 ? 8 : 0, ship * 2, 2, ship]);
    history.push([2, 100, ship * 2, 0, 1, ship]);
  }
  for (let col = 0; col < 5; col++) {
    history.push([1, 0, 0, col, 2, 0, col === 4 ? 1 : 0]);
    history.push([2, 0, 9, col, 1, -1, 0]);
  }
  history.push([2, -1, 1]);
  const record = {
    gameType: 'BATTLESHIP', moveHistory: history, moveCount: history.length,
    participants: [{ name: '海燕', stone: 2, result: '失败' }, { name: '蓝鲸', stone: 1, result: '胜利' }], endedAt: '2026-12-11T00:00:00Z',
    reason: '对手退出',
  };
  await page.eval('window.__recordFixture=' + JSON.stringify(record)
    + ';const __nativeFetch=window.fetch.bind(window);window.fetch=(url,...args)=>String(url).startsWith("/api/games/")'
    + '?Promise.resolve({ok:true,json:()=>Promise.resolve(window.__recordFixture)}):__nativeFetch(url,...args);'
    + 'openRecordReplay("fixture","BATTLESHIP")');
  await until(() => page.eval('document.getElementById("replay-modal").classList.contains("show")'
    + '&&document.getElementById("rm-battleship-replay").style.display==="flex"'), '海战公开存档打开');

  let state = await page.eval('(()=>({index:rmIndex,count:rmMoves.length,status:document.getElementById("rm-bs-status").textContent,'
    + 'ships:[1,2].map(side=>document.querySelectorAll("#rm-bs-grid-"+side+" .has-ship").length),'
    + 'sunk:document.querySelectorAll("#rm-bs-grid-2 .is-sunk-ship").length,'
    + 'names:[1,2].map(side=>document.getElementById("rm-bs-player-"+side).textContent),'
    + 'class:document.querySelector(".replay-modal-box").classList.contains("is-battleship-replay")}))()');
  check('公开存档默认显示终局舰队与完整双海域', state.index === history.length && state.count === history.length
    && state.ships.every(count => count === 17) && state.sunk === 5
    && state.names[0].includes('蓝鲸') && state.names[1].includes('海燕') && state.class
    && state.status.includes('舰队已揭晓'), state);
  await page.shot('battleship-replay-terminal-desktop');

  await page.eval('document.getElementById("rm-slider").focus()');
  await page.key('Home', 'Home', 36);
  state = await page.eval('({index:rmIndex,ships:document.querySelectorAll(".rm-bs-cell.has-ship").length,'
    + 'shots:document.querySelectorAll(".rm-bs-cell.is-hit,.rm-bs-cell.is-miss").length,status:document.getElementById("rm-bs-status").textContent})');
  check('Home 回到零手且不显示任何舰位或弹着点', state.index === 0 && state.ships === 0 && state.shots === 0
    && state.status.includes('尚无行动'), state);

  await page.eval('document.getElementById("rm-slider").value=10;document.getElementById("rm-slider").dispatchEvent(new Event("input",{bubbles:true}))');
  state = await page.eval('({index:rmIndex,ships:document.querySelectorAll(".rm-bs-cell.has-ship").length,'
    + 'log:document.getElementById("rm-bs-log").innerText,step:document.getElementById("rm-step-text").textContent})');
  check('布舰行动逐帧播放但不泄露坐标或显示舰位', state.index === 10 && state.ships === 0
    && state.step === '10/' + history.length && state.log.includes('完成秘密布舰')
    && !state.log.includes('A1') && !state.log.includes('行动 100'), state);
  await page.shot('battleship-replay-hidden-fleet-desktop');

  await page.click('button[onclick="rmStep(1)"]');
  state = await page.eval('({index:rmIndex,ships:document.querySelectorAll(".rm-bs-cell.has-ship").length,'
    + 'hits:document.querySelectorAll("#rm-bs-grid-2 .is-hit").length,misses:document.querySelectorAll("#rm-bs-grid-1 .is-miss").length,'
    + 'cell:document.querySelector("#rm-bs-grid-2 [aria-label=\\"A1：命中\\"]")?.textContent,'
    + 'fleet:document.getElementById("rm-bs-fleets").innerText,log:document.getElementById("rm-bs-log").innerText})');
  check('下一步显示截至当前帧的命中坐标，不提前揭晓舰位', state.index === 11 && state.ships === 0
    && state.hits === 1 && state.misses === 0 && state.cell === '✦'
    && state.fleet.includes('1 次受击') && state.log.includes('A1 · 命中') && !state.log.includes('退出本局'), state);

  await page.eval('document.getElementById("rm-slider").focus()');
  await page.key('End', 'End', 35);
  state = await page.eval('({index:rmIndex,ships:[1,2].map(side=>document.querySelectorAll("#rm-bs-grid-"+side+" .has-ship").length),'
    + 'sunk:document.querySelectorAll("#rm-bs-grid-2 .is-sunk-ship").length,exit:document.getElementById("rm-bs-log").innerText.includes("退出本局"),'
    + 'step:document.getElementById("rm-step-text").textContent})');
  check('End 展示完整舰队、击沉标记与终局行动', state.index === history.length
    && state.ships.every(count => count === 17) && state.sunk === 5 && state.exit
    && state.step === history.length + '/' + history.length, state);

  await page.eval('document.getElementById("rm-slider").value=11;document.getElementById("rm-slider").dispatchEvent(new Event("input",{bubbles:true}))');
  state = await page.eval('({ships:document.querySelectorAll(".rm-bs-cell.has-ship").length,'
    + 'future:document.getElementById("rm-bs-log").innerText.includes("退出本局"),hit:document.querySelectorAll("#rm-bs-grid-2 .is-hit").length})');
  check('从终局倒退会撤回舰位揭晓和未来行动', state.ships === 0 && !state.future && state.hit === 1, state);

  await page.key('End', 'End', 35);
  await page.click('#rm-play-btn');
  await until(() => page.eval('rmPlaying && rmIndex === 1'), '海战复盘播放推进到第一帧', 2000);
  await page.click('#rm-play-btn');
  state = await page.eval('({index:rmIndex,playing:rmPlaying,ships:document.querySelectorAll(".rm-bs-cell.has-ship").length,'
    + 'label:document.getElementById("rm-play-btn").getAttribute("aria-label")})');
  check('播放从终局回卷到首帧，暂停时舰位仍保持隐藏', state.index === 1 && !state.playing
    && state.ships === 0 && state.label === '播放复盘', state);
  await page.eval('document.getElementById("rm-slider").value=11;document.getElementById("rm-slider").dispatchEvent(new Event("input",{bubbles:true}))');

  await page.viewport(390);
  await page.eval('document.querySelector(".replay-modal-box").scrollTop=0');
  state = await page.eval('(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,'
    + 'columns:getComputedStyle(document.querySelector(".rm-bs-seas")).gridTemplateColumns,'
    + 'grids:[1,2].map(side=>{const r=document.getElementById("rm-bs-grid-"+side).getBoundingClientRect();return {left:r.left,right:r.right,width:r.width}}),'
    + 'box:document.querySelector(".replay-modal-box").getBoundingClientRect().width}))()');
  check('390px 手机海域纵向布局且无横向溢出', state.scroll <= state.width + 1
    && state.grids.every(grid => grid.left >= 0 && grid.right <= state.width + 1 && grid.width > 220)
    && state.columns.split(' ').length === 1, state);
  state = await page.eval('(()=>{const box=document.querySelector(".replay-modal-box").getBoundingClientRect();'
    + 'return [...document.querySelectorAll(".replay-modal-ctrl button,.replay-modal-ctrl input")].map(e=>{const r=e.getBoundingClientRect();return {top:r.top,bottom:r.bottom,boxTop:box.top,boxBottom:box.bottom,visible:!!e.getClientRects().length}})})()');
  check('手机复盘打开时播放与步进控件可见', state.length === 4 && state.every(control => control.visible
    && control.top >= control.boxTop && control.bottom <= control.boxBottom), state);
  await page.shot('battleship-replay-mobile');

  const generic = { ...record, gameType: 'RPG', moveHistory: [[1, 0, 12]], moveCount: 1 };
  await page.eval('window.__recordFixture=' + JSON.stringify(generic) + ';openRecordReplay("other","RPG")');
  await until(() => page.eval('document.getElementById("rm-rpg-log").style.display==="block"'), '其他 HTML 玩法文字复盘');
  state = await page.eval('({battle:document.getElementById("rm-battleship-replay").style.display,'
    + 'specialClass:document.querySelector(".replay-modal-box").classList.contains("is-battleship-replay"),'
    + 'log:document.getElementById("rm-rpg-log").innerText})');
  check('其他 HTML 玩法仍使用原有文字战报', state.battle === 'none' && !state.specialClass
    && state.log.includes('普通攻击') && !state.log.includes('秘密布舰'), state);
  await page.shot('other-html-replay');
});

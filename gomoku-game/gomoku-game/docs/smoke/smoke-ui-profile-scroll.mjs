// Real Chrome background-scroll regression for the public player profile modal.
import { withGameBrowser, until } from './lib/browser-harness.mjs';

await withGameBrowser('ui-profile-scroll', async ({ browser, check, guest }) => {
  const page = await browser.page((await guest()).token);
  await page.login('名片滚动回归');
  await page.eval('loadPlayerProfile=()=>{};window.__profileTrigger=document.getElementById("game-search");'
    + 'window.__profileTrigger.focus();openPlayerProfile("ABCDEFG2");true');
  await until(() => page.eval('document.getElementById("profile-modal").classList.contains("show")'
    + '&&document.activeElement.classList.contains("profile-close")'), '打开玩家名片');
  const state = await page.eval('(()=>({role:document.getElementById("profile-modal").getAttribute("role"),modal:document.getElementById("profile-modal").getAttribute("aria-modal"),overflow:getComputedStyle(document.body).overflow}))()');
  check('玩家名片打开时锁定背景滚动', state.role === 'dialog' && state.modal === 'true' && state.overflow === 'hidden', state);
  await page.key('Escape', 'Escape', 27);
  await until(() => page.eval('!document.getElementById("profile-modal").classList.contains("show")'), '关闭玩家名片');
  check('关闭玩家名片后恢复入口焦点与背景滚动', await page.eval('document.activeElement===window.__profileTrigger&&getComputedStyle(document.body).overflow!=="hidden"'));
});

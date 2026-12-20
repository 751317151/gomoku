// Real Chrome focus and async freshness regression for the achievement wall.
import { withGameBrowser, until } from './lib/browser-harness.mjs';

await withGameBrowser('ui-achievement-focus', async ({ browser, check, guest }) => {
  const page = await browser.page((await guest()).token);
  await page.login('成就墙键盘回归');
  await until(() => page.eval('document.querySelectorAll("#achievement-grid .achievement").length > 0'), '成长面板就绪');

  const trigger = 'button[onclick="openAchievementWall()"]';
  await page.click(trigger);
  await until(() => page.eval('document.getElementById("achv-modal").classList.contains("show")'
    + '&&document.activeElement.id==="achv-close"'), '打开成就墙并聚焦关闭按钮');
  const semantics = await page.eval('(()=>{const modal=document.getElementById("achv-modal");return {role:modal.getAttribute("role"),modal:modal.getAttribute("aria-modal"),label:modal.getAttribute("aria-labelledby"),body:getComputedStyle(document.body).overflow}})()');
  check('成就墙有对话框语义并锁定背景滚动', semantics.role === 'dialog' && semantics.modal === 'true'
    && semantics.label === 'achv-title' && semantics.body === 'hidden', semantics);

  await page.key('Tab', 'Tab', 9);
  check('Tab 从关闭按钮进入全部筛选', await page.eval('document.activeElement.dataset.filter==="all"'));
  await page.key('Tab', 'Tab', 9);
  check('Tab 依次进入已解锁筛选', await page.eval('document.activeElement.dataset.filter==="unlocked"'));
  await page.key('Tab', 'Tab', 9);
  check('Tab 依次进入未解锁筛选', await page.eval('document.activeElement.dataset.filter==="locked"'));
  await page.key('Tab', 'Tab', 9);
  check('成就墙末项按 Tab 循环回关闭按钮', await page.eval('document.activeElement.id==="achv-close"'));
  await page.key('Tab', 'Tab', 9, 8);
  check('成就墙首项按 Shift+Tab 循环到末项', await page.eval('document.activeElement.dataset.filter==="locked"'));
  await page.key('Escape', 'Escape', 27);
  await until(() => page.eval('!document.getElementById("achv-modal").classList.contains("show")'), 'Escape关闭成就墙');
  check('Escape 关闭成就墙并恢复入口焦点', await page.eval('document.activeElement.matches(' + JSON.stringify(trigger) + ')'
    + '&&getComputedStyle(document.body).overflow!=="hidden"'));

  await page.click(trigger);
  await until(() => page.eval('document.getElementById("achv-modal").classList.contains("show")'), '再次打开成就墙');
  await page.eval('window.__achievementBefore=lastProgress;window.__achievementOldToken=guestToken;'
    + 'window.__achievementResolve=null;window.__achievementFetch=new Promise(resolve=>window.__achievementResolve=resolve);'
    + 'window.fetch=()=>window.__achievementFetch;loadPlayerProgress();true');
  await page.eval('guestToken="rotated-token";window.__achievementResolve(new Response(JSON.stringify({level:99,achievements:[]}),{status:200,headers:{"Content-Type":"application/json"}}));true');
  await new Promise(resolve => setTimeout(resolve, 120));
  check('过期身份响应不会覆盖当前成就数据', await page.eval('lastProgress===window.__achievementBefore'));
  await page.key('Escape', 'Escape', 27);
  await until(() => page.eval('!document.getElementById("achv-modal").classList.contains("show")'), '关闭成就墙');
});

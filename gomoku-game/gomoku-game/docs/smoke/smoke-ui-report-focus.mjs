// Real Chrome keyboard and focus regression for the in-game report form.
import { withGameBrowser, until } from './lib/browser-harness.mjs';

await withGameBrowser('ui-report-focus', async ({ browser, check, guest }) => {
  const page = await browser.page((await guest()).token);
  await page.login('举报表单键盘回归');

  await page.eval('window.__reportTrigger=document.getElementById("game-search");window.__reportTrigger.focus();'
    + 'myId="reporter";players={reporter:{id:"reporter",name:"我",ai:false},target:{id:"target",name:"测试玩家",ai:false}};'
    + 'openReport();true');
  await until(() => page.eval('document.getElementById("report-modal").classList.contains("show")'
    + '&&document.activeElement.id==="report-target"'), '打开举报表单并聚焦对象选择');
  const semantics = await page.eval('(()=>{const modal=document.getElementById("report-modal");return {role:modal.getAttribute("role"),modal:modal.getAttribute("aria-modal"),label:modal.getAttribute("aria-labelledby")}})()');
  check('举报表单有 dialog 语义和可读标题', semantics.role === 'dialog' && semantics.modal === 'true' && semantics.label === 'report-title', semantics);
  check('打开举报表单聚焦举报对象', await page.eval('document.activeElement.id==="report-target"'));

  await page.key('Tab', 'Tab', 9);
  check('Tab 进入违规类型选择', await page.eval('document.activeElement.id==="report-reason"'));
  await page.key('Tab', 'Tab', 9);
  check('Tab 进入补充说明', await page.eval('document.activeElement.id==="report-detail"'));
  await page.key('Tab', 'Tab', 9);
  check('Tab 进入提交按钮', await page.eval('document.activeElement.textContent.includes("提交举报")'));
  await page.key('Tab', 'Tab', 9);
  check('Tab 进入关闭按钮', await page.eval('document.activeElement.id==="report-close"'));
  await page.key('Tab', 'Tab', 9);
  check('举报表单末项按 Tab 循环回对象选择', await page.eval('document.activeElement.id==="report-target"'));
  await page.key('Escape', 'Escape', 27);
  await until(() => page.eval('!document.getElementById("report-modal").classList.contains("show")'), 'Escape关闭举报表单');
  check('Escape 关闭举报表单并恢复入口焦点', await page.eval('document.activeElement===window.__reportTrigger'
    + '&&getComputedStyle(document.body).overflow!=="hidden"'));

  await page.eval('window.__reportTrigger.focus();openReport();true');
  await until(() => page.eval('document.getElementById("report-modal").classList.contains("show")'), '再次打开举报表单');
  await page.eval('document.getElementById("report-modal").dispatchEvent(new MouseEvent("click",{bubbles:true}));true');
  await until(() => page.eval('!document.getElementById("report-modal").classList.contains("show")'), '点击遮罩关闭举报表单');
  check('点击遮罩也能关闭并还焦', await page.eval('document.activeElement===window.__reportTrigger'));
});

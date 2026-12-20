// Real Chrome keyboard and focus regression for surrender and notice dialogs.
import { withGameBrowser, until } from './lib/browser-harness.mjs';

await withGameBrowser('ui-confirm-dialog', async ({ browser, check, guest }) => {
  const page = await browser.page((await guest()).token);
  await page.login('确认弹窗键盘回归');

  await page.eval('window.__confirmAccepted=false;window.__confirmTrigger=document.getElementById("game-search");'
    + 'window.__confirmTrigger.focus();showConfirm("确定要认输吗？",()=>{window.__confirmAccepted=true});true');
  await until(() => page.eval('document.getElementById("confirm-dialog").classList.contains("show")'
    + '&&document.activeElement.id==="confirm-cancel"'), '打开确认框并聚焦安全取消项');
  const semantics = await page.eval('(()=>{const dialog=document.getElementById("confirm-dialog");return {role:dialog.getAttribute("role"),modal:dialog.getAttribute("aria-modal"),label:dialog.getAttribute("aria-labelledby")}})()');
  check('确认框有模态警告语义和可读标题', semantics.role === 'alertdialog' && semantics.modal === 'true' && semantics.label === 'confirm-msg', semantics);
  check('有破坏性动作时默认聚焦取消', await page.eval('document.activeElement.id==="confirm-cancel"'));

  await page.key('Tab', 'Tab', 9);
  check('Tab 从末项循环到确定按钮', await page.eval('document.activeElement.id==="confirm-ok"'));
  await page.key('Tab', 'Tab', 9);
  check('Tab 在两个确认操作间正常前进', await page.eval('document.activeElement.id==="confirm-cancel"'));
  await page.key('Tab', 'Tab', 9, 8);
  check('Shift+Tab 在确认操作间正常后退', await page.eval('document.activeElement.id==="confirm-ok"'));
  await page.key('Tab', 'Tab', 9, 8);
  check('Shift+Tab 从首项循环回取消按钮', await page.eval('document.activeElement.id==="confirm-cancel"'));
  await page.key('Escape', 'Escape', 27);
  await until(() => page.eval('!document.getElementById("confirm-dialog").classList.contains("show")'), 'Escape取消认输');
  check('Escape 取消认输并恢复焦点，不触发操作', await page.eval('document.activeElement===window.__confirmTrigger&&!window.__confirmAccepted'));

  await page.eval('window.__confirmTrigger.focus();showConfirm("确认当前操作？",()=>{window.__confirmAccepted=true});true');
  await until(() => page.eval('document.getElementById("confirm-dialog").classList.contains("show")'), '再次打开确认框');
  await page.click('#confirm-ok');
  check('点击确定只执行一次操作并恢复焦点', await page.eval('window.__confirmAccepted&&document.activeElement===window.__confirmTrigger'));

  await page.eval('window.__confirmTrigger.focus();showConfirm("连接已恢复",null);true');
  await until(() => page.eval('document.getElementById("confirm-dialog").classList.contains("show")'
    + '&&document.activeElement.id==="confirm-ok"'), '打开单按钮提示');
  check('单按钮提示只聚焦确定并隐藏取消', await page.eval('document.getElementById("confirm-cancel").style.display==="none"'));
  await page.key('Tab', 'Tab', 9);
  await page.key('Tab', 'Tab', 9, 8);
  check('单按钮提示的 Tab 和 Shift+Tab 均留在确定按钮', await page.eval('document.activeElement.id==="confirm-ok"'));
  await page.key('Escape', 'Escape', 27);
  await until(() => page.eval('!document.getElementById("confirm-dialog").classList.contains("show")'), 'Escape关闭单按钮提示');
  check('单按钮提示关闭后恢复打开前焦点', await page.eval('document.activeElement===window.__confirmTrigger'));
});

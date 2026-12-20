// Real Chrome focus regression for the privileged admin modal without issuing admin data requests.
import { withGameBrowser, until } from './lib/browser-harness.mjs';

await withGameBrowser('ui-admin-focus', async ({ browser, check, guest }) => {
  const page = await browser.page((await guest()).token);
  await page.login('治理后台键盘回归');

  const opened = await page.eval('(()=>{const trigger=document.getElementById("game-search");trigger.focus();'
    + 'adminToken="test-token";loadAdmin=()=>{};openAdmin();'
    + 'const modal=document.getElementById("admin-modal");return {role:modal.getAttribute("role"),modal:modal.getAttribute("aria-modal"),label:modal.getAttribute("aria-labelledby")};})()');
  await until(() => page.eval('document.getElementById("admin-modal").classList.contains("show")'
    + '&&document.activeElement.id==="admin-close"'), '打开治理后台并聚焦关闭按钮');
  check('治理后台有 dialog 语义和可读标题', opened.role === 'dialog' && opened.modal === 'true' && opened.label === 'admin-title', opened);
  check('治理后台打开后聚焦关闭按钮', await page.eval('document.activeElement.id==="admin-close"'));
  await page.key('Tab', 'Tab', 9);
  check('Tab 进入第一个后台页签', await page.eval('document.activeElement.id==="admin-tab-reports"'));
  await page.key('Tab', 'Tab', 9, 8);
  check('Shift+Tab 从首个页签回到关闭按钮', await page.eval('document.activeElement.id==="admin-close"'));
  await page.key('Escape', 'Escape', 27);
  await until(() => page.eval('!document.getElementById("admin-modal").classList.contains("show")'), 'Escape关闭治理后台');
  check('Escape 关闭治理后台并恢复入口焦点', await page.eval('document.activeElement.id==="game-search"'
    + '&&getComputedStyle(document.body).overflow!=="hidden"'));
  await page.eval('document.getElementById("game-search").focus();adminToken="test-token";openAdmin();true');
  await until(() => page.eval('document.getElementById("admin-modal").classList.contains("show")'), '再次打开治理后台');
  await page.eval('document.getElementById("admin-modal").dispatchEvent(new MouseEvent("click",{bubbles:true}));true');
  await until(() => page.eval('!document.getElementById("admin-modal").classList.contains("show")'), '点击遮罩关闭治理后台');
  check('点击遮罩也能关闭并还焦', await page.eval('document.activeElement.id==="game-search"'));
});

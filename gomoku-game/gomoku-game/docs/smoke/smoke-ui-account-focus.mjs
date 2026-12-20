// Real Chrome keyboard focus regression for account security and recovery modals.
import { withGameBrowser, until } from './lib/browser-harness.mjs';

await withGameBrowser('ui-account-focus', async ({ browser, check, guest }) => {
  const page = await browser.page((await guest()).token);
  await page.login('账号安全键盘回归');
  const authPage = await browser.page((await guest()).token);
  await until(() => authPage.eval('typeof switchAuthTab === "function"&&document.getElementById("tab-register")'), '登录页脚本就绪');

  check('登录页签使用标准 tab 语义', await authPage.eval('(()=>{const tabs=[...document.querySelectorAll(".account-tabs [role=tab]")];return tabs.length===3&&tabs.filter(t=>t.getAttribute("aria-selected")==="true").length===1&&tabs.find(t=>t.id==="tab-guest")?.getAttribute("aria-selected")==="true"})()'));
  check('游客页签可获得焦点', await authPage.eval('document.getElementById("tab-guest").focus();document.activeElement.id==="tab-guest"'));
  await authPage.key('ArrowRight', 'ArrowRight', 39);
  const arrowState = await authPage.eval('({active:document.activeElement.id,guest:document.getElementById("tab-guest").getAttribute("aria-selected"),login:document.getElementById("tab-login").getAttribute("aria-selected"),listeners:typeof bindAuthTabKeyboard})');
  check('右方向键切换到登录页签', arrowState.active === 'tab-login' && arrowState.login === 'true', arrowState);
  await authPage.key('ArrowRight', 'ArrowRight', 39);
  check('右方向键继续切换到注册页签', await authPage.eval('document.activeElement.id==="tab-register"&&document.getElementById("tab-register").getAttribute("aria-selected")==="true"'));
  await authPage.key('Home', 'Home', 36);
  check('Home 回到游客页签', await authPage.eval('document.activeElement.id==="tab-guest"&&document.getElementById("tab-guest").getAttribute("aria-selected")==="true"'));

  await page.eval('accountInfo={username:"focus-user",nickname:"焦点用户"};guestToken="focus-token";'
    + 'const trigger=document.getElementById("game-search");trigger.focus();openAccountSecurity();true');
  await until(() => page.eval('document.getElementById("account-security-modal").classList.contains("show")'
    + '&&document.activeElement.id==="account-old-password"'), '打开账号安全并聚焦当前密码');
  check('账号安全打开后焦点进入当前密码', await page.eval('document.activeElement.id==="account-old-password"'));
  await page.key('Tab', 'Tab', 9, 8);
  check('账号安全 Shift+Tab 从首个输入回到关闭按钮', await page.eval('document.activeElement.textContent==="关闭"'));
  await page.key('Tab', 'Tab', 9);
  check('账号安全 Tab 从关闭按钮回到当前密码', await page.eval('document.activeElement.id==="account-old-password"'));
  await page.key('Escape', 'Escape', 27);
  await until(() => page.eval('!document.getElementById("account-security-modal").classList.contains("show")'), 'Escape关闭账号安全');
  check('账号安全 Escape 关闭并恢复入口焦点', await page.eval('document.activeElement.id==="game-search"'
    + '&&getComputedStyle(document.body).overflow!=="hidden"'));

  await page.eval('document.getElementById("account-username").value="focus-user";openPasswordRecovery();true');
  await until(() => page.eval('document.getElementById("account-recovery-modal").classList.contains("show")'
    + '&&document.activeElement.id==="account-recovery-code"'), '打开密码找回并聚焦恢复码');
  check('密码找回打开后焦点进入恢复码', await page.eval('document.activeElement.id==="account-recovery-code"'));
  await page.key('Tab', 'Tab', 9, 8);
  check('密码找回 Shift+Tab 仍留在弹窗输入区', await page.eval('document.getElementById("account-recovery-username").contains(document.activeElement)'));
  await page.key('Tab', 'Tab', 9, 8);
  check('密码找回继续 Shift+Tab 到关闭按钮', await page.eval('document.activeElement.textContent==="关闭"'));
  await page.key('Escape', 'Escape', 27);
  await until(() => page.eval('!document.getElementById("account-recovery-modal").classList.contains("show")'), 'Escape关闭密码找回');
  check('密码找回 Escape 关闭并恢复入口焦点', await page.eval('document.activeElement.id==="game-search"'));

  await page.eval('showRecoveryCode("ABCDEFGHIJKLMNOPQRST");true');
  await until(() => page.eval('document.getElementById("recovery-code-modal").classList.contains("show")'), '打开恢复码弹窗');
  await page.key('Tab', 'Tab', 9);
  check('恢复码弹窗 Tab 留在可见操作内', await page.eval('document.activeElement.matches("#recovery-code-modal button")'));
  await page.key('Escape', 'Escape', 27);
  await until(() => page.eval('!document.getElementById("recovery-code-modal").classList.contains("show")'), 'Escape关闭恢复码');
  check('恢复码 Escape 关闭并恢复入口焦点', await page.eval('document.activeElement.id==="game-search"'));
});

// Real Chrome focus and keyboard regression for the friend direct-message modal.
import { withGameBrowser, until } from './lib/browser-harness.mjs';

await withGameBrowser('ui-dm-focus', async ({ browser, check, guest }) => {
  const page = await browser.page((await guest()).token);
  await page.login('私聊键盘回归');

  const opened = await page.eval('(()=>{const trigger=document.getElementById("game-search");trigger.focus();'
    + 'friendNameOf=()=>"测试好友";openFriendChat("friend-1");'
    + 'return {role:document.getElementById("dm-modal").getAttribute("role"),modal:document.getElementById("dm-modal").getAttribute("aria-modal"),label:document.getElementById("dm-modal").getAttribute("aria-labelledby")};})()');
  await until(() => page.eval('document.getElementById("dm-modal").classList.contains("show")&&document.activeElement.id==="dm-input"'), '打开私聊并聚焦输入框');
  check('私聊弹窗声明 dialog 语义', opened.role === 'dialog' && opened.modal === 'true' && opened.label === 'dm-title', opened);
  check('打开私聊默认聚焦输入框', await page.eval('document.activeElement.id==="dm-input"'));

  await page.key('Tab', 'Tab', 9);
  check('Tab 从输入框进入发送按钮', await page.eval('document.activeElement.id==="dm-send"'));
  await page.key('Tab', 'Tab', 9);
  check('Tab 从发送按钮循环到关闭按钮', await page.eval('document.activeElement.id==="dm-close"'));
  await page.key('Tab', 'Tab', 9, 8);
  check('Shift+Tab 从关闭按钮回到发送按钮', await page.eval('document.activeElement.id==="dm-send"'));
  await page.key('Escape', 'Escape', 27);
  await until(() => page.eval('!document.getElementById("dm-modal").classList.contains("show")'), 'Escape关闭私聊');
  check('Escape 关闭私聊并恢复入口焦点', await page.eval('document.activeElement.id==="game-search"'
    + '&&getComputedStyle(document.body).overflow!=="hidden"'));

  await page.eval('document.getElementById("game-search").focus();openFriendChat("friend-1");true');
  await until(() => page.eval('document.getElementById("dm-modal").classList.contains("show")'), '再次打开私聊');
  await page.eval('document.getElementById("dm-modal").dispatchEvent(new MouseEvent("click",{bubbles:true}));true');
  await until(() => page.eval('!document.getElementById("dm-modal").classList.contains("show")'), '点击遮罩关闭私聊');
  check('点击遮罩也能关闭并还焦', await page.eval('document.activeElement.id==="game-search"'));
});

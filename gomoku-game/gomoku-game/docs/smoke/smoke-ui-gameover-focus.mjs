// Real Chrome keyboard and focus regression for the terminal settlement overlay.
import { withGameBrowser, until } from './lib/browser-harness.mjs';

await withGameBrowser('ui-gameover-focus', async ({ browser, check, guest }) => {
  const page = await browser.page((await guest()).token);
  await page.login('结算键盘回归');
  await page.eval('selectedGameType="GOMOKU";createRoom();true');
  await until(() => page.eval('gameState==="WAITING"&&!!roomId'), '创建人机房间');
  await page.eval('addAI();true');
  await until(() => page.eval('gameState==="PLAYING"'), '人机开局');
  await page.eval('send({type:"SURRENDER"});true');
  await until(() => page.eval('document.getElementById("gameover-overlay").classList.contains("show")'), '结算层打开', 20000);
  await until(() => page.eval('document.activeElement?.getClientRects?.().length > 0'), '结算焦点就绪');

  const semantics = await page.eval('(()=>{const o=document.getElementById("gameover-overlay");return {role:o.getAttribute("role"),modal:o.getAttribute("aria-modal"),label:o.getAttribute("aria-labelledby"),desc:o.getAttribute("aria-describedby"),focus:document.activeElement?.id}})()');
  check('结算层有 dialog 语义和可读结果', semantics.role === 'dialog' && semantics.modal === 'true'
    && semantics.label === 'gameover-result' && semantics.desc === 'gameover-sub', semantics);
  const activeAtOpen = await page.eval('({id:document.activeElement?.id,tag:document.activeElement?.tagName,buttons:[...document.querySelectorAll("#gameover-overlay button:not([disabled])")].filter(x=>x.getClientRects().length>0).map(x=>x.id||x.textContent.trim())})');
  check('结算层打开后聚焦第一个可用出口', await page.eval('document.activeElement?.matches("#gameover-overlay button:not([disabled])")'), activeAtOpen);

  const count = await page.eval('[...document.querySelectorAll("#gameover-overlay button:not([disabled])")].filter(x=>x.getClientRects().length>0).length');
  for (let i = 0; i < count; i++) await page.key('Tab', 'Tab', 9);
  check('结算层 Tab 循环回第一个出口', await page.eval('document.activeElement?.matches("#gameover-overlay button:not([disabled])")'));
  await page.key('Tab', 'Tab', 9, 8);
  check('结算层 Shift+Tab 仍留在结算按钮范围', await page.eval('document.activeElement?.closest("#gameover-overlay")===document.getElementById("gameover-overlay")'));
  await page.key('Escape', 'Escape', 27);
  await until(() => page.eval('!document.getElementById("gameover-overlay").classList.contains("show")'), 'Escape关闭结算层');
  check('Escape 关闭结算层并把焦点还给棋盘', await page.eval('document.activeElement.id==="board-canvas"'
    + '&&getComputedStyle(document.body).overflow!=="hidden"'));
});

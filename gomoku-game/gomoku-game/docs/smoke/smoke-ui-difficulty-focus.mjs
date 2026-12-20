// Real Chrome keyboard focus regression for the solo difficulty selector.
import { withGameBrowser, until } from './lib/browser-harness.mjs';

await withGameBrowser('ui-difficulty-focus', async ({ browser, check, guest }) => {
  const page = await browser.page((await guest()).token);
  await page.login('难度弹窗键盘回归');

  await page.eval('window.__difficultyTrigger=document.getElementById("game-search");window.__difficultyTrigger.focus();'
    + 'window.__difficultyChosen=null;askSoloDifficulty("GOMOKU",(...args)=>window.__difficultyChosen=args);true');
  await until(() => page.eval('document.getElementById("difficulty-dialog").classList.contains("show")'
    + '&&document.activeElement.matches(".difficulty-opt.selected")'), '打开难度弹窗并聚焦当前难度');
  const semantics = await page.eval('(()=>{const modal=document.getElementById("difficulty-dialog");return {role:modal.getAttribute("role"),modal:modal.getAttribute("aria-modal"),label:modal.getAttribute("aria-labelledby")}})()');
  check('难度弹窗有 dialog 语义和可读标题', semantics.role === 'dialog' && semantics.modal === 'true' && semantics.label === 'difficulty-title', semantics);
  check('难度弹窗默认聚焦中等选项', await page.eval('document.activeElement.dataset.diff==="4"'));
  check('难度选项用 aria-pressed 表示当前选择', await page.eval('document.querySelectorAll(".difficulty-opt")[1].getAttribute("aria-pressed")==="true"&&document.querySelectorAll(".difficulty-opt")[0].getAttribute("aria-pressed")==="false"'));
  await page.key('Tab', 'Tab', 9);
  check('Tab 从中等进入困难选项', await page.eval('document.activeElement.dataset.diff==="6"'));
  await page.key('Tab', 'Tab', 9);
  check('Tab 从困难进入取消按钮', await page.eval('document.activeElement.id==="difficulty-cancel"'));
  await page.key('Tab', 'Tab', 9, 8);
  check('Shift+Tab 从取消按钮回到难度选项', await page.eval('document.activeElement.dataset.diff==="6"'));
  await page.key('Escape', 'Escape', 27);
  await until(() => page.eval('!document.getElementById("difficulty-dialog").classList.contains("show")'), 'Escape关闭难度弹窗');
  check('Escape 取消难度选择并恢复入口焦点', await page.eval('document.activeElement===window.__difficultyTrigger'
    + '&&!window.__difficultyChosen&&getComputedStyle(document.body).overflow!=="hidden"'));

  await page.eval('window.__difficultyTrigger.focus();askSoloDifficulty("GOMOKU",(...args)=>window.__difficultyChosen=args);true');
  await until(() => page.eval('document.getElementById("difficulty-dialog").classList.contains("show")'), '再次打开难度弹窗');
  await page.click('#difficulty-dialog .difficulty-opt[data-diff="6"]');
  check('选择困难后同步 aria-pressed 并只回调一次', await page.eval('Array.isArray(window.__difficultyChosen)&&window.__difficultyChosen[0]===6'
    +'&&document.querySelectorAll(".difficulty-opt")[2].getAttribute("aria-pressed")==="true"'
    +'&&!document.getElementById("difficulty-dialog").classList.contains("show")'));

  await page.eval('window.__difficultyCardChosen=null;window.__difficultyTrigger.focus();'
    +'askSoloDifficulty("CARD",(...args)=>window.__difficultyCardChosen=args);true');
  await until(() => page.eval('document.getElementById("difficulty-dialog").classList.contains("show")'), '打开卡牌难度弹窗');
  await page.click('#difficulty-dialog .difficulty-opt[data-diff="6"]');
  check('卡牌困难选择同步 aria-pressed 并展开套牌区', await page.eval('document.querySelectorAll(".difficulty-opt")[2].getAttribute("aria-pressed")==="true"'
    +'&&document.getElementById("deck-section").style.display==="block"'));
  await page.click('#difficulty-dialog .deck-opt[data-deck="AGGRO"]');
  check('快攻套牌同步 aria-pressed 并传入原开局回调', await page.eval('Array.isArray(window.__difficultyCardChosen)'
    +'&&window.__difficultyCardChosen[0]===6&&window.__difficultyCardChosen[1]==="AGGRO"'
    +'&&document.querySelectorAll(".deck-opt")[1].getAttribute("aria-pressed")==="true"'));
});

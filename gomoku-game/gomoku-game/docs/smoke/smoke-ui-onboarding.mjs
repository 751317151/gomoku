// 新手引导真实浏览器回归：选择入门玩法后再进入人机，不把首次激活锁死在五子棋。
import { withGameBrowser, until } from './lib/browser-harness.mjs';

await withGameBrowser('ui-onboarding', async ({ browser, check, guest }) => {
  const page = await browser.page((await guest()).token);
  await until(() => page.eval('(async()=>{if(!("serviceWorker" in navigator))return false;await navigator.serviceWorker.ready;const cache=await caches.open("gomoku-shell-v167");const response=await cache.match(location.origin+"/js/lobby-history.js?v=235");return response?.ok===true})()'), 'Service Worker预缓存大厅战绩脚本');
  check('Service Worker实际缓存大厅战绩脚本', await page.eval('(async()=>{const cache=await caches.open("gomoku-shell-v167");return (await cache.match(location.origin+"/js/lobby-history.js?v=235"))?.ok===true})()'));
  await page.login('新手引导选择测试');

  await page.eval('showOnboarding();true');
  await until(() => page.eval('document.getElementById("onboard-overlay").classList.contains("show")'), '打开新手引导');
  await until(() => page.eval('document.activeElement?.matches("[data-onboard-game].selected")'), '引导打开后聚焦当前玩法');
  const initial = await page.eval('(()=>({selected:document.querySelector("[data-onboard-game].selected")?.dataset.onboardGame,pressed:document.querySelector("[data-onboard-game][aria-pressed=\\"true\\"]")?.dataset.onboardGame,count:document.querySelectorAll("[data-onboard-game]").length,focus:document.activeElement?.dataset.onboardGame}))()');
  check('首次引导默认选中五子棋且有三款入门玩法', initial.selected === 'GOMOKU' && initial.pressed === 'GOMOKU' && initial.count === 3 && initial.focus === 'GOMOKU', initial);

  await page.eval('document.querySelector("#onboard-overlay .onboard-btns button:last-child").focus();true');
  await page.key('Tab', 'Tab', 9);
  const forwardTrap = await page.eval('document.activeElement?.matches("[data-onboard-game].selected")');
  check('Tab从引导末项会循环到首个玩法按钮', forwardTrap, { focus: await page.eval('document.activeElement?.dataset.onboardGame') });
  await page.key('Tab', 'Tab', 9, 8);
  const backwardTrap = await page.eval('document.activeElement?.matches("#onboard-overlay .onboard-btns button:last-child")');
  check('Shift+Tab从引导首项会循环到末项按钮', backwardTrap, { focus: await page.eval('document.activeElement?.outerHTML.slice(0,160)') });

  await page.click('[data-onboard-game="CONNECT4"]');
  const picked = await page.eval('(()=>({selected:document.querySelector("[data-onboard-game].selected")?.dataset.onboardGame,pressed:[...document.querySelectorAll("[data-onboard-game]")].filter(x=>x.getAttribute("aria-pressed")==="true").map(x=>x.dataset.onboardGame)}))()');
  check('点击入门玩法会更新选中态与无障碍状态', picked.selected === 'CONNECT4' && picked.pressed.length === 1 && picked.pressed[0] === 'CONNECT4', picked);

  await page.viewport(390);
  const mobile = await page.eval('(()=>({overflow:document.documentElement.scrollWidth>innerWidth+1,short:[...document.querySelectorAll("[data-onboard-game],#onboard-overlay .onboard-btns button")].some(x=>x.getBoundingClientRect().height<44)}))()');
  check('390px 新手引导无横向溢出且触控目标至少 44px', !mobile.overflow && !mobile.short, mobile);

  await page.eval('window.__onboardStarted=null;window.startSoloGame=type=>{window.__onboardStarted=type};true');
  await page.click('button[onclick="startOnboardingSolo()"]');
  await until(() => page.eval('window.__onboardStarted === "CONNECT4"'), '用选中的玩法开始人机');
  const started = await page.eval('({started:window.__onboardStarted,hidden:!document.getElementById("onboard-overlay").classList.contains("show"),saved:localStorage.getItem("gomoku_onboarded")})');
  check('先打一局人机会沿用选中的四子棋并记住已读', started.started === 'CONNECT4' && started.hidden && started.saved === '1', started);

  const trigger = 'button[onclick="showOnboarding()"]';
  await page.click(trigger);
  await until(() => page.eval('document.getElementById("onboard-overlay").classList.contains("show") && document.activeElement?.matches("[data-onboard-game].selected")'), '再次打开引导');
  await page.key('Escape', 'Escape', 27);
  await until(() => page.eval('!document.getElementById("onboard-overlay").classList.contains("show")'), 'Escape关闭引导');
  const escaped = await page.eval('({focusIsTrigger:document.activeElement?.matches(' + JSON.stringify(trigger) + '),saved:localStorage.getItem("gomoku_onboarded")})');
  check('Escape关闭引导并恢复触发按钮焦点', escaped.focusIsTrigger && escaped.saved === '1', escaped);

  await page.click(trigger);
  await until(() => page.eval('document.getElementById("onboard-overlay").classList.contains("show")'), '第三次打开引导');
  await page.eval('document.getElementById("onboard-overlay").dispatchEvent(new MouseEvent("click",{bubbles:true}))');
  await until(() => page.eval('!document.getElementById("onboard-overlay").classList.contains("show")'), '点击遮罩关闭引导');
  const backdrop = await page.eval('({focusIsTrigger:document.activeElement?.matches(' + JSON.stringify(trigger) + ')})');
  check('点击遮罩关闭引导并恢复触发按钮焦点', backdrop.focusIsTrigger, backdrop);

  await page.eval('window.__rulesTrigger=document.activeElement;openRules("GOMOKU");true');
  await until(() => page.eval('document.getElementById("rules-modal").classList.contains("show")&&document.activeElement.id==="rules-close"'), '打开玩法规则并聚焦关闭按钮');
  await page.key('Tab', 'Tab', 9);
  check('规则弹窗 Tab 到达可见的人机练习按钮', await page.eval('document.activeElement.id==="rules-solo"'));
  await page.key('Tab', 'Tab', 9);
  check('规则弹窗末项按 Tab 循环回关闭按钮', await page.eval('document.activeElement.id==="rules-close"'));
  await page.key('Tab', 'Tab', 9, 8);
  check('规则弹窗首项按 Shift+Tab 循环到末项', await page.eval('document.activeElement.id==="rules-solo"'));
  await page.key('Tab', 'Tab', 9, 8);
  check('规则弹窗 Shift+Tab 留在可见控件范围', await page.eval('document.activeElement.id==="rules-close"'));
  await page.key('Escape', 'Escape', 27);
  await until(() => page.eval('!document.getElementById("rules-modal").classList.contains("show")'), 'Escape关闭玩法规则');
  check('规则弹窗关闭后焦点返回打开前位置', await page.eval('document.activeElement===window.__rulesTrigger'));

  await page.eval('window.__rulesPreviousState=gameState;gameState="PLAYING";openRules("GOMOKU");true');
  await until(() => page.eval('document.getElementById("rules-modal").classList.contains("show")&&document.activeElement.id==="rules-close"'), '对局中打开玩法规则');
  check('对局中人机入口隐藏且规则弹窗仍可用', await page.eval('document.getElementById("rules-solo").style.display==="none"'));
  await page.key('Tab', 'Tab', 9);
  check('对局中隐藏人机入口不会被 Tab 聚焦', await page.eval('document.activeElement.id==="rules-close"'));
  await page.key('Tab', 'Tab', 9, 8);
  check('对局中隐藏人机入口不会被 Shift+Tab 聚焦', await page.eval('document.activeElement.id==="rules-close"'));
  await page.key('Escape', 'Escape', 27);
  await until(() => page.eval('!document.getElementById("rules-modal").classList.contains("show")'), '对局中关闭玩法规则');
  await page.eval('gameState=window.__rulesPreviousState;true');
});

// Real Chrome keyboard regression for the public player profile modal.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { withGameBrowser, until } from './lib/browser-harness.mjs';

await withGameBrowser('ui-profile-focus', async ({ browser, api, check, guest, out }) => {
  const a = await guest();
  const b = await guest();
  const auth = token => ({ Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' });
  const friendsA = await api('/api/friends', { headers: auth(a.token) });
  await api('/api/friends/requests', { method: 'POST', headers: auth(b.token), body: JSON.stringify({ target: friendsA.me.code }) });
  await api('/api/friends/requests/' + b.id + '/accept', { method: 'POST', headers: auth(a.token) });

  const page = await browser.page(a.token);
  await page.login('名片键盘验收');
  await until(() => page.eval('!!document.querySelector(".friend-name-btn") && !!myFriendCode'), '真实好友与本人名片入口');
  const findings = [];
  const verify = async (label, expression) => {
    const state = await page.eval('(()=>({ok:!!(' + expression + '),focus:document.activeElement?.outerHTML.slice(0,240),shown:document.getElementById("profile-modal").classList.contains("show")}))()');
    findings.push({ label, ...state });
    writeFileSync(join(out, 'profile-focus.json'), JSON.stringify(findings, null, 2));
    console.log('[ui-profile-focus] ' + (state.ok ? 'PASS ' : 'FAIL ') + label);
  };
  const inside = 'document.getElementById("profile-modal").contains(document.activeElement)';
  const closed = '!document.getElementById("profile-modal").classList.contains("show")';

  await page.eval('document.querySelector(".friend-name-btn").focus();true');
  await page.key('Enter', 'Enter', 13);
  await until(() => page.eval('document.getElementById("profile-modal").classList.contains("show") && !!document.querySelector(".profile-actions button")'), '好友名片内容加载');
  await verify('键盘打开好友名片将焦点移入弹层', inside);
  await page.key('Tab', 'Tab', 9);
  await verify('首次Tab不会进入遮罩下大厅', inside);
  await page.eval('document.querySelector(".profile-close").focus();true');
  await page.key('Tab', 'Tab', 9, 8);
  await verify('Shift+Tab从关闭按钮循环到最后一项', 'document.activeElement === [...document.querySelectorAll(".profile-actions button")].at(-1)');
  await page.key('Tab', 'Tab', 9);
  await verify('Tab从末项循环回关闭按钮', 'document.activeElement?.classList.contains("profile-close")');
  await page.key('Escape', 'Escape', 27);
  await verify('Escape关闭并返回好友入口', closed + ' && document.activeElement?.matches(".friend-name-btn")');

  await page.eval('document.querySelector(".friend-name-btn").focus();true');
  await page.key('Enter', 'Enter', 13);
  await until(() => page.eval('document.getElementById("profile-modal").classList.contains("show")'), '再次打开好友名片');
  await page.eval('openMyProfile();true');
  await until(() => page.eval('document.getElementById("profile-sub").textContent.includes("这是你")'), '同一弹层切换本人名片');
  await page.eval('document.querySelector(".profile-close").focus();true');
  await page.key('Tab', 'Tab', 9);
  await verify('本人名片只有关闭按钮时Tab保持在弹层内', 'document.activeElement?.classList.contains("profile-close")');
  await page.key('Tab', 'Tab', 9, 8);
  await verify('本人名片只有关闭按钮时Shift+Tab保持在弹层内', 'document.activeElement?.classList.contains("profile-close")');
  await page.key('Escape', 'Escape', 27);
  await verify('切换名片后关闭仍返回最初好友入口', closed + ' && document.activeElement?.matches(".friend-name-btn")');

  await page.viewport(320);
  await page.eval('document.querySelector(".friend-name-btn").focus();openPlayerProfile("ZZZZZZZZ");true');
  await until(() => page.eval('document.getElementById("profile-body").textContent.includes("找不到该玩家名片")'), '失效名片反馈');
  await verify('失效名片仍将焦点留在可见弹层', inside);
  await page.key('Tab', 'Tab', 9);
  await verify('失效名片Tab不会穿透大厅', inside);
  const mobile = await page.eval('(()=>{const r=document.querySelector(".profile-box").getBoundingClientRect(),b=document.querySelector(".profile-close").getBoundingClientRect();return {left:r.left,right:r.right,width:innerWidth,top:r.top,bottom:r.bottom,height:innerHeight,buttonHeight:b.height,overflow:document.documentElement.scrollWidth>innerWidth+1};})()');
  findings.push({ label: '320px失效名片布局', ok: mobile.left >= 0 && mobile.right <= mobile.width + 1 && mobile.top >= 0 && mobile.bottom <= mobile.height + 1 && mobile.buttonHeight >= 44 && !mobile.overflow, ...mobile });
  await page.shot('profile-failure-mobile-320');
  await page.click('.profile-close');
  await verify('点击关闭恢复原入口焦点', closed + ' && document.activeElement?.matches(".friend-name-btn")');

  writeFileSync(join(out, 'profile-focus.json'), JSON.stringify(findings, null, 2));
  const failures = findings.filter(item => !item.ok);
  assert.equal(failures.length, 0, failures.map(item => item.label).join('; '));
  check('真实名片键盘、切换、失败和320px布局', true, { checks: findings.length });
});

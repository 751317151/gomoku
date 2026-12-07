// 运营看板真实浏览器冒烟：隔离服务、回访表格、社交事件与桌面/手机布局。
import { withGameBrowser, until, sleep } from './lib/browser-harness.mjs';

await withGameBrowser('ui-ops', async ({ browser, api, guest, check }) => {
  const identity = await guest();
  const page = await browser.page(identity.token);
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: 'window.prompt=()=>"smoke-admin-token";' });
  await page.send('Page.navigate', { url: browser.app + (browser.app.includes('?') ? '&' : '?') + 'admin=1' });
  await until(() => page.eval('new URLSearchParams(location.search).get("admin")==="1"&&typeof joinGame==="function"&&restoreAccountDone'), '管理入口页面脚本就绪');
  await page.login('运营看板观察者');
  check('大厅提供本人举报处理状态入口', await page.eval('(()=>{const e=document.getElementById("my-reports-entry");return !!e&&!e.hidden&&e.getClientRects().length>0;})()'));
  check('管理入口可见', await page.eval('document.getElementById("admin-entry").style.display!=="none"'));
  await page.click('#admin-entry');
  await until(() => page.eval('document.getElementById("admin-modal").classList.contains("show")'), '管理弹窗打开');
  await page.click('#admin-tab-ops');
  await until(() => page.eval('document.querySelectorAll("#ops-visit-retention tbody tr").length===14'), '大厅回访表格渲染', 20000);
  check('运营指标卡区分完局后回访', await page.eval('document.getElementById("ops-cards").textContent.includes("完局后次日回访")&&document.getElementById("ops-cards").textContent.includes("完局后 7 日回访")'));
  const table = await page.eval('(()=>{const t=document.querySelector("#ops-visit-retention table"),rows=[...t.querySelectorAll("tbody tr")];return {headers:[...t.querySelectorAll("thead th")].map(x=>x.textContent.trim()),rows:rows.length,last:[...rows.at(-1).cells].map(x=>x.textContent.trim()),right:document.getElementById("ops-visit-retention").getBoundingClientRect().right,width:innerWidth,overflow:document.documentElement.scrollWidth>innerWidth+1};})()');
  check('表格表头明确再次进厅', table.headers.includes('D1 再次进厅') && table.headers.includes('D7 再次进厅'), table);
  check('表格按 14 天逐日展示', table.rows === 14, table);
  check('今日 cohort 未成熟显示破折号', table.last[2] === '—' && table.last[3] === '—', table.last);
  check('今日访客数不误标为采样上限', !table.last[1].startsWith('≥') && table.last[1] !== '—', table.last);
  check('桌面管理页无横向溢出', !table.overflow && table.right <= table.width + 1, table);
  await page.eval('document.getElementById("ops-visit-retention").scrollIntoView({block:"center"});true');
  await page.shot('ops-retention-desktop');

  const metrics = await api('/api/admin/ops?days=14', { headers: { 'X-Admin-Token': 'smoke-admin-token' } });
  const social = metrics.funnel?.social;
  check('真实运营接口包含社交事件', social && ['roomChatMessages', 'duelInvites', 'duelStarts'].every(key => Number.isSafeInteger(social[key]) && social[key] >= 0), social);
  const readSocial = () => page.eval('(()=>{const el=document.getElementById("ops-social");return {values:[...el.querySelectorAll(".ops-card-value")].map(x=>x.firstChild.textContent),labels:[...el.querySelectorAll(".ops-card-label")].map(x=>x.textContent),text:document.getElementById("ops-social-note").textContent,unsafe:!!el.querySelector("img,script,svg"),overflow:el.scrollWidth>el.clientWidth+1};})()');
  let state = await readSocial();
  check('社交卡片显示真实接口数量', JSON.stringify(state.values) === JSON.stringify([social.roomChatMessages, social.duelInvites, social.duelStarts].map(String)), state);
  check('社交事件明确单位和口径', state.labels.join('|') === '房间聊天|约战邀请|约战开局' && state.text.includes('事件次数') && state.text.includes('转化率') && !state.text.includes('0%'), state);

  await page.eval('closeAdmin();true');
  await page.click('button[onclick="createRoom()"]');
  await until(() => page.eval('gameState==="WAITING"&&!!roomId'), '真实等待房入座');
  await page.eval('document.getElementById("chat-input").value="社交运营浏览器验证";true');
  await page.click('button[onclick="sendChat()"]');
  await until(() => page.eval('document.getElementById("chat-messages").textContent.includes("社交运营浏览器验证")'), '真实房间聊天送达');
  await page.eval('leaveRoom();true');
  await until(() => page.eval('gameState==="LOBBY"'), '返回大厅');
  await page.click('#admin-entry');
  await page.eval('loadOps();true');
  await until(async () => (await readSocial()).values[0] === String(social.roomChatMessages + 1), '聊天事件更新运营看板');
  check('真实WebSocket房间聊天计入运营卡片', (await readSocial()).values[0] === String(social.roomChatMessages + 1));
  const actualSocial = { ...social, roomChatMessages: social.roomChatMessages + 1 };

  await page.eval('renderOpsSocial({roomChatMessages:0,duelInvites:0,duelStarts:0});true');
  state = await readSocial();
  check('已采集但无互动显示真实零值', state.values.every(value => value === '0'), state);
  await page.eval('renderOpsSocial(undefined);true');
  state = await readSocial();
  check('旧服务缺少统计显示未知并说明原因', state.values.every(value => value === '—') && state.text.includes('未提供'), state);
  await page.eval('renderOpsSocial({roomChatMessages:7});true');
  state = await readSocial();
  check('部分缺失指标不冒充零值', state.values.join('|') === '7|—|—' && state.text.includes('缺少'), state);
  await page.eval('renderOpsSocial({roomChatMessages:"<img src=x onerror=window.__socialXss=1>",duelInvites:-1,duelStarts:1.5});true');
  state = await readSocial();
  check('异常指标不会注入DOM或显示无效数量', !state.unsafe && state.values.every(value => value === '—') && !await page.eval('!!window.__socialXss'), state);
  await page.eval('renderOpsSocial(' + JSON.stringify(actualSocial) + ');document.getElementById("ops-social").scrollIntoView({block:"center"});true');
  await page.shot('ops-social-desktop');

  await page.viewport(390);
  await sleep(200);
  const mobile = await page.eval('(()=>{const w=document.getElementById("ops-visit-retention");return {text:w.textContent,overflow:document.documentElement.scrollWidth>innerWidth+1,right:document.querySelector(".admin-box").getBoundingClientRect().right,width:innerWidth};})()');
  check('390px 手机端表格可读且页面不横向溢出', !mobile.overflow && mobile.right <= mobile.width + 1 && mobile.text.includes('大厅访客'), mobile);
  check('390px 手机端保留完整 cohort 行', (mobile.text.match(/\d{2}-\d{2}/g) || []).length >= 14, mobile);
  await page.eval('document.getElementById("ops-visit-retention").scrollIntoView({block:"center"});true');
  await page.shot('ops-retention-mobile');
  await page.eval('renderOpsSocial({roomChatMessages:Number.MAX_SAFE_INTEGER,duelInvites:12,duelStarts:9});document.getElementById("ops-social").scrollIntoView({block:"center"});true');
  const compact = await page.eval('(()=>{const e=document.getElementById("ops-social"),r=e.getBoundingClientRect();return {right:r.right,width:innerWidth,overflow:e.scrollWidth>e.clientWidth+1,values:[...e.querySelectorAll(".ops-card-value")].map(x=>({scroll:x.scrollWidth,width:x.clientWidth})),note:document.getElementById("ops-social-note").textContent};})()');
  check('390px 社交卡片含大数值无溢出且保留说明', compact.right <= compact.width + 1 && !compact.overflow && compact.values.every(value => value.scroll <= value.width + 1) && compact.note.includes('转化率'), compact);
  await page.eval('renderOpsSocial(' + JSON.stringify(actualSocial) + ');true');
  await page.shot('ops-social-mobile');

  // 举报人离开对局后，仍能在大厅查看本人提交的记录和最新处理状态。
  await page.viewport(1280);
  await page.eval('closeAdmin();true');
  const targetIdentity = await guest();
  const targetPage = await browser.page(targetIdentity.token);
  await targetPage.login('举报对象');
  await page.click('button[onclick="createRoom()"]');
  await until(() => page.eval('gameState==="WAITING"&&!!roomId'), '举报状态验证创建房间');
  const reportRoom = await page.eval('roomId');
  await targetPage.eval('document.getElementById("join-code").value=' + JSON.stringify(reportRoom.replace(/^ROOM-/, '')) + ';joinByCode();');
  await until(async () => await page.eval('gameState==="PLAYING"') && await targetPage.eval('gameState==="PLAYING"'), '举报验证对局开局');
  const targetPlayerId = await page.eval('Object.values(players).find(p=>p.name==="举报对象")?.id');
  check('真实对局中可打开举报表单', !!targetPlayerId && await page.eval('document.getElementById("report-btn").getClientRects().length>0'));
  await page.click('#report-btn');
  await page.eval('document.getElementById("report-target").value=' + JSON.stringify(targetPlayerId)
    + ';document.getElementById("report-reason").value="0";document.getElementById("report-detail").value="玩家举报状态闭环验证";true');
  await page.click('button[onclick="submitReport()"]');
  await until(() => page.eval('document.getElementById("report-hint").textContent.includes("举报已提交")'), '服务端确认收到举报');
  const reporterToken = await page.eval('guestToken');
  const targetToken = await targetPage.eval('guestToken');
  let mine;
  await until(async () => {
    mine = await api('/api/moderation/reports/mine?limit=20', { headers: { Authorization: 'Bearer ' + reporterToken } });
    return mine.reports.some(r => r.detail === '玩家举报状态闭环验证');
  }, '举报记录可查询');
  const report = mine.reports.find(r => r.detail === '玩家举报状态闭环验证');
  check('真实举报 API 返回数字毫秒时间戳', typeof report?.createdAt === 'number' && Number.isFinite(report.createdAt), report?.createdAt);
  check('真实举报进入本人记录且隐藏身份编号', report && report.targetName === '举报对象'
    && report.targetId === undefined && report.reporterId === undefined
    && !JSON.stringify(report).includes(targetIdentity.id) && !JSON.stringify(report).includes(identity.id), report);
  const otherMine = await api('/api/moderation/reports/mine?limit=20', { headers: { Authorization: 'Bearer ' + targetToken } });
  check('另一身份无法读取该举报记录', !otherMine.reports.some(r => r.id === report.id), otherMine.reports);

  await page.eval('leaveRoom();true');
  await targetPage.eval('leaveRoom();true');
  await until(() => page.eval('gameState==="LOBBY"'), '举报双方回到大厅');
  await page.click('#my-reports-entry');
  await until(() => page.eval('document.getElementById("my-reports-list").textContent.includes("待运营核实")&&!document.getElementById("my-reports-refresh").disabled'), '本人看到待处理状态');
  const reportTime = await page.eval('(()=>{const row=[...document.querySelectorAll("#my-reports-list .my-report-row")].find(r=>r.querySelector(".my-report-detail")?.textContent==="玩家举报状态闭环验证");return {actual:row?.querySelector("time")?.textContent,expected:new Date(' + JSON.stringify(report.createdAt) + ').toLocaleString()};})()');
  check('真实举报时间精确显示 API 毫秒值对应的本地时间', reportTime.actual === reportTime.expected, reportTime);
  check('举报对话框声明模态语义与说明状态', await page.eval('(()=>{const d=document.getElementById("my-reports-modal");return d.getAttribute("role")==="dialog"&&d.getAttribute("aria-modal")==="true"&&d.getAttribute("aria-describedby")==="my-reports-status";})()'));
  check('打开举报对话框后焦点移到标题', await page.eval('document.activeElement.id==="my-reports-title"'));
  check('弹窗内部滚动不会带动背景页面', await page.eval('getComputedStyle(document.querySelector(".my-reports-box")).overscrollBehaviorY==="contain"'));
  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, modifiers: 8 });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, modifiers: 8 });
  check('Shift+Tab 从标题移到对话框末个按钮', await page.eval('document.activeElement.id==="my-reports-refresh"'));
  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
  check('Tab 从末个按钮循环到首个按钮', await page.eval('document.activeElement.matches("#my-reports-modal button")&&document.activeElement.id!=="my-reports-refresh"'));
  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, modifiers: 8 });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, modifiers: 8 });
  check('Shift+Tab 从首个按钮循环到末个按钮', await page.eval('document.activeElement.id==="my-reports-refresh"'));
  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
  check('Tab 从末个按钮循环到首个按钮', await page.eval('document.activeElement.matches("#my-reports-modal button")&&document.activeElement.id!=="my-reports-refresh"'));
  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  check('Escape 关闭举报对话框并把焦点还给入口', await page.eval('!document.getElementById("my-reports-modal").classList.contains("show")&&document.activeElement.id==="my-reports-entry"'));
  await page.click('#my-reports-entry');
  await until(() => page.eval('document.getElementById("my-reports-list").textContent.includes("待运营核实")&&!document.getElementById("my-reports-refresh").disabled'), '重新打开举报记录');
  check('大厅展示本人举报对象、原因和待处理状态', await page.eval('(()=>{const t=document.getElementById("my-reports-list").textContent;return t.includes("举报对象")&&t.includes("辱骂")&&t.includes("待运营核实")&&t.includes("玩家举报状态闭环验证");})()'));
  check('玩家举报视图不显示任何身份编号', await page.eval('(()=>{const h=document.getElementById("my-reports-list").innerHTML;return !h.includes(' + JSON.stringify(identity.id) + ')&&!h.includes(' + JSON.stringify(targetIdentity.id) + ');})()'));

  const dismiss = await api('/api/admin/moderation/reports/' + encodeURIComponent(report.id) + '/dismiss', {
    method: 'POST', headers: { 'X-Admin-Token': 'smoke-admin-token', 'Content-Type': 'application/json' },
    body: JSON.stringify({ note: '证据不足' })
  });
  check('管理员完成举报处置', dismiss.message === '已忽略该举报', dismiss);
  await page.click('#my-reports-refresh');
  await until(() => page.eval('document.getElementById("my-reports-list").textContent.includes("证据不足")'), '刷新后读到管理员处理结果');
  check('刷新后展示已处理状态与处理说明', await page.eval('(()=>{const t=document.getElementById("my-reports-list").textContent;return t.includes("已处理")&&t.includes("证据不足");})()'));

  await page.eval('renderMyReports({reports:[{targetName:"<img src=x onerror=window.__reportXss=1>",reason:"other",createdAt:"bad",detail:"<script>window.__reportXss=2</script>",handled:true,handledNote:"<svg onload=window.__reportXss=3>"}]});true');
  check('恶意举报字段按文本展示而不注入页面', await page.eval('!document.getElementById("my-reports-list").querySelector("img,script,svg")&&!window.__reportXss'));

  // Renderer fixtures are separate from the real API/DOM assertion above.
  // Keep their expectations in the browser's own locale and time zone.
  const timestampFixtures = await page.eval('(()=>{const cases=['
    + '{label:"数字零毫秒",value:0,expected:new Date(0).toLocaleString()},'
    + '{label:"数字毫秒",value:1700000000000,expected:new Date(1700000000000).toLocaleString()},'
    + '{label:"ISO 字符串",value:"2026-12-05T16:00:00.000Z",expected:new Date("2026-12-05T16:00:00.000Z").toLocaleString()},'
    + '{label:"null",value:null},{label:"缺失字段",missing:true},{label:"undefined",value:undefined},'
    + '{label:"无效字符串",value:"bad"},{label:"空字符串",value:""},{label:"空白字符串",value:"   "},'
    + '{label:"布尔值 false",value:false},{label:"布尔值 true",value:true},{label:"数组",value:[]},{label:"对象",value:{}},'
    + '{label:"NaN",value:NaN},{label:"Infinity",value:Infinity},{label:"超出日期范围的数字",value:8640000000000001}'
    + '];return cases.map(test=>{const row={targetName:"时间边界",reason:"other"};if(!test.missing)row.createdAt=test.value;renderMyReports({reports:[row]});return {label:test.label,actual:document.querySelector("#my-reports-list time")?.textContent,expected:test.expected??"时间未知"};});})()');
  for (const fixture of timestampFixtures)
    check('举报时间渲染模拟边界：' + fixture.label, fixture.actual === fixture.expected, fixture);

  await page.click('#my-reports-refresh');
  await until(() => page.eval('document.getElementById("my-reports-list").textContent.includes("证据不足")'), '恢复服务端举报状态');
  await page.viewport(390);
  const reportMobile = await page.eval('(()=>{const box=document.querySelector(".my-reports-box"),refresh=document.getElementById("my-reports-refresh"),r=box.getBoundingClientRect();return {overflow:document.documentElement.scrollWidth>innerWidth+1,right:r.right,width:innerWidth,refreshHeight:refresh.getBoundingClientRect().height};})()');
  check('390px 举报记录页面无横向溢出且刷新按钮便于触控', !reportMobile.overflow && reportMobile.right <= reportMobile.width + 1 && reportMobile.refreshHeight >= 44, reportMobile);
  await page.shot('my-reports-mobile');
});

// Real identity stats and persisted replay first; controlled HTTP failures and
// races afterward. Mocked payloads do not stand in for backend scoring tests.
import { withGameBrowser, until } from './lib/browser-harness.mjs';

await withGameBrowser('ui-history', async ({ browser, ws, api, guest, check }) => {
  const peers = [];
  async function peer(name) {
    const identity = await guest(), socket = new WebSocket(ws), messages = [];
    const client = { identity, socket, messages, name, send: data => socket.send(JSON.stringify(data)) }; peers.push(client);
    socket.onmessage = event => messages.push(JSON.parse(String(event.data)));
    await new Promise((ok, bad) => { socket.onopen = ok; socket.onerror = bad; }); return client;
  }
  let winner;
  try {
    const a = await peer('战绩甲'), b = await peer('战绩乙');
    a.send({ type: 'JOIN', gameType: 'GOMOKU', playerName: a.name, guestToken: a.identity.token, createRoom: true, playerCount: 2 });
    await until(() => a.messages.some(m => m.type === 'WAITING' && m.sessionId), '房主会话确认');
    b.send({ type: 'JOIN', gameType: 'GOMOKU', playerName: b.name, guestToken: b.identity.token, roomId: a.messages.find(m => m.roomId).roomId });
    await until(() => peers.every(p => p.messages.some(m => m.type === 'GAME_START')), '双方真实开局');
    winner = a.messages.find(m => m.type === 'GAME_START').stone === 1 ? a : b;
    const loser = winner === a ? b : a;
    for (let seq = 1; seq <= 9; seq++) {
      (seq % 2 ? winner : loser).send({ type: 'MOVE', row: seq % 2 ? 7 : 0, col: seq % 2 ? 7 + (seq - 1) / 2 : seq - 2, moveSeq: seq });
      await until(() => peers.every(p => p.messages.some(m => m.type === 'GAME_MOVE' && m.moveSeq === seq)), '实际落子 ' + seq);
    }
    await until(() => peers.every(p => p.messages.some(m => m.type === 'GAME_OVER')), '自然九手终局');
    check('独立身份自然完局且服务端无协议错误', peers.every(p => !p.messages.some(m => m.type === 'ERROR')));
    peers.forEach(p => p.send({ type: 'LEAVE' }));
  } finally { peers.forEach(p => p.socket.close()); }
  const actual = await api('/api/me/stats?gameType=GOMOKU', { headers: { Authorization: 'Bearer ' + winner.identity.token } });
  check('真实个人接口累计一胜且计分与休闲口径正确', actual.wins === 1 && actual.losses === 0 && actual.total === 1 && actual.rankedTotal === 1 && actual.casualTotal === 0);

  const page = await browser.page(winner.identity.token); await page.login(winner.name);
  const state = prefix => page.eval('document.getElementById(' + JSON.stringify(prefix === 'my-stats' ? prefix : prefix + '-list') + ').dataset.loadState');
  const ready = async (prefix, expected) => {
    await until(() => page.eval('document.getElementById(' + JSON.stringify(prefix === 'my-stats' ? prefix : prefix + '-list') + ').getAttribute("aria-busy")==="false"'), prefix + '结束加载', 17000);
    if (expected) check(prefix + '状态为' + expected, await state(prefix) === expected);
  };
  const bothReady = () => Promise.all([ready('my-stats'), ready('recent-games')]);
  const pick = type => page.eval('document.getElementById("lb-game-select").value=' + JSON.stringify(type) + ';document.getElementById("lb-game-select").dispatchEvent(new Event("change",{bubbles:true}));true');
  const value = id => page.eval('document.getElementById(' + JSON.stringify(id) + ').textContent');
  await bothReady();
  check('个人战绩呈现真实一胜与胜率', await value('my-win') === '1' && await value('my-rate') === '100%' && await state('my-stats') === 'success');
  check('明确区分当前身份累计与全站公开对局', await page.eval('document.querySelector(".stats-panel .history-scope").textContent.includes("当前身份")&&document.querySelector(".record-panel .history-scope").textContent.includes("全站公开")'));
  check('真实公开对局行是带复盘说明的原生按钮', await page.eval('document.querySelectorAll("#recent-games-list button.record-row").length===1&&document.querySelector("#recent-games-list .record-row").getAttribute("aria-label").includes("9 手")'));
  for (const key of [['Enter', 'Enter', 13], [' ', 'Space', 32]]) {
    await page.eval('document.querySelector("#recent-games-list .record-row").focus()'); await page.key(...key);
    await until(() => page.eval('document.getElementById("replay-modal").classList.contains("show")&&rmMoves.length===9'
      + '&&document.getElementById("rm-title").textContent.includes("五子棋")&&!document.getElementById("rm-content").hidden'), '原生按键打开持久化复盘');
    check('复盘可用' + key[1] + '打开真实九手棋谱', (await value('rm-title')).includes('五子棋'));
    await page.click('#replay-modal button[onclick="closeRecordReplay()"]');
  }
  await page.click('#my-stats-refresh'); await page.click('#recent-games-refresh'); await bothReady();
  check('手动刷新仍读取真实本人资产与公开记录', await value('my-win') === '1' && await state('recent-games') === 'success');
  await pick('CARD'); await bothReady();
  check('合法零战绩显示零且与加载失败不同', await value('my-win') === '0' && await state('my-stats') === 'empty' && await page.eval('document.getElementById("my-stats-retry").hidden'));
  await page.eval('document.getElementById("recent-deck-select").value="AGGRO";document.getElementById("recent-deck-select").dispatchEvent(new Event("change",{bubbles:true}));true'); await ready('recent-games');
  check('真实空套牌筛选有明确玩法与套牌说明', (await value('recent-games-list')).includes('快攻套牌暂无对局记录') && await state('recent-games') === 'empty');
  await pick('GOMOKU'); await bothReady();

  await page.eval('window.__historyNativeFetch=window.fetch;window.__historyPending=[];window.fetch=function(input,options={}){const url=String(input);'
    + 'if(!url.startsWith("/api/me/stats?")&&!url.startsWith("/api/games?limit=15")&&!url.startsWith("/api/stats/player/"))return window.__historyNativeFetch(input,options);'
    + 'return new Promise((resolve,reject)=>{const p={url,headers:options.headers,signal:options.signal,done:false,finish(body,status=200,raw=false){p.done=true;resolve(new Response(raw?body:JSON.stringify(body),{status,headers:{"Content-Type":"application/json"}}));},fail(){p.done=true;reject(new TypeError("controlled network failure"));}};window.__historyPending.push(p);});};');
  const pending = async part => {
    const quoted = JSON.stringify(part);
    await until(() => page.eval('window.__historyPending.some(p=>!p.done&&!p.signal?.aborted&&p.url.includes(' + quoted + '))'), '受控请求 ' + part);
    return page.eval('window.__historyPending.map((p,i)=>({p,i})).find(({p})=>!p.done&&!p.signal?.aborted&&p.url.includes(' + quoted + ')).i');
  };
  const release = (id, body, status = 200, raw = false) => page.eval('window.__historyPending[' + id + '].finish(' + JSON.stringify(body) + ',' + status + ',' + raw + ');true');
  const refresh = () => page.eval('loadMyStats(true);loadRecentGames(true);true');
  const stats = (wins = 2) => ({ wins, losses: 1, draws: 0, total: wins + 1, winRate: Math.round(wins * 1000 / (wins + 1)) / 10, rankedTotal: 1, casualTotal: wins, elo: 1220 });
  const zero = { wins: 0, losses: 0, draws: 0, total: 0, winRate: 0, rankedTotal: 0, casualTotal: 0, elo: 0 };
  const record = (name, type = 'GOMOKU') => ({ id: 'fixture-' + name, gameType: type, participants: [{ name }], moveCount: 9, endedAt: Date.now(), ranked: false });
  const resolveBoth = async (s, list) => { await release(await pending('/api/me/stats?'), s); await release(await pending('/api/games?'), list); await bothReady(); };

  await refresh(); const dedupStats = await pending('/api/me/stats?'), dedupRecords = await pending('/api/games?');
  await page.eval('loadMyStats();loadMyStats();loadRecentGames();loadRecentGames();true');
  check('相同上下文自动刷新去重且保留成功数据', await page.eval('window.__historyPending.filter(p=>!p.done&&!p.signal?.aborted).length===2&&document.getElementById("my-win").textContent==="1"&&document.getElementById("my-stats-refresh").disabled&&document.getElementById("recent-games-refresh").disabled'));
  await release(dedupStats, { error: 'unavailable' }, 503); await release(dedupRecords, { error: 'unavailable' }, 503); await bothReady();
  check('HTTP失败不会把本人战绩归零或清空成功记录', await value('my-win') === '1' && await state('my-stats') === 'error' && await state('recent-games') === 'error'
    && (await value('my-stats-status')).includes('上次成功数据') && (await value('recent-games-status')).includes('上次成功数据'));
  await page.eval('document.getElementById("my-stats-retry").focus()'); await page.key('Enter', 'Enter', 13); await page.click('#recent-games-retry');
  await resolveBoth({ error: 'not stats' }, { error: 'not a list' });
  check('200错误结构显示失败而不是零战绩或空列表', await state('my-stats') === 'error' && await state('recent-games') === 'error' && await value('my-win') === '1');
  await refresh(); await release(await pending('/api/me/stats?'), '{invalid-json', 200, true); await release(await pending('/api/games?'), '{invalid-json', 200, true); await bothReady();
  check('无效JSON解析失败仍可重试', await page.eval('!document.getElementById("my-stats-retry").hidden&&!document.getElementById("recent-games-retry").hidden'));
  await refresh(); await resolveBoth(stats(), []);
  check('重试成功恢复真实区分的非零战绩与合法空列表', await value('my-win') === '2' && await state('my-stats') === 'success' && await state('recent-games') === 'empty'
    && await page.eval('document.getElementById("my-stats-retry").hidden&&document.getElementById("recent-games-retry").hidden'));
  await refresh(); await resolveBoth({ ...stats(), wins: -1 }, [null]);
  check('负数战绩与损坏记录行均被拒绝且不破坏上次成功数据', await state('my-stats') === 'error' && await state('recent-games') === 'error' && await value('my-win') === '2');
  await refresh(); await resolveBoth({ ...stats(), total: 99 }, [record('错误玩法记录', 'CARD')]);
  check('不一致的战绩合计和不匹配的记录玩法均拒绝', await state('my-stats') === 'error' && await state('recent-games') === 'error' && await value('my-win') === '2');
  await refresh(); await page.eval('window.__historyPending.filter(p=>!p.done&&!p.signal?.aborted).forEach(p=>p.fail());true'); await bothReady();
  check('网络异常退出加载且两处刷新按钮可继续操作', await page.eval('!document.getElementById("my-stats-refresh").disabled&&!document.getElementById("recent-games-refresh").disabled') && await state('my-stats') === 'error' && await state('recent-games') === 'error');

  await pick('UNO');
  await release(await pending('/api/me/stats?'), {}, 503); await release(await pending('/api/games?'), {}, 503); await bothReady();
  check('新上下文首次失败不冒充空数据或保留其他玩法成功数据', await value('my-win') === '—' && !(await value('my-stats-status')).includes('上次成功')
    && (await value('recent-games-list')).includes('暂时无法获取') && !(await value('recent-games-status')).includes('上次成功'));
  await page.viewport(320);
  for (const selector of ['stats', 'record']) {
    await page.eval('document.querySelector(' + JSON.stringify('.' + selector + '-panel') + ').scrollIntoView({block:"start"})'); await page.shot(selector + '-error-320');
  }
  await page.viewport(1280); await pick('GOMOKU'); await resolveBoth(stats(), [record('返回玩法当前记录')]);

  await refresh(); const oldStats = await pending('/api/me/stats?'), oldRecords = await pending('/api/games?');
  await pick('CARD'); const cardStats = await pending('/api/me/stats?gameType=CARD');
  check('切换玩法立即清掉旧个人值和旧公开记录', await value('my-win') === '—' && (await value('recent-games-list')).includes('正在获取'));
  await page.eval('onRecentDeckChange("AGGRO");true'); const aggro = await pending('&deck=AGGRO');
  await page.eval('onRecentDeckChange("CONTROL");true'); const control = await pending('&deck=CONTROL');
  await release(cardStats, stats(5)); await release(control, [record('当前控制套牌', 'CARD')]); await bothReady();
  await release(oldStats, stats(999)); await release(oldRecords, [record('旧五子棋')]); await release(aggro, [record('旧快攻套牌', 'CARD')]);
  check('玩法与套牌迟到响应不能覆盖当前上下文', await value('my-win') === '5' && (await value('recent-games-list')).includes('当前控制套牌') && !(await value('recent-games-list')).includes('旧'));
  check('切换实际触发旧请求取消', await page.eval('window.__historyPending[' + oldStats + '].signal.aborted&&window.__historyPending[' + oldRecords + '].signal.aborted&&window.__historyPending[' + aggro + '].signal.aborted'));
  await refresh(); const olderStats = await pending('/api/me/stats?'), olderRecords = await pending('/api/games?');
  await refresh(); await resolveBoth(stats(7), [record('同筛选最新', 'CARD')]);
  await release(olderStats, stats(888)); await release(olderRecords, [record('同筛选旧结果', 'CARD')]);
  check('相同筛选强制刷新仍只接纳最新请求', await value('my-win') === '7' && (await value('recent-games-list')).includes('同筛选最新') && !(await value('recent-games-list')).includes('旧结果'));

  await refresh(); const beforeReturnStats = await pending('/api/me/stats?'), beforeReturnRecords = await pending('/api/games?');
  await page.eval('showLobby();true'); const returnedStats = await pending('/api/me/stats?'), returnedRecords = await pending('/api/games?');
  check('返回大厅会取代赛前在途请求而不是复用旧快照', beforeReturnStats !== returnedStats && beforeReturnRecords !== returnedRecords
    && await page.eval('window.__historyPending[' + beforeReturnStats + '].signal.aborted&&window.__historyPending[' + beforeReturnRecords + '].signal.aborted'));
  await release(beforeReturnStats, stats(555)); await release(beforeReturnRecords, [record('赛前旧快照', 'CARD')]);
  await release(returnedStats, stats(6)); await release(returnedRecords, [record('赛后新快照', 'CARD')]); await bothReady();
  check('返回大厅后展示新战绩与记录且忽略赛前迟到结果', await value('my-win') === '6' && (await value('recent-games-list')).includes('赛后新快照') && !(await value('recent-games-list')).includes('赛前旧'));

  const other = await guest();
  await page.eval('loadMyStats(true);true'); const oldIdentity = await pending('/api/me/stats?');
  await page.eval('guestToken=' + JSON.stringify(other.token) + ';loadMyStats();true'); const newIdentity = await pending('/api/me/stats?');
  check('切换凭证立即清掉前一身份资产且新请求携新凭证', await value('my-win') === '—' && await page.eval('window.__historyPending[' + newIdentity + '].headers.Authorization==="Bearer "+guestToken'));
  await release(newIdentity, zero); await release(oldIdentity, stats(999)); await ready('my-stats');
  check('旧身份迟到响应不能把资产写到新身份', await value('my-win') === '0' && await state('my-stats') === 'empty');
  for (const status of [401, 403]) {
    await page.eval('loadMyStats(true);true'); await release(await pending('/api/me/stats?'), stats(3)); await ready('my-stats');
    await page.eval('loadMyStats(true);true'); await release(await pending('/api/me/stats?'), {}, status); await ready('my-stats');
    check(status + '清掉无权继续显示的成功个人资产', await value('my-win') === '—' && (await value('my-stats-status')).includes('身份已失效') && await state('my-stats') === 'error');
  }
  await page.eval('guestToken=' + JSON.stringify(winner.identity.token) + ';true');
  await refresh(); await resolveBoth(stats(4), [record('超时前成功数据', 'CARD')]);
  await refresh(); const timeoutStats = await pending('/api/me/stats?'), timeoutRecords = await pending('/api/games?');
  await bothReady();
  check('实际12秒超时即使fetch不响应取消也会结束加载', await state('my-stats') === 'error' && await state('recent-games') === 'error'
    && (await value('my-stats-status')).includes('超时') && (await value('recent-games-status')).includes('超时')
    && await page.eval('window.__historyPending[' + timeoutStats + '].signal.aborted&&window.__historyPending[' + timeoutRecords + '].signal.aborted'));
  await release(timeoutStats, stats(777)); await release(timeoutRecords, [record('超时后迟到数据', 'CARD')]);
  check('超时后的迟到成功不会覆盖已提示的状态', await value('my-win') === '4' && !(await value('recent-games-list')).includes('超时后迟到'));

  const textPayload = '<img src=x onerror=alert(1)>', unsafe = record(textPayload, 'CARD');
  unsafe.id = "id');alert(1);//"; unsafe.winnerName = textPayload; unsafe.participants[0].deckLabel = '<script>bad()</script>';
  await refresh(); await resolveBoth(stats(), [unsafe]);
  check('姓名胜者套牌均按文本渲染且没有内联事件属性', await page.eval('!document.querySelector("#recent-games-list img,#recent-games-list script")&&!document.querySelector("#recent-games-list .record-row").hasAttribute("onclick")') && (await value('recent-games-list')).includes(textPayload));
  await page.eval('window.__historyReplay=openRecordReplay;window.__clickedReplay=null;openRecordReplay=(id,type)=>{window.__clickedReplay={id,type};};true');
  await page.click('#recent-games-list .record-row');
  check('特殊记录ID作为数据传递而不是执行脚本', await page.eval('window.__clickedReplay.id===' + JSON.stringify(unsafe.id) + '&&window.__clickedReplay.type==="CARD"'));
  await page.eval('openRecordReplay=window.__historyReplay;true');
  const ranked = { ...record('计分样例', 'CARD'), ranked: true }, ai = record('人机样例', 'CARD');
  ai.participants.push({ name: '电脑', ai: true });
  await refresh(); await resolveBoth(stats(), [ranked, ai, record('休闲样例', 'CARD')]);
  check('公开列表分别标注计分人机与真人休闲', await page.eval('JSON.stringify([...document.querySelectorAll("#recent-games-list .record-tag")].map(e=>e.textContent))===JSON.stringify(["计分","人机","休闲"])'));

  const fixtures = Array.from({ length: 15 }, (_, index) => ({ ...record('很长的公开参赛玩家昵称' + index, 'CARD'),
    participants: [{ name: '很长的公开参赛玩家昵称' + index, deckLabel: '自定义策略套牌' }, { name: '另一位公开对手昵称' + index, deckLabel: '控制' }] }));
  await refresh(); await resolveBoth(stats(), fixtures);
  for (const width of [1280, 390, 320]) {
    await page.viewport(width);
    const layout = await page.eval('(() => {const panels=[...document.querySelectorAll(".stats-panel,.record-panel")],list=document.getElementById("recent-games-list");return {page:document.documentElement.scrollWidth,overflow:panels.some(p=>p.scrollWidth>p.clientWidth+1),small:panels.flatMap(p=>[...p.querySelectorAll("button,select")]).filter(e=>e.getClientRects().length&&e.getBoundingClientRect().height<44).length,scroll:list.scrollHeight>list.clientHeight,overlap:[...list.querySelectorAll(".record-row-top")].some(r=>r.firstElementChild.getBoundingClientRect().right>r.lastElementChild.getBoundingClientRect().left)};})()');
    check(width + 'px战绩和长姓名列表无横向溢出或时间重叠', layout.page <= width + 1 && !layout.overflow && !layout.overlap, layout);
    check(width + 'px战绩控件至少44px且列表独立滚动', layout.small === 0 && layout.scroll, layout);
    for (const selector of ['stats', 'record']) {
      await page.eval('document.querySelector(' + JSON.stringify('.' + selector + '-panel') + ').scrollIntoView({block:"start"})'); await page.shot(selector + '-' + width);
    }
  }
  check('查询刷新与复盘操作没有发出JOIN或改变游玩选择', await page.eval('window.__joins.length===0&&selectedGameType==="GOMOKU"'));
  await page.eval('loadMyStats(true);true'); const logoutRequest = await pending('/api/me/stats?');
  await page.eval('clearAccountSession();loadMyStats();true'); await release(logoutRequest, stats(666));
  check('注销立即清空个人值并阻断迟到写入及昵称回退', await value('my-win') === '—' && await state('my-stats') === 'idle'
    && await page.eval('!window.__historyPending.some(p=>p.url.startsWith("/api/stats/player/"))&&guestToken===null'));
  await page.eval('window.fetch=window.__historyNativeFetch;guestToken=' + JSON.stringify(winner.identity.token) + ';true');
  await page.login(winner.name); await pick('GOMOKU'); await bothReady();
  check('恢复原生请求后仍读到真实身份一胜与原始对局', await value('my-win') === '1' && await state('my-stats') === 'success' && await page.eval('document.querySelectorAll("#recent-games-list .record-row").length===1'));
});

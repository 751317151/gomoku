// Actual ranked game + real REST-backed UI, followed by explicitly injected
// response races/failures. Fixtures verify rendering/lifecycle, not server scoring.
import { withGameBrowser, until, sleep } from './lib/browser-harness.mjs';
import { spawn } from 'node:child_process';
import { openSync, closeSync, readFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

await withGameBrowser('ui-leaderboard', async ({ browser, app, rest, ws, cdpPort, out, api, guest, check }) => {
  const sockets = [];
  async function client(identity, name) {
    const socket = new WebSocket(ws), messages = []; sockets.push(socket);
    socket.onmessage = event => messages.push(JSON.parse(String(event.data)));
    await new Promise((ok, bad) => { socket.onopen = ok; socket.onerror = bad; });
    return { socket, messages, identity, name, send: message => socket.send(JSON.stringify(message)) };
  }
  let winner;
  try {
    const a = await client(await guest(), '榜单甲'), b = await client(await guest(), '榜单乙');
    a.send({ type: 'JOIN', gameType: 'GOMOKU', playerName: a.name, guestToken: a.identity.token, createRoom: true, playerCount: 2 });
    await until(() => a.messages.some(m => m.type === 'WAITING' && m.sessionId), '房主会话确认');
    b.send({ type: 'JOIN', gameType: 'GOMOKU', playerName: b.name, guestToken: b.identity.token, roomId: a.messages.find(m => m.roomId).roomId });
    await until(() => [a, b].every(c => c.messages.some(m => m.type === 'GAME_START')), '真实双人开局');
    winner = a.messages.find(m => m.type === 'GAME_START').stone === 1 ? a : b;
    const loser = winner === a ? b : a;
    for (let seq = 1; seq <= 9; seq++) {
      const black = seq % 2 === 1, actor = black ? winner : loser;
      actor.send({ type: 'MOVE', row: black ? 7 : 0, col: black ? 7 + (seq - 1) / 2 : seq - 2, moveSeq: seq });
      await until(() => [a, b].every(c => c.messages.some(m => m.type === 'GAME_MOVE' && m.moveSeq === seq)), '真实第' + seq + '手广播');
    }
    await until(() => [a, b].every(c => c.messages.some(m => m.type === 'GAME_OVER')), '自然五连终局');
    check('自然完成真人计分对局而非伪造榜单资产', [a, b].every(c => !c.messages.some(m => m.type === 'ERROR')));
    for (const c of [a, b]) c.send({ type: 'LEAVE' });
  } finally { sockets.forEach(socket => socket.close()); }

  const elo = await api('/api/leaderboard?gameType=GOMOKU');
  check('真实ELO接口已有双方排名和公开名片码', elo.length === 2 && elo.every(p => Number.isFinite(p.elo) && /^[A-Z0-9]{8}$/.test(p.code)));
  const page = await browser.page(winner.identity.token); await page.login(winner.name);
  const ready = () => until(() => page.eval('document.getElementById("leaderboard-list").getAttribute("aria-busy")==="false"'), '榜单请求完成');
  const text = () => page.eval('document.getElementById("leaderboard-list").textContent');
  await ready();
  check('原生玩法选择器完整保留24种玩法与顺序', await page.eval('JSON.stringify([...document.getElementById("lb-game-select").options].map(o=>o.value))===JSON.stringify(Object.keys(GameModules))'));
  check('真实ELO榜展示接口中的名字与分数', await page.eval('document.querySelectorAll("#leaderboard-list .lb-row").length===2')
    && (await text()).includes(String(elo[0].elo)) && (await text()).includes(elo[0].name));
  check('三种榜单按钮可见且只有当前模式被按下', await page.eval('document.querySelectorAll("[data-lb-mode]").length===3&&document.querySelectorAll("[data-lb-mode][aria-pressed=true]").length===1'));
  await page.click('#leaderboard-list .lb-name-btn');
  await until(() => page.eval('document.getElementById("profile-modal").classList.contains("show")&&!!document.querySelector(".profile-stats")'), '真实榜单打开玩家名片');
  check('排名玩家名仍可打开真实名片', await page.eval('document.getElementById("profile-name").textContent===' + JSON.stringify(elo[0].name)));
  await page.key('Escape', 'Escape', 27);
  await page.click('[data-lb-mode="weekly"]'); await ready();
  const weekly = await api('/api/leaderboard/weekly?limit=10');
  check('真实周榜显示全部玩法口径与服务端数据', weekly.length === 2 && (await text()).includes(weekly[0].name)
    && await page.eval('document.getElementById("lb-context").textContent.includes("全部玩法")&&document.getElementById("lb-filter-hint").textContent.includes("下方战绩")'));
  const actualSeason = await api('/api/season?limit=10', { headers: { Authorization: 'Bearer ' + winner.identity.token } });
  check('真实赛季接口按自然胜局计3分', actualSeason.me.points === 3, actualSeason.me);
  await page.eval('document.querySelector("[data-lb-mode=season]").focus()'); await page.key('Enter', 'Enter', 13);
  await until(() => page.eval('leaderboardMode==="season"'), '键盘切到赛季模式'); await ready();
  const seasonView = await page.eval('({mode:leaderboardMode,hidden:document.getElementById("season-banner").hidden,banner:document.getElementById("season-banner").textContent,status:document.getElementById("lb-status").textContent})');
  check('键盘Enter进入真实赛季榜并显示本人3分', !seasonView.hidden && seasonView.banner.includes('3 分'), seasonView);
  await page.click('[data-lb-mode="elo"]'); await ready();
  await page.click('#lb-game-select'); await page.key('End', 'End', 35); await page.key('Enter', 'Enter', 13);
  await until(() => page.eval('selectedLbType===Object.keys(GameModules).at(-1)'), '键盘选择最后一种玩法'); await ready();
  check('原生选择器可用键盘选择而非挤压24个按钮', await page.eval('document.getElementById("lb-context").textContent.includes(GameModules[selectedLbType].name)&&!document.getElementById("lb-tabs")'));
  await page.click('#lb-game-select'); await page.key('Home', 'Home', 36); await page.key('Enter', 'Enter', 13); await ready();
  check('无计分数据使用明确空态且不是加载失败', (await text()).includes('暂无计分战绩') && await page.eval('document.getElementById("lb-retry").hidden'));
  const pick = async type => {
    await page.eval('document.getElementById("lb-game-select").value=' + JSON.stringify(type) + ';document.getElementById("lb-game-select").dispatchEvent(new Event("change",{bubbles:true}))');
  };
  await pick('GOMOKU'); await ready();
  await until(() => page.eval('document.getElementById("my-win").textContent==="1"'), '真实本人胜场');
  check('玩法选择同步标明个人战绩和最近对局上下文', await page.eval('document.getElementById("my-stats-title").textContent.includes("五子棋")&&document.getElementById("recent-games-title").textContent.includes("五子棋")'));
  await until(() => page.eval('document.querySelectorAll("#recent-games-list .record-row").length===1'), '真实自然终局记录展示');
  await page.click('#recent-games-list .record-row');
  await until(() => page.eval('document.getElementById("replay-modal").classList.contains("show")&&rmMoves.length===9'), '真实棋谱复盘');
  check('战绩玩法仍可打开自然完局的9手真实复盘', await page.eval('document.getElementById("rm-title").textContent.includes("五子棋")'));
  await page.click('#replay-modal button[onclick="closeRecordReplay()"]');

  // Deliberately ignore AbortSignal in delayed fixtures: generation checks must
  // protect the DOM even when cancellation loses the race with an old response.
  await page.eval('window.__realRankingFetch=window.fetch;window.__rankPending=[];window.__mockRecords=false;window.__honorAbort=false;'
    + 'window.fetch=function(input,options={}){const url=String(input);const rank=url.startsWith("/api/leaderboard")||url.startsWith("/api/season");'
    + 'if(!rank&&!(window.__mockRecords&&(url.startsWith("/api/me/stats?")||url.startsWith("/api/games?limit=15"))))return window.__realRankingFetch(input,options);'
    + 'return new Promise((resolve,reject)=>{const p={url,done:false,finish(body,status=200){p.done=true;resolve(new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json"}}));}};'
    + 'window.__rankPending.push(p);if(window.__honorAbort&&options.signal)options.signal.addEventListener("abort",()=>{p.done=true;reject(new DOMException("test timeout","AbortError"));},{once:true});});};');
  const pending = async (part, last = false) => {
    const match = JSON.stringify(part);
    await until(() => page.eval('window.__rankPending.some(p=>!p.done&&p.url.includes(' + match + '))'), '出现受控请求 ' + part);
    return page.eval('window.__rankPending.map((p,i)=>({i,...p})).filter(p=>!p.done&&p.url.includes(' + match + '))' + (last ? '.at(-1).i' : '[0].i'));
  };
  const release = (id, data, status = 200) => page.eval('window.__rankPending[' + id + '].finish(' + JSON.stringify(data) + ',' + status + ')');
  await page.eval('loadLeaderboard(true);true'); const oldElo = await pending('/api/leaderboard?');
  await page.click('[data-lb-mode="weekly"]'); const newWeekly = await pending('/weekly');
  await release(newWeekly, [{ name: '周榜新快照', wins: 2, games: 3 }]); await ready();
  await release(oldElo, [{ name: '过期ELO', elo: 9999 }]); await sleep(80);
  check('旧ELO迟到响应不会覆盖新周榜', (await text()).includes('周榜新快照') && !(await text()).includes('过期ELO'));
  await page.eval('loadLeaderboard(true);true'); const olderSame = await pending('/weekly');
  await page.eval('loadLeaderboard(true);true'); const newerSame = await pending('/weekly', true);
  await release(newerSame, [{ name: '同模式最新', wins: 3, games: 4 }]); await ready();
  await release(olderSame, [{ name: '同模式旧结果', wins: 999, games: 999 }]); await sleep(80);
  check('同一模式连续刷新也只接纳最新代次', (await text()).includes('同模式最新') && !(await text()).includes('同模式旧结果'));
  await page.click('[data-lb-mode="season"]');
  await release(await pending('/api/season?'), { label: '受控赛季', daysLeft: 2, me: { tier: '青铜', points: 3, tierProgress: 9999 }, leaderboard: [{ name: '赛季样例', tier: '青铜', points: 3 }] });
  const lateTitles = await pending('/history');
  check('赛季进度条限制在0到100范围', await page.eval('document.querySelector("#season-banner .season-bar-fill").style.width==="100%"'));
  await page.click('[data-lb-mode="elo"]'); await release(await pending('/api/leaderboard?'), [{ name: '最新ELO', elo: 1300 }]); await ready();
  await release(lateTitles, { history: [{ tier: '迟到称号', seasonId: '1900-01' }] }); await sleep(80);
  check('迟到赛季称号不能写入其他榜单', await page.eval('document.getElementById("season-banner").hidden&&!document.getElementById("season-banner").textContent.includes("迟到称号")') && (await text()).includes('最新ELO'));
  await page.click('[data-lb-mode="weekly"]'); await release(await pending('/weekly'), { error: 'test unavailable' }, 503); await ready();
  check('HTTP失败不伪装成暂无数据并提供重试', await page.eval('!document.getElementById("lb-retry").hidden&&document.getElementById("lb-status").textContent.includes("加载失败")') && !(await text()).includes('最新ELO'));
  await page.click('#lb-retry'); await release(await pending('/weekly'), { not: 'an array' }); await ready();
  check('错误响应结构显示失败而非空榜', await page.eval('!document.getElementById("lb-retry").hidden&&document.getElementById("lb-status").textContent.includes("失败")'));
  await page.click('#lb-retry'); await release(await pending('/weekly'), []); await ready();
  check('重试成功后空榜含明确口径并清除错误', (await text()).includes('本周暂无真人活跃数据') && await page.eval('document.getElementById("lb-retry").hidden'));
  await page.click('#lb-refresh'); await release(await pending('/weekly'), [{ name: '上次成功数据', wins: 2, games: 2 }]); await ready();
  await page.click('#lb-refresh'); await release(await pending('/weekly'), {}, 500); await ready();
  check('后台刷新失败保留成功数据并标注其状态', (await text()).includes('上次成功数据') && await page.eval('document.getElementById("lb-status").textContent.includes("上次成功数据")'));
  await page.eval('window.__honorAbort=true;loadLeaderboard(true);true');
  await until(() => page.eval('document.getElementById("lb-status").textContent.includes("加载超时")&&!document.getElementById("lb-retry").hidden'), '真实12秒超时反馈', 20000);
  check('请求超时退出加载状态并可重试', await page.eval('document.getElementById("leaderboard-list").getAttribute("aria-busy")==="false"&&!document.getElementById("lb-refresh").disabled'));
  await page.eval('window.__honorAbort=false');

  await page.click('[data-lb-mode="elo"]'); await release(await pending('/api/leaderboard?'), [{ name: '真实界面样例', elo: 1234 }]); await ready();
  await page.eval('window.__mockRecords=true;loadMyStats();loadRecentGames();true');
  const oldStats = await pending('/api/me/stats?'), oldRecords = await pending('/api/games?limit=15');
  await pick('CARD'); const oldCardStats = await pending('/api/me/stats?gameType=CARD');
  await page.eval('document.getElementById("recent-deck-select").value="AGGRO";document.getElementById("recent-deck-select").dispatchEvent(new Event("change",{bubbles:true}))');
  // Existing deck selector uses an onchange attribute, so dispatching change
  // exercises its production handler rather than calling the loader directly.
  const oldCardRecords = await pending('&deck=AGGRO');
  await pick('UNO');
  await release(await pending('/api/me/stats?gameType=UNO'), { wins: 2, losses: 1, draws: 0, total: 3, winRate: 66.7, elo: 0, rankedTotal: 0, casualTotal: 3 });
  await release(await pending('/api/games?limit=15&gameType=UNO'), [{ id: 'fixture-uno', gameType: 'UNO', participants: [{ name: 'UNO当前记录' }], moveCount: 2, endedAt: Date.now() }]);
  await until(() => page.eval('document.getElementById("my-win").textContent==="2"&&document.getElementById("recent-games-list").textContent.includes("UNO当前记录")'), '新玩法战绩与记录');
  await release(oldStats, { wins: 999 }); await release(oldCardStats, { wins: 888 });
  await release(oldRecords, [{ id: 'old', gameType: 'GOMOKU', participants: [{ name: '旧五子棋记录' }] }]);
  await release(oldCardRecords, [{ id: 'old-card', gameType: 'CARD', participants: [{ name: '旧卡牌记录' }] }]);
  await page.eval('window.__rankPending.filter(p=>!p.done).forEach(p=>p.finish([]))'); await ready();
  check('切换玩法后旧个人战绩和套牌记录均不能串入新上下文', await page.eval('document.getElementById("my-win").textContent==="2"&&document.getElementById("recent-games-list").textContent.includes("UNO当前记录")&&!document.getElementById("recent-games-list").textContent.includes("旧")&&selectedRecordDeck===""&&document.getElementById("recent-deck-filter").style.display==="none"'));
  check('排行榜操作没有选择游戏或发出JOIN', await page.eval('selectedGameType==="GOMOKU"&&window.__joins.length===0'));
  const malicious = '<img src=x onerror=alert(1)>', badCode = "ABCDEFGH');alert(1);//";
  await page.eval('loadLeaderboard(true);true'); await release(await pending('/api/leaderboard?'), [{ name: malicious, code: badCode, elo: 1234 }]); await ready();
  check('榜单姓名按文本渲染且非法名片码不可执行', (await text()).includes(malicious) && await page.eval('!document.querySelector("#leaderboard-list img,#leaderboard-list button")'));
  await page.eval('loadLeaderboard(true);true'); await release(await pending('/api/leaderboard?'), [{ name: '无效编码样例', code: 'OOOOOOOO', elo: 1234 }]); await ready();
  check('不符合公开好友码字母表的值不生成名片按钮', await page.eval('!document.querySelector("#leaderboard-list .lb-name-btn")'));

  const fixtures = Array.from({ length: 20 }, (_, index) => ({ name: '用于检查换行的很长玩家昵称' + index, code: elo[0].code, elo: 1300 - index }));
  await page.eval('loadLeaderboard(true);true'); await release(await pending('/api/leaderboard?'), fixtures); await ready();
  for (const width of [1280, 390, 320]) {
    await page.viewport(width); await page.eval('document.querySelector(".leaderboard-panel").scrollIntoView({block:"start"})');
    const layout = await page.eval('(() => {const p=document.querySelector(".leaderboard-panel"),r=p.getBoundingClientRect(),list=document.getElementById("leaderboard-list");return {vw:innerWidth,page:document.documentElement.scrollWidth,left:r.left,right:r.right,internal:list.scrollWidth>list.clientWidth+1,scrolls:list.scrollHeight>list.clientHeight,small:[...p.querySelectorAll("button,select")].filter(e=>e.getClientRects().length&&e.getBoundingClientRect().height<44).map(e=>e.id||e.className),overlap:[...p.querySelectorAll(".lb-row")].some(row=>{const name=row.querySelector(".lb-name").getBoundingClientRect(),score=row.querySelector(".lb-elo").getBoundingClientRect();return name.right>score.left;})};})()');
    check(width + 'px榜单页面与长姓名均不溢出或压住分数', layout.left >= 0 && layout.right <= width + 1 && layout.page <= width + 1 && !layout.internal && !layout.overlap, layout);
    check(width + 'px所有榜单控件达到44px且结果独立滚动', layout.small.length === 0 && layout.scrolls, layout);
    await page.shot('leaderboard-' + width);
  }
  await page.eval('window.fetch=window.__realRankingFetch;window.__mockRecords=false;loadLeaderboard(true);loadMyStats();loadRecentGames();true'); await ready();
  check('解除受控响应后恢复真实服务端空榜', (await text()).includes('暂无计分战绩'));
  if (process.env.RUN_RELATED === '1') {
    mkdirSync(join(out, 'related'), { recursive: true });
    for (const script of ['smoke-ui-season.mjs', 'smoke-ui-game-library.mjs']) {
      const file = join(out, script + '.log'), fd = openSync(file, 'w');
      try {
        const child = spawn(process.execPath, [fileURLToPath(new URL(script, import.meta.url))], {
          cwd: process.cwd(), windowsHide: true, stdio: ['ignore', fd, fd],
          env: { ...process.env, APP_URL: app, REST_URL: rest, WS_URL: ws, CDP_PORT: String(cdpPort), OUT_DIR: join(out, 'related'), RUN_RULES: '1' }
        });
        const code = await new Promise((ok, bad) => { child.once('error', bad); child.once('exit', ok); });
        console.log(readFileSync(file, 'utf8').trim()); check('既有浏览器回归 ' + script, code === 0);
      } finally { closeSync(fd); }
    }
  }
});

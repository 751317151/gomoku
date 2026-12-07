// Run the Doudizhu UI and real redeal regressions with an isolated packaged service.
import { spawn } from 'node:child_process';
import { openSync, closeSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { withGameBrowser } from './lib/browser-harness.mjs';

await withGameBrowser('ui-doudizhu', async ({ app, rest, ws, cdpPort, out, check }) => {
  const log = join(out, 'suite.log'), fd = openSync(log, 'w');
  let child, timer;
  try {
    child = spawn(process.execPath, [fileURLToPath(new URL('./smoke-ui-doudizhu.mjs', import.meta.url))], {
      windowsHide: true,
      stdio: ['ignore', fd, fd],
      env: { ...process.env, APP_URL: app, REST_URL: rest, WS_URL: ws,
        CDP_PORT: String(cdpPort), OUT_DIR: join(out, 'shots') }
    });
    const code = await new Promise((resolve, reject) => {
      child.once('error', reject);
      child.once('exit', resolve);
      timer = setTimeout(() => {
        child.kill();
        reject(new Error('斗地主浏览器专项超时，见 ' + log));
      }, 240000);
    });
    check('真实斗地主困难人机浏览器回归', code === 0, { code, log });
    const wirePath = join(out, 'shots', 'doudizhu-wire.json');
    check('真实出牌与电脑应手的协议证据已保存', existsSync(wirePath), { wirePath });
    const wire = JSON.parse(readFileSync(wirePath, 'utf8'));
    check('协议证据包含被接受的真人手数与后续电脑行动', !wire.error && wire.failed === 0
      && wire.play?.acceptedHuman?.type === 'GAME_MOVE' && wire.play.acceptedAi?.some(event =>
        event.type === 'GAME_MOVE' && event.moveSeq > wire.play.acceptedHuman.moveSeq), { wirePath });
  } finally {
    clearTimeout(timer);
    if (child && child.exitCode === null) child.kill();
    closeSync(fd);
  }
  const redealLog = join(out, 'redeal-suite.log'), redealFd = openSync(redealLog, 'w');
  let redeal, redealTimer;
  try {
    redeal = spawn(process.execPath, [fileURLToPath(new URL('./smoke-doudizhu-redeal.mjs', import.meta.url))], {
      windowsHide: true, stdio: ['ignore', redealFd, redealFd],
      env: { ...process.env, REST_URL: rest, WS_URL: ws, OUT_DIR: join(out, 'redeal') }
    });
    const code = await new Promise((resolve, reject) => {
      redeal.once('error', reject); redeal.once('exit', resolve);
      redealTimer = setTimeout(() => { redeal.kill(); reject(new Error('斗地主重发牌网络专项超时，见 ' + redealLog)); }, 240000);
    });
    check('真实重发牌与行动上限网络回归', code === 0, { code, log: redealLog });
    const reportPath = join(out, 'redeal', 'doudizhu-redeal-wire.json');
    const report = JSON.parse(readFileSync(reportPath, 'utf8'));
    const normal = report.scenarios?.find(item => item.label === 'two-redeals-normal-game');
    const limit = report.scenarios?.find(item => item.label === 'positive-bid-on-action-500');
    check('两次重发后真实出牌完整终局的四视角证据已保存', !report.failed && normal?.redeals === 2
      && normal.acceptedActions < 500 && normal.terminal?.length === 4
      && normal.terminal.every(item => item.finishReason === 'NORMAL'), { reportPath });
    check('第500次正叫平局与过期及终局命令拒绝证据已保存', !report.failed && limit?.acceptedActions === 500
      && limit.recipientViewsChecked === 2000 && limit.staleVersionRejected && limit.terminalCommandRejected
      && limit.terminal?.length === 4 && limit.terminal.every(item => item.finishReason === 'DRAW'), { reportPath });
  } finally {
    clearTimeout(redealTimer);
    if (redeal && redeal.exitCode === null) redeal.kill();
    closeSync(redealFd);
  }
});

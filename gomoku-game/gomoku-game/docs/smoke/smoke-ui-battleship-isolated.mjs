// 共用隔离服务/Chrome管理，既有海战专项保留真实独立身份、鼠标、触摸与完整对局。
import { spawn } from 'node:child_process';
import { openSync, closeSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { withGameBrowser } from './lib/browser-harness.mjs';

await withGameBrowser('ui-battleship', async ({ app, rest, ws, cdpPort, out, check }) => {
  const log = join(out, 'suite.log'), fd = openSync(log, 'w');
  let child, timer;
  try {
    child = spawn(process.execPath, [fileURLToPath(new URL('./smoke-ui-battleship.mjs', import.meta.url))], {
      windowsHide: true, stdio: ['ignore', fd, fd],
      env: { ...process.env, APP_URL: app, REST_URL: rest, WS_URL: ws, CDP_PORT: String(cdpPort), OUT_DIR: join(out, 'shots') }
    });
    const code = await new Promise((resolve, reject) => {
      child.once('error', reject); child.once('exit', resolve);
      timer = setTimeout(() => { child.kill(); reject(new Error('战舰浏览器专项超时，见 ' + log)); }, 240000);
    });
    check('真实战舰双浏览器完整回归', code === 0, { code, log });
  } finally {
    clearTimeout(timer);
    if (child && child.exitCode === null) child.kill();
    closeSync(fd);
  }
});

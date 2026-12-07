// Run the existing checkers browser regression against an isolated packaged server and Chrome.
import { spawn } from 'node:child_process';
import { openSync, closeSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { withGameBrowser } from './lib/browser-harness.mjs';

await withGameBrowser('ui-checkers', async ({ app, rest, ws, cdpPort, out, check }) => {
  const log = join(out, 'suite.log'), fd = openSync(log, 'w');
  let child, timer;
  try {
    child = spawn(process.execPath, [fileURLToPath(new URL('./smoke-ui-checkers.mjs', import.meta.url))], {
      windowsHide: true,
      stdio: ['ignore', fd, fd],
      env: {
        ...process.env,
        APP_URL: app,
        REST_URL: rest,
        WS_URL: ws,
        CDP_PORT: String(cdpPort),
        OUT_DIR: join(out, 'shots')
      }
    });
    const code = await new Promise((resolve, reject) => {
      child.once('error', reject);
      child.once('exit', resolve);
      timer = setTimeout(() => {
        child.kill();
        reject(new Error('跳棋浏览器专项超时，见 ' + log));
      }, 240000);
    });
    check('真实跳棋人机浏览器回归', code === 0, { code, log });
  } finally {
    clearTimeout(timer);
    if (child && child.exitCode === null) child.kill();
    closeSync(fd);
  }
});

// Run the real daily-quest UI journey against a packaged JAR and isolated Chrome.
import { spawn } from 'node:child_process';
import { closeSync, openSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { withGameBrowser } from './lib/browser-harness.mjs';

await withGameBrowser('ui-quests', async ({ app, rest, ws, cdpPort, out, check }) => {
  const log = join(out, 'suite.log');
  const fd = openSync(log, 'w');
  let child, timer;
  try {
    child = spawn(process.execPath, [fileURLToPath(new URL('./smoke-ui-quests.mjs', import.meta.url))], {
      windowsHide: true,
      stdio: ['ignore', fd, fd],
      env: { ...process.env, APP_URL: app, REST_URL: rest, WS_URL: ws,
        CDP_PORT: String(cdpPort), OUT_DIR: join(out, 'shots') }
    });
    const code = await new Promise((resolve, reject) => {
      child.once('error', reject);
      child.once('exit', resolve);
      timer = setTimeout(() => { child.kill(); reject(new Error('每日任务浏览器专项超时，见 ' + log)); }, 300000);
    });
    check('打包服务上的每日任务真实浏览器回归', code === 0, { code, log });
  } finally {
    clearTimeout(timer);
    if (child && child.exitCode === null) child.kill();
    closeSync(fd);
  }
});

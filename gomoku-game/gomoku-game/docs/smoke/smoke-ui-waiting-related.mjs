// Reuse one isolated packaged service and Chrome for existing invitation and
// settlement suites. Child suites keep their real HTTP/WebSocket/browser flow.
import { spawn } from 'node:child_process';
import { mkdirSync, openSync, closeSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { withGameBrowser } from './lib/browser-harness.mjs';

await withGameBrowser('ui-waiting-related', async ({ app, rest, ws, cdpPort, out, check }) => {
  for (const script of ['smoke-ui-invite.mjs', 'smoke-ui-settlement.mjs']) {
    const label = script.replace('.mjs', ''), folder = join(out, label);
    mkdirSync(folder, { recursive: true });
    const log = join(folder, 'suite.log'), fd = openSync(log, 'w');
    let child, timer;
    try {
      child = spawn(process.execPath, [fileURLToPath(new URL(script, import.meta.url))], {
        windowsHide: true, stdio: ['ignore', fd, fd],
        env: { ...process.env, APP_URL: app, REST_URL: rest, API_BASE: rest,
          WS_URL: ws, CDP_PORT: String(cdpPort), OUT_DIR: folder }
      });
      const code = await new Promise((resolve, reject) => {
        child.once('error', reject); child.once('exit', resolve);
        timer = setTimeout(() => { child.kill(); reject(new Error(script + ' timed out; see ' + log)); }, 240000);
      });
      console.log(readFileSync(log, 'utf8').trim());
      check('既有联机流程 ' + script, code === 0, { code, log });
    } finally {
      clearTimeout(timer);
      if (child && child.exitCode === null) child.kill();
      closeSync(fd);
    }
  }
});

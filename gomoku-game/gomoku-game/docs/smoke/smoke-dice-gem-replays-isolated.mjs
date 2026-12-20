import { execFile } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { withGameBrowser } from './lib/browser-harness.mjs';

const runFile = promisify(execFile);
const suites = [
  ['dice-press', '骰子竞速 WebSocket 与公开归档'],
  ['gem-collection', '宝石拍卖 WebSocket 与公开归档'],
  ['ui-dice-press', '骰子竞速浏览器与手机复盘'],
  ['ui-gem-collection', '宝石拍卖浏览器与手机复盘']
];

await withGameBrowser('dice-gem-replays', async ({ app, rest, ws, cdpPort, out, check }) => {
  for (const [name, label] of suites) {
    const script = fileURLToPath(new URL(`./smoke-${name}.mjs`, import.meta.url));
    const options = {
      cwd: out, timeout: 240000, maxBuffer: 2 * 1024 * 1024, windowsHide: true,
      env: { ...process.env, APP_URL: app, REST_URL: rest, WS_URL: ws, CDP_PORT: String(cdpPort), OUT_DIR: join(out, 'shots') }
    };
    let result;
    try {
      result = await runFile(process.execPath, [script], options);
      check(label, true);
    } catch (error) {
      result = error;
      throw new Error(`${label}失败，见 ${join(out, `${name}.log`)}`, { cause: error });
    } finally {
      const { stdout = '', stderr = '' } = result ?? {};
      writeFileSync(join(out, `${name}.log`), stdout + stderr);
      if (stdout) process.stdout.write(stdout);
      if (stderr) process.stderr.write(stderr);
    }
  }
});

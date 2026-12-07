// Run the real UNO / Doudizhu WebSocket quit flow against a fresh packaged service and data directory.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { withGameBrowser } from './lib/browser-harness.mjs';

const project = fileURLToPath(new URL('../../', import.meta.url));
const smoke = join(project, 'docs/smoke/smoke-multiplayer-quit.mjs');

await withGameBrowser('multiplayer-quit-isolated', async ({ browser, rest, ws, out, guest, check }) => {
  const identity = await guest();
  const page = await browser.page(identity.token);
  await page.login('隔离回归大厅');

  const child = spawnSync(process.execPath, [smoke], {
    cwd: out,
    env: { ...process.env, REST_URL: rest, WS_URL: ws },
    encoding: 'utf8', timeout: 120000, maxBuffer: 2 * 1024 * 1024, windowsHide: true
  });
  const output = [child.stdout, child.stderr].filter(Boolean).join('\n');
  writeFileSync(join(out, 'multiplayer-quit.log'), output);
  if (child.stdout) process.stdout.write(child.stdout);
  if (child.stderr) process.stderr.write(child.stderr);
  assert.ifError(child.error);
  assert.equal(child.status, 0, 'Real UNO / Doudizhu WebSocket smoke failed');
  check('UNO / 斗地主真实 WebSocket 退出终局回归', true);
});

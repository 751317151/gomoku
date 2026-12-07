// One immutable JAR, fresh test data, real WS/Chrome and genuine service restart.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createServer } from 'node:net';
import { existsSync, mkdirSync, openSync, closeSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { runBombCatNetwork, runBombCatBrowser, verifyBombCatPersistence } from './smoke-ui-bomb-cat-forfeit.mjs';
assert.ok(process.env.OUT_DIR && process.env.JAR_PATH, 'Explicit fresh OUT_DIR and immutable JAR_PATH required');
const out = resolve(process.env.OUT_DIR), jar = resolve(process.env.JAR_PATH);
assert.ok(existsSync(jar)); assert.equal(existsSync(join(out, 'data')), false, 'Never reuse existing test data'); mkdirSync(out, { recursive: true });
const hash = file => createHash('sha256').update(readFileSync(file)).digest('hex').toUpperCase(), jarSha256 = hash(jar);
const report = { startedAt: new Date().toISOString(), jar, jarSha256, failed: false, passed: 0, processes: [], phases: [],
  scripts: ['smoke-ui-bomb-cat-forfeit.mjs', 'smoke-ui-bomb-cat-forfeit-isolated.mjs'].map(name => ({ name, sha256: hash(new URL(name, import.meta.url)) })) };
const save = () => writeFileSync(join(out, 'result.json'), JSON.stringify(report, null, 2));
const stage = label => { report.phases.push({ label, at: new Date().toISOString() }); save(); console.log('[cat-isolated] STAGE ' + label); };
const check = (label, ok) => { if (ok) report.passed++; else report.failed = true; console.log('[cat-isolated] ' + (ok ? 'PASS ' : 'FAIL ') + label); save(); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function until(fn, label, timeout = 15000) { const end = Date.now() + timeout; while (Date.now() < end) { if (await fn()) return; await sleep(100); } throw Error('Timeout ' + label); }
async function freePort() { const s = createServer(); await new Promise((ok, bad) => { s.once('error', bad); s.listen(0, '127.0.0.1', ok); }); const p = s.address().port; await new Promise(r => s.close(r)); return p; }
const httpPort = await freePort(); let wsPort; do { wsPort = await freePort(); } while (wsPort === httpPort);
const rest = 'http://127.0.0.1:' + httpPort, wsUrl = 'ws://127.0.0.1:' + wsPort; report.rest = rest; report.ws = wsUrl;
let service, fd, receipt; const alive = c => c && c.exitCode === null && c.signalCode === null;
async function stop() {
  if (!service) return; const child = service;
  if (alive(child)) { const exited = new Promise(r => child.once('exit', r)); child.kill(); await Promise.race([exited, sleep(5000)]);
    if (alive(child)) { child.kill('SIGKILL'); await Promise.race([exited, sleep(5000)]); } }
  assert.equal(Boolean(alive(child)), false); Object.assign(receipt, { stoppedAt: new Date().toISOString(), exitCode: child.exitCode, signalCode: child.signalCode, aliveAfterStop: false });
  service = undefined; if (fd !== undefined) closeSync(fd); fd = undefined; save();
}
async function start(number) {
  assert.equal(hash(jar), jarSha256); const log = join(out, 'server-' + number + '.log'); fd = openSync(log, 'a');
  service = spawn(process.env.JAVA_BIN || 'java', ['-Xms16m', '-Xmx192m', '-XX:ReservedCodeCacheSize=64m', '-XX:MaxDirectMemorySize=96m', '-XX:ActiveProcessorCount=1', '-jar', jar,
    '--server.address=127.0.0.1', '--server.port=' + httpPort, '--netty.port=' + wsPort, '--admin.token=smoke-admin-token', '--coach.enabled=false'], { cwd: out, windowsHide: true, stdio: ['ignore', fd, fd] });
  receipt = { number, pid: service.pid, startedAt: new Date().toISOString(), log, jarSha256 }; report.processes.push(receipt); save(); let spawnError; service.once('error', e => { spawnError = e; });
  await until(async () => { if (spawnError) throw spawnError; if (!alive(service)) throw Error('Java exited: ' + log);
    try { return (await fetch(rest + '/actuator/health', { signal: AbortSignal.timeout(1000) })).ok; } catch (_) { return false; } }, 'own isolated service readiness', 180000);
  receipt.readyAt = new Date().toISOString(); save();
}
try {
  stage('starting first immutable service'); await start(1);
  stage('five complete-deck real WebSocket tables'); const { report: wire, checkpoint } = await runBombCatNetwork({ rest, wsUrl, out: join(out, 'wire') });
  check('all wire contracts pass', !wire.failed); report.networkChecks = wire.passed; report.networkFailures = wire.failures.length; report.networkScenarios = wire.scenarios.length;
  stage('real Chrome tables and genuine reconnect'); const keys = ['APP_URL', 'REST_URL', 'WS_URL', 'OUT_DIR'], env = Object.fromEntries(keys.map(k => [k, process.env[k]])); let ui;
  try { Object.assign(process.env, { APP_URL: rest + '/', REST_URL: rest, WS_URL: wsUrl, OUT_DIR: join(out, 'browser') }); ui = await runBombCatBrowser(); }
  finally { for (const [k, v] of Object.entries(env)) if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  const harness = JSON.parse(readFileSync(join(out, 'browser', 'result.json'), 'utf8'));
  check('all Chrome contracts and runtime pass', !harness.failed && !ui?.failed); report.browserChecks = ui?.passed ?? 0; report.browserFailures = ui?.failures.length ?? null; report.browserScenarios = ui?.scenarios.length ?? 0;
  stage('genuine service restart with same persisted data');
  await until(() => checkpoint.games.every(g => existsSync(join(out, 'data', 'games', g.recordId + '.json'))), 'archives flushed');
  const archives = checkpoint.games.map(g => ({ recordId: g.recordId, sha256: hash(join(out, 'data', 'games', g.recordId + '.json')) })); await stop(); await start(2);
  check('same JAR restarted under a different PID', report.processes[0].pid !== report.processes[1].pid && hash(jar) === jarSha256);
  const restarted = await verifyBombCatPersistence({ rest, checkpoint, out: join(out, 'restart') });
  check('five persisted records/all participant progress survive restart', !restarted.failed && restarted.passed === 5); report.restartChecks = restarted.passed;
  check('read-back never rewrites archived records', archives.every(g => hash(join(out, 'data', 'games', g.recordId + '.json')) === g.sha256)); report.archives = archives;
} catch (error) { report.failed = true; report.error = error.stack || String(error); console.error(report.error); }
finally {
  try { await stop(); } catch (error) { report.failed = true; report.cleanupError = String(error); }
  report.finishedAt = new Date().toISOString(); report.jarUnchanged = hash(jar) === jarSha256; save();
  if (report.failed) process.exitCode = 1; console.log('[cat-isolated] ' + (report.failed ? 'FAIL' : 'PASS') + ' ' + out);
}

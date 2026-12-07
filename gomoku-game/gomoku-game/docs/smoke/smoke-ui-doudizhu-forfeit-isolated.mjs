// One immutable packaged JAR, fresh test data, genuine WebSockets/Chrome and a real service restart.
// No credential is written to evidence or passed through command-line arguments.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import { existsSync, mkdirSync, openSync, closeSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runForfeitSuite, verifyForfeitPersistence } from './smoke-doudizhu-forfeit.mjs';
import { runForfeitBrowser } from './smoke-ui-doudizhu-forfeit.mjs';

const project = fileURLToPath(new URL('../../', import.meta.url));
const out = resolve(process.env.OUT_DIR || join(project, 'target', 'doudizhu-forfeit-' + randomUUID()));
const jar = resolve(process.env.JAR_PATH || join(project, 'target', 'gomoku-game-1.0-SNAPSHOT.jar'));
assert.ok(existsSync(jar), 'Build and explicitly select the final packaged JAR first');
assert.equal(existsSync(join(out, 'data')), false, 'Choose a fresh OUT_DIR; this suite never reuses or deletes another run data directory');
mkdirSync(out, { recursive: true });
const hash = file => createHash('sha256').update(readFileSync(file)).digest('hex').toUpperCase();
const jarSha256 = hash(jar);
const report = { startedAt: new Date().toISOString(), jar, jarSha256, failed: false, passed: 0, processes: [], phases: [] };
const save = () => writeFileSync(join(out, 'result.json'), JSON.stringify(report, null, 2));
const stage = label => { report.phases.push({ stage: label, at: new Date().toISOString() }); save(); console.log('[forfeit-isolated] STAGE ' + label); };
const check = (label, condition) => { assert.ok(condition, label); report.passed++; save(); console.log('[forfeit-isolated] PASS ' + label); };
const sleep = ms => new Promise(done => setTimeout(done, ms));
async function until(test, label, timeout = 15000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) { if (await test()) return; await sleep(100); }
  throw new Error('Timeout: ' + label);
}
async function freePort() {
  const server = createServer();
  await new Promise((ok, bad) => { server.once('error', bad); server.listen(0, '127.0.0.1', ok); });
  const port = server.address().port; await new Promise(ok => server.close(ok)); return port;
}
const httpPort = await freePort(); let wsPort;
do { wsPort = await freePort(); } while (wsPort === httpPort);
const rest = 'http://127.0.0.1:' + httpPort, wsUrl = 'ws://127.0.0.1:' + wsPort;
report.rest = rest; report.ws = wsUrl;
let service, fd, currentReceipt;
const alive = child => child && child.exitCode === null && child.signalCode === null;
async function stopService() {
  if (!service) return;
  const child = service;
  if (alive(child)) {
    const exited = new Promise(done => child.once('exit', done)); child.kill();
    await Promise.race([exited, sleep(5000)]);
    if (alive(child)) { child.kill('SIGKILL'); await Promise.race([exited, sleep(5000)]); }
  }
  assert.equal(Boolean(alive(child)), false, 'Only this suite own Java process must stop before restart');
  Object.assign(currentReceipt, { stoppedAt: new Date().toISOString(), exitCode: child.exitCode, signalCode: child.signalCode, aliveAfterStop: false });
  service = undefined; if (fd !== undefined) { closeSync(fd); fd = undefined; } save();
}
async function startService(number) {
  assert.equal(hash(jar), jarSha256, 'The exact same JAR must remain immutable across both service starts');
  const log = join(out, 'server-' + number + '.log'); fd = openSync(log, 'a');
  service = spawn(process.env.JAVA_BIN || 'java', ['-Xms16m', '-Xmx192m', '-XX:ReservedCodeCacheSize=64m', '-XX:MaxDirectMemorySize=96m', '-XX:ActiveProcessorCount=1',
    '-jar', jar, '--server.address=127.0.0.1', '--server.port=' + httpPort, '--netty.port=' + wsPort,
    '--admin.token=smoke-admin-token', '--coach.enabled=false'], { cwd: out, windowsHide: true, stdio: ['ignore', fd, fd] });
  currentReceipt = { number, pid: service.pid, startedAt: new Date().toISOString(), log, jarSha256 }; report.processes.push(currentReceipt); save();
  let spawnError; service.once('error', error => { spawnError = error; });
  await until(async () => {
    if (spawnError) throw spawnError;
    if (!alive(service)) throw new Error('Isolated Java exited; see ' + log);
    try { const response = await fetch(rest + '/actuator/health', { signal: AbortSignal.timeout(1000) }); return response.ok && (await response.json()).status === 'UP'; }
    catch (_) { return false; }
  }, 'isolated Java health', Number(process.env.SERVICE_STARTUP_TIMEOUT_MS || 180000));
  await until(() => new Promise(done => {
    const socket = new WebSocket(wsUrl), timer = setTimeout(() => { socket.close(); done(false); }, 1000);
    socket.onopen = () => { clearTimeout(timer); socket.close(); done(true); }; socket.onerror = () => { clearTimeout(timer); done(false); };
  }), 'isolated Netty WebSocket readiness');
  currentReceipt.readyAt = new Date().toISOString(); save();
}
try {
  stage('starting first immutable packaged service'); await startService(1);
  stage('real network forfeits, original 60-second deadline and cancellation');
  const checkpoint = await runForfeitSuite({ rest, wsUrl, out: join(out, 'wire') });
  const wire = JSON.parse(readFileSync(join(out, 'wire', 'doudizhu-forfeit-wire.json'), 'utf8'));
  check('seven real forfeit tables and participant statistics pass', !wire.failed && checkpoint.games.length === 7);
  report.networkChecks = wire.passed; report.networkScenarios = wire.scenarios.length;

  stage('real Chrome winner, quitter and non-quitting teammate explanations');
  const oldEnv = Object.fromEntries(['APP_URL', 'REST_URL', 'WS_URL', 'OUT_DIR'].map(key => [key, process.env[key]]));
  try {
    Object.assign(process.env, { APP_URL: rest + '/', REST_URL: rest, WS_URL: wsUrl, OUT_DIR: join(out, 'browser') });
    await runForfeitBrowser({ timeoutCheckpoint: checkpoint.timeout });
  } finally { for (const [key, value] of Object.entries(oldEnv)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } }
  const uiResult = JSON.parse(readFileSync(join(out, 'browser', 'result.json'), 'utf8'));
  const ui = JSON.parse(readFileSync(join(out, 'browser', 'doudizhu-forfeit-ui.json'), 'utf8'));
  check('actual Chrome desktop and 390px terminal explanations pass without runtime errors', !uiResult.failed && !ui.failed && ui.scenarios.length === 4);
  report.browserChecks = uiResult.passed; report.browserScenarios = ui.scenarios.length;

  stage('waiting for public archive files before a genuine process restart');
  await until(() => checkpoint.games.every(game => existsSync(join(out, 'data', 'games', game.recordId + '.json'))), 'seven real archive files on disk');
  const archived = checkpoint.games.map(game => ({ recordId: game.recordId, sha256: hash(join(out, 'data', 'games', game.recordId + '.json')) }));
  await stopService(); stage('restarting exact same JAR with exact same persisted data'); await startService(2);
  check('service restarted as a different process using the same JAR and data directory', report.processes[0].pid !== report.processes[1].pid && hash(jar) === jarSha256);
  const restarted = await verifyForfeitPersistence({ rest, checkpoint, out: join(out, 'restart') });
  check('restarted service preserves every participant result, quest counter and weekly/season win count', !restarted.failed && restarted.passed === 7);
  for (const item of archived) assert.equal(hash(join(out, 'data', 'games', item.recordId + '.json')), item.sha256);
  report.archives = archived; report.restartScenarios = restarted.passed;
  check('read-back verification never rewrites or duplicates the seven persisted archives', true);
} catch (error) {
  report.failed = true; report.error = error.stack || String(error); console.error(report.error); process.exitCode = 1;
} finally {
  try { await stopService(); } catch (error) { report.failed = true; report.cleanupError = String(error); process.exitCode = 1; }
  report.finishedAt = new Date().toISOString(); report.jarUnchanged = hash(jar) === jarSha256; save();
  console.log('[forfeit-isolated] ' + (report.failed ? 'FAIL' : 'PASS') + ' (' + report.passed + ' checks)');
  console.log('[forfeit-isolated] artifacts: ' + out);
}

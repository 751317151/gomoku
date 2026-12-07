// 本机隔离的多人 WebSocket 容量基线。
// 只绑定 127.0.0.1，并使用独立 target 目录；不会连接生产服务或触碰现有数据。
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const sleep = ms => new Promise(resolveSleep => setTimeout(resolveSleep, ms));
const scriptDir = dirname(fileURLToPath(import.meta.url));
const projectDir = resolve(scriptDir, '../..');
const jar = resolve(process.env.JAR_PATH || join(projectDir, 'target/gomoku-game-1.0-SNAPSHOT.jar'));
const value = (name, fallback) => {
  const hit = process.argv.find(item => item.startsWith('--' + name + '='));
  return hit ? hit.slice(name.length + 3) : fallback;
};
const integer = (name, fallback, min, max) => {
  const n = Number(value(name, String(fallback)));
  if (!Number.isInteger(n) || n < min || n > max) throw new Error('--' + name + ' must be between ' + min + ' and ' + max);
  return n;
};
const clientsRequested = integer('clients', 32, 2, 256);
if (clientsRequested % 2) throw new Error('--clients must be even');
const rampMs = integer('ramp-ms', 1000, 0, 120000);
const holdMs = integer('hold-ms', 3000, 0, 120000);
const timeoutMs = integer('timeout-ms', 20000, 1000, 180000);
const ipLimit = integer('ip-limit', 16, 1, 10000);
const runId = new Date().toISOString().replaceAll(':', '-') + '-' + process.pid;
const runDir = resolve(process.env.OUT_DIR || join(projectDir, 'target', 'multiplayer-capacity-' + runId));
const dataDir = join(runDir, 'data');
const logPath = join(runDir, 'server.log');
const reportPath = join(runDir, 'report.json');

async function freePort() {
  const server = createServer();
  await new Promise((ok, fail) => { server.once('error', fail); server.listen(0, '127.0.0.1', ok); });
  const port = server.address().port;
  await new Promise((ok, fail) => server.close(error => error ? fail(error) : ok()));
  return port;
}

async function waitUntil(predicate, timeoutMs, intervalMs = 100) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await predicate()) return true;
    await sleep(intervalMs);
  }
  return false;
}

function percentile(values, ratio) {
  if (!values.length) return null;
  const sorted = values.slice().sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(sorted.length * ratio) - 1)];
}

function stats(values) {
  return {
    count: values.length,
    p50: percentile(values, 0.5),
    p95: percentile(values, 0.95),
    max: values.length ? Math.max(...values) : null
  };
}

async function main() {
  if (!existsSync(jar)) throw new Error('JAR not found: ' + jar);
  mkdirSync(dataDir, { recursive: true });
  const httpPort = await freePort();
  let wsPort;
  do { wsPort = await freePort(); } while (wsPort === httpPort);
  const http = 'http://127.0.0.1:' + httpPort;
  const wsUrl = 'ws://127.0.0.1:' + wsPort;
  const logFd = openSync(logPath, 'a');
  const service = spawn(process.env.JAVA_BIN || 'java', [
    '-Xms32m', '-Xmx512m', '-XX:ReservedCodeCacheSize=96m', '-XX:MaxDirectMemorySize=128m', '-XX:ActiveProcessorCount=2',
    '-jar', jar, '--server.address=127.0.0.1', '--server.port=' + httpPort, '--netty.port=' + wsPort,
    '--netty.max-connections-per-ip=' + ipLimit,
    '--admin.token=capacity-probe-disabled', '--coach.enabled=false',
    '--gomoku.records.directory=' + join(dataDir, 'games'), '--gomoku.analytics.directory=' + join(dataDir, 'analytics')
  ], { cwd: runDir, windowsHide: true, stdio: ['ignore', logFd, logFd] });
  const clients = [];
  const report = {
    startedAt: new Date().toISOString(),
    bindAddress: '127.0.0.1',
    clientsRequested,
    expectedGames: clientsRequested / 2,
    rampMs,
    holdMs,
    timeoutMs,
    ipLimit,
    jar,
    jarSha256: createHash('sha256').update(readFileSync(jar)).digest('hex').toUpperCase(),
    runDir,
    dataDir,
    logPath
  };
  let logClosed = false;
  const closeLog = () => { if (!logClosed) { closeSync(logFd); logClosed = true; } };
  const stop = async () => {
    if (service.exitCode === null && service.signalCode === null) {
      service.kill();
      await Promise.race([
        new Promise(done => service.once('exit', done)),
        sleep(5000).then(() => { if (service.exitCode === null && service.signalCode === null) service.kill('SIGKILL'); })
      ]);
    }
    closeLog();
  };
  try {
    const ready = await waitUntil(async () => {
      if (service.exitCode !== null) throw new Error('server exited with ' + service.exitCode);
      try {
        const response = await fetch(http + '/actuator/health', { signal: AbortSignal.timeout(1000) });
        return response.ok && (await response.json()).status === 'UP';
      } catch { return false; }
    }, 45000);
    if (!ready) throw new Error('isolated server did not become ready; see ' + logPath);
    report.healthReady = true;
    const interval = clientsRequested < 2 ? 0 : rampMs / (clientsRequested - 1);
    const launch = async index => {
      if (interval) await sleep(Math.round(index * interval));
      const client = { index, createdAt: performance.now(), openedAt: null, joinedAt: null, waitingAt: null, startedAt: null, error: null, roomId: null, ws: null };
      clients.push(client);
      try { client.ws = new WebSocket(wsUrl); } catch (error) { client.error = String(error); return; }
      client.ws.addEventListener('message', event => {
        let message;
        try { message = JSON.parse(String(event.data)); } catch { client.error ||= 'invalid server JSON'; return; }
        if (message.type === 'ERROR') client.error ||= message.message || 'server rejected request';
        if (message.type === 'WAITING') { client.waitingAt ??= performance.now(); client.roomId ||= message.roomId || null; }
        if (message.type === 'GAME_START') { client.startedAt ??= performance.now(); client.roomId ||= message.roomId || null; }
      });
      client.ws.addEventListener('error', () => { client.error ||= 'WebSocket error'; });
      await new Promise(done => {
        let settled = false;
        const finish = () => { if (!settled) { settled = true; clearTimeout(timer); done(); } };
        const timer = setTimeout(() => { client.error ||= 'connect timeout'; try { client.ws.close(); } catch {} finish(); }, 15000);
        client.ws.addEventListener('open', () => {
          client.openedAt = performance.now();
          client.joinedAt = client.openedAt;
          try { client.ws.send(JSON.stringify({ type: 'JOIN', playerName: 'capacity-' + runId + '-' + index, gameType: 'GOMOKU', createRoom: false, playerCount: 2 })); }
          catch (error) { client.error ||= String(error); }
          finish();
        }, { once: true });
        client.ws.addEventListener('error', finish, { once: true });
        client.ws.addEventListener('close', finish, { once: true });
      });
    };
    await Promise.all(Array.from({ length: clientsRequested }, (_, index) => launch(index)));
    await waitUntil(() => clients.length === clientsRequested && clients.every(client => client.startedAt || client.error), timeoutMs, 50);
    const overviewResponse = await fetch(http + '/api/match/overview', { signal: AbortSignal.timeout(3000) });
    report.overviewStatus = overviewResponse.status;
    if (overviewResponse.ok) {
      const overview = await overviewResponse.json();
      const game = (overview.games || []).find(item => item.gameType === 'GOMOKU') || {};
      report.matchOverview = { waitingRooms: game.waitingRooms ?? null, waitingPlayers: game.waitingPlayers ?? null, playingRooms: game.playingRooms ?? null };
    }
    await sleep(holdMs);
    report.connected = clients.filter(client => client.openedAt).length;
    report.startedPlayers = clients.filter(client => client.startedAt).length;
    report.openConnectionsAfterHold = clients.filter(client => client.ws && client.ws.readyState === WebSocket.OPEN).length;
    report.connectLatencyMs = stats(clients.filter(client => client.openedAt).map(client => Math.round((client.openedAt - client.createdAt) * 10) / 10));
    report.joinToStartMs = stats(clients.filter(client => client.startedAt).map(client => Math.round((client.startedAt - client.joinedAt) * 10) / 10));
    report.waitingToStartMs = stats(clients.filter(client => client.waitingAt && client.startedAt).map(client => Math.round((client.startedAt - client.waitingAt) * 10) / 10));
    report.roomCount = new Set(clients.map(client => client.roomId).filter(Boolean)).size;
    report.errors = clients.filter(client => client.error).map(client => ({ index: client.index, error: client.error }));
    report.passed = report.connected === clientsRequested && report.startedPlayers === clientsRequested && report.openConnectionsAfterHold === clientsRequested && report.matchOverview?.playingRooms === clientsRequested / 2 && report.errors.length === 0;
  } catch (error) {
    report.passed = false;
    report.failure = error?.stack || String(error);
  } finally {
    for (const client of clients) { try { if (client.ws && client.ws.readyState < WebSocket.CLOSING) client.ws.close(1000, 'probe complete'); } catch {} }
    await sleep(250);
    await stop();
    report.finishedAt = new Date().toISOString();
    writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
  }
  console.log(JSON.stringify(report, null, 2));
  console.log('Capacity report: ' + reportPath);
  if (!report.passed) process.exitCode = 1;
}

main().catch(error => { console.error(error?.stack || error); process.exitCode = 1; });

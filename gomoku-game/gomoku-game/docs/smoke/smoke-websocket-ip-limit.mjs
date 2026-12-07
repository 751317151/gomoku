// Proves per-IP limits reserve a slot during the HTTP upgrade, before any game frame.
// Runs a final/local JAR with isolated ports and data; never targets a deployed service.
import { connect, createServer } from 'node:net';
import { spawn } from 'node:child_process';
import { randomBytes, createHash } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const sleep = ms => new Promise(done => setTimeout(done, ms));
const scriptDir = dirname(fileURLToPath(import.meta.url));
const projectDir = resolve(scriptDir, '../..');
const jar = resolve(process.env.JAR_PATH || join(projectDir, 'target/gomoku-game-1.0-SNAPSHOT.jar'));
const runId = new Date().toISOString().replaceAll(':', '-') + '-' + process.pid;
const runDir = resolve(process.env.OUT_DIR || join(projectDir, 'target', 'websocket-ip-limit-' + runId));
const dataDir = join(runDir, 'data');
const logPath = join(runDir, 'server.log');
const reportPath = join(runDir, 'report.json');
const maxPerIp = 2;

async function freePort() {
  const server = createServer();
  await new Promise((ok, fail) => { server.once('error', fail); server.listen(0, '127.0.0.1', ok); });
  const port = server.address().port;
  await new Promise((ok, fail) => server.close(error => error ? fail(error) : ok()));
  return port;
}

async function waitUntil(predicate, timeoutMs, intervalMs = 100) {
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    if (await predicate()) return true;
    await sleep(intervalMs);
  }
  return false;
}

function handshake(port, clientIp, timeoutMs = 5000) {
  return new Promise((resolveHandshake, rejectHandshake) => {
    const socket = createConnection(port);
    let response = Buffer.alloc(0);
    let settled = false;
    const timer = setTimeout(() => finish(new Error('WebSocket handshake timed out')), timeoutMs);
    const finish = (error, result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) { socket.destroy(); rejectHandshake(error); }
      else resolveHandshake({ ...result, socket });
    };
    socket.once('connect', () => {
      const key = randomBytes(16).toString('base64');
      socket.write([
        'GET /ws HTTP/1.1',
        'Host: 127.0.0.1:' + port,
        'Upgrade: websocket',
        'Connection: Upgrade',
        'Sec-WebSocket-Key: ' + key,
        'Sec-WebSocket-Version: 13',
        'X-Forwarded-For: ' + clientIp,
        '', ''
      ].join('\r\n'));
    });
    socket.on('data', chunk => {
      response = Buffer.concat([response, chunk]);
      const end = response.indexOf('\r\n\r\n');
      if (end < 0) return;
      const headers = response.subarray(0, end).toString('latin1');
      const statusLine = headers.split('\r\n', 1)[0];
      finish(null, { status: Number(statusLine.split(' ')[1]), headers: statusLine });
    });
    socket.once('error', error => finish(error));
  });
}

function createConnection(port) {
  return connect({ host: '127.0.0.1', port });
}

async function main() {
  if (!existsSync(jar)) throw new Error('JAR not found: ' + jar);
  mkdirSync(dataDir, { recursive: true });
  const httpPort = await freePort();
  let wsPort;
  do { wsPort = await freePort(); } while (wsPort === httpPort);
  const logFd = openSync(logPath, 'a');
  const service = spawn(process.env.JAVA_BIN || 'java', [
    '-Xms32m', '-Xmx512m', '-XX:ReservedCodeCacheSize=96m', '-XX:MaxDirectMemorySize=128m', '-XX:ActiveProcessorCount=2',
    '-jar', jar, '--server.address=127.0.0.1', '--server.port=' + httpPort, '--netty.port=' + wsPort,
    '--netty.max-connections-per-ip=' + maxPerIp, '--netty.trust-forwarded-for=true',
    '--admin.token=ip-limit-probe-disabled', '--coach.enabled=false',
    '--gomoku.records.directory=' + join(dataDir, 'games'), '--gomoku.analytics.directory=' + join(dataDir, 'analytics')
  ], { cwd: runDir, windowsHide: true, stdio: ['ignore', logFd, logFd] });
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
  const report = {
    startedAt: new Date().toISOString(), maxPerIp, forwardedForTrusted: true,
    jar, jarSha256: createHash('sha256').update(readFileSync(jar)).digest('hex').toUpperCase(), runDir, logPath
  };
  const sockets = [];
  try {
    const ready = await waitUntil(async () => {
      if (service.exitCode !== null) throw new Error('server exited with ' + service.exitCode);
      try {
        const response = await fetch('http://127.0.0.1:' + httpPort + '/actuator/health', { signal: AbortSignal.timeout(1000) });
        return response.ok && (await response.json()).status === 'UP';
      } catch { return false; }
    }, 45000);
    if (!ready) throw new Error('isolated server did not become ready; see ' + logPath);
    report.healthReady = true;

    const first = await handshake(wsPort, '198.51.100.10'); sockets.push(first.socket);
    const differentClient = await handshake(wsPort, '203.0.113.20'); sockets.push(differentClient.socket);
    const secondSameIp = await handshake(wsPort, '198.51.100.10'); sockets.push(secondSameIp.socket);
    const rejected = await handshake(wsPort, '198.51.100.10');
    report.statuses = { first: first.status, differentForwardedIp: differentClient.status, secondSameIp: secondSameIp.status, overLimit: rejected.status };
    rejected.socket.destroy();
    if (first.status !== 101 || differentClient.status !== 101 || secondSameIp.status !== 101 || rejected.status !== 429) {
      throw new Error('unexpected upgrade statuses: ' + JSON.stringify(report.statuses));
    }

    const firstClosed = new Promise(resolveClose => first.socket.once('close', resolveClose));
    first.socket.end();
    await firstClosed;
    const replacement = await (async () => {
      let latest;
      const released = await waitUntil(async () => {
        latest = await handshake(wsPort, '198.51.100.10');
        if (latest.status === 101) return true;
        latest.socket.destroy();
        return false;
      }, 5000, 100);
      if (!released) throw new Error('connection slot was not released after socket close');
      return latest;
    })();
    sockets.push(replacement.socket);
    report.replacementAfterClose = replacement.status;
    const saturatedAgain = await handshake(wsPort, '198.51.100.10');
    report.overLimitAfterReplacement = saturatedAgain.status;
    saturatedAgain.socket.destroy();
    if (report.overLimitAfterReplacement !== 429) {
      throw new Error('reconnection must restore the per-IP limit; got ' + report.overLimitAfterReplacement);
    }
    report.silentConnectionsStayedOpen = sockets.filter(socket => !socket.destroyed).length === 3;
    report.passed = report.silentConnectionsStayedOpen && report.replacementAfterClose === 101;
  } catch (error) {
    report.passed = false;
    report.failure = error?.stack || String(error);
  } finally {
    for (const socket of sockets) { try { socket.destroy(); } catch {} }
    await sleep(150);
    await stop();
    report.finishedAt = new Date().toISOString();
    writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
  }
  console.log(JSON.stringify(report, null, 2));
  console.log('IP-limit report: ' + reportPath);
  if (!report.passed) process.exitCode = 1;
}

main().catch(error => { console.error(error?.stack || error); process.exitCode = 1; });

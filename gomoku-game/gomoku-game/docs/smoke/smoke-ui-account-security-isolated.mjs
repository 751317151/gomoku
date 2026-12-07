// Fully isolated launcher for smoke-ui-account-security.mjs: local packaged JAR + fresh Chrome profile.
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { closeSync, existsSync, mkdirSync, openSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const projectDir = resolve(scriptDir, '../..');
const jar = resolve(process.env.JAR_PATH || join(projectDir, 'target/gomoku-game-1.0-SNAPSHOT.jar'));
const chromeExe = resolve(process.env.CHROME_BIN || 'C:/Program Files/Google/Chrome/Application/chrome.exe');
const runId = new Date().toISOString().replaceAll(':', '-') + '-' + process.pid;
const outDir = resolve(process.env.OUT_DIR || join(projectDir, 'target', 'ui-account-security-' + runId));
const profileDir = join(outDir, 'chrome-profile');
const dataDir = join(outDir, 'data');
const serviceLog = join(outDir, 'server.log');
const chromeLog = join(outDir, 'chrome.log');

async function freePort() {
  const server = createServer();
  await new Promise((resolveListen, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolveListen); });
  const port = server.address().port;
  await new Promise((resolveClose, reject) => server.close(error => error ? reject(error) : resolveClose()));
  return port;
}

async function until(predicate, label, timeoutMs = 45000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await predicate()) return true;
    await new Promise(done => setTimeout(done, 100));
  }
  throw new Error('Timed out waiting for ' + label);
}

function stop(child, signal = 'SIGTERM') {
  if (!child || child.exitCode !== null || child.signalCode !== null) return Promise.resolve();
  return new Promise(resolveStop => {
    const timer = setTimeout(() => {
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    }, 5000);
    child.once('exit', () => { clearTimeout(timer); resolveStop(); });
    child.kill(signal);
  });
}

async function main() {
  if (!existsSync(jar)) throw new Error('JAR not found: ' + jar);
  if (!existsSync(chromeExe)) throw new Error('Chrome not found: ' + chromeExe);
  mkdirSync(dataDir, { recursive: true });
  const httpPort = await freePort();
  let wsPort;
  do { wsPort = await freePort(); } while (wsPort === httpPort);
  let cdpPort;
  do { cdpPort = await freePort(); } while (cdpPort === httpPort || cdpPort === wsPort);
  const http = 'http://127.0.0.1:' + httpPort;
  const ws = 'ws://127.0.0.1:' + wsPort;
  const javaFd = openSync(serviceLog, 'a');
  const chromeFd = openSync(chromeLog, 'a');
  let service, chrome;
  let exitCode = 1;
  try {
    service = spawn(process.env.JAVA_BIN || 'java', [
      '-Xms32m', '-Xmx512m', '-XX:ReservedCodeCacheSize=96m', '-XX:MaxDirectMemorySize=128m', '-XX:ActiveProcessorCount=2',
      '-jar', jar, '--server.address=127.0.0.1', '--server.port=' + httpPort, '--netty.port=' + wsPort,
      '--admin.token=ui-account-isolated-disabled', '--coach.enabled=false',
      '--gomoku.records.directory=' + join(dataDir, 'games'), '--gomoku.analytics.directory=' + join(dataDir, 'analytics')
    ], { cwd: outDir, windowsHide: true, stdio: ['ignore', javaFd, javaFd] });
    await until(async () => {
      if (service.exitCode !== null) throw new Error('Isolated service exited; inspect ' + serviceLog);
      try {
        const response = await fetch(http + '/actuator/health', { signal: AbortSignal.timeout(1000) });
        return response.ok && (await response.json()).status === 'UP';
      } catch { return false; }
    }, 'isolated server');

    chrome = spawn(chromeExe, [
      '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--renderer-process-limit=2',
      '--remote-debugging-port=' + cdpPort, '--user-data-dir=' + profileDir, 'about:blank'
    ], { windowsHide: true, stdio: ['ignore', chromeFd, chromeFd] });
    await until(async () => {
      if (chrome.exitCode !== null) throw new Error('Isolated Chrome exited; inspect ' + chromeLog);
      try { return (await fetch('http://127.0.0.1:' + cdpPort + '/json/version')).ok; } catch { return false; }
    }, 'isolated Chrome');

    const test = spawn(process.execPath, [join(scriptDir, 'smoke-ui-account-security.mjs')], {
      cwd: projectDir, windowsHide: true, stdio: 'inherit', env: {
        ...process.env, APP_URL: http + '/', API_BASE: http, WS_URL: ws, CDP_PORT: String(cdpPort),
        OUT_DIR: join(outDir, 'shots')
      }
    });
    exitCode = await new Promise((resolveExit, reject) => {
      test.once('error', reject);
      test.once('exit', (code, signal) => resolveExit(code ?? (signal ? 1 : 0)));
    });
  } finally {
    await stop(chrome);
    await stop(service);
    closeSync(chromeFd);
    closeSync(javaFd);
    try { rmSync(profileDir, { recursive: true, force: true }); } catch {}
  }
  console.log('Isolated account UI artifacts: ' + outDir);
  if (exitCode !== 0) process.exitCode = exitCode;
}

main().catch(error => { console.error(error?.stack || error); process.exitCode = 1; });

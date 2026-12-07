// Pure client regression for participant-aware settlement explanations.
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../../src/main/resources/static/app.js', import.meta.url), 'utf8');
const start = source.indexOf('function gameOverReasonText(');
const end = source.indexOf('/** 离开结算态', start);
assert.ok(start >= 0 && end > start, 'Locate the actual production function');
const sandbox = {};
const productionFunction = source.slice(start, end);
runInNewContext(productionFunction + '\nthis.explain = gameOverReasonText;', sandbox, { filename: 'app.js:gameOverReasonText' });
const cases = [];
function check(label, test) {
  try { test(); cases.push({ label, passed: true }); }
  catch (error) { cases.push({ label, passed: false, error: error.message }); }
}
const actions = { SURRENDER: '认输', TIMEOUT: '超时', DISCONNECT: '掉线', LEFT: '离开' };
for (const [reason, action] of Object.entries(actions)) {
  check(reason + ': winner is not blamed for another participant exit', () => {
    const text = sandbox.explain(reason, 'win', false);
    assert.match(text, /你.*胜利/);
    assert.ok(text.includes(action));
    assert.doesNotMatch(text, /你主动认输|你方.*判负|你.*判负/);
  });
  check(reason + ': teammate loss is not described as the viewer exit', () => {
    const text = sandbox.explain(reason, 'lose', false);
    assert.ok(text.includes(action));
    assert.doesNotMatch(text, /你主动|你方用完|你.*判负/);
  });
  check(reason + ': exiting participant gets a personal explanation', () => {
    const text = sandbox.explain(reason, 'lose', true);
    assert.match(text, /你/);
    assert.ok(text.includes(action));
    if (reason !== 'SURRENDER') assert.match(text, /判负/);
  });
  check(reason + ': missing legacy metadata uses a neutral explanation', () => {
    assert.doesNotMatch(sandbox.explain(reason, 'lose'), /你主动|你方用完|你.*判负/);
  });
}
for (const outcome of ['win', 'lose', 'draw']) {
  check('normal ' + outcome + ': preserve the game-specific explanation fallback', () => {
    assert.equal(sandbox.explain('NORMAL', outcome, false), '');
    assert.equal(sandbox.explain(null, outcome, false), '');
  });
}
check('draw explanation supports more than two participants', () => {
  assert.match(sandbox.explain('DRAW', 'draw', false), /平局/);
  assert.doesNotMatch(sandbox.explain('DRAW', 'draw', false), /双方/);
});
const callStart = source.indexOf('const reasonText = gameOverReasonText(');
const callEnd = source.indexOf(';', callStart);
assert.ok(callStart >= 0 && callEnd > callStart, 'Locate the actual production call');
const productionCall = source.slice(callStart, callEnd + 1);
function throughCaller(reason, outcome, forfeitedPlayerIds) {
  return runInNewContext(productionFunction + '\n' + productionCall + '\nreasonText;', {
    overData: { finishReason: reason, forfeitedPlayerIds }, outcome, myId: 'viewer'
  }, { filename: 'app.js:handleGameOver:reasonText' });
}
for (const ids of [undefined, [], 'invalid', ['other'], ['viewer', 'final-exit']]) {
  check('actual caller: ambiguous or non-viewer exit ' + JSON.stringify(ids), () => {
    assert.doesNotMatch(throughCaller('TIMEOUT', 'lose', ids), /你.*判负/);
  });
}
check('actual caller: sole exiting viewer gets personal explanation', () => {
  assert.match(throughCaller('SURRENDER', 'lose', ['viewer']), /你主动认输/);
});
check('actual caller: a winner is never described as forfeiting', () => {
  assert.match(throughCaller('SURRENDER', 'win', ['viewer']), /你.*胜利/);
});
check('actual caller: another player exit explains the viewer win', () => {
  assert.match(throughCaller('TIMEOUT', 'win', ['other']), /超时.*你.*胜利/);
});
const report = { source: 'Actual production function evaluated in a VM; no duplicated implementation',
  passed: cases.filter(item => item.passed).length, failed: cases.filter(item => !item.passed).length, cases };
const out = resolve(process.env.OUT_DIR || 'target/settlement-reasons');
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'settlement-reasons.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
if (report.failed) process.exitCode = 1;

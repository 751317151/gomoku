// Pure regressions against the actual catalog; no server or browser required.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const sandbox = { addEventListener() {} };
sandbox.window = sandbox;
for (const file of ['games.js', 'lobby-games.js']) {
  runInNewContext(readFileSync(new URL('../../src/main/resources/static/js/' + file, import.meta.url), 'utf8'), sandbox, { filename: file });
}
const model = sandbox.GameLibrary, modules = sandbox.GameModules;
const types = Object.keys(modules);
let checks = 0;
function check(label, test) { test(); checks++; console.log('[game-library] PASS ' + label); }
const filter = options => Array.from(model.filter(modules, options));
const favorites = raw => Array.from(model.parseFavorites(raw, modules));

check('默认保留全部真实玩法及注册顺序', () => assert.deepEqual(filter(), types));
check('分类完整覆盖当前所有玩法且不重复', () => {
  const grouped = ['board', 'card', 'party', 'duel'].flatMap(category => filter({ category }));
  assert.equal(new Set(grouped).size, types.length);
  assert.deepEqual([...grouped].sort(), [...types].sort());
});
check('战舰出现在棋盘分类', () => assert.ok(filter({ category: 'board' }).includes('BATTLESHIP')));
check('中文名称可以直接查找', () => assert.deepEqual(filter({ query: '五子棋' }), ['GOMOKU']));
check('别名海战可以找到战舰', () => assert.deepEqual(filter({ query: '海战' }), ['BATTLESHIP']));
check('英文大小写、空格与下划线归一', () => assert.deepEqual(filter({ query: '  DoUdI_ zHu ' }), ['DOUDIZHU']));
check('全角数字和空格匹配21点', () => assert.deepEqual(filter({ query: ' ２１　点 ' }), ['BLACKJACK']));
check('不会以规则正文的宽泛词误匹配全部玩法', () => assert.deepEqual(filter({ query: '对手' }), []));
check('搜索、分类与收藏取交集', () => {
  assert.deepEqual(filter({ query: 'UNO', category: 'card', favoritesOnly: true, favorites: ['UNO', 'BATTLESHIP'] }), ['UNO']);
  assert.deepEqual(filter({ query: 'UNO', category: 'board', favoritesOnly: true, favorites: ['UNO'] }), []);
});
check('空收藏明确返回空列表', () => assert.deepEqual(filter({ favoritesOnly: true }), []));
check('收藏仅接收真实类型并稳定去重', () => assert.deepEqual(favorites('["UNO","NO_GAME",null,7,{},"UNO","BATTLESHIP"]'), ['UNO', 'BATTLESHIP']));
check('损坏存储和错误结构安全回退', () => {
  for (const raw of [null, '', '{bad', '{}', '7', '"UNO"']) assert.deepEqual(favorites(raw), []);
});
check('原型名不被当成收藏游戏', () => assert.deepEqual(favorites('["__proto__","constructor","toString"]'), []));
check('不存在的搜索和脚本文本只得到空列表', () => {
  assert.deepEqual(filter({ query: '<img src=x onerror=alert(1)>' }), []);
  assert.deepEqual(filter({ query: '不存在的玩法' }), []);
});
check('筛选不改变原目录或调用者收藏顺序', () => {
  const selected = ['UNO', 'BATTLESHIP'];
  filter({ query: '战', favoritesOnly: true, favorites: selected });
  assert.deepEqual(Object.keys(modules), types);
  assert.deepEqual(selected, ['UNO', 'BATTLESHIP']);
});
console.log('[game-library] ' + checks + ' checks passed');

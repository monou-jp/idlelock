const test = require('node:test'), assert = require('node:assert/strict');
const IdleLock = require('../../idlelock.js');
const { phase, parseHotkey, matchHotkey, stamp } = IdleLock;

test('Node から読み込むと、DOM を使わない関数だけを返す', () => {
  assert.equal(typeof IdleLock.version, 'string');
  assert.equal(IdleLock.version, require('../../package.json').version);
  assert.equal(IdleLock.start, undefined);
});

test('経過時間から状態を決める', () => {
  assert.deepEqual(phase(0, 300, 30), { state: 'active', left: 300 });
  assert.equal(phase(269, 300, 30).state, 'active');
  assert.deepEqual(phase(270, 300, 30), { state: 'warn', left: 30 });
  assert.deepEqual(phase(299.5, 300, 30), { state: 'warn', left: 1 });
  assert.equal(phase(300, 300, 30).state, 'lock');
  assert.equal(phase(99999, 300, 30).state, 'lock');
  assert.equal(phase(299, 300, 0).state, 'active');
});

test('壊れた経過時間は時間切れとして扱う（隠す処理を止められない）', () => {
  assert.equal(phase(NaN, 300, 30).state, 'lock');
  assert.equal(phase(1, NaN, 30).state, 'lock');
});

test('保存領域の時刻は、数値で、いまより前のものだけを使う', () => {
  assert.equal(stamp('1000', 2000), 1000);
  assert.equal(stamp('abc', 2000), 0);
  assert.equal(stamp(null, 2000), 0);
  assert.equal(stamp('-5', 2000), 0);
  assert.equal(stamp('Infinity', 2000), 0);
  assert.equal(stamp('9999', 2000), 0);
});

test('ショートカットキーを読み取る', () => {
  assert.deepEqual(parseHotkey('Ctrl+Alt+L'), { ctrl: true, alt: true, shift: false, meta: false, key: 'l' });
  assert.deepEqual(parseHotkey(' shift + F12 '), { ctrl: false, alt: false, shift: true, meta: false, key: 'f12' });
  assert.equal(parseHotkey(''), null);
  assert.equal(parseHotkey('Ctrl+Alt'), null);
});

test('ショートカットキーが押されたか判定する', () => {
  const k = parseHotkey('Ctrl+Alt+L');
  const ev = (o) => Object.assign({ ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, key: '', code: '' }, o);
  assert.equal(matchHotkey(k, ev({ ctrlKey: true, altKey: true, key: 'l', code: 'KeyL' })), true);
  assert.equal(matchHotkey(k, ev({ ctrlKey: true, altKey: true, key: '¬', code: 'KeyL' })), true, 'Alt で文字が変わる配列でも code で判定する');
  assert.equal(matchHotkey(k, ev({ ctrlKey: true, key: 'l', code: 'KeyL' })), false);
  assert.equal(matchHotkey(k, ev({ ctrlKey: true, altKey: true, shiftKey: true, key: 'L', code: 'KeyL' })), false);
  assert.equal(matchHotkey(parseHotkey('F9'), ev({ key: 'F9', code: 'F9' })), true);
  assert.equal(matchHotkey(null, ev({ key: 'l' })), false);
});

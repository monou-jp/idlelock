const test = require('node:test'), assert = require('node:assert/strict');
const { phase } = require('../idlelock.js');
test('経過時間から状態を決める', () => {
  assert.deepEqual(phase(0, 300, 30), { state: 'active', left: 300 }); assert.equal(phase(269, 300, 30).state, 'active'); assert.deepEqual(phase(270, 300, 30), { state: 'warn', left: 30 });
  assert.deepEqual(phase(299.5, 300, 30), { state: 'warn', left: 1 }); assert.equal(phase(300, 300, 30).state, 'lock'); assert.equal(phase(99999, 300, 30).state, 'lock'); assert.equal(phase(299, 300, 0).state, 'active');
});

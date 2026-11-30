const assert = require('node:assert/strict');
const {create} = require('./lib/ui-harness.cjs');

function host() {
  const {c, timers} = create(), attempts = [], errors = [], saved = {};
  let accept = true;
  c.Prefs.init({hostPrefs: true, prefs: {winW: 720}});
  c.oriel.send = (channel, payload) => {
    if (channel !== 'prefs') return true;
    attempts.push([payload.key, payload.value]);
    if (!accept) return false;
    saved[payload.key] = payload.value;
    return true;
  };
  c.EditorDiag.error = (site, error) => errors.push([site, error.message]);
  timers.length = 0;
  return {c, timers, attempts, errors, saved, allow(value) { accept = value; }};
}

{
  const test = host();
  test.allow(false);
  test.c.Prefs.set('uiScale', 2);
  test.c.Prefs.set('uiScale', 3);
  test.c.Prefs.set('pageOpacity', 60);
  assert.deepEqual(test.attempts, [['uiScale', 2]]);
  assert.equal(test.c.Prefs.get('uiScale'), 3);
  test.allow(true);
  test.timers.shift().fn();
  assert.deepEqual(test.attempts, [['uiScale', 2], ['uiScale', 3], ['pageOpacity', 60]]);
  assert.deepEqual(test.saved, {uiScale: 3, pageOpacity: 60});
  assert.equal(test.timers.length, 0);
}
{
  const test = host();
  test.c.Prefs.setSoon('winW', 800);
  test.c.Prefs.set('winW', 0);
  test.timers.shift().fn();
  assert.deepEqual(test.attempts, [['winW', 0]], 'an old delayed write cannot overwrite Reset');
  test.allow(false);
  test.c.Prefs.set('uiScale', 4);
  const retry = test.timers.shift();
  test.c.Prefs.init({hostPrefs: false, prefs: {uiScale: 1}});
  retry.fn();
  assert.equal(test.c.Prefs.get('uiScale'), 1);
  assert.deepEqual(test.attempts, [['winW', 0], ['uiScale', 4]], 'obsolete page retries cannot save to a new page');
}
{
  const test = host();
  test.allow(false);
  test.c.Prefs.set('uiScale', 4);
  for (let attempt = 0; attempt < 7; attempt++) {
    assert.ok(test.timers.length);
    test.timers.shift().fn();
  }
  assert.equal(test.attempts.length, 8);
  assert.equal(test.timers.length, 0);
  assert.deepEqual(test.errors, [['prefs.save.uiScale', 'Host declined preference after 8 attempts']]);
  assert.equal(test.c.Prefs.get('uiScale'), 4, 'live setting stays selected even if persistence fails');
}
console.log('PASS preference delivery: backpressure, latest value per key, reset and page isolation, bounded failure logging.');

const assert = require('node:assert/strict');
const H = require('./lib/ui-harness.cjs');

const name = 'entity_base_attributes';
const key = 'registry.' + name;
const player = 'minecraft:player';
const damage = 'minecraft:attack_damage';

function fixture() {
  const {c} = H.create(), timers = new Map(), requests = [], errors = [];
  let serial = 0, accept = true;
  c.setTimeout = (run, ms) => { timers.set(++serial, {run, ms}); return serial; };
  c.clearTimeout = id => timers.delete(id);
  c.EditorDiag = {error: (site, error) => errors.push({site, error})};
  c.oriel.send = (channel, message) => {
    if (channel === 'registry' && message.name === name) { requests.push(message); return accept; }
    return true;
  };
  function world(generation) { c.Reg.ingest('registry.meta', {generation, entity_world_scope: true}); }
  world('1');
  function take(id, ms) {
    const timer = timers.get(id);
    assert.equal(timer?.ms, ms, 'expected timer '+id+' at '+ms+'ms');
    timers.delete(id);
    return timer.run;
  }
  function reply(request, fields, generation = '1') {
    c.Reg.ingest(key, {...request, version:1, generation:'entity-7', worldGeneration:generation, entries:[], done:true, ...fields});
  }
  return {c, timers, errors, requests, reply, world, accept: value => { accept = value; }, base: () => c.Reg.baseAttr(player, damage, null), retry: ms => take(c.Reg.ebAsk[player]?.timer, ms), expire: () => take(c.RegWire.pending[requests.at(-1).requestId]?.timer, 30000)()};
}

{
  const test = fixture();
  test.accept(false);
  assert.equal(test.base(), null);
  assert.equal(Object.keys(test.c.RegWire.pending).length, 0);
  assert.equal(test.errors[0].site, 'registry.fragments');
  assert.match(test.errors[0].error.message, /name=entity_base_attributes id=minecraft:player requestId=/);
  const refused = test.requests[0];
  assert.equal(test.base(), null);
  assert.equal(test.requests.length, 1);
  test.accept(true);
  test.retry(2000)();
  assert.notEqual(test.requests[1].requestId, refused.requestId);
  test.reply(refused, {entries:[{id:player, attributes:{[damage]:999}}]});
  assert.equal(test.base(), null, 'late response cannot replace a retry');
  test.reply(test.requests[1], {entries:[{id:player, attributes:{[damage]:6}}]});
  assert.equal(test.base(), 6);
  assert.equal(test.requests.length, 2);
  assert.equal(test.c.Reg.ebAsk[player], undefined);
  console.log('PASS host rejection is logged, retries once and caches only the matched result');
}

{
  const test = fixture();
  test.base();
  test.expire();
  for (const ms of [2000,4000,6000,8000,10000]) {
    test.retry(ms)();
    test.reply(test.requests.at(-1), {error:'host registry read failed'});
  }
  assert.equal(test.requests.length, 6);
  assert.equal(test.base(), null);
  assert.equal(test.c.Reg.ebase[player], false);
  assert.equal(Object.keys(test.c.RegWire.pending).length, 0);
  assert.equal(test.c.Reg.ebAsk[player], undefined, 'bounded retries left no timeout');
  console.log('PASS missing and failed receipts stop after five delayed retries');
}

{
  const test = fixture();
  test.base();
  const oldRequest = test.requests[0];
  test.reply(oldRequest, {error:'old world read failed'});
  const oldRetry = test.retry(2000);
  test.world('2');
  test.base();
  oldRetry();
  assert.equal(test.requests.length, 2);
  test.reply(test.requests[1], {entries:[{id:player, attributes:{[damage]:3}}]});
  assert.equal(test.base(), null, 'old world receipt must be ignored even with a current request ID');
  test.reply(test.requests[1], {entries:[{id:player, attributes:{[damage]:0}}]}, '2');
  assert.equal(test.base(), 0);
  console.log('PASS world transition invalidates previous retry and old receipts');
}

for (const fields of [{}, {availability:'unavailable', error:'no authority'}]) {
  const test = fixture();
  test.base();
  test.reply(test.requests[0], fields);
  assert.equal(test.base(), null);
  assert.equal(test.c.Reg.ebase[player], false);
  assert.equal(test.requests.length, 1);
  assert.equal(test.c.Reg.ebAsk[player], undefined);
}
console.log('PASS empty or explicitly unavailable responses do not retry');

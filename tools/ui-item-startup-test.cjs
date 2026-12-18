// Load through the same dynamic script tags and activation callback as an Oriel page.
const assert = require('node:assert/strict');
const { create } = require('./lib/ui-harness.cjs');
const id = 'minecraft:apple';
const stack = { id, count: 3, comps: {}, removed: {}, slot: { kind: 'inventory', index: 8 } };
const options = { uiLocale: 'zh_tw', itemFeatures: { dispenseBehavior: true, tooltipSplitLines: true } };
const facts = { generation: '3', defaults: { id, comps: { food: { nutrition: 4 } } }, meta: { id, food: true } };
function open(preparation, initial, defaultLayout) {
  const data = { ...options, stack, hotbarItem: true };
  const h = create({ data: preparation ? { ...options, prepareItem: true } : data, skip: [], lazyFeatures: true, defaultLayout });
  const { c, sent, timers, loadedScripts } = h;
  if (preparation) {
    assert.equal(c.EditorBoot.activate(), false);
    if (preparation === 'full') {
      assert.equal(c.EditorBoot.prepare(), true);
      assert.equal(c.Store.docs.length, 0);
      assert.ok(c.CIDX.dispense_behavior);
    }
    assert.deepEqual(sent, [], 'no registry, drafts or live bindings while preparing');
    assert.equal(c.OrielEditor, null);
    c.oriel.data = data;
    assert.equal(c.EditorBoot.activate(), true);
    assert.equal(c.EditorBoot.activate(), false);
  }
  if (initial) h.emit('item_start', initial);
  function frame() {
    const i = timers.findIndex(t => t.ms === 16);
    assert.ok(i >= 0, 'frame callback scheduled');
    timers.splice(i, 1)[0].fn();
  }
  for (let i = 0; i < 16 && !sent.some(([kind]) => kind === 'item_controls'); i++) frame();
  assert.ok(sent.some(([kind]) => kind === 'item_controls'));
  assert.equal(c.Store.doc().count, 3);
  assert.ok(c.$('edbody'));
  assert.ok(!sent.some(([kind]) => kind === 'apply'));
  assert.equal(sent.find(([kind]) => kind === 'registry')[1].name, 'client_features');
  assert.equal(new Set(loadedScripts).size, loadedScripts.length);
  assert.ok(!loadedScripts.includes('js/worldentity.js'));
  assert.ok(!loadedScripts.includes('js/vault.js'));
  return h;
}
for (const layout of [true, false]) {
  for (const prep of ['full', 'partial', false]) {
    const { c } = open(prep, facts, layout);
    assert.equal(c.liveKind(id), 'food');
    assert.equal(c.Reg.defaultsOf('minecraft:paper'), null);
    c.Reg.ingest('registry.meta', { generation: '3' });
    assert.equal(c.Reg.itemMeta(id).food, true);
    assert.equal(c.Reg.openingItem, null);
  }
}
const stale = open('full', facts, true).c;
// A reload drops the first-open hint before parsing. The controller has no frame to wait for.
const dirty = open(false, facts, true).c;
dirty.Store.doc().count = 7;
const saved = JSON.parse(JSON.stringify(dirty.nbtExportDocState(dirty.Store.doc())));
const reload = create({ data: { ...options, stack }, skip: [], lazyFeatures: true }).c;
assert.deepEqual(JSON.stringify(reload.Store.doc().src), JSON.stringify(saved.src));
reload.Store.docs[0] = reload.nbtImportDocState(saved);
assert.equal(reload.Store.doc().count, 7);
stale.Reg.ingest('registry.meta', { generation: '4' });
assert.equal(stale.Reg.defaultsOf(id), null);
assert.equal(stale.Reg.itemMeta(id), null);
for (const mismatch of [null, { ...facts, meta: { id: 'minecraft:paper' } }, { ...facts, generation: null }]) {
  assert.equal(open(false, mismatch, true).c.Reg.openingItem, null);
}
console.log('PASS cold, partial and fully prepared hotbar opens, both layouts, fallback and registry epoch changes');

// Run the production close / resume gate against the editor's real item store.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const H = require('./lib/ui-harness.cjs');

function item() {
  const t = H.create();
  const { c, dir } = t;
  const app = fs.readFileSync(path.join(dir, 'js/app.js'), 'utf8');
  vm.runInContext(app.slice(0, app.lastIndexOf('boot();')), c);
  c.snd = c.toast = () => {};
  c.Reg.meta = {};
  c.Store.subscribe(c.onStoreEvent);
  c.loadStack({ id: 'minecraft:apple', count: 3, comps: {}, removed: {}, slot: { kind: 'inventory', index: 8 } });
  c.rebuild();
  t.timers.length = t.sent.length = 0;
  return t;
}

{
  const { c, timers } = item();
  const redraws=[];
  c.redrawRegistryPage=kinds=>redraws.push(Array.from(kinds));
  c.KPop.el=c.h('div');
  c.EditorRegistryRefresh.receive('item_meta');
  timers.pop().fn();
  assert.equal(redraws.length,0,'do not remove an open picker anchor');
  c.KPop.el=null;
  timers.pop().fn();
  assert.deepEqual(redraws,[['item_meta']],'flush the deferred registry change after the popup closes');
  const scroller={scrollTo(opts){assert.equal(opts.behavior,'instant');this.scrollTop=opts.top;}};
  c.restoreEditorScroll(scroller,93);
  assert.equal(scroller.scrollTop,93);
}

{
  const { c, timers, sent } = item();
  const body = c.$('edbody');
  const model = c.$('hero').querySelector('.ed-stage');
  let renders = 0;
  c.rebuild = () => renders++;
  assert.equal(c.EditorReopen.resume(), false);
  for (let i = 0; i < 24; i++) {
    c.$('win').classList.add('leave');
    assert.equal(c.EditorReopen.park(), true);
    assert.equal(c.EditorReopen.park(), false);
    assert.equal(c.EditorReopen.resume(), true);
    assert.equal(c.$('win').classList.contains('leave'), false);
    assert.ok(body === c.$('edbody') && model === c.$('hero').querySelector('.ed-stage'));
    assert.equal(sent.length, 1, 'first frame cannot be reported before animation callback');
    timers.splice(0).forEach((t) => t.fn());
    assert.deepEqual(
      sent.splice(0).map((x) => x[1].phase),
      ['boot', 'first_frame_callback']
    );
  }
  assert.equal(renders, 0);
  c.EditorReopen.park();
  c.EditorReopen.resume();
  c.EditorReopen.park();
  timers.splice(0).forEach((t) => t.fn());
  assert.equal(sent.length, 1, 'a closed page cannot report a late ready callback');
  c.EditorBridge.pending = { id: 'late' };
  assert.equal(c.EditorReopen.resume(), false);
}

{
  const { c, timers } = item();
  const delivered = [];
  c.redrawRegistryPage = kinds => delivered.push(Array.from(kinds));
  c.EditorRegistryRefresh.receive('item_meta_one');
  assert.equal(c.EditorReopen.park(), true);
  // The test scheduler deliberately retains cancelled callbacks.
  timers.shift().fn();
  c.EditorRegistryRefresh.receive('translate');
  assert.deepEqual(delivered, []);
  assert.equal(c.EditorReopen.resume(), true);
  const frame = timers.shift();
  assert.equal(frame.ms, 16);
  frame.fn();
  assert.deepEqual(delivered, []);
  assert.equal(timers.length, 1);
  timers.shift().fn();
  assert.deepEqual(delivered, [['item_meta_one', 'translate']]);
  c.EditorRegistryRefresh.receive(undefined, []);
  timers.shift().fn();
  assert.deepEqual(delivered[1], [], 'metadata-only updates also refresh the page');
}

const blocked = {
  write: (c) => (c.EditorBridge.pending = {}),
  saved: (c) => (c.EditorBridge.sequence = 1),
  dirty: (c) => c.Store.setCount(4),
  undo: (c) => {
    c.Store.setCount(4);
    c.Store.undo();
  },
  raw: (c) => c.ItemRawBuffers.set(c.Store.doc(), { pending: true }),
  modal: (c) => (c.KPop.el = {}),
  nested: (c) => (c.NestedItem = {}),
  stale: (c) => (c.EditorInventorySessionStale = true),
  loading: (c) => (c.UI.opening = true),
  code: (c) => c.PendingCode.entries.push(() => {}),
  preference: (c) => (c.Prefs.delayed.style = true),
  draft: (c) => (c.Drafts.busy = true),
  world: (c) => (c.WE.w = {}),
  vault: (c) => (c.VaultOnly = true)
};
for (const [reason, setup] of Object.entries(blocked)) {
  const { c } = item();
  setup(c);
  assert.equal(c.EditorReopen.park(), false, reason);
}
console.log('PASS pristine item reuse, real frame callbacks and close invalidation');

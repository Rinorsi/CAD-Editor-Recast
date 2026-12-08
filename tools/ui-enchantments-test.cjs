const assert = require('node:assert/strict');
const H = require('./lib/ui-harness.cjs');

for (const [item, cid] of [['diamond_sword', 'enchantments'], ['enchanted_book', 'stored_enchantments']]) {
  const { c } = H.create();
  c.toast = () => {};
  let defaults = null, modal;
  c.Reg.defaultsOf = () => defaults;
  c.openModal = el => { modal = el; };
  c.closeModal = () => {};
  c.windowify = () => {};
  c.loadStack({ id: 'minecraft:' + item, comps: {}, removed: {} });
  const card = c.CARDS.enchants(cid);
  const open = () => card.el.querySelector('.k-addbig').fire('click');
  const confirm = () => modal.querySelectorAll('.k-btn').find(b => b.textContent === '确认修改').fire('click');
  const selected = id => modal.querySelectorAll('.addrow.on').find(r => r.getAttribute('data-full') === id);
  open();
  defaults = { [cid]: { 'minecraft:sharpness': 2 } };
  card.update();
  confirm();
  assert.equal(c.Store.doc().comps[cid], undefined, 'confirming an unchanged picker keeps late defaults inherited');
  assert.equal(c.Ctx.get(cid)['minecraft:sharpness'], 2);

  open();
  modal.querySelectorAll('.addcat').find(e => e.textContent.includes('已选')).fire('click');
  const level = selected('minecraft:sharpness').querySelector('input');
  assert.equal(level.value, '2');
  level.value = '5'; level.fire('input'); level.fire('blur');
  c.Store.set(cid, { 'minecraft:sharpness': 2, 'example:other': 4 });
  confirm();
  assert.equal(c.nbtComponentText(c.Store.doc(), cid), '{"minecraft:sharpness":5,"example:other":4}');

  const saved = c.nbtReadSnapshot(c.snapOf(c.Store.doc()));
  c.loadStack(saved);
  assert.equal(c.Ctx.get(cid)['minecraft:sharpness'], 5);
  assert.equal(c.Ctx.get(cid)['example:other'], 4);
}
console.log('PASS both enchantment pickers keep late defaults, apply changed levels, preserve intervening entries, and reopen saved components');

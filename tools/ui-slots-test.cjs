// 物品页容器 / 收纳袋卡片的格子交互：拖动对换、右键菜单、数量弹窗。
const assert = require('node:assert/strict');
const H = require('./lib/ui-harness.cjs');
const t = H.create(), c = t.c;
c.snd = () => {}; c.toast = () => {};
c.Reg.meta = {};
c.window.EDITOR_PREVIEW = true; // This card test deliberately renders the offline preview fixtures.

function openCard(id, comps, cardName) {
  c.Store.docs.length = 0;
  const d = c.makeDoc({ id, comps }); c.Store.docs.push(d); c.Store.cur = 0;
  let card = null;
  for (const tab of c.tabsOfKind(c.kindOfItem(id))) { c.UI.tab = tab.id; c.drawEdit(); card = c.UI.page.cards.find(x => x.spec && x.spec.id === cardName); if (card) break; }
  assert.ok(card, '页面里有 ' + cardName + ' 卡片');
  card.setCollapsed(false);   // 懒加载的卡片展开时才建内容，并换掉原来的占位元素：重新按 data-card 找
  const el = t.doc.getElementById('screen').querySelectorAll('.k-card').find(x => x.getAttribute('data-card') === cardName);
  assert.ok(el, '卡片元素在页面里');
  return { d, card: { body: el } };
}
const cellsOf = card => card.body.querySelectorAll('.slot').filter(x => !x.classList.contains('addslot'));
const drag = require('./lib/slot-drag.cjs')(c,t.doc);

// ---------- 容器：拖到空格移动，拖到已有物品对换 ----------
{
  const { d, card } = openCard('minecraft:shulker_box', { container: [{ slot: 0, item: { id: 'minecraft:diamond', count: 5 } }, { slot: 3, item: { id: 'minecraft:stick', count: 1, components: { custom_name: 'x' } } }] }, 'container');
  let cells = cellsOf(card); assert.equal(cells.length, 27);
  const diamond=cells[0].querySelector('item');
  assert.equal(diamond.getAttribute('count'),'5');assert.equal(diamond.getAttribute('tooltip'),'');
  assert.equal(diamond.getAttribute('components'),'{}');assert.equal(cells[0].getAttribute('data-tip'),null);
  const icon=c.stackUiIcon, fallback=c.h('div');
  try { c.stackUiIcon=()=>c.h('span');c.kSlotPaint(fallback,{id:'minecraft:diamond',count:5},''); }
  finally { c.stackUiIcon=icon; }
  assert.equal(fallback.getAttribute('data-tip'),c.nameOfItem('minecraft:diamond')+' × 5');
  assert.equal(cells[3].querySelectorAll('.mk').length, 1, '带组件的格子有小黄点');
  assert.equal(drag(cells[0],cells[7],5),false,'threshold is strictly greater than five');
  assert.ok(drag(cells[0],cells[7]));assert.equal(c.KPop.el,null,'drag does not open the editor');
  const list = JSON.parse(JSON.stringify(c.Ctx.get('container'))).sort((a, b) => a.slot - b.slot);
  assert.deepEqual(list.map(e => e.slot), [3, 7], '钻石从 0 号格移到 7 号格');
  assert.equal(list[1].item.id, 'minecraft:diamond'); assert.equal(list[1].item.count, 5);
  assert.equal(list[0].item.components.custom_name, 'x', '没动的格子里的组件原样保留');
  // 对换：3 ↔ 7
  cells = cellsOf(card); assert.ok(drag(cells[3],cells[7]));
  const l2 = JSON.parse(JSON.stringify(c.Ctx.get('container'))).sort((a, b) => a.slot - b.slot);
  assert.equal(l2[0].slot, 3); assert.equal(l2[0].item.id, 'minecraft:diamond'); assert.equal(l2[1].slot, 7); assert.equal(l2[1].item.id, 'minecraft:stick');
  assert.equal(l2[1].item.components.custom_name, 'x', '对换时组件跟着物品走');
  cells = cellsOf(card); const before=c.snapOf(d);
  assert.ok(drag(cells[3],cells[3]));assert.equal(c.snapOf(d),before);
  assert.equal(drag(cells[20],cells[3]),false);assert.equal(c.snapOf(d),before);
  cellsOf(card)[2].fire('click');
  assert.ok(t.doc.getElementById('overlays').querySelector('.k-pickbox'), '单击后弹出物品小窗');
  c.kPopClose();
  // 右键菜单项齐全
  const menu = [];
  const realMenu = c.kMenu; c.kMenu = (x, y, items) => { menu.push(...items); };
  cellsOf(card)[3].events.contextmenu[0]({ preventDefault() {}, clientX: 1, clientY: 1 });
  c.kMenu = realMenu;
  assert.deepEqual(menu.filter(m => m.label).map(m => m.label), ['编辑…', '复制到下一个空格', '清空']);
  menu.find(m => m.label === '清空').run();
  assert.equal(JSON.parse(JSON.stringify(c.Ctx.get('container'))).length, 1, '右键清空');
  c.Store.docs.length = 0;
}

// ---------- 收纳袋：对换顺序、改数量 ----------
{
  const { card } = openCard('minecraft:bundle', { bundle_contents: [{ id: 'minecraft:apple', count: 3 }, { id: 'minecraft:stick', count: 12 }] }, 'bundle');
  let cells = cellsOf(card); assert.equal(cells.length, 2);
  assert.deepEqual(cells.map(cell=>cell.querySelector('item').getAttribute('count')),['3','12']);
  assert.ok(drag(cells[0],cells[1]));
  const l = JSON.parse(JSON.stringify(c.Ctx.get('bundle_contents')));
  assert.deepEqual(l.map(x => x.id), ['minecraft:stick', 'minecraft:apple'], '拿起放下 = 调换顺序');
  assert.equal(l[1].count, 3);
  assert.equal(card.body.querySelectorAll('.addslot').length, 1, '重画后仍只有一个「放入物品」格');
  assert.equal(cellsOf(card).length, 2);
  c.Store.docs.length = 0;
}
console.log('PASS slots: native counts, fallback tooltip, drag threshold, swap, cancel, context menu and immediate popup.');

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const H = require('./lib/ui-harness.cjs');
const {c,sent,emit} = H.create({data:{hostAudio:true}});
c.Reg.meta = {generation:'compact-live'};
const sc = c.EDATA.comps.find(x=>x.id==='blocks_attacks').schema;
const spec = c.SPEC_FORMS.blocks_attacks;
let commits = 0, current = {item_damage:{threshold:1.2,base:0.2,factor:1.2},unknown:{preserve:true}};
const before = JSON.stringify(current);
const delayField = sc.f.find(f=>f.k==='block_delay_seconds');
const unknownRow = c.compactField(delayField, {label:'延迟'}, delayField.s, current, ()=>commits++, {});
const unknownInput = unknownRow.querySelector('.k-numin');
assert.equal(unknownInput.value,'','unread authoritative default stays blank, never invented as zero');
assert.equal(commits,0);
unknownInput.value='0.123456789';unknownInput.fire('input');unknownInput.fire('change');
assert.equal(current.block_delay_seconds,0.123456789,'unknown default still permits explicit precision-preserving input');
delete current.block_delay_seconds;commits=0;
// Supply the same live-derived schema row the host sends, not data.js defaults
// or an item prototype masquerading as a universal optional-field default.
const live = JSON.parse(fs.readFileSync(path.join(__dirname,'../docs/component-schema-26.3.json'),'utf8')).components.find(x=>x.id==='minecraft:blocks_attacks');
assert.ok(live,'real Codec-derived blocks_attacks fixture');
c.Reg.ingestSchemaDefaults([live]);
const authoritativeDelay = c.Reg.fieldDefault(delayField);
assert.equal(typeof authoritativeDelay,'number','fixture proves this optional default');
const form = c.wObj({...sc,f:sc.f.filter(f=>!c.isSoundUnion(f.s))},current,()=>commits++,{spec});
assert.equal(JSON.stringify(current),before,'rendering inherited defaults must not write overrides');
assert.equal(commits,0);
const inherited = form.querySelector('.k-numin');
assert.equal(inherited.value,String(authoritativeDelay),'inherited delay comes from the actual Codec fixture');
inherited.value='0.25';inherited.fire('change');
assert.equal(current.block_delay_seconds,0.25);
assert.equal(current.unknown.preserve,true);
const required = sc.f.find(f=>f.k==='item_damage').s.f[0];
const requiredRow = c.compactField(required,{label:'门槛'},required.s,current.item_damage,()=>{},{});
assert.equal(requiredRow.querySelectorAll('.compact-reset').length,0,'required fields cannot be removed with reset');
assert.equal(requiredRow.querySelectorAll('.compact-reset-space').length,1);
const rules = [{base:0,factor:1,unknown:42},{base:2,factor:0.5}];
const arr = c.wArr(sc.f.find(f=>f.k==='damage_reductions').s,rules,()=>{}, {flatList:true,listLabel:'规则',itemSpec:spec.over.damage_reductions.itemSpec});
const down = arr.querySelector('.ed-it-tools').querySelectorAll('.ed-mini').find(button=>button.textContent==='↓');
assert.ok(down);down.fire('click');
assert.equal(rules[1].unknown,42,'reordering preserves unknown fields');
assert.equal(rules[0].base,2);
const tooltip = {split_lines:false, hidden_components:['minecraft:lore']};
const tooltipContext = {...c.Ctx};
let savedTooltip;
c.Ctx.get = cid => cid === 'tooltip_display' ? JSON.parse(JSON.stringify(tooltip)) : undefined;
c.Ctx.modified = () => true;
c.Ctx.has = cid => cid === 'tooltip_display';
c.Ctx.setSmart = (cid, value) => { assert.equal(cid,'tooltip_display'); savedTooltip=JSON.parse(JSON.stringify(value)); };
const tooltipCard = c.CARDS.tooltip();
tooltipCard.body.querySelector('.k-toggle').fire('click');
assert.deepEqual(savedTooltip, {split_lines:false, hidden_components:['minecraft:lore'], hide_tooltip:true});
tooltipCard.body.querySelector('.k-chip.on').fire('click');
assert.deepEqual(savedTooltip, {split_lines:false, hide_tooltip:true});
assert.equal(c.CIDX.dispense_behavior, undefined, 'unadvertised component is not listed');
assert.equal(c.CARDS.auto('dispense_behavior'), null);
assert.equal(c.CARDS.tooltip().body.querySelectorAll('.k-toggle').length, 1);
Object.assign(c.Ctx, tooltipContext);
const modern = H.create({data:{itemFeatures:{tooltipSplitLines:true,dispenseBehavior:true}}});
const mc = modern.c;
const currentDoc = {};
let componentValue, componentWrites = 0, modernTooltip;
mc.Ctx.doc = () => currentDoc;
mc.Ctx.get = cid => cid === 'dispense_behavior' ? componentValue : cid === 'tooltip_display' ? modernTooltip : undefined;
mc.Ctx.setSmart = (cid, value) => { if (cid === 'tooltip_display') modernTooltip = value; else componentValue = value; componentWrites++; };
mc.Ctx.has = cid => mc.Ctx.get(cid) !== undefined;
mc.Ctx.modified = () => false;
assert.ok(mc.CIDX.dispense_behavior);
const wraps = mc.CARDS.tooltip().body.querySelectorAll('.k-toggle')[1];
assert.ok(wraps);
wraps.fire('click');
assert.equal(modernTooltip.split_lines, false);
wraps.fire('click');
assert.equal(modernTooltip.split_lines, undefined, 'enabled wrapping uses the default');
let selector;
mc.openRegPick = options => { selector = options; };
mc.CARDS.auto('dispense_behavior').body.querySelector('.k-btn').fire('click');
assert.equal(selector.reg, 'dispense_behavior');
selector.onPick('modded:custom');
assert.equal(componentValue, 'modded:custom', 'manual namespaced ID follows the same commit');
const previousWrites=componentWrites;
componentValue = [{type:'example:opaque', value:17}];
selector.onPick('minecraft:default');
assert.equal(componentWrites, previousWrites, 'an open picker cannot replace a newly-arrived inline list');
const inlineCard = mc.CARDS.auto('dispense_behavior');
assert.equal(inlineCard.body.querySelector('.rs-field'), null);
let navigated;
mc.openAdvanced = mode => { navigated = mode; };
inlineCard.body.querySelector('.k-btn').fire('click');
assert.equal(navigated, 'snbt');
assert.equal(componentValue[0].value, 17);

const saved = H.create({skip:[], data:{itemFeatures:{dispenseBehavior:true,tooltipSplitLines:true}}});
const front = saved.c;
front.Reg.meta = {generation:'inline-live'};
const inline = '[{type:"minecraft:shoot_projectile",power:1.1f},{type:"minecraft:drop_item"}]';
const stack = {id:'minecraft:stone', count:1, comps:{dispense_behavior:front.parseSnbt(inline)},
  component_snbt:{dispense_behavior:inline}};
front.loadStack(stack);
front.drawEdit();
const originalInline = front.nbtComponentText(front.Store.doc(),'dispense_behavior');
front.Store.set('custom_name','Updated name');
front.applyToGame();
const apply = saved.sent.findLast(m => m[0] === 'apply')[1];
assert.equal(apply.comps.custom_name, 'Updated name');
assert.equal(apply.component_formats.dispense_behavior, 'snbt');
assert.equal(apply.comps.dispense_behavior, originalInline);
front.receiveEditorResult({requestId:apply.requestId,status:'saved'});
front.loadStack({...stack,comps:{...stack.comps,custom_name:apply.comps.custom_name},
  component_snbt:{dispense_behavior:apply.comps.dispense_behavior}});
assert.equal(front.nbtComponentText(front.Store.doc(),'dispense_behavior'),originalInline,'reopened typed list is identical');
assert.equal(front.Store.doc().comps.custom_name,'Updated name');

front.UI.advSel = 'dispense_behavior';
let openedMode;
front.openAdvanced = mode => { openedMode = mode; };
for (const inherited of [false,true]) {
  if (inherited) {
    front.Reg.ingestDef({entries:[{id:stack.id,comps:{dispense_behavior:stack.comps.dispense_behavior}}]});
    front.loadStack({...stack,comps:{},component_snbt:{}});
  }
  front.UI.advSel = 'dispense_behavior';
  const advanced = front.h('div');
  const before = front.snapOf(front.Store.doc());
  front.drawAdvForm(advanced);
  assert(!advanced.querySelector('.k-seg'),'inline list has no state controls');
  assert(advanced.textContent.includes(front.I18n.t('cadeditor.ui.cards1.dispense_behavior_inline')));
  advanced.querySelector('.k-btn').fire('click');
  assert.equal(openedMode,'snbt');
  assert.equal(front.snapOf(front.Store.doc()),before);
  openedMode = null;
}

for (const supported of [true,false,undefined]) {
  const {c:ui,sent:wire} = H.create({data: supported === undefined ? {} : {itemFeatures:{tooltipSplitLines:supported}}});
  ui.Reg.meta = {generation:'tooltip'};
  ui.loadStack({id:'minecraft:stone',count:1,comps:{tooltip_display:{split_lines:false}}});
  const draft = ui.Store.doc();
  const noWrap = node => node.querySelector('.ed-tip').classList.contains('no-split-lines');
  assert.equal(noWrap(ui.buildTooltip(draft,false)),supported === true,'initial local preview');
  let request = wire.findLast(m=>m[0]==='tooltip')[1].requestId;
  ui.HostTip.receive({requestId:request,ok:true,split_lines:true,lines:[[{text:'cached'}]]});
  let tip = ui.buildTooltip(draft,false);
  assert.equal(tip.querySelector('.ed-tip').textContent,'cached');
  assert.equal(noWrap(tip),supported === true,'cached wrapping follows changed draft instead of the old response');
  request = wire.findLast(m=>m[0]==='tooltip')[1].requestId;
  ui.HostTip.receive({requestId:request,ok:false,error:'fixture'});
  assert.equal(noWrap(tip),supported === true,'host error displays correctly wrapped local fallback');
  assert.notEqual(tip.querySelector('.ed-tip').textContent,'cached');
  ui.Store.set('tooltip_display',{split_lines:true});
  ui.HostTip.last['item-preview'].split_lines = false;
  tip = ui.buildTooltip(ui.Store.doc(),false);
  assert.equal(noWrap(tip),false,'re-enabling wrapping overrides cached no-wrap');
}

c.SoundPreview.toggle('minecraft:first');
assert.equal(sent.at(-1)[0],'sound_preview');
assert.equal(c.SoundPreview.state,'stopped','UI waits for receipt');
emit('data',{id:'minecraft:first',state:'playing'},'sound_preview');
assert.equal(c.SoundPreview.state,'playing');
emit('data',{sound_preview:{id:'minecraft:first',state:'paused'}},'sound_preview');
assert.equal(c.SoundPreview.state,'paused');
c.SoundPreview.toggle('minecraft:second');
assert.equal(sent.at(-1)[1].id,'minecraft:second');
emit('data',{id:'minecraft:first',state:'paused',error:'missing'},'sound_preview');
assert.equal(c.SoundPreview.state,'paused','failure preserves confirmed state');
assert.equal(c.SoundPreview.id,'minecraft:first');
emit('data',{id:'minecraft:second',state:'error',error:'playback failed'},'sound_preview');
assert.equal(c.SoundPreview.state,'error','a failed audio channel is not shown as paused');
c.oriel.data.hostAudio=false; const previous=sent.length; c.SoundPreview.toggle('minecraft:third');
assert.deepEqual(sent.slice(previous).filter(([channel])=>channel==='sound_preview'),[],'old host never starts unmanaged overlapping audio');
// Lazy-loaded world feature guards: item-only pages must load world helpers on demand and ignore stale pxResult.
{
  const standEnv = H.create({ lazyFeatures: true });
  assert.equal(typeof standEnv.c.EV_PARTS, 'undefined');
  assert.ok(standEnv.c.standAttrOf({ ShowArms: 1 }, {}).includes('ShowArms=1'));
  assert.equal(typeof standEnv.c.EV_PARTS, 'object');

  const tradeEnv = H.create({ lazyFeatures: true });
  assert.equal(typeof tradeEnv.c.tradeListRows, 'undefined');
  const box = tradeEnv.c.itemTradeSection({ key: {}, schema: { id: 'minecraft:villager', views: {} }, get: () => ({ Offers: { Recipes: [] } }), set: () => {}, redraw: () => {} });
  assert.ok(box && typeof tradeEnv.c.tradeListRows === 'function');

  const staleEnv = H.create({ lazyFeatures: true, skip: [], data: { uiLocale: 'zh_cn', stack: { id: 'minecraft:stone', count: 1, comps: {} } } });
  assert.equal(typeof staleEnv.c.pxResult, 'undefined');
  staleEnv.emit('data', { player_extended_result: { ok: true } }, 'player_extended_result');
}
console.log('PASS compact forms: no render mutation, inherited numeric edit, required fields, reorder preservation; audio receipt states and old-host guard.');
console.log('PASS 26.4 forms: typed inline apply/reopen, advanced explicit/inherited protection, local and cached tooltip wrapping with old-host gate.');

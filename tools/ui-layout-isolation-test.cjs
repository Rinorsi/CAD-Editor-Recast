// The optional layout must leave the original intact and preserve drafts on switching.
const assert = require('node:assert/strict');
const {create} = require('./lib/ui-harness.cjs');
const optional = 'js/experimental/settings-layout/';
const bare = create({skip:['js/app.js',optional+'settings.js',optional+'adapter.js']});
const h = create({defaultLayout:true}), c = h.c;
for (const ctx of [bare.c,c]) {
  ctx.window.EDITOR_PREVIEW=true; ctx.Reg.meta={}; ctx.snd=()=>{};ctx.toast=()=>{};
  ctx.Store.open({id:'minecraft:diamond_sword',count:1,comps:{},removed:{}},true);
}
assert.equal(c.OrganizedSettings.enabled(),true,'organized layout is the default');
c.OrganizedSettings.change(false);assert.equal(c.OrganizedSettings.enabled(),false,'original stays selectable');
for (const name of Object.keys(c.OrganizedSettings.original)) {
  assert.equal(c.OrganizedSettings.original[name].toString(),bare.c[name].toString(),name+' original remains intact');
}
assert.equal(JSON.stringify(c.tabsOfKind('melee')),JSON.stringify(bare.c.tabsOfKind('melee')),'disabled module has original tabs');
c.drawEdit();
const typed=c.parseSnbt('{n:9007199254740993L,bytes:[B;1b,2b],float:NaNf}');
c.Store.set('custom_data',typed);
const snapshot=c.snapOf(c.Store.doc()), history=c.Store.doc().hi;
c.OrganizedSettings.change(true);
assert.equal(c.OrganizedSettings.enabled(),true);
assert.equal(c.UI.tab,'settings');
assert.equal(c.Prefs.get('experimentalSettingsLayout'),true);
assert.equal(c.snapOf(c.Store.doc()),snapshot);
const host=c.h('div',{});c.advSettings(host,'ui');
assert(host.querySelector('#editor-settings-layout'),'same settings entry switches both ways');
c.OrganizedSettings.change(false);
assert.equal(c.OrganizedSettings.enabled(),false);
assert(!c.tabsOfKind('melee').some(t=>t.id==='settings'));
assert.equal(c.snapOf(c.Store.doc()),snapshot);
assert.equal(c.Store.doc().hi,history,'switching never adds undo entries');
const schema=require('./fixtures/entity-wolf-schema.json');
c.Reg.ingestES({entries:[schema]});
c.weOpen({kind:'entity',type:'minecraft:wolf',slot:{kind:'entity',uuid:'u',token:'p'},revision:'p',snbt:'{id:"minecraft:wolf",Health:8f,extra:9007199254740993L}',nbt:{},views:{}});
c.evSet('generic','Silent',true);
const world=c.WE.w,text=c.WE.text,edits=JSON.stringify(c.WE.ent);
c.OrganizedSettings.change(true);assert.equal(c.WE.tab,'settings');
c.OrganizedSettings.change(false);assert(c.weTabs().some(t=>t.id===c.WE.tab));
assert.equal(c.WE.w,world,'world identity remains');assert.equal(c.WE.text,text);assert.equal(JSON.stringify(c.WE.ent),edits,'pending world edits remain');
for (const on of [true,false]) {
  c.OrganizedSettings.change(on);
  c.weOpen({kind:'entity',type:'minecraft:pig',readOnly:true,snbt:'{}',nbt:{},views:{},client_values:{}});
  assert.deepEqual(Array.from(c.weTabs(),t=>t.id),['readonly']);
  assert.equal(c.$('edbody').querySelectorAll('input, textarea, select').length,0);
}
assert(!h.sent.some(([op,v])=>['apply','edit','world_apply'].includes(op)||(op==='player_extended'&&v.action==='apply')),'switching never applies to Minecraft');
console.log('PASS optional layout: organized default, original selectable, untouched renderers, reversible switching, typed/item/world draft preservation, readonly, no Apply');

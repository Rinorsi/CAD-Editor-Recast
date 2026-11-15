// Unified settings must preserve all editors, typed drafts and permission boundaries.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const H = require('./lib/ui-harness.cjs'), t = H.create(), c = t.c;
c.window.EDITOR_PREVIEW = true; c.Reg.meta = {}; c.snd = () => {}; c.toast = () => {};
c.document.documentElement.setAttribute('data-motion','reduced');
c.OrganizedSettings.change(true);
const arr = x => Array.from(x), ids = xs => arr(xs).map(x => x.id);
function item(id, comps) {
  c.WE.w = null; c.Store.open({id,count:1,comps:comps||{},removed:{}},true);
  c.drawEdit(); c.UI.tab='settings'; c.drawTabbar(); c.drawTabBody();
}
const entries = () => c.itemSettingEntries(c.kindOfItem(c.Store.doc().id));
item('minecraft:diamond_sword',{custom_data:c.parseSnbt('{n:9007199254740993L,a:[L;1L,2L],f:NaNf}')});
const original = c.snapOf(c.Store.doc());
const search=c.$('settings-topline').querySelector('input');search.focus();search.value='未提交的输入';
let refreshes=0;assert(c.settingsDeferRefresh(()=>refreshes++));assert.equal(search.value,'未提交的输入');assert.equal(refreshes,0);
search.fire('blur');t.doc.activeElement=null;const deferred=t.timers.pop();deferred.fn();assert.equal(refreshes,1,'registry refresh waits for field commit');
assert(!entries().some(e=>e.modified),'existing overrides are not new unsaved edits');
assert.deepEqual(ids(c.tabsOfKind('melee')),['settings','item-stack']);
const list = entries();
assert.equal(new Set(arr(list).map(x => x.key)).size,list.length,'each editor appears once');
for (const comp of c.EDATA.comps) assert(list.some(e => e.cids.includes(comp.id)),comp.id+' remains reachable');
assert(list.some(e => e.base==='extraAttrs'),'independent modifier editor remains available');
assert(c.document.querySelectorAll('.setting-inline').length > 0,'simple controls expanded');
assert(c.settingsState().cards.filter(x=>x.el.classList.contains('setting-inline')).every(x=>!x.lazy&&!x.el.classList.contains('collapsed')));
for (const [base,word] of [['attackDamage','攻击伤害'],['attackSpeed','攻击速度'],['food','食物']]) {
 const e=list.find(x=>x.base===base);assert(c.settingsEntryMatches(e,word),base+' searchable by player-facing label');
}
let state=c.settingsState();state.filter='all';c.drawItemSettings(c.$('edbody'));
state.query='food';c.drawItemSettings(c.$('edbody'));
assert(c.$('edbody').textContent.includes('未添加'),'search includes addable components');
assert.equal(c.snapOf(c.Store.doc()),original,'search, tabs and viewing do not change typed values');
c.addSetting('food');assert.equal(c.UI.tab,'settings');assert(c.Ctx.has('food'));
assert(entries().some(e=>e.base==='food'&&e.modified),'new addition appears in modified filter');
assert(c.$('edbody').textContent.includes('食物'),'adding remains visible on settings');
assert(c.nbtComponentText(c.Store.doc(),'custom_data').includes('9007199254740993L'));
c.Store.undo();assert.equal(c.snapOf(c.Store.doc()),original,'one undo removes only the addition');
state.query='nothing';state.filter='modified';c.drawItemSettings(c.$('edbody'));
c.jumpToComp('max_damage');assert.equal(state.query,'');assert.equal(state.filter,'current');
assert(c.settingsState().cards.some(x=>x.comps.includes('max_damage')),'problem jump reveals filtered control');
for (const [id,kind] of [['minecraft:shulker_box','container'],['minecraft:writable_book','book']]) {
 item(id);assert.deepEqual(ids(c.tabsOfKind(kind)),['settings','content','item-stack']);
 const content=entries().filter(e=>e.content);assert(content.length);
 for (const e of content) assert(!entries().some(x=>x.base==='auto'&&x.cids.some(cid=>e.cids.includes(cid))),'no duplicate raw content form');
 const cid=kind==='book'?'writable_book_content':'container';c.addSetting(cid);assert.equal(c.UI.tab,'content');
}
item('minecraft:diamond_sword');
let modifiers=c.nbtClone(c.Ctx.get('attribute_modifiers'));modifiers[0].amount=15;c.Store.set('attribute_modifiers',modifiers);
assert(entries().some(e=>e.base==='attackDamage'&&e.modified));
assert(!entries().some(e=>e.base==='attackSpeed'&&e.modified),'unchanged speed is not marked modified');
assert(!entries().some(e=>e.base==='armorValue'&&e.modified),'unrelated shortcut is not marked modified');
item('minecraft:diamond_sword');
let sword=entries().filter(e=>c.settingsShowEntry(e,c.settingsState()));
assert(!sword.some(e=>e.base==='armorValue'),'sword does not show irrelevant armor shortcut');
item('minecraft:diamond_chestplate');assert(entries().some(e=>e.base==='armorValue'&&c.settingsShowEntry(e,c.settingsState())));
// Actual captured schema, not a handwritten entity registry.
const schema=JSON.parse(fs.readFileSync(path.resolve(__dirname,'fixtures/entity-wolf-schema.json'),'utf8'));
c.Reg.ingestES({entries:[schema]});
const world={kind:'entity',type:'minecraft:wolf',slot:{kind:'entity',uuid:'u',token:'p'},revision:'p',snbt:'{id:"minecraft:wolf",Health:8.0f,extra:9007199254740993L}',nbt:{},views:{owner:{available:true,Owner:'u',players:[]}}};
c.WE.tab='settings';c.weOpen(world);
assert.deepEqual(ids(c.weTabs()),['settings','data']);
const text=c.WE.text;state=c.settingsState();state.query='生命';c.settingsFilterWorld();
assert(c.$('edbody').querySelectorAll('.setting-match').length,'world search marks matching fields');
assert.equal(c.WE.text,text);assert(!c.weDirty(),'world search stays read-only');
const cachedOwner=state.owner;c.WE.tab='data';c.weRender();c.WE.tab='settings';c.weRender();assert.equal(c.settingsState().owner,cachedOwner);assert.equal(c.settingsState().query,'生命');
c.WE.w={kind:'entity',type:'minecraft:player',player:{self:true},views:{}};
assert.deepEqual(ids(c.weTabs()),['settings','pinv','pender','progress']);
c.WE.w.player.offline=true;assert.deepEqual(ids(c.weTabs()),['settings','pinv','pender']);
c.WE.w.player={preset:true};assert.deepEqual(ids(c.weTabs()),['settings','pinv','pender']);
assert(!t.sent.some(([op,v])=>['apply','edit','world_apply'].includes(op)||(op==='player_extended'&&v.action==='apply')),'navigation never applies');
console.log('PASS unified settings: complete component coverage, focused defaults, search/add, problem routing, typed preservation, content, entity search, player routes, no automatic apply');

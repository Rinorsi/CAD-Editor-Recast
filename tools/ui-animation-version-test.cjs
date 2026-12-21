// Captured game Codec contracts drive candidates/defaults/bounds in every supported version.
const assert=require('node:assert/strict');
const H=require('./lib/ui-harness.cjs');
for (const version of ['26.1.2','26.2','26.3']) {
  const {c,sent}=H.create();c.Reg.meta={};c.snd=()=>{};c.toast=()=>{};
  const entries=require('../docs/component-schema-'+version+'.json').components;
  c.Reg.ingest('registry.data_component_types',{entries:entries.map(e=>({id:e.id})),done:true,total:entries.length});
  const schemas=entries.filter(e=>/:(swing|attack|interact)_animation$/.test(e.id));
  const comps={};schemas.forEach(e=>{comps[c.shortId(e.id)]=c.clone(e.prototype_examples[0].value);});
  c.Store.open({id:'minecraft:diamond_sword',count:1,comps,removed:{}},true);
  const first=c.shortId(schemas[0].id);
  assert.equal(c.Reg.codecOptions(first,'type',[]).length,0);
  assert(sent.some(([op,v])=>op==='registry'&&v.name==='component_schema:minecraft:'+first),'request focused Codec facts');
  assert(c.Reg.formStatus(first).pending);
  c.Reg.ingest('registry.component_schema',{entries:schemas,done:true});
  const ids=Array.from(c.swingComponentIds());
  assert.deepEqual(ids,version==='26.3'?['attack_animation','interact_animation']:['swing_animation']);
  const before=c.snapOf(c.Store.doc());
  const controls=[],number=c.codecNumber;c.codecNumber=(value,o)=>{controls.push(o);return number(value,o);};
  const card=c.CARDS.swing();card.update();
  assert.equal(card.el.querySelectorAll('.k-segi').length,0,'no duplicate animation picker');
  assert.equal(card.el.querySelectorAll('.swing-line').length,schemas.length);
  assert.equal(card.el.querySelectorAll('.k-sel').length,schemas.length);
  assert.equal(controls[0].min,version==='26.3'?0:1,'actual version-specific Codec lower bound');
  assert.equal(c.snapOf(c.Store.doc()),before,'opening never writes defaults');
  let choose;c.pickFrom=(anchor,options,callback,o)=>{assert.equal(options.length,3);assert(o.manual);choose=callback;};
  card.el.querySelector('.k-sel').click();choose({v:'custom:wave',manual:true});
  assert.equal(c.Store.doc().comps[first].type,'custom:wave');
  if (version==='26.3') assert.equal(c.Store.doc().comps.swing_animation,undefined);
  console.log('PASS animation '+version+': runtime candidates, manual input, exact component IDs/defaults/bounds, no writes on view');
}

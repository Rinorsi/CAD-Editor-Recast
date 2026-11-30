import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createSelfPlayerAdapter} from './self-player.mjs';

// Operates only the fresh, owned run.ps1 world. Fixture setup uses vanilla commands;
// every operation under test uses the production UI and matching server receipt.
export async function runPlayerActionsDebug({out,mode,request:raw,delay}) {
 const single=mode==='backend-single',role=single?'host':'joiner',name=single?'LanHost':'LanEditor',results=[];
 const request=(r,action,p={})=>raw(r==='joiner'?role:r,action,action==='playerFields'?{...p,name}:p);
 const js=async code=>{const r=(await raw(role,'eval',{js:'(function(){try{var value=eval('+JSON.stringify(code)+');return {ok:true,value:value===undefined?null:value};}catch(e){return {ok:false,error:String(e),stack:String(e.stack||"")};}})()'})).value;if(!r.ok)throw Error(r.error+' '+r.stack);return r.value;};
 const a=createSelfPlayerAdapter({request,delay,js,expectedBackend:'full'});
 const command=command=>raw('host','serverCommand',{command});
 const shot=name=>raw(role,'screenshot',{name:name+'.png'});
 const write=()=>writeFileSync(join(out,'player-actions-results.json'),JSON.stringify({mode,results},null,2));
 async function wait(code){for(let n=0;n<100;n++){await delay(150);try{if(await js(code))return;}catch{}}throw Error('UI condition not reached: '+code);}
 async function test(name,fn){try{results.push({name,status:'PASS',evidence:await fn()});}catch(e){results.push({name,status:'FAIL',error:e.stack});try{await shot('failure-'+name);writeFileSync(join(out,'player-actions-failure-page.json'),JSON.stringify(await js('({text:document.body.textContent,world:WE.w,draft:WE.text,error:WE.err,audit:window.lanSelfAudit||null})'),null,2));}catch{}throw e;}finally{write();}}
 let worldSection=null;
 const inSection=selector=>worldSection?selector.replace(/^#edbody /,'#edbody #setting-section-'+worldSection+' '):selector;
 async function click(selector,label){await js('(function(){var label='+JSON.stringify(label)+',a=Array.prototype.slice.call(document.querySelectorAll('+JSON.stringify(inSection(selector))+')).filter(function(e){return e.textContent.trim()===label||Array.prototype.some.call(e.children,function(s){return s.tagName.toLowerCase()==="span"&&s.textContent.trim()===label;});});if(a.length!==1)throw Error("button not unique: "+label+" count="+a.length);var e=a[0];e.scrollIntoView({block:"center"});if(e.classList.contains("dim")||e.classList.contains("dis"))throw Error("button disabled");e.dispatchEvent(new Event("click",{bubbles:true}));return true;})()');await delay(200);}
 const modal=label=>click('#modal .k-btn',label);
 async function tab(id){
  const tabs=await js('weTabs().map(function(tab){return {id:tab.id,label:tab.label};})');
  const section={ppos:'position',entity:'entity',riding:'riding'}[id];
  const direct=tabs.find(tab=>tab.id===id), target=direct||section&&tabs.find(tab=>tab.id==='settings');
  assert.ok(target,'route '+id+' unavailable; actual tabs: '+tabs.map(tab=>tab.id).join(', '));
  worldSection=direct?null:section;
  await click('#tabbar .ed-tab',target.label);
  await wait('WE.tab==='+JSON.stringify(target.id)+(worldSection?'&&!!document.getElementById('+JSON.stringify('setting-section-'+worldSection)+')':''));
 }
 async function item(){await raw(role,'close');await delay(300);await raw(role,'open');await wait('typeof Store!=="undefined"&&Store.docs.length>0');}
 async function self(){await item();await a.openSelf();assert.equal(await js('wpCommandCaps()'),null);}
 async function saved(trigger,{expected='saved'}={}){await a.installAudit();const before=await a.audit();await trigger();for(let n=0;n<100;n++){await delay(150);const audit=await a.audit(),sends=audit.sent.slice(before.sent.length).filter(s=>s.channel==='apply'||(s.channel==='player_extended'&&s.payload.action==='apply'));if(sends.length){assert.equal(sends.length,1,'one actual write request');const id=sends[0].payload.requestId,r=audit.received.slice(before.received.length).find(r=>r.value.requestId===id);if(r){assert.equal(r.value.status,expected,JSON.stringify(r.value));return {request:sends[0],result:r.value};}}}throw Error('no matching actual terminal receipt');}
 async function rowControl({key,label,section,selector}){return js('(function(){var rows=Array.prototype.slice.call(document.querySelectorAll('+JSON.stringify(inSection('#edbody .k-xrow'))+')),key='+JSON.stringify(key||null)+',label='+JSON.stringify(label||null)+',section='+JSON.stringify(worldSection?null:section||null)+';var found=rows.filter(function(e){var z=e.querySelector(".z"),tx=e.querySelector(".tx"),c=e.closest("[data-card]"),id=c&&c.getAttribute("data-card");return (key?(tx&&tx.getAttribute("data-tip")===key):(z&&z.textContent.trim()===label))&&(!section||(id&&id.slice(-(section.length+1))===":"+section));});if(found.length!==1)throw Error("field not unique: "+(key||label)+" count="+found.length);var row=found[0],card=row.closest(".k-card");if(card&&card.classList.contains("collapsed"))card.querySelector(".k-chead").dispatchEvent(new Event("click",{bubbles:true}));row.scrollIntoView({block:"center"});window.playerActionsControl=row.querySelector('+JSON.stringify(selector)+');if(!window.playerActionsControl)throw Error("control missing");return true;})()');}
 async function number(label,value,section){await rowControl({label,section,selector:'input.k-numin'});await js('playerActionsControl.value='+JSON.stringify(String(value))+';playerActionsControl.dispatchEvent(new Event("input",{bubbles:true}));playerActionsControl.dispatchEvent(new Event("change",{bubbles:true}));true');await delay(200);}
 const entity=async uuid=>(await raw('host','entityFields',{uuid})).entityFields;
 async function openEntity(uuid){await raw(role,'close');await delay(300);const e=await entity(uuid);await raw(role,'openEntity',{entityId:e.entityId});await wait('WE.w&&WE.w.kind==="entity"&&!WE.w.player');assert.equal(await js('WE.w.slot.uuid'),uuid);await tab('entity');await wait('!ES_WAIT');await a.installAudit();return e;}
 async function toggle(key){await rowControl({key,selector:'.k-toggle'});await js('playerActionsControl.dispatchEvent(new Event("click",{bubbles:true}));true');await delay(150);}
 await raw('host','operator',{name,grant:true});
 await command('fill -8 79 -8 16 79 16 minecraft:stone');await command('fill -8 80 -8 16 87 16 minecraft:air');
 await command('gamemode creative '+name);await command('tp '+name+' 0.5 80 0.5');
 await command('item replace entity '+name+' hotbar.0 with minecraft:paper 9');await raw(role,'select',{slot:0});await delay(500);
 await test('coordinates-real-input-top-apply-host-reopen',async()=>{await self();await tab('ppos');await wait('pxState("position").status==="ready"');const before=await a.server();await number('X',4.5,'位置');assert.equal(await js('document.querySelector("#topbar .k-apply").classList.contains("dim")'),false);const receipt=await saved(()=>click('#topbar .k-apply','应用修改'));const after=await a.server();assert.equal(after.position.x,4.5);assert.equal(after.position.y,before.position.y);await self();await tab('ppos');await wait('pxState("position").status==="ready"');assert.equal(await js('pxState("position").value.x'),4.5);assert.equal(await js('weDirty()'),false);await shot('coordinates-saved-reopened');return {before,receipt,after};});
 await command('tp '+name+' 0.5 80 0.5');
 const slime='11111111-2222-3333-4444-555555555501',boat='11111111-2222-3333-4444-555555555502';
 await command('summon minecraft:slime 2.5 80 0.5 {UUID:[I;286331153,572666675,1145328981,1431655681],Size:1,PersistenceRequired:1b}');
 await test('slime-native-byte-flags-health-save-and-reopen',async()=>{await openEntity(slime);const receipts=[];for(const key of ['NoAI','Silent','Invulnerable','NoGravity']){await toggle(key);receipts.push(await saved(()=>click('#topbar .k-apply','应用修改')));assert.equal(await js('weDirty()'),false);}let actual=await entity(slime);assert(actual.noAI&&actual.silent&&actual.invulnerable&&actual.noGravity);await number('生命值',2);receipts.push(await saved(()=>click('#topbar .k-apply','应用修改')));actual=await entity(slime);assert.equal(actual.health,2);await openEntity(slime);assert.equal(await js('weObj().NoAI'),1);assert.equal(await js('weObj().Health'),2);await shot('slime-flags-health-reopened');for(const key of ['Silent','Invulnerable','NoGravity']){await toggle(key);receipts.push(await saved(()=>click('#topbar .k-apply','应用修改')));}actual=await entity(slime);assert.equal(actual.invulnerable,false);assert.equal(actual.silent,false);assert.equal(actual.noGravity,false);assert(actual.noAI);return {receipts,actual};});
 await test('vault-passenger-native-typed-data-and-second-add',async()=>{
  await openEntity(slime);await click('#edbody .k-btn','存入保险库');await wait('document.getElementById("modal").textContent.indexOf("存入保险库")>=0');await modal('存入');await wait('!document.getElementById("modal")');
  await raw(role,'close');await command('summon minecraft:oak_boat -2.5 80 0.5 {UUID:[I;286331153,572666675,1145328981,1431655682],Invulnerable:1b}');await delay(400);await openEntity(boat);await tab('riding');
  const initialBoat=await entity(boat);
  assert.deepEqual(initialBoat.passengers,[],'fixture boat must be empty before the first Editor write');
  const receipts=[];for(let i=0;i<2;i++){
   if(i)await click('#edbody .k-btn','添加');await click('#edbody .k-btn','更换生物');
   await wait('!!document.getElementById("modal")');await click('#modal .k-btn','从保险库取生物');await wait('!!document.querySelector("#modal .k-xhead")');await modal('使用');
   await wait('!document.getElementById("modal")&&WE.rideType==="minecraft:slime"');const data=await js('WE.rideData');assert.match(data,/Invulnerable:0b/);assert.match(data,/Health:2[.]?0?f/);assert.match(data,/NoAI:1b/);
   receipts.push(await saved(()=>click('#edbody .k-btn','加上去')));const actual=await entity(boat);assert.equal(actual.passengers.length,i+1);assert.equal(actual.passengers[i].type,'minecraft:slime');assert.notEqual(actual.passengers[i].uuid,slime,'the saved copy must not be the original slime');assert.match(actual.passengers[i].snbt,/Health:2[.]?0?f/);
  }
  await openEntity(boat);await tab('riding');const actual=await entity(boat);assert.equal(actual.passengers.length,2);assert.equal(new Set(actual.passengers.map(passenger=>passenger.uuid)).size,2);await shot('vault-two-passengers-reopened');return {initialBoat,receipts,actual};
 });
 if(!single)await test('other-player-inventory-copy-backup-cancel-confirm',async()=>{
  await command('tp LanHost 0.5 80 -1.5');await command('tp LanEditor 0.5 80 0.5');
  await command('item replace entity LanHost hotbar.0 with minecraft:paper 3');await command('item replace entity LanEditor hotbar.0 with minecraft:paper 9');await command('item replace entity LanEditor enderchest.0 with minecraft:diamond 5');await command('item replace entity LanEditor armor.head with minecraft:iron_helmet');await delay(400);
  const host=(await raw('host','state')).uuid;const players=async()=>{const s=await raw('host','state');return {host:s.serverPlayers.find(p=>p.name==='LanHost').inventory[0].count,self:s.serverPlayers.find(p=>p.name===name).inventory[0].count};};
  async function begin(){await item();await js('oriel.send("open_world",{uuid:'+JSON.stringify(host)+'});true');await wait('WE.w&&WE.w.player&&!WE.w.player.self');await tab('pinv');await click('#topbar .k-apply','套用此玩家的背包');await wait('WE.w&&WE.w.player&&WE.w.player.self&&!!document.getElementById("modal")');assert.equal(await js('WE.w.player.uuid'),(await raw(role,'state')).uuid);await a.installAudit();assert.deepEqual(await js('Array.prototype.map.call(document.querySelectorAll("#modal .k-xrow .z"),function(e){return e.textContent;})'),['背包']);await modal('下一步：看会覆盖什么');}
  await begin();await wait('document.getElementById("modal").textContent.indexOf("当前数据没有备份")>=0');await modal('是，先存入');await wait('document.getElementById("modal").textContent.indexOf("确认套用")>=0');assert.deepEqual(await players(),{host:3,self:9});await shot('copy-inventory-backup-confirm');await modal('取消');assert.deepEqual(await players(),{host:3,self:9});
  await begin();await wait('document.getElementById("modal").textContent.indexOf("确认套用")>=0');const receipt=await saved(()=>modal('确认套用'));assert.deepEqual(await players(),{host:3,self:3});await self();assert.equal(await js('weDirty()'),false);const world=await js('WE.w');assert.equal(world.views.player.ender.slots.find(s=>s.slot===0).stack.count,5);assert.equal(world.views.player.container.slots.find(s=>s.slot===39).stack.id,'minecraft:iron_helmet');await shot('copy-inventory-self-reopened');return {receipt,world};
 });
 if(!single)await test('remote-revoked-permission-retains-position-draft',async()=>{await self();await tab('ppos');await wait('pxState("position").status==="ready"');await number('X',6.5,'位置');const before=await a.server();await raw('host','operator',{name,grant:false});await delay(400);const receipt=await saved(()=>click('#topbar .k-apply','应用修改'),{expected:'rejected'});const after=await a.server();assert.equal(after.position.x,before.position.x);assert.equal(await js('pxState("position").draft.x'),6.5);await shot('coordinates-real-permission-rejected');await raw('host','operator',{name,grant:true});return {receipt,before,after};});
 if(single)await test('small-sound-row-health-hint-and-modal-theme',async()=>{
  await openEntity(slime);await raw(role,'resizeWindow',{width:854,height:480});await delay(1400);await wait('document.querySelectorAll("#edbody .egg-who .k-snd").length>0');
  await js('document.querySelector("#edbody .egg-who").scrollIntoView({block:"start"});true');
  const layout=await js('(function(){function b(e){var r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,text:e.textContent};}var h=document.querySelector("#edbody .egg-who"),s=h.querySelector(".ed-sounds"),row=s.closest(".egg-actions")||s;return {header:b(h),sound:b(s),controls:Array.prototype.map.call(s.children,b),actions:Array.prototype.filter.call(h.children,function(e){return e!==row;}).map(b)};})()');
  writeFileSync(join(out,'player-actions-small-layout.json'),JSON.stringify(layout,null,2));
  assert(layout.actions.length&&layout.sound.y>=Math.max(...layout.actions.map(b=>b.y+b.h))-1,'sound controls follow the header actions on their own row');assert.deepEqual(layout.controls.map(b=>b.text),['受伤','死亡'],'slime provides hurt and death sounds, without an idle call');assert(layout.controls.every(b=>b.w>30&&b.h<30),'labels remain horizontal');await shot('small-sound-own-row');
  const serverBefore=await entity(slime);
  await number('生命值',6);
  const hint=await js('(function(){var o=weObj(),row=o.attributes.find(function(a){return Reg.full(a.id)==="minecraft:max_health";});return {health:o.Health,max:row.base,dirty:weDirty()};})()');
  assert.deepEqual(hint,{health:6,max:6,dirty:true},'known max-health attribute is linked in the draft');
  assert.equal((await entity(slime)).health,serverBefore.health,'draft preview cannot change server health');
  await shot('small-health-linked-limit');
  await js('openSettings();true');
  const theme=await js('(function(){var e=document.querySelector("#modal .k-mh .k-mini"),s=getComputedStyle(e),r=e.getBoundingClientRect();return {theme:document.documentElement.getAttribute("data-theme"),color:s.color,tint:s.getPropertyValue("-mc-tint"),width:r.width,height:r.height};})()');
  assert.equal(theme.theme,'dark');assert(theme.width>0&&theme.height>0);await shot('modal-close-dark');
  await js('(function(){document.querySelector("#modal .k-mh .k-mini").dispatchEvent(new Event("click",{bubbles:true}));return true;})()');
  await wait('!document.getElementById("modal")');
  await raw(role,'resizeWindow',{width:1280,height:800});return {layout,hint,theme};
 });
 await raw(role,'close');
 writeFileSync(join(out,'player-actions-result.json'),JSON.stringify({status:'PASS',mode,results,scope:single?'unpublished integrated server':'real full-backend LAN; observer Oriel only'},null,2));
}

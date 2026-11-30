import { appendFileSync, writeFileSync, readFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { resolve, join } from 'node:path';
import { MCTest, PageProbe, clickPage, delay, publishProbe } from './lib.mjs';
import { parseSnbt } from './effects.nbt.mjs';
const out = resolve(process.env.EDITOR_LIVE_TEST_EVIDENCE || 'logs/live-test/pages');
const run = join(out, 'mctest-run');
mkdirSync(out, { recursive: true });
const entity = (name, label, nbt = '', extra = {}) => ({
  name, kind: 'entity', type: name, tabs: label === '交易' ? ['交易', '设置'] : ['设置', '数据'],
  section: label === '关系' ? 'relations' : label === '姿势' ? 'pose' : label === '交易' ? null : 'specific',
  text: label === '实体设置' || label === '交易' ? [] : [label], nbt, ...extra
});
const block = (name, label, extra = {}) => ({
  name, kind: 'block', type: name, tabs: label === '容器' ? ['容器', '设置'] : ['设置', '数据'],
  section: label === '容器' ? null : label === '刷怪设置' ? 'spawner' : 'block',
  text: label === '容器' ? [] : [label], ...extra
});
const cases = [
  entity('wolf', '关系', 'Owner:[I;1,2,3,4],Sitting:1b'),
  entity('wolf-untamed', '关系', '', { type: 'wolf' }),
  entity('donkey', '实体设置', 'Tame:1b,ChestedHorse:1b,equipment:{saddle:{id:"minecraft:saddle",count:1}}', { text: ['驯服与骑乘', '驮兽箱子'] }),
  entity('horse', '驯服与骑乘', 'Tame:1b,equipment:{saddle:{id:"minecraft:saddle",count:1}}'),
  entity('llama', '实体设置', 'Tame:1b,ChestedHorse:1b,Strength:3', { text: ['驯服与骑乘', '驮兽箱子'] }),
  entity('item', '掉落物', 'Item:{id:"minecraft:diamond",count:1},PickupDelay:32767s,Age:-32768s,Motion:[0d,0d,0d],NoGravity:1b', { editorPick: true, aimY: -59.875 }),
  entity('item-behind-chest', '名称', 'Item:{id:"minecraft:diamond",count:1},PickupDelay:32767s', { type: 'item', tabs: ['容器', '设置'], section: null, text: [], slots: 27, aimY: -59.8, commands: ['setblock 0 -60 2 chest'] }),
  entity('item-out-of-reach', '背包', 'Item:{id:"minecraft:diamond",count:1},PickupDelay:32767s', { type: 'item', tabs: ['设置', '背包'], section: 'status', text: ['生命与饥饿', '饥饿值'], z: 8, aimY: -59.8 }),
  entity('falling_block', '下落方块', 'BlockState:{Name:"minecraft:sand"},Time:-100000,NoGravity:1b', { y: -59, aimY: -58.5 }),
  entity('tnt', 'TNT', 'fuse:30000,NoGravity:1b'),
  entity('creeper', '苦力怕'), entity('enderman', '末影人', 'carriedBlockState:{Name:"minecraft:stone"}'),
  entity('area_effect_cloud', '药水云', 'Duration:100000,Radius:1f,WaitTime:100000', { editorPick: true, aimY: -59.9 }),
  entity('experience_orb', '经验球', 'Value:5s,Age:-30000s', { editorPick: true, freezeFixture: true, aimY: -59.8 }),
  entity('arrow', '箭', 'NoGravity:1b,pickup:0b', { editorPick: true, y: -59, aimY: -58.9 }),
  entity('interaction', '交互实体', 'width:1f,height:2f'),
  entity('chest_minecart', '实体设置'), entity('command_block_minecart', '实体设置'), entity('furnace_minecart', '矿车显示的方块'),
  entity('oak_boat', '船', '', { aimY: -59.8 }), entity('oak_chest_boat', '实体设置', '', { aimY: -59.8 }),
  entity('zombie_villager', '僵尸村民转化'), entity('villager', '交易'), entity('armor_stand', '姿势'),
  entity('team-leash', '关系', 'leash:[I;2,-60,3]', { type: 'cow', before: ['setblock 2 -60 3 oak_fence'], commands: ['team add pages', 'team join pages @e[tag=pages]'], text: ['队伍', '拴绳', '被拴着'] }),
  block('beacon', '方块设置'), block('hopper', '方块设置'), block('crafter', '方块设置'), block('chest', '容器', { slots: 27 }),
  block('chest-double', '容器', { type: 'chest', double: true }), block('trapped_chest-double', '容器', { type: 'trapped_chest', double: true }),
  block('end_gateway', '折跃门'), block('structure_block', '结构方块'), block('jigsaw', '拼图方块'),
  block('vault', '宝库'), block('vault-ominous', '宝库', { type: 'vault', state: '[ominous=true]' }),
  block('sculk_sensor', '幽匿感测体'), block('calibrated_sculk_sensor', '幽匿感测体'), block('sculk_shrieker', '幽匿尖啸体'),
  block('sculk_catalyst', '幽匿催生体'), block('bell', '钟'), block('conduit', '潮涌核心'), block('decorated_pot', '纹饰陶罐'),
  block('enchanting_table', '名称', { nbt: '{CustomName:"PagesTable"}', values: ['PagesTable'] }),
  block('spawner', '刷怪设置', { nbt: '{Delay:30000s,SpawnData:{entity:{id:"minecraft:pig"}},SpawnPotentials:[{weight:1,data:{entity:{id:"minecraft:pig"}}}]}' }),
  block('trial_spawner', '刷怪设置', { nbt: '{normal_config:{spawn_potentials:[{weight:1,data:{entity:{id:"minecraft:pig"}}}]},ominous_config:{spawn_potentials:[{weight:1,data:{entity:{id:"minecraft:zombie"}}}]}}' }),
  { name: 'mob-spawner-item', kind: 'item', item: 'minecraft:spawner[minecraft:block_entity_data={id:"minecraft:mob_spawner",SpawnData:{entity:{id:"minecraft:pig"}},SpawnPotentials:[{weight:1,data:{entity:{id:"minecraft:pig"}}}]}]', tabs: ['设置', '数据'], section: 'entity', card: '[data-setting-key="spawner"]', text: ['刷怪', 'minecraft:pig'], spawner: true },
  { name: 'variant-item', kind: 'item', item: 'minecraft:bucket[minecraft:cat/variant="minecraft:black"]', tabs: ['设置', '数据'], section: 'entity', card: '[data-component~="cat/variant"]', variant: true }
];
let mc, owned = false, seq = 0;
const rows = [], started = new Date().toISOString();
const assert = (ok, message) => { if (!ok) throw new Error(message); };
function readPage(selector) {
  const query = (root, css, map) => Array.prototype.map.call(root.querySelectorAll(css), map);
  const body = document.querySelector('#edbody');
  const scope = document.querySelector(selector);
  const tabs = query(document, '#tabbar .ed-tab', node => ({text: node.querySelector('span').textContent.trim(), active: node.classList.contains('on')}));
  const loading = document.querySelector('.ed-loading');
  const target = typeof WE !== 'undefined' && WE.w;
  const bodyRect = body ? body.getBoundingClientRect() : null;
  return {
    tabs: tabs.map(tab => tab.text), selected: (tabs.find(tab => tab.active) || {}).text,
    loading: loading ? loading.textContent : null,
    target: target ? {type: target.type, uuid: target.slot && target.slot.uuid} : null,
    body: bodyRect ? {left: bodyRect.left, top: bodyRect.top, right: bodyRect.right, bottom: bodyRect.bottom, scroll: body.scrollTop} : null,
    sections: body ? query(body, '.setting-section', node => node.id) : [],
    scope: scope ? {
      text: scope.textContent,
      controls: scope.querySelectorAll('input, textarea, .k-btn, .k-chead, .k-xrow, .x-row, .k-toggle').length,
      values: query(scope, 'input, textarea', node => node.value),
      spawnerControls: scope.querySelectorAll('.spawner-entity .k-btn').length,
      box: {width: scope.getBoundingClientRect().width, height: scope.getBoundingClientRect().height}
    } : null,
    slots: body ? query(body, '.k-cgrid .slot', node => {
      const item = node.querySelector('item');
      return item ? {id: item.getAttribute('id'), count: item.getAttribute('count'), components: item.getAttribute('components')} : null;
    }) : [],
    variants: scope ? query(scope, '.k-vent', node => {
      const rect = node.getBoundingClientRect();
      return {type: node.getAttribute('type'), components: node.getAttribute('components'), x: rect.x, y: rect.y, width: rect.width, height: rect.height, viewportWidth: window.innerWidth, viewportHeight: window.innerHeight};
    }) : []
  };
}
async function dom(selector) {
  const id = `pages-${process.pid}-${++seq}`;
  const js = '(' + readPage.toString() + ')(' + JSON.stringify(selector) + ')';
  await publishProbe(run, { id, js });
  for (let i = 0; i < 100; i++) {
    await delay(50);
    let r;
    try { r = JSON.parse(readFileSync(join(run, 'page-response.json'), 'utf8')); }
    catch (e) { if (e.code === 'ENOENT' || e instanceof SyntaxError) continue; throw e; }
    if (r.id !== id) continue;
    appendFileSync(join(out, 'page.jsonl'), JSON.stringify(r) + '\n');
    assert(!r.visible && !r.focused, 'Hidden window safety assertion failed');
    assert(!r.error, r.error); return r.value;
  }
  throw new Error('Read-only DOM probe timeout');
}
async function ready(row, selector) {
  const deadline = Date.now() + 15000;
  do {
    row.dom = await dom(selector);
    if (!row.dom.loading && row.dom.selected) return;
    await delay(150);
  } while (Date.now() < deadline);
  throw new Error('Editor did not become ready: ' + JSON.stringify({loading: row.dom.loading, tabs: row.dom.tabs, selected: row.dom.selected}));
}
function knownWarning(entry) {
  if (entry.level !== 'WARN' || entry.exception) return null;
  const message = entry.message;
  const prefix = '[cadeditor:ui/index.html] cadeditor:ui/';
  const css = message.startsWith(prefix) && /^([^:]+):[0-9]+:[0-9]+: (.+)$/.exec(message.slice(prefix.length));
  if (css) {
    const [, file, detail] = css;
    const properties = {'editor.css': 'resize: none', 'js/experimental/settings-layout/layout.css': 'resize: none', 'rich-text.css': 'text-decoration-style: dotted'};
    if (Object.hasOwn(properties, file) && detail === "warning [unknown-property] Invalid declaration '" + properties[file] + "' (not a supported property)") return 'Oriel CSS compatibility';
  }
  const perf = '[CAD-Editor-Recast] [CAD-Editor-Perf] page=cadeditor:ui/index.html stage=';
  if (message.startsWith(perf) && /^(first_frame_callback|boot) load_ms=[0-9]+(?:[.][0-9]+)? slow=true$/.test(message.slice(perf.length))) return 'Slow page load';
  const world = '[CAD-Editor-Recast] [物品工坊阶段] 结束：打开方块、实体或玩家页面；stage=boot.world；耗时=';
  if (message.startsWith(world) && /^[0-9]+ms$/.test(message.slice(world.length))) return 'Slow world setup';
  const render = '[CAD-Editor-Recast] [物品工坊阶段] 结束：绘制物品编辑界面；stage=item.render；耗时=';
  if (message.startsWith(render) && /^[0-9]+ms$/.test(message.slice(render.length))) return 'Slow item render';
  return null;
}
function previewPixels(path, box) {
  const png = readFileSync(path), chunks = []; let width, height, channels;
  for (let p = 8; p < png.length;) {
    const n = png.readUInt32BE(p), type = png.toString('ascii', p + 4, p + 8), data = png.subarray(p + 8, p + 8 + n); p += n + 12;
    if (type === 'IHDR') {
      width = data.readUInt32BE(0); height = data.readUInt32BE(4); channels = data[9] === 6 ? 4 : data[9] === 2 ? 3 : 0;
      assert(data[8] === 8 && channels && data[12] === 0, 'Unsupported screenshot PNG format');
    }
    if (type === 'IDAT') chunks.push(data);
  }
  const raw = inflateSync(Buffer.concat(chunks)), stride = width * channels, pixels = Buffer.alloc(height * stride);
  const paeth = (a, b, c) => { const p = a + b - c, da = Math.abs(p - a), db = Math.abs(p - b), dc = Math.abs(p - c); return da <= db && da <= dc ? a : db <= dc ? b : c; };
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)]; assert(f <= 4, 'Invalid PNG filter');
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? pixels[y * stride + x - channels] : 0, b = y ? pixels[(y - 1) * stride + x] : 0, c = y && x >= channels ? pixels[(y - 1) * stride + x - channels] : 0;
      pixels[y * stride + x] = (raw[y * (stride + 1) + 1 + x] + [0, a, b, Math.floor((a + b) / 2), paeth(a, b, c)][f]) & 255;
    }
  }
  const colors = new Set();
  const x0 = Math.max(0, Math.floor(box.x * width / box.viewportWidth)), x1 = Math.min(width, Math.ceil((box.x + box.width) * width / box.viewportWidth));
  const y0 = Math.max(0, Math.floor(box.y * height / box.viewportHeight)), y1 = Math.min(height, Math.ceil((box.y + box.height) * height / box.viewportHeight));
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const p = y * stride + x * channels; colors.add(pixels.subarray(p, p + 3).toString('hex')); }
  return { crop: [x0, y0, x1, y1], colors: colors.size, nonUniform: colors.size > 1, note: 'Pixel variation only; does not establish appearance correctness' };
}
function report() {
  writeFileSync(join(out, 'report.json'), JSON.stringify({ started, cases: rows }, null, 2));
  writeFileSync(join(out, 'report.md'), ['# 新页面实机 smoke', '', '通过仅代表列出的 DOM/游戏数据断言。截图不代表人工视觉验收。已知 CSS 兼容及首帧耗时警告另列，其他警告和错误仍使本场失败。', '', '| Target | Status | Seconds | Tabs | Evidence / error |', '|---|---|---:|---|---|', ...rows.map(r => `| ${r.name} | ${r.status} | ${((r.ms || 0) / 1000).toFixed(2)} | ${(r.dom?.tabs || []).join('、')} | [截图](${r.name}.png) · [回单](${r.name}.json) ${(r.warnings || []).map(w => w.kind).filter((kind, index, kinds) => kinds.indexOf(kind) === index).join('、')} ${(r.error || '').replaceAll(/[\r\n|]/g, ' ')} |`)].join('\n'));
}
const call = (m, p, t) => mc.call(m, p, t);
const command = command => call('command', { command, ticks: 1 });
const wait = (ticks = 5) => call('waitFor', { condition: `ticks:${ticks}` });
async function waitForFixtureBlock(expected, x = 0) {
  const position = { x, y: -60, z: 3, source: 'server' };
  const deadline = Date.now() + 5500;
  let block;
  do {
    block = await call('block', position);
    if (block.loaded && block.id === expected) return block;
    await wait(2);
  } while (Date.now() < deadline);
  throw new Error('Server fixture did not reach ' + expected + ': ' + JSON.stringify(block));
}
async function acquireTarget(row, at, expected) {
  const deadline = Date.now() + 5500;
  do {
    await call('lookAt', at);
    await wait(4);
    row.player = await call('player');
    if (expected(row.player.lookingAt)) return;
  } while (Date.now() < deadline);
  throw new Error('Fixture target did not settle at ' + JSON.stringify(at) + '; actual=' + JSON.stringify(row.player.lookingAt));
}
async function revealVariant(row, selector) {
  for (let attempt = 0; attempt < 15; attempt++) {
    const variant = row.dom.variants.find(v => v.type === 'minecraft:cat' && v.width > 0 && v.height > 0);
    assert(variant, 'Missing nonempty .k-vent cat preview');
    assert(parseSnbt(variant.components)['minecraft:cat/variant'] === 'minecraft:black', 'Preview does not use the fixture cat variant');
    const body = row.dom.body;
    const bottom = Math.min(body.bottom, variant.viewportHeight);
    if (variant.x >= body.left && variant.x + variant.width <= body.right && variant.y >= body.top && variant.y + variant.height <= bottom) return variant;
    const distance = (body.top + bottom) / 2 - (variant.y + variant.height / 2);
    const amount = Math.sign(distance) * Math.min(6, Math.max(1, Math.floor(Math.abs(distance) / 36)));
    const snap = await call('snapshot');
    await call('scroll', {amount, x: (body.left + body.right) / 2 * snap.guiWidth / variant.viewportWidth, y: (body.top + bottom) / 2 * snap.guiHeight / variant.viewportHeight});
    await wait(3);
    row.dom = await dom(selector);
  }
  throw new Error('Cat preview could not be scrolled into the editor viewport: ' + JSON.stringify({body: row.dom.body, variants: row.dom.variants}));
}
async function close() {
  for (let i = 0; i < 5; i++) { if (!(await call('snapshot')).screen) return; await call('key', { key: 'escape' }); await wait(2); }
  throw new Error('Escape did not close page');
}
try {
  const deadline = Date.now() + 300000;
  while (Date.now() < deadline) {
    mc = new MCTest('ws://127.0.0.1:25599/', r => appendFileSync(join(out, 'rpc.jsonl'), JSON.stringify(r) + '\n'));
    try { await mc.connect(2000); break; } catch { mc.close(); await delay(1000); }
  }
  const status = await call('status');
  assert(resolve(status.gameDir).toLowerCase() === run.toLowerCase(), 'Refusing foreign Minecraft'); owned = true;
  writeFileSync(join(out, 'mctest-ready.json'), JSON.stringify(status));
  writeFileSync(join(out, 'owned-client-pid.txt'), String(status.pid));
  await call('world.create', { name: 'Pages', flat: true, gamemode: 'creative', cheats: true }, 180000);
  const probe = new PageProbe(run, out);
  for (const c of cases) {
    const begin = Date.now(), row = { name: c.name, expectedTabs: c.tabs, status: 'PASS' }; rows.push(row);
    let cursor, frozen = false;
    try {
      cursor = (await call('logs', { level: 'INFO', limit: 1 })).next;
      await close();
      for (const cmd of ['clear @s', 'tp @e[tag=pages] 100 -60 100', 'kill @e[tag=pages]', 'fill -1 -60 2 2 -58 4 air', 'tp @s 0.5 -60 0.5 0 -70']) await command(cmd);
      await call('selectSlot', { slot: 0 });
      if (c.kind === 'entity') {
        if (c.freezeFixture) {
          frozen = true;
          await command('tick freeze');
        }
        for (const cmd of c.before || []) await command(cmd);
        await command(`summon minecraft:${c.type} 0.5 ${c.y || -60} ${c.z || 3} {Tags:["pages"],NoAI:1b,Invulnerable:1b,PersistenceRequired:1b${c.nbt ? ',' + c.nbt : ''}}`);
        for (const cmd of c.commands || []) await command(cmd);
        const at = { x: 0.5, y: c.aimY || -59.3, z: c.aimZ ?? ((c.z || 3) + 0.5) };
        if (c.editorPick) {
          const fixtures = (await call('entities', {type: 'minecraft:' + c.type, radius: 6})).entities;
          assert(fixtures.length === 1 && fixtures[0].uuid, 'Expected exactly one editor-only pick fixture: ' + JSON.stringify(fixtures));
          row.fixture = fixtures[0];
          await call('lookAt', {x: row.fixture.pos.x, y: row.fixture.pos.y + c.aimY - (c.y || -60), z: row.fixture.pos.z});
          await wait(4);
        } else await acquireTarget(row, at, hit => c.name === 'item-behind-chest' ? hit?.block === 'minecraft:chest' && hit.pos.z === 2 :
          c.name === 'item-out-of-reach' ? hit == null : hit?.entityType === 'minecraft:' + c.type);
      } else if (c.kind === 'block') {
        await waitForFixtureBlock('minecraft:air');
        if (c.double) {
          await waitForFixtureBlock('minecraft:air', 1);
          await command(`setblock 0 -60 3 minecraft:${c.type}[facing=north,type=left]`);
          await command(`setblock 1 -60 3 minecraft:${c.type}[facing=north,type=right]`);
          await command('item replace block 0 -60 3 container.0 with minecraft:diamond 3');
          await command('item replace block 1 -60 3 container.0 with minecraft:emerald 5');
        } else await command(`setblock 0 -60 3 minecraft:${c.type}${c.state || ''}${c.nbt || ''}`);
        row.target = await waitForFixtureBlock('minecraft:' + c.type);
        await acquireTarget(row, { x: 0.5, y: -59.5, z: 3.5 }, hit => hit?.block === 'minecraft:' + c.type && hit.pos.z === 3);
      } else await command(`give @s ${c.item}`);
      await wait(5);
      row.player = await call('player');
      cursor = (await call('logs', { level: 'INFO', limit: 1 })).next;
      await call('keybind', { name: 'key.cadeditor.edit', action: 'tap' });
      await call('waitFor', { condition: 'screen:OrielScreen', timeoutTicks: 80 });
      const selector = (c.section ? '#setting-section-' + c.section : '#edbody') + (c.card ? ' ' + c.card : '');
      await ready(row, selector);
      if (c.editorPick) assert(row.dom.target?.type === row.fixture.type && row.dom.target.uuid === row.fixture.uuid,
        'Editor did not open the aimed fixture: ' + JSON.stringify({expected: row.fixture, vanillaHit: row.player.lookingAt, actual: row.dom.target}));
      for (const tab of c.tabs) assert(row.dom.tabs.includes(tab), `Missing tab ${tab}; actual=${JSON.stringify(row.dom.tabs)}`);
      await clickPage(mc, probe, c.kind === 'item' ? { selector: '#edtab-settings' } : { selector: '#tabbar .ed-tab', text: c.tabs[0] }); await wait(5);
      await ready(row, selector);
      assert(row.dom.selected === c.tabs[0], `Selected ${row.dom.selected}, expected ${c.tabs[0]}`);
      const scope = row.dom.scope;
      assert(scope && scope.box.width > 0 && scope.box.height > 0, `Missing visible scope ${selector}; sections=${JSON.stringify(row.dom.sections)}`);
      for (const text of c.text || []) assert(scope.text.includes(text), `Missing ${text} in ${selector}: ${scope.text}`);
      for (const value of c.values || []) assert(scope.values.includes(value), `Missing input value ${value} in ${selector}`);
      if (c.slots || c.double) assert(row.dom.slots.length === (c.slots || 54), `Expected ${c.slots || 54} slots, got ${row.dom.slots.length}`);
      else assert(scope.controls > 0, `No rendered controls in ${selector}`);
      if (c.spawner) assert(scope.spawnerControls > 0, 'Missing current mob controls in the item spawner card');
      if (c.variant) row.variant = await revealVariant(row, selector);
      if (c.double) {
        // Clear a real slot in the opposite half through its popup, then read BOTH server blocks.
        row.before = await Promise.all([0, 1].map(x => call('block', { x, y: -60, z: 3, source: 'server' })));
        assert(row.dom.slots.some(s => s?.id === 'minecraft:diamond' && s.count === '3'), 'First-half diamond count missing from native slot');
        const opposite = row.dom.slots.findIndex(s => s?.id === 'minecraft:emerald' && s.count === '5');
        assert(opposite >= 0, 'Opposite-half emerald slot missing from DOM');
        await clickPage(mc, probe, { selector: '#edbody .k-cgrid .slot', index: opposite }); await delay(350); await wait(3);
        await clickPage(mc, probe, { selector: '.k-stackpop .k-btn[data-tip="清空这一格"]', text: '清空' }); await wait(3);
        await clickPage(mc, probe, { selector: '.k-apply' }); await wait(10); await close();
        row.after = await Promise.all([0, 1].map(x => call('block', { x, y: -60, z: 3, source: 'server' })));
        const stacks = row.after.map(b => parseSnbt(b.blockEntity?.nbt || '{}').Items || []);
        assert(stacks[0].some(s => s.id === 'minecraft:diamond' && s.count === 3), 'First half changed unexpectedly');
        assert(stacks[1].length === 0, 'Opposite half was not cleared');
        await call('keybind', { name: 'key.cadeditor.edit', action: 'tap' }); await wait(10);
      }
    } catch (e) { row.status = 'FAIL'; row.error = e.stack; }
    finally {
      if (frozen) {
        try { await command('tick unfreeze'); }
        catch (e) { row.status = 'FAIL'; row.error = [row.error, e.stack].filter(Boolean).join('\n'); }
      }
    }
    try {
      row.screenshot = await call('screenshot', { name: c.name, maxSize: 1280 }); copyFileSync(row.screenshot.path, join(out, `${c.name}.png`));
      if (row.variant) {
        row.previewPixels = previewPixels(row.screenshot.path, row.variant);
        assert(row.previewPixels.nonUniform, 'Variant preview has no visible pixel variation');
      }
      row.logs = await call('logs', { since: cursor, level: 'INFO', limit: 1000 });
      assert(Array.isArray(row.logs.lines), 'Unrecognized MCTest log response');
      const entries = row.logs.lines.filter(e => /WARN|ERROR/.test(e.level) || /Exception|(?:JavaScript|JS).*error/i.test(e.message + ' ' + (e.exception || '')));
      row.warnings = entries.map(entry => ({kind: knownWarning(entry), ...entry}));
      const unexpected = row.warnings.filter(entry => !entry.kind);
      assert(unexpected.length === 0, `Unexpected WARN/ERROR logs: ${JSON.stringify(unexpected)}`);
    } catch (e) { row.status = 'FAIL'; row.error = (row.error || '') + '\n' + e.message; }
    row.ms = Date.now() - begin;
    writeFileSync(join(out, `${c.name}.json`), JSON.stringify(row, null, 2)); report();
    try { await close(); } catch {}
  }
} catch (e) { writeFileSync(join(out, 'mctest-error.txt'), e.stack); process.exitCode = 1; }
finally {
  for (const c of cases) if (!rows.some(r => r.name === c.name)) rows.push({ name: c.name, status: 'SKIP', error: 'Run aborted before this target' });
  report();
  if (rows.some(r => r.status !== 'PASS')) process.exitCode = 1;
  if (owned) { try { await call('quit', {}, 10000); } catch {} }
  mc?.close();
}

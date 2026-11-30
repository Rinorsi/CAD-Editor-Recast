import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { delay, MCTest, publishProbe } from './lib.mjs';

const out = resolve(process.env.EDITOR_LIVE_TEST_EVIDENCE);
const run = join(out, 'mctest-run');
const mc = new MCTest();
const results = {};
let sequence = 0;
let owned = false;

async function evaluate(js, waitForPage = false) {
  let id = 'item-vault-' + ++sequence;
  await publishProbe(run, { id, js });
  for (let attempt = 0; attempt < 100; attempt++) {
    await delay(30);
    let reply;
    try { reply = JSON.parse(readFileSync(join(run, 'page-response.json'), 'utf8')); }
    catch (error) { if (error.code === 'ENOENT' || error instanceof SyntaxError) continue; throw error; }
    if (reply.id !== id) continue;
    if (reply.error) {
      if (waitForPage && reply.error.includes('No value present') && attempt < 99) {
        id = 'item-vault-' + ++sequence;
        await publishProbe(run, { id, js });
        continue;
      }
      throw new Error(reply.error);
    }
    assert(!reply.visible && !reply.focused);
    return reply.value;
  }
  throw new Error('Page probe timed out');
}

const command = command => mc.call('command', { command, ticks: 1 });
const tap = name => mc.call('keybind', { name, action: 'tap' });
const close = () => mc.call('key', { key: 'escape' });
const vaultSnapshot = () => evaluate("({text:document.querySelector('.vt-list').textContent, rows:document.querySelectorAll('.vt-list .k-xrow').length})");
try {
  const deadline = Date.now() + 300000;
  while (Date.now() < deadline) {
    try { await mc.connect(); break; } catch (error) {
      if (Date.now() >= deadline) throw error;
      await delay(1000);
    }
  }
  const status = await mc.call('status');
  assert.equal(resolve(status.gameDir).toLowerCase(), run.toLowerCase());
  owned = true;
  writeFileSync(join(out, 'mctest-ready.json'), JSON.stringify(status));
  await mc.call('world.create', { name: 'item-vault', flat: true, gamemode: 'creative', cheats: true }, 180000);
  await mc.call('look', { yaw: 0, pitch: -70 });
  const simple = 'minecraft:diamond_sword';
  const lore = Array.from({ length: 60 }, (_, index) => '"Line ' + index + ': ' + 'detail '.repeat(10) + '"');
  const complex = simple + '[minecraft:lore=[' + lore.join(',') + '],minecraft:custom_name="Complex sword",minecraft:damage=12,minecraft:repair_cost=3,minecraft:enchantment_glint_override=true,minecraft:rarity="rare",minecraft:unbreakable={},minecraft:custom_data={marker:4b}]';
  results.items = [];
  for (const [kind, item] of [['warmup', simple], ['simple', simple], ['complex', complex], ['simple', simple], ['complex', complex]]) {
    await command('item replace entity @s weapon.mainhand with ' + item);
    await delay(250);
    const started = performance.now();
    await tap('key.cadeditor.edit');
    const proof = await evaluate("Store.doc() && ({id:Store.doc().id,components:Object.keys(Store.doc().comps),count:Store.doc().count})", true);
    results.items.push({ kind, observedMs: Math.round(performance.now() - started), ...proof });
    assert.equal(proof.id, simple);
    if (kind === 'complex') {
      assert(proof.components.includes('lore') && proof.components.includes('custom_data'));
      await delay(500);
      assert(await evaluate("!!document.querySelector('.ed-stage item, .ed-stage model') && /Line 59/.test(document.querySelector('.k-scrollbox.tip').textContent)"));
    }
    await close();
    await delay(250);
  }
  await tap('key.cadeditor.vault');
  await delay(2000);
  results.empty = await vaultSnapshot();
  await evaluate("Vault.save({id:'minecraft:diamond',count:1,comps:{},removed:{}},{name:'Vault first-open proof'},function(r){window.vaultSaveProof=r;}); true");
  await delay(500);
  results.save = await evaluate('window.vaultSaveProof');
  assert(results.save?.ok);
  await close();
  await delay(250);
  for (const pass of ['firstOpen', 'reopen']) {
    await tap('key.cadeditor.vault');
    await delay(2000);
    results[pass] = await vaultSnapshot();
    await close();
    await delay(250);
  }
  assert(results.empty.text.trim() && !results.empty.text.includes('function emptyText'));
  assert.equal(results.empty.rows, 0);
  assert(results.firstOpen.text.includes('Vault first-open proof'));
  assert(results.reopen.text.includes('Vault first-open proof'));
} catch (error) {
  writeFileSync(join(out, 'mctest-error.txt'), String(error.stack || error));
  process.exitCode = 1;
} finally {
  writeFileSync(join(out, 'item-vault-results.json'), JSON.stringify(results, null, 2));
  if (owned) {
    try { await mc.call('world.leave', {}, 135000); } catch {}
    try { await mc.call('quit', {}, 10000); } catch {}
  }
  mc.close();
}

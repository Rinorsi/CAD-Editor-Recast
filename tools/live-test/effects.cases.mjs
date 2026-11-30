// Minecraft 26.1.2 IDs/field shapes checked against docs/component-schema-26.1.2.json.
// All edits are visible UI controls. No page controller functions or bridge sends.
export const controls = {
  itemData: { selector: '.ed-tab#edtab-item-stack', text: '数据' },
  snbtFormat: { selector: '#edtools .k-segi', text: 'SNBT' },
  fullData: { selector: '.k-chead', contains: '带类型的 SNBT' },
  snbt: { selector: 'textarea.ed-snbt' },
  apply: { selector: '.k-apply' },
  confirm: { selector: '.k-btn', text: '应用到游戏' },
  state: { selector: '.ed-tab', text: '设置' },
  data: { selector: '.ed-tab', text: '数据' },
  health: { selector: '#setting-section-status input.k-numin', label: '生命' },
  saturation: { selector: '#setting-section-status input.k-numin', label: '饱和度' },
  food: { selector: '#setting-section-status input.k-numin', label: '饥饿值' },
  current: { selector: '#setting-section-status .k-chead', contains: '生命与饥饿' },
  blockName: { selector: 'textarea.k-rdta[placeholder="输入新名称；留空 = 恢复默认名称"]' },
  nameCard: { selector: '.k-chead', contains: '留空 = 用方块原来的名字' },
  sign: { selector: '.we-signdoc textarea.k-rdta' },
  signCard: { selector: '.k-chead', contains: '文字' },
  signFront: { selector: '#edbody .k-segi', text: '正面' },
  signBack: { selector: '#edbody .k-segi', text: '背面' },
  commandCard: { selector: '#setting-section-block .k-chead', contains: '命令' },
  command: { selector: 'textarea.we-cmd' },
  commandInvalid: { selector: '.cma-st.bad' },
  commandValid: { selector: '.cma-st.ok' },
  entityTab: { selector: '.ed-tab', text: '设置' },
  entityCommon: { selector: '#setting-section-entity .k-chead', contains: '常用设置' },
  entityHealth: { selector: '#setting-section-entity input.k-numin', label: '生命值' },
  entityName: { selector: '#setting-section-entity input[placeholder="不填就没有名字"]' },
  vault: { selector: '#topbar .k-ibtn[data-tip^="保险库："]' },
  saveItem: { selector: '#modal .k-btn', text: '存入当前物品' },
  save: { selector: '.k-btn', text: '存入' },
  give: { selector: '.k-btn', text: '给我' },
};
const item = (name, component, base, value, effect, extra = {}) => ({
  name, tier: 'quick', page: 'item', components: [component], base,
  edit: { kind: 'stack', stack: `{id:"minecraft:${base}",count:1,components:{"minecraft:${component}":${value}}}` },
  effect, ...extra,
});
const tooltip = text => ({ kind: 'tooltip', contains: text });
const data = (component, value) => ({ kind: 'component', predicate: `minecraft:${component}=${value}`, note: '无游戏效果可观察：本套仅验数据保存，不代表视觉验收' });
export const cases = [
  item('attack-damage', 'attribute_modifiers', 'stick', '[{type:"minecraft:attack_damage",id:"effects:test",amount:8,operation:"add_value",slot:"mainhand"}]', { kind: 'attack', damage: 9 }),
  item('sharpness', 'enchantments', 'diamond_sword', '{"minecraft:sharpness":3}', { kind: 'attack', damage: 9 }),
  item('food-nutrition', 'food', 'apple', '{nutrition:6,saturation:0}', { kind: 'eat', food: 10, initialFood: 4 }),
  item('consume-fast', 'consumable', 'apple', '{consume_seconds:0.1}', { kind: 'eat', food: 8, initialFood: 4, ticks: 5 }),
  item('unbreakable-mining', 'unbreakable', 'diamond_pickaxe', '{}', { kind: 'mine', damage: 0 }),
  item('max-durability', 'max_damage', 'diamond_pickaxe', '2000', { kind: 'mine', damage: 1, maxDamage: 2000 }),
  item('damage-mining', 'damage', 'diamond_pickaxe', '20', { kind: 'mine', beforeDamage: 20, damage: 21 }),
  item('tool-wear', 'tool', 'diamond_pickaxe', '{rules:[],default_mining_speed:100,damage_per_block:3}', { kind: 'mine', damage: 3 }),
  item('weapon-wear', 'weapon', 'diamond_sword', '{item_damage_per_attack:4}', { kind: 'attack', damage: 7, wear: 4 }),
  item('stack-pickup', 'max_stack_size', 'ender_pearl', '32', { kind: 'pickup', count: 32 }, { edit: { kind: 'stack', stack: '{id:"minecraft:ender_pearl",count:16,components:{"minecraft:max_stack_size":32}}' } }),
  item('custom-name', 'custom_name', 'stick', '"EffectsName"', tooltip('EffectsName')),
  item('lore', 'lore', 'stick', '["EffectsLore"]', tooltip('EffectsLore')),
  item('rarity', 'rarity', 'stick', '"epic"', { kind: 'rarity', predicate: 'minecraft:rarity="epic"', contains: '木棍', note: 'MCTest 26.1.2.1 tooltip 仅返回纯文本：校验稀有度数据和提示行，颜色视觉待人工核对' }),
  item('item-name', 'item_name', 'stick', '"EffectsBaseName"', tooltip('EffectsBaseName')),
  item('stored-sharpness', 'stored_enchantments', 'enchanted_book', '{"minecraft:sharpness":3}', tooltip('锋利')),
  item('potion-speed', 'potion_contents', 'potion', '{potion:"minecraft:swiftness"}', { kind: 'drink', effect: 'minecraft:speed' }),
  item('use-remainder', 'use_remainder', 'apple', '{id:"minecraft:bowl",count:1}', { kind: 'eat', food: 8, initialFood: 4, remainder: 'minecraft:bowl' }),
  item('equip-head', 'equippable', 'stick', '{slot:"head"}', { kind: 'equip', slot: 39, item: 'minecraft:stick' }),
  item('container-placement', 'container', 'chest', '[{slot:0,item:{id:"minecraft:diamond",count:3}}]', { kind: 'place-container', contains: 'minecraft:diamond', count: 3 }),
  item('potion-duration', 'potion_duration_scale', 'potion', '2.0', { kind: 'drink', effect: 'minecraft:speed', minDuration: 7000 }, { setupItem: 'potion[potion_contents={potion:"minecraft:swiftness"}]', edit: { kind: 'stack', stack: '{id:"minecraft:potion",count:1,components:{"minecraft:potion_contents":{potion:"minecraft:swiftness"},"minecraft:potion_duration_scale":2.0}}' } }),
  item('ominous-bottle-amplifier', 'ominous_bottle_amplifier', 'ominous_bottle', '3', { kind: 'drink', effect: 'minecraft:bad_omen', amplifier: 3, remainder: null }),
  item('suspicious-stew-effect', 'suspicious_stew_effects', 'suspicious_stew', '[{id:"minecraft:night_vision",duration:600}]', { kind: 'eat', food: 10, initialFood: 4, effect: 'minecraft:night_vision', amplifier: 0, minDuration: 540, remainder: 'minecraft:bowl' }),
  item('custom-model', 'custom_model_data', 'stick', '{floats:[7.0]}', data('custom_model_data', '{floats:[7.0]}')),
  item('item-model', 'item_model', 'stick', '"minecraft:diamond"', data('item_model', '"minecraft:diamond"')),
  item('dyed-color', 'dyed_color', 'leather_chestplate', '16711680', data('dyed_color', '16711680')),
  item('map-color', 'map_color', 'filled_map', '65280', data('map_color', '65280')),
  item('glint', 'enchantment_glint_override', 'stick', 'true', data('enchantment_glint_override', 'true')),
  { name: 'block-name', tier: 'quick', page: 'block', components: [], setup: ['setblock 0 -60 3 minecraft:chest'], edit: { kind: 'fields', fields: [{ control: 'nameCard', expand: true }, { control: 'blockName', value: 'EffectsChest' }] }, effect: { kind: 'block', contains: 'EffectsChest' } },
  { name: 'block-sign', tier: 'quick', page: 'block', components: [],
    setup: ['setblock 0 -60 3 minecraft:oak_sign{front_text:{messages:["","","",""],color:"red"},back_text:{messages:["","","",""],color:"blue"}}'],
    edit: { kind: 'fields', fields: [{ control: 'signCard', expand: true }, { control: 'signFront' }, { control: 'sign', value: 'EffectsSign' }, { control: 'signBack' }, { control: 'sign', value: 'EffectsBack' }] },
    effect: { kind: 'sign', front: { messages: ['EffectsSign', '', '', ''], color: 'red' }, back: { messages: ['EffectsBack', '', '', ''], color: 'blue' } } },
  { name: 'block-command-execution', tier: 'quick', page: 'block', components: [],
    setup: ['setblock -1 -60 4 minecraft:stone', 'setblock 0 -60 3 minecraft:command_block'],
    edit: { kind: 'command', invalid: 'setblock -1 -60 4 minecraft:cad_missing_block', value: 'setblock -1 -60 4 minecraft:gold_block' },
    effect: { kind: 'block-command', marker: { x: -1, y: -60, z: 4 }, trigger: 'setblock 1 -60 3 minecraft:redstone_block', expected: 'minecraft:gold_block' } },
  { name: 'entity-name', tier: 'quick', page: 'entity', components: [], setup: ['summon minecraft:pig 0.5 -60 3 {NoAI:1b,Tags:["effects"]}'], edit: { kind: 'fields', fields: [{ control: 'entityTab' }, { control: 'entityCommon', expand: true }, { control: 'entityName', value: 'EffectsPig' }] }, effect: { kind: 'entity', field: 'customName', expected: 'EffectsPig' } },
  { name: 'entity-health', tier: 'quick', page: 'entity', components: [], setup: ['summon minecraft:pig 0.5 -60 3 {NoAI:1b,Tags:["effects"]}'], edit: { kind: 'fields', fields: [{ control: 'entityTab' }, { control: 'entityCommon', expand: true }, { control: 'entityHealth', value: '6' }] }, effect: { kind: 'entity', field: 'health', expected: 6 } },
  { name: 'player-health', tier: 'quick', page: 'player', components: [], edit: { kind: 'fields', fields: [{ control: 'state' }, { control: 'current', expand: true }, { control: 'health', value: '12' }] }, effect: { kind: 'player', field: 'health', expected: 12 } },
  { name: 'player-food', tier: 'quick', page: 'player', components: [], edit: { kind: 'fields', fields: [{ control: 'state' }, { control: 'current', expand: true }, { control: 'food', value: '7' }] }, effect: { kind: 'player', field: 'food', expected: 7 } },
  { name: 'vault-roundtrip', tier: 'quick', page: 'vault', components: [], base: 'diamond', edit: { kind: 'vault' }, effect: { kind: 'inventory-count', item: 'minecraft:diamond', expected: 2 } },
];
export function referencedControls(c) {
  if (c.skip) return [];
  const keys = c.edit.kind === 'stack' ? ['itemData', 'snbtFormat', 'snbt', 'apply', 'confirm']
    : c.edit.kind === 'world-data' ? ['data', 'snbt', 'apply']
    : c.edit.kind === 'vault' ? ['vault', 'saveItem', 'save', 'give']
    : c.edit.kind === 'command' ? ['commandCard', 'command', 'commandInvalid', 'commandValid', 'apply']
    : [...c.edit.fields.map(f => f.control), 'apply'];
  return [...new Set(keys)];
}

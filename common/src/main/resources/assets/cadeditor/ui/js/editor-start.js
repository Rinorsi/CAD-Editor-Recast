/* Keep the upstream feature loader and order. Only a hotbar page can defer its initial scripts.
   App entry, drafts and write channels stay inactive until the fresh snapshot arrives. */
var EditorStartupFiles = [
  "data",
  "i18n-catalogs",
  "i18n",
  "core",
  "labels",
  "pinyin-data",
  "search",
  "forms",
  "kit",
  "kit2",
  "colorpicker",
  "richtext",
  "nbt",
  "xlist",
  "slots",
  "specs",
  "reg",
  "hostsearch",
  "spritepicker",
  "tip",
  "picker",
  "cards1",
  "cards2",
  "cards3",
  "cards4",
  "cards5",
  "world",
  "rules",
  "spawn",
  "itemspecial",
  "eschema",
  "pages",
  "detail",
  "toastkit",
  "screens",
  "worldedit",
  "translate",
  "mobsound",
  "drafts"
];
var EditorBoot = (function () {
  var index = 0, facts = null, started = false, mount, prepared = false;
  function data() { return typeof oriel !== 'undefined' && oriel.data || {}; }
  var preparing = data().prepareItem === true;
  var staged = preparing || data().hotbarItem === true;
  var marks = { data: 'data', i18n: 'languages', picker: 'controls', cards5: 'cards' };
  if (staged && oriel.on) oriel.on('item_start', function (value) { if (!started) facts = value; });

  function batch(budget) {
    var at = Date.now();
    while (index < EditorStartupFiles.length) {
      var file = EditorStartupFiles[index++];
      EditorScripts.load(file);
      if (marks[file]) EditorDiag.scriptGroup('scripts.' + marks[file]);
      if (Date.now() - at >= budget) break;
    }
    return index === EditorStartupFiles.length;
  }
  function settings() {
    EditorStartupFiles.push('experimental/settings-layout/settings', 'experimental/settings-layout/adapter');
    if (!staged) batch(Infinity);
  }
  if (!staged) batch(Infinity);

  function prepare() {
    if (!preparing) return false;
    prepared = batch(5);
    return prepared;
  }
  function frame() {
    if (!batch(30)) { requestAnimationFrame(frame); return; }
    started = true;
    mount();
  }
  function start(fn) {
    mount = fn;
    if (!staged) { started = true; mount(); }
    else if (!preparing) requestAnimationFrame(frame);
  }
  function activate() {
    if (!preparing || !mount || !data().stack || data().mode || data().world) return false;
    preparing = false;
    EditorDiag.startLive();
    requestAnimationFrame(frame);
    return true;
  }
  function openingItem() {
    var row = facts, stack = data().stack;
    facts = null;
    if (!row || !stack || !row.generation || !row.defaults || !row.defaults.comps || !row.meta) return null;
    return row.defaults.id === stack.id && row.meta.id === stack.id ? row : null;
  }
  return { settings: settings, start: start, prepare: prepare, activate: activate, openingItem: openingItem,
    staged: staged, prepared: function () { return prepared; } };
})();

/* 启动、刷新调度、快捷键。 */

function onStoreEvent(ev) {
  if (typeof UI !== 'undefined' && UI.loading) return;
  if ((ev.type === 'edit' || ev.type === 'restore') && typeof ItemHistory !== 'undefined') { var hd = Store.doc(); if (hd && hd.hist[hd.hi]) ItemHistory.note(hd, historySnapshot(hd, hd.hi)); }
  if (ev.type !== 'docs' && !NestedItem && typeof Drafts !== 'undefined') Drafts.touch();
  if (ev.type !== 'docs' && typeof Valid !== 'undefined') Valid.touch(ev.type === 'edit' && !ev.structural ? ev.cids : null);
  if (UI.rawEditing) {
    drawTopbar(); drawFooter();
    var owner = Store.doc(); clearTimeout(UI.rawPaintTimer);
    UI.rawPaintTimer = setTimeout(function () { if (Store.doc() === owner) drawHero(); }, 250);
    return;
  }
  if (ev.type === 'docs') { rebuild(); return; }
  if (ev.structural || ev.type === 'restore') {
    drawHero(); drawTabbar(); drawTabBody(); drawTopbar(); drawFooter();
    if ($('advwin')) drawAdvContent();
    if ($('detailwin')) drawDetail();
  } else {
    refreshItemHero(ev.cids); refreshItemTabs();
    var deferFit=UI.tab==='settings' && !!$('settings-topline');
    drawTopbar(deferFit); drawFooter();
    if(deferFit)scheduleFit();
    if (UI.page) { UI.page.cards.forEach(function (c) {
      if (!ev.cids || c.depends && c.depends['*'] || ev.cids.some(function (cid) { return c.comps.indexOf(cid) >= 0 || c.depends && c.depends[cid] || cid === '#count' && c.comps.indexOf('max_stack_size') >= 0; })) c.update();
    }); paintProblems(); }
  }
}

document.addEventListener('keydown', function (e) {
  if (typeof EditorBoot !== 'undefined' && EditorBoot.staged && !OrielEditor) return;
  if (typeof Store === 'undefined' || typeof UI === 'undefined' || UI.opening) return;
  var k = (e.key || '').toLowerCase(), ctrl = e.ctrlKey || e.metaKey;
  if (e.key === 'Escape') {
    // An input may already have closed its own popup. Never pop a second layer.
    if (e.defaultPrevented) return;
    if (e.repeat) { e.preventDefault(); return; }
    if (KPop.el) { e.preventDefault(); kPopClose(); return; }
    if ($('modal')) { e.preventDefault(); closeModal(); return; }
    if (NestedItem) { e.preventDefault(); setTimeout(returnFromNestedItem, 0); return; }
    if (typeof wpIs === 'function' && wpIs() && weDirty()) { e.preventDefault(); setTimeout(closeEditor, 0); }
    return; // Only the root page lets Minecraft close the Editor screen.
  }
  if (typeof weReadOnly === 'function' && weReadOnly() && ctrl && ['k', 'i', 's'].indexOf(k) >= 0) { e.preventDefault(); return; }
  if (ctrl && k === 'k') { e.preventDefault(); if ($('modal')) closeModal(); else openPalette(); return; }
  if ($('modal')) return;
  if (typeof weReadOnly === 'function' && weReadOnly()) { if (ctrl) e.preventDefault(); return; }
  var tag = e.target && e.target.tagName ? e.target.tagName.toLowerCase() : '', typing = tag === 'input' || tag === 'textarea';
  if (ctrl && k === 'i') { e.preventDefault(); openImport(); return; }
  if (ctrl && k === 'z' && !e.shiftKey) { if (typing) return; e.preventDefault(); Store.undo(); return; }
  if (ctrl && (k === 'y' || (k === 'z' && e.shiftKey))) { if (typing) return; e.preventDefault(); Store.redo(); return; }
  if (ctrl && k === 's') { e.preventDefault(); openApply(); return; }
  if (ctrl && k >= '1' && k <= '9') {
    var tabs = tabsOfKind(kindOfItem(Store.doc().id)), t = tabs[Number(k) - 1];
    if (t) { e.preventDefault(); UI.autoDefaultTab = null; UI.bodyScroll[UI.tab] = $('edbody').scrollTop; UI.tab = t.id; drawTabbar(); drawTabBody(); }
  }
});

/* 对外接口：游戏（宿主）在玩家按下快捷键时调用 OrielEditor.open(物品栈) */
var OrielEditor = null;
var EditorBridge = { pending: null, timer: null, sequence: 0 };
var EditorNoticeSequence = 0;
// Page transport capability is not item data and must survive draft restore/rebuild.
var EditorInventoryCapability = '';
var EditorInventorySessionStale = false;
// Park the pending redraw with the document. A timer that expired off screen
// must not rebuild every card on the first frame back.
var EditorRegistryRefresh = (function () {
  var kinds = [], timer = null, paused = false, dirty = false;
  function schedule() {
    if (paused || !dirty) return;
    clearTimeout(timer);
    timer = setTimeout(function () {
      if (paused || !dirty) return;
      // Recreating the item page would detach a live picker from its anchor.
      if (typeof KPop !== 'undefined' && KPop.el) { schedule(); return; }
      var pending = kinds; kinds = []; timer = null; dirty = false;
      try { redrawRegistryPage(pending); }
      catch (e) { EditorDiag.error('registry.redraw', e); }
    }, 400);
  }
  return {
    receive: function (kind, changed) {
      dirty = true; // Metadata-only updates have an empty list of kinds.
      (changed || [kind]).forEach(function (k) { if (kinds.indexOf(k) < 0) kinds.push(k); });
      schedule();
    },
    pause: function () { paused = true; clearTimeout(timer); timer = null; },
    resume: function () { paused = false; schedule(); }
  };
})();
var EditorReopen = (function () {
  var parked = false,
    generation = 0;
  function clean() {
    var d = Store.doc();
    if (!d || Store.docs.length !== 1 || VaultOnly || NestedItem || weActive()) return false;
    if (EditorBridge.pending || EditorBridge.sequence || EditorInventorySessionStale)
      return false;
    if (d.hist.length !== 1 || d.hi || snapOf(d) !== d.base || ItemRawBuffers.get(d)) return false;
    if (d.draftUnknown || d.draftSubmitted || Drafts.busy || Drafts.queue.length || Object.keys(Prefs.pending).length || Object.keys(Prefs.delayed).length) return false;
    if (UI.opening || UI.loading || UI.rawEditing || UI.dragging || UI.tab === 'item-stack') return false;
    if (KPop.el || $('modal') || $('detailwin') || $('advwin')) return false;
    return !!($('win') && $('edbody') && UI.page && !PendingCode.flushing && !PendingCode.entries.length);
  }
  return {
    park: function () {
      if (parked || !clean()) return false;
      clearTimeout(editorLeaveTimer);
      editorLeaveTimer = null;
      generation++;
      parked = true;
      EditorRegistryRefresh.pause();
      return true;
    },
    resume: function () {
      if (!parked || !clean()) return false;
      parked = false;
      $('win').classList.remove('leave');
      var current = generation;
      if (oriel.send('editor_ready', { phase: 'boot' }) === false) return false;
      requestAnimationFrame(function () {
        if (current !== generation || parked) return;
        oriel.send('editor_ready', { phase: 'first_frame_callback' });
        EditorRegistryRefresh.resume();
      });
      return true;
    }
  };
})();
function receiveInventorySession(state) {
  if (!state || !state.stale) return;
  EditorInventorySessionStale = true;
  EditorInventoryCapability = state.reason || I18n.t("cadeditor.ui.app.b04ffcb0e9");
  if (Store.docs.length) drawFooter();
  toast(EditorInventoryCapability, 'warn', 'inventory-session');
}
function receiveEditorResult(result) {
  var p = EditorBridge.pending;
  if (!p || !result || result.requestId !== p.id) return;
  clearTimeout(EditorBridge.timer); EditorBridge.pending = null;
  if (result.status === 'sent' && result.confirmed === false) {
    // Vanilla creative slots have no positive acknowledgement. Keep the draft/base intact.
    if (typeof Drafts !== 'undefined') Drafts.submitted(p.doc, p, result.fingerprint);
    toast(result.reason || I18n.t("cadeditor.ui.app.636b3d146d"), 'warn');
    return;
  }
  if (result.status !== 'saved') {
    if (typeof Drafts !== 'undefined') Drafts.unresolved(p.doc, result.status === 'unknown' || result.code === 'request_timeout' || result.code === 'payload_too_large');
    /* 按回执类型给出下一步；无论哪种，草稿都还在界面里 */
    var next = { session_lost: I18n.t("cadeditor.ui.app.db562f680b"), item_changed: I18n.t("cadeditor.ui.app.1749068321"), slot_invalid: I18n.t("cadeditor.ui.app.8116886f0f"), not_allowed: I18n.t("cadeditor.ui.app.654d81849e"), payload_too_large: I18n.t("cadeditor.ui.app.5909d2b556"), request_timeout: I18n.t("cadeditor.ui.app.7100e10475") }[result.code];
    toast(result.reason ? result.reason + (next ? String.fromCharCode(10) + next : '') : I18n.t("cadeditor.ui.app.46c54eacf7"), 'error'); return;
  }
  var st = result.item;
  if (!st || !st.id || !st.comps || !st.removed) { if (typeof Drafts !== 'undefined') Drafts.unresolved(p.doc, true); toast(I18n.t("cadeditor.ui.app.761da2fa93"), 'error'); return; }
  var d = p.doc, current = snapOf(d), unchanged = current === p.snap;
  var savedSnbt = clone(st.component_snbt || {}), savedComps = nbtHydrate(st.comps, savedSnbt);
  var confirmed = snapOf({ id: st.id, count: st.count, comps: savedComps, removed: st.removed, snbt: savedSnbt });
  // Preserve live bindings and any newer edits. Only a normalized server reply needs a replacement.
  var replace = unchanged && confirmed !== current;
  if (replace) { d.id = st.id; d.count = st.count; d.comps = savedComps; d.removed = clone(st.removed); }
  d.base = confirmed;
  d.snbt = savedSnbt;
  if (typeof ItemHistory !== 'undefined') { ItemHistory.note(d, unchanged ? d.base : snapOf(d)); ItemHistory.flush(); }
  if (typeof Drafts !== 'undefined') Drafts.saved(d, p); // matching confirmed version clears now; later edits persist immediately
  if (Store.doc() === d) {
    if (replace || typeof $ !== 'function' || !$('edbody') || NestedItem) rebuild();
    else refreshSaveState();
  }
  toast(unchanged ? I18n.t("cadeditor.ui.app.3e78195347") : I18n.t("cadeditor.ui.app.7d0ced875f"), 'ok');
}
/* 独立保险库：不是编辑某件物品，只开保险库窗口；收起编辑器外壳，关掉窗口就回到原界面 */
function enterVaultMode() {
  if (VaultOnly) return;
  VaultOnly = true; document.body.classList.add('vault-only');
  try { Store.docs.length = 0; } catch (e) {}
  openVault({});
}
function redrawRegistryPage(kinds) {
  if ($('detailwin') && (kinds || []).indexOf('component_schema') >= 0) (UI.detailRefresh || []).forEach(function (refresh) { refresh(); });
  if (typeof weActive === 'function' && weActive()) { if ((kinds || []).some(function (k) { return k === 'item_defaults_one' || k === 'item_meta_one' || k === 'item_meta'; })) { drawWorldTop(); drawWorldFoot(); } return; }
  if (!Store.docs.length || (typeof weActive === 'function' && weActive())) return;
  /* 有窗口开着时不重画；窗口关掉之前每秒再试一次，别让数据到了却一直没刷新 */
  if ($('modal')) {
    UI.regDeferKinds = (UI.regDeferKinds || []).concat(kinds || []);
    if (!UI.regDeferT) UI.regDeferT = setTimeout(function () { var ks = UI.regDeferKinds; UI.regDeferT = null; UI.regDeferKinds = []; redrawRegistryPage(ks); }, 1000);
    return;
  }
  var meta = ['item_defaults_one', 'item_meta_one', 'item_meta', 'entity_base_attributes', 'equipment_slot_groups', 'entity_info', 'entity_schema', 'component_schema', 'translate'];
  var refreshShell = (kinds || []).some(function (kind) { return meta.indexOf(kind) >= 0; });
  /* 不管收到的是哪类数据：只要这件物品现在判定的类别和顶部分页画的时候不一样，就必须重画分页 */
  if (UI.shellKind !== kindOfItem(Store.doc().id)) refreshShell = true;
  var categoryChanged = UI.windowCategory !== windowCategory();
  if (categoryChanged) applyWinStyle();
  if (refreshShell) { drawHero(); drawTabbar(); }
  // Numeric capabilities update in place. Do not destroy an input containing a
  // pending NaN/Infinity just because its Codec facts have now arrived.
  var focused = document.activeElement, body = $('edbody');
  if ((categoryChanged || (kinds || []).some(function (kind) { return kind === 'component_schema' || kind === 'translate'; })) && focused && focused.tagName && /^(input|textarea)$/i.test(focused.tagName) && focused.closest && focused.closest('#edbody') === body) {
    if (!focused._codecRedraw) {
      focused._codecRedraw = function () { focused.removeEventListener('blur', focused._codecRedraw); delete focused._codecRedraw; redrawRegistryPage(['component_schema']); };
      focused.addEventListener('blur', focused._codecRedraw);
    }
    if (refreshShell) drawFooter(); return;
  }
  // Registry replies do not change the raw draft. Detaching its existing view
  // still blurs the native textarea and interrupts input/IME/undo. Keep it mounted.
  var raw = ItemRawBuffers.get(Store.doc());
  if (!(UI.tab === 'item-stack' && (UI.cmdFmt === 'tree' || UI.cmdFmt === 'snbt' && raw && raw.view && raw.view.parentNode === body))) drawTabBody();
  if (refreshShell) drawFooter();
}
function mountEditor() {
  Store.subscribe(onStoreEvent);
  EditorDiag.phase('boot.prefs', function () { Prefs.init(typeof oriel !== 'undefined' ? oriel.data : null); });
  EditorDiag.phase('boot.registry', function () { Reg.attach(); });
  if (typeof EditorBoot !== 'undefined' && EditorBoot.staged) Reg.primeItem(EditorBoot.openingItem());
  Valid.on(function () { if (Store.docs.length) { drawFooter(); if (typeof paintProblems === 'function') paintProblems(); } });
  /* 注册表数据到齐后，如果界面上没有打开的窗口，就重画当前页，让名称/列表换成实时数据 */
  /* 连着到几批数据时只重画一次，但要把这几批的类别合在一起：以前只用最后一批的类别，最后一批恰好不是物品数据时，
     顶部分页（书的「内容」页等）就不会更新，要点一下分页才刷新 */
  Reg.on(EditorRegistryRefresh.receive);
  OrielEditor = { open: function (st) {
    if (!EditorInventorySessionStale) EditorInventoryCapability = st && typeof st.capability === 'string' ? st.capability : '';
    EditorDiag.phase('item.load', function () { loadStack(st); });
    function finish() {
      EditorDiag.phase('item.drafts', function () { if (typeof Drafts !== 'undefined') Drafts.offer(Store.doc()); });
      if (EditorInventoryCapability) toast(EditorInventoryCapability, 'info', 'inventory-capability');
    }
    if (typeof EditorBoot !== 'undefined' && EditorBoot.staged && !EditorBoot.mounted) {
      EditorBoot.mounted = true;
      var at = Date.now();
      UI.opening = true;
      itemRenderPhase('topbar', function () { drawTopbar(true); });
      var tabs = itemRenderPhase('shell', drawItemShell);
      function controls() {
        try {
          EditorDiag.phase('item.render', function () { drawItemControls(tabs, true); });
          itemRenderPhase('footer', drawFooter);
          itemRenderPhase('layout', fitEditorWindow);
          finish();
        } finally { UI.opening = false; }
        oriel.send('item_controls', {});
        EditorDiag.ready();
      }
      if (EditorBoot.prepared() && Reg.openingItem && Date.now() - at < 500) controls();
      else requestAnimationFrame(controls);
    } else {
      EditorDiag.phase('item.render', rebuild);
      finish();
    }
  } };
  if (typeof Drafts !== 'undefined') Drafts.attach();
  if (typeof oriel !== 'undefined' && oriel.on) oriel.on('data', function (data, key) {
    if (key === 'preview.problem') { UI.previewProblem = data && data['preview.problem']; if (Store.docs.length && !weActive()) drawFooter(); return; }
    if (key === 'notice' || (key === undefined && data && data.notice)) {
      var notice = data && (data.notice || data);
      var noticeOnly = key === undefined && data && data.notice && Object.keys(data).length === 1;
      if (notice && typeof notice.text === 'string' && notice.text) {
        var sequenced = typeof notice.sequence === 'number' && isFinite(notice.sequence) && notice.sequence > 0;
        if (sequenced ? notice.sequence > EditorNoticeSequence : (key === 'notice' || noticeOnly)) {
          if (sequenced) EditorNoticeSequence = notice.sequence;
          var kind = notice.kind === 'ok' || notice.kind === 'info' || notice.kind === 'warn' ? notice.kind : 'error';
          toast(notice.text, kind, 'host-notice');
        }
      }
      if (key === 'notice' || noticeOnly) return;
    }
    if (!VaultOnly && ((key === 'mode' && data === 'vault') || (key === undefined && data && data.mode === 'vault'))) { enterVaultMode(); return; }
    if (!VaultOnly && ((key === 'mode' && data === 'history') || (key === undefined && data && data.mode === 'history'))) { enterHistoryMode(); return; }
    if (key === 'history_result' || (key === undefined && data && data.history_result)) { if (typeof EditHistory !== 'undefined') EditHistory.receive(data.history_result || data); return; }
    var handled = false;
    if (key === 'inventory_session' || (key === undefined && data && data.inventory_session)) receiveInventorySession(data.inventory_session || data);
    if (key === 'player_extended_result' || (key === undefined && data && data.player_extended_result)) { if (typeof pxResult !== 'undefined') pxResult(data.player_extended_result || data); handled = true; }
    if (key === 'world' || (key === undefined && data.world)) { weSaved(data.world || data); handled = true; }
    if (key === 'result' || (key === undefined && data.result)) { if (weActive()) weResult(data.result); else receiveEditorResult(data.result); handled = true; }
    if (!handled && !Store.docs.length && data.stack) { Prefs.init(data); OrielEditor.open(data.stack); }
  });
  /* 独立保险库（主菜单 / 暂停菜单的按钮或 V 键）：不是编辑某件物品，只开保险库窗口，关掉窗口就回到原界面 */
  if (typeof oriel !== 'undefined' && oriel.data && oriel.data.mode === 'vault') { EditorDiag.phase('boot.vault', enterVaultMode); return; }
  if (typeof oriel !== 'undefined' && oriel.data && oriel.data.mode === 'history') { EditorDiag.phase('boot.history', enterHistoryMode); return; }
  /* 页面数据可能比脚本晚到（快捷键打开时）：到了才进保险库模式，不然会停在空的编辑器上 */
  setTimeout(function () { if (!VaultOnly && typeof oriel !== 'undefined' && oriel.data && oriel.data.mode === 'vault') enterVaultMode(); }, 250);
  /* 世界编辑模式：宿主给的是 world（已放置的方块实体 / 实体），不是物品栈 */
  if (typeof oriel !== 'undefined' && oriel.data && oriel.data.world) { EditorDiag.phase('boot.world', function () { weOpen(oriel.data.world); }); return; }
  var init = typeof oriel !== 'undefined' && oriel.data && oriel.data.stack ? oriel.data.stack :
    (typeof ORIEL_STACK !== 'undefined' ? ORIEL_STACK : (typeof DEMO !== 'undefined' && DEMO.items.length ? DEMO.items[0].stack : null));
  if (init) OrielEditor.open(init); else rebuild();
  if (typeof oriel !== 'undefined' && oriel.data) receiveInventorySession(oriel.data.inventory_session);
}
function startEditor() {
  EditorDiag.scriptGroup('scripts.pages');
  mountEditor();
  if (!UI.opening) EditorDiag.ready();
}
function boot() {
  if (typeof EditorBoot !== 'undefined') EditorBoot.start(startEditor);
  else startEditor();
}
boot();

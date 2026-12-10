/* Optional layout adapter. Original functions remain in their original files. */
var OrganizedSettings = (function (global) {
  var original = {}, organized = {};
  var routes = {original:{},organized:{}};
  function enabled() { return Prefs.get('experimentalSettingsLayout',true) !== false; }
  organized.tabsOfKind = function tabsOfKind(kind) {
  var entries = itemSettingEntries(kind), content = settingsContentTab(kind);
  var tabs = [{id:'settings',label:settingsTitle(),icon:'sliders',settingsEntries:entries,cards:entries.filter(function (e) { return !e.content; }).map(function (e) { return e.spec; }),force:true}];

  if (content) tabs.push({id:'content',label:content.label,icon:content.icon,cards:content.cards});
  tabs.push({id:'item-stack',label:I18n.t('cadeditor.ui.settings.data'),icon:'code',cards:[]});
  return tabs;
};
  organized.hiddenUniTabs = function hiddenUniTabs(kind) {
  return [];
};
  organized.drawTabbar = function drawTabbar(tabs) {

  var bar = clear($('tabbar')), kind = kindOfItem(Store.doc().id);
  if (!Array.isArray(tabs)) tabs = tabsOfKind(kind);

  UI.shellKind = kind;
  resolveInitialItemTab(tabs);
  bar.classList.remove('dense');
  tabs.forEach(function (t, i) {
    var n = t.id === 'more' ? t.cards.length : tabModCount(kind, t);
    var el = h('div', { id: 'edtab-' + t.id, class: 'ed-tab' + (UI.tab === t.id ? ' on' : ''), title: t.label + (i < 9 ? '（Ctrl+' + (i + 1) + '）' : '') }, [uiIcon(t.icon, 14), h('span', { text: t.label }), n ? h('b', { text: String(n) }) : null]);
    activate(el, function () { UI.autoDefaultTab = null; UI.bodyScroll[UI.tab] = $('edbody').scrollTop; UI.tab = t.id; drawTabbar(); drawTabBody(); });
    bar.appendChild(el);
  });
  setTimeout(function () { edTabsFit(bar); }, 0);
  if (hiddenUniTabs(kind).length) { var mo = h('div', { class: 'ed-tab more', title: I18n.t("cadeditor.ui.screens.3cb3360f02") }, [uiIcon('plus', 12), h('span', { text: I18n.t("cadeditor.ui.common.more") }), uiIcon('down', 10)]); activate(mo, function () { openMoreTabs(mo); }); bar.appendChild(mo); }
  /* 分页指示条：同一个节点跨重绘保留，宿主控制器（EditorPageController）收到 ed:tabs 后用 Motion.indicator 把它滑到选中的分页下；没有控制器时它是隐藏的 */
  if (!UI.ind) UI.ind = h('i', { class: 'm-indicator ed-ind' });
  UI.ind.setAttribute('data-ed-indicator', '#edtab-' + UI.tab);
  requestAnimationFrame(function () { tabsReveal(); document.dispatchEvent(new CustomEvent('ed:tabs')); });
  decorate();
};
  organized.drawTabBody = function drawTabBody(tabs, footerWillDraw) {

  flushPendingCode();
  var hadCommandView = !!$('ed-command-preview');
  migrateStackRoute();
  if (typeof weDndReset === 'function') weDndReset();   // 上一页的格子和拿起状态不带过来
  var body = $('edbody'), d = Store.doc(), kind = kindOfItem(d.id);
  rememberItemScroll(body); clear(body);
  if (KPop.owner && !inDocument(KPop.owner)) kPopClose();

  if (!Array.isArray(tabs)) tabs = tabsOfKind(kind);
  resolveInitialItemTab(tabs);

  var tab = tabs.filter(function (t) { return t.id === UI.tab; })[0];
  if (!tab) { tab = tabs.filter(function (t) { return t.id !== 'item-stack'; })[0]; UI.tab = tab.id; drawTabbar(); }
  body._itemDoc = d; body._itemTab = tab.id;
  if (tab.id === 'item-stack') {
    $('edtools').classList.remove('settings-tools'); body.classList.remove('settings-body');
    UI.page = { tab:tab, cards:[] }; clear($('edtools')); $('edtools').classList.add('code-tools');
    advCmd(body);
    if (!footerWillDraw) drawFooter();

    body.scrollTop = UI.bodyScroll[tab.id] || 0; return;
  }
  $('edtools').classList.remove('code-tools');
  $('edtools').classList.remove('settings-tools'); body.classList.remove('settings-body');
  if (tab.id === 'settings') { settingsToolbar(true); drawItemSettings(body, tab); body.scrollTop = UI.bodyScroll[tab.id] || 0; if (!footerWillDraw) drawFooter(); return; }

  var items = buildTabCards(kind, tab), cards = items.filter(function (c) { return !c.marker; });
  UI.page = { tab: tab, cards: cards };
  cards.forEach(function (c) { try { c.update(); } catch (e) { if (typeof EditorDiag !== 'undefined') EditorDiag.error('card.update', e); } });   // 卡片里的说明 / 效果提示要在第一次画出来时就有内容
  body.classList.remove('enter'); UI.lastTab = tab.id;
  var tr = buildToolsRow(tab), th = $('edtools'); clear(th); while (tr.firstChild) th.appendChild(tr.firstChild);
  var list = null;
  items.forEach(function (c, i) {
    if (c.marker) { var n = items[i + 1]; if (!n || n.marker) return; body.appendChild(h('div', { class: 'k-sech', text: c.marker })); list = null; return; }
    if (!list) { list = h('div', { class: 'k-list' }); body.appendChild(list); }
    list.appendChild(c.el);
  });
  if (!cards.length) body.appendChild(emptyMore());
  body.scrollTop = UI.bodyScroll[tab.id] || 0;
  crumbBind(body, tab); setTimeout(updateCrumb, 0);
  paintProblems();
  decorate();
  if (hadCommandView) drawFooter();
};
  organized.addSetting = function addSetting(cid) {
  var d = Store.doc(), kind = kindOfItem(d.id), c = CIDX[cid];
  if (effectiveView(d)[cid] === undefined) Store.set(cid, defaultFor(c.schema), { structural: true, label: I18n.t("cadeditor.ui.screens.a096166f25", (c.name)) });
  var state = settingsState(); state.reveal = cid; state.query = ''; state.filter = 'current';
  var content = settingsContentTab(kind);
  UI.tab = content && content.cards.some(function (spec) { return cardComps(spec).indexOf(cid) >= 0; }) ? 'content' : 'settings'; drawTabbar(); drawTabBody();
  toast(I18n.t("cadeditor.ui.screens.89b86c31c1", (c.name)), 'ok');
};
  organized.jumpToComp = function jumpToComp(cid, msg) {
  if (cid === '#count') cid = 'max_stack_size';   /* 数量超过最大堆叠：去改「最大堆叠」那张卡 */
  if (!cid || cid.charAt(0) === '#') { toast(msg || I18n.t("cadeditor.ui.screens.aa4da3a4e4"), 'info'); return; }
  var d = Store.doc(), kind = kindOfItem(d.id), tabs = tabsOfKind(kind);
  var at = tabs.filter(function (t) { return t.cards.some(function (k) { return cardComps(k).indexOf(cid) >= 0; }); })[0];
  if (!at) { openAdvanced('all'); return; }
  if (at.id === 'settings') { var state = settingsState(); state.query=''; state.filter='current'; state.reveal=cid; UI.tab='settings'; drawTabbar(); drawTabBody(); }
  if (UI.tab !== at.id) { UI.bodyScroll[UI.tab] = $('edbody').scrollTop; UI.tab = at.id; drawTabbar(); drawTabBody(); }
  var card = UI.page ? UI.page.cards.filter(function (c) { return c.comps.indexOf(cid) >= 0; })[0] : null;
  if (!card) return;
  if (card.setCollapsed) card.setCollapsed(false);
  var body = $('edbody');
  setTimeout(function () {
    body.scrollTop = Math.max(0, body.scrollTop + (card.el.getBoundingClientRect().top - body.getBoundingClientRect().top) / uiScaleFactor() - 6);
    card.el.classList.add('m-attention'); setTimeout(function () { card.el.classList.remove('m-attention'); }, 1800);
    if (msg) toast(msg, 'info');
  }, 30);
};
  organized.weOpen = function weOpen(world, saved) {
  flushPendingCode();
  if (!saved && WE.w && typeof WorldDrafts !== 'undefined') WorldDrafts.flush();
  var vaultApply = world.vault_apply; if (vaultApply) delete world.vault_apply;
  WE.w = world; WE.text = nbtPrint(nbtParse(world.snbt), true); WE.slots = {}; WE.err = ''; WE.obj = null; WE.draftConflict = null; WE.draftUnknown = false; if (typeof weResetEdits === 'function') weResetEdits(); if (typeof weEntReset === 'function') weEntReset(); if (typeof wpReset === 'function') wpReset(); if (typeof pxReset === 'function') pxReset();
  var tabs = weTabs(); WE.tab = settingsWorldTabId(WE.tab); if (!tabs.some(function (t) { return t.id === WE.tab; })) WE.tab = tabs[0].id;
  weRender();
  if (vaultApply && world.player && world.player.self && !world.player.preset) vwSections(vaultApply);
  if (typeof WorldDrafts !== 'undefined') WorldDrafts.opened(!!saved);
};
  organized.weTabs = function weTabs() {
  if (weReadOnly()) return [{id:'readonly',label:I18n.t('cadeditor.ui.world.synced'),icon:'eye'}];
  var w = WE.w, tabs = [{id:'settings',label:settingsTitle(),icon:'sliders'}];
  if (w.player) {
    tabs.push({id:'pinv',label:I18n.t('cadeditor.ui.labels.015845346a'),icon:'backpack'});
    tabs.push({id:'pender',label:I18n.t('cadeditor.ui.labels.d7fe02211b'),icon:'chest'});
    if (settingsProgressEntries().length) tabs.push({id:'progress',label:I18n.t('cadeditor.ui.settings.progress'),icon:'trophy'});
    return tabs;
  }
  if (w.container && w.container.slots) tabs.push({id:'container',label:I18n.t('cadeditor.ui.pages.6d23f04b26'),icon:'chest'});
  if (w.kind === 'entity' && evGroup('trades')) tabs.push({id:'trades',label:I18n.t('cadeditor.ui.worldedit.919ddbbd91'),icon:'coins'});
  if (!(w.kind === 'block' && w.has_block_entity === false)) tabs.push({id:'data',label:I18n.t('cadeditor.ui.settings.data'),icon:'code'});
  return tabs;
};
  organized.drawWorldScreen = function drawWorldScreen() {
  var host = clear($('screen')), w = WE.w;
  var outer = host; outer.classList.toggle('world-readonly-page', weReadOnly());
  if (weReadOnly()) {
    outer.appendChild(h('div', { class: 'world-readonly-banner', role: 'status', text: I18n.t("cadeditor.ui.world.readonly") }));
    host = h('div', { class: 'ec world-readonly-content' }); outer.appendChild(host);
  }
  applyWinStyle();
  var hero = h('aside', { class: 'ed-hero', id: 'hero' });
  var right = h('section', { class: 'ed-right' }), tabbar = h('div', { class: 'ed-tabs', id: 'tabbar' }), body = h('div', { class: 'ed-body', id: 'edbody' });
  weTabs().forEach(function (t) {
    var el = h('div', { class: 'ed-tab' + (settingsWorldTabId(WE.tab) === t.id ? ' on' : ''), title: t.label }, [uiIcon(t.icon, 14), h('span', { text: t.label })]);
    activate(el, function () { WE.tab = t.id; weRender(); });
    tabbar.appendChild(el);
  });
  tabbar.classList.remove('dense');   // 和物品页一样：4 页以上只留当前页的名字，其余只显示图标
  var tools = h('div', { class: 'ed-tools', id: 'edtools' });
  right.appendChild(edTabsScroll(tabbar)); right.appendChild(tools); right.appendChild(body);
  host.appendChild(hero); host.appendChild(makeSplit(hero)); host.appendChild(right); ensureResize();

  setTimeout(function () { edTabsFit(tabbar); }, 0);
  weHero();
  weTabBody(body);
};
  organized.weTabBody = function weTabBody(body) {
  if (weReadOnly()) {
    body.appendChild(kHint(I18n.t("cadeditor.ui.world.partial"), 'note'));
    var values = WE.w.client_values || {};
    Object.keys(values).forEach(function (key) { body.appendChild(xRow({ title: I18n.t(key), right: h('span', { class: 'world-readonly-value', text: String(values[key]), title: String(values[key]) }) })); });
    var properties = WE.w.client_properties || {};
    if (Object.keys(properties).length) body.appendChild(xSec('sliders', I18n.t("cadeditor.ui.rules.a528d413f7")));
    Object.keys(properties).forEach(function (key) { body.appendChild(xRow({ title: wePropName(key), sub: key, right: h('span', { class: 'world-readonly-value', text: wePropVal(properties[key]) }) })); });
    weTools(); return;
  }
  ES_WAIT = false; WE.toolsExtra = null;   // 本页要放进工具行的控件，由标签页的画法填
  if (typeof wpCommandCaps === 'function' && wpCommandCaps()) {
    body.appendChild(kHint(wpCommandNote()));
    if (['pender', 'prec', 'padv', 'pstats', 'poff'].indexOf(WE.tab) >= 0) {
      body.appendChild(xEmpty(WE.tab === 'pattr' ? I18n.t("cadeditor.ui.worldedit.b63944f63f") : I18n.t("cadeditor.ui.worldedit.e3f039d9cd"))); weTools(); return;
    }
  }
  if (typeof weDndReset === 'function') weDndReset();
  if (WE.tab === 'settings') { drawWorldSettings(body); return; }
  if (WE.tab === 'progress') { drawSettingsProgress(body); weTools(); return; }
  if (settingsWorldTabId(WE.tab) === 'progress') body.appendChild(kBtn(I18n.t('cadeditor.ui.settings.backProgress'),function () { WE.tab='progress'; weRender(); },{icon:'back'}));
  if (WE.tab === 'pinv') wpInventoryTab(body);
  else if (WE.tab === 'pender') wpEnderTab(body);
  else if (WE.tab === 'pstat') wpStatusTab(body);
  else if (WE.tab === 'pabil') wpAbilitiesTab(body);
  else if (WE.tab === 'pattr') wpAttrTab(body);
  else if (WE.tab === 'gents') EV_SIMPLE_TAB.generic(body);
  else if (WE.tab === 'gview') WEV.generic(body, 'generic');
  else if (WE.tab === 'ppos') { if (typeof wpCommandCaps === 'function' && wpCommandCaps()) wpCommandPosition(body); else pxPosition(body); }
  else if (WE.tab === 'prec') pxRecipes(body);
  else if (WE.tab === 'padv') pxAdvancements(body);
  else if (WE.tab === 'pstats') pxStats(body);
  else if (WE.tab === 'poff') pxArchive(body);
  else if (WE.tab === 'pose') evPoseTab(body);
  else if (WE.tab === 'frame') evFrameTab(body);
  else if (WE.tab === 'painting') evPaintingTab(body);
  else if (WE.tab === 'display') evDisplayTab(body);
  else if (WE.tab === 'trades') evTradeTab(body);
  else if (WE.tab === 'ents') evSimpleTab(body);
  else if (WE.tab === 'relations') evRelationTab(body);
  else if (WE.tab === 'riding') evRidingTab(body);
  else if (WE.tab === 'view') weViewTab(body);
  else if (WE.tab === 'state') weStateTab(body);
  else if (WE.tab === 'container') weContainerTab(body);
  else if (WE.tab === 'spawner') weSpawnerTab(body);
  else if (WE.tab === 'entity') weEntityTab(body);
  else weDataTab(body);
  foldify(body, 'w:' + WE.tab); weTools();
};
  organized.makeCard = function makeCard(spec) {
  var key = spec, args = [];
  if (Array.isArray(spec)) { key = spec[0]; args = spec.slice(1); }
  var f = CARDS[key];
  if (!f) return null;
  var skipLazy = DETAIL_IN || DETAIL_BIG[key] || (key === 'auto' && DETAIL_AUTO[args[0]]);
  var card = null;
  KLAZY = skipLazy || (typeof SETTINGS_BUILD !== 'undefined' && SETTINGS_BUILD) ? 0 : 1;
  var previousReads = ComponentReads, reads = {}; ComponentReads = reads;
  try { card = f.apply(null, args); }
  catch (e) { if (e instanceof LazyCard) { card = e.card; card.lazy = { f: f, args: args }; lazyHook(card); } else { KLAZY = 0; throw e; } }
  finally { ComponentReads = previousReads; }
  if (card) { card.depends = card.depends || {}; Object.keys(reads).forEach(function (cid) { card.depends[cid] = true; }); }
  KLAZY = 0;
  if (card && DETAIL_BIG[key] && !DETAIL_IN) detailize(card, { key: spec, cid: (card.comps && card.comps[0]) || '', title: card.spec && card.spec.title });
  return card;
};
  organized.lazyHook = function lazyHook(stub) {
  function expand() {
    if (!stub.lazy) return;
    var lz = stub.lazy; stub.lazy = null;
    UIOpen['card:' + (stub.spec.id || stub.spec.title)] = false;
    KLAZY = 0;
    var previousReads = ComponentReads, reads = {}; ComponentReads = reads;
    var real; try { real = lz.f.apply(null, lz.args); } finally { ComponentReads = previousReads; }
    if (!real) return;
    ['data-setting-key','data-component'].forEach(function (key) { var value = stub.el.getAttribute(key); if (value !== null) real.el.setAttribute(key,value); });    var settingKey = real.el.getAttribute('data-setting-key');
    if (settingKey) settingsMarkFavorite(real, settingKey);

    if (stub.el.classList.contains('setting-card')) real.el.classList.add('setting-card');    settingsMarkIncomplete(real);

    real.depends = real.depends || {}; Object.keys(reads).forEach(function (cid) { real.depends[cid] = true; });
    if (stub.el.parentNode) stub.el.parentNode.replaceChild(real.el, stub.el);
    if (UI.page) for (var i = 0; i < UI.page.cards.length; i++) if (UI.page.cards[i] === stub) UI.page.cards[i] = real;
    try { real.update(); } catch (e) {}
    decorate(); if (typeof paintProblems === 'function') paintProblems();
    /* 第一次展开：真正的卡片是现建的，直接是展开状态，所以要补上和以后展开时同一个滑入动画（uiSlide） */
    if (real.body) uiSlide(real.body, true);
  }
  stub.onHead = function () { if (!stub.lazy) return false; expand(); return true; };
  var oc = stub.setCollapsed;
  stub.setCollapsed = function (v) { if (stub.lazy) { if (!v) expand(); } else oc(v); };
};
  organized.kCard = function kCard(spec, ctx) {
  var badge = h('span', { class: 'k-badge', text: I18n.t("cadeditor.ui.kit.4eafa9e925"), title: I18n.t("cadeditor.ui.kit.913f80fc27") });
  var reset = h('div', { class: 'k-reset', text: I18n.t("cadeditor.ui.common.reset"), title: I18n.t("cadeditor.ui.detail.89622d521d") });
  var iconEl = typeof spec.icon === 'string' ? uiIcon(spec.icon, 16) : (spec.icon || null);
  var valEl = h('div', { class: 'k-cval' });
  var chev = h('div', { class: 'k-chev', title: I18n.t("cadeditor.ui.kit.7e5d87ea1b") }, [uiIcon('down', 10)]);
  var sumEl = h('div', { class: 'k-csum' });
  var tg = spec.toggle !== undefined ? spec.toggle : (spec.comps && spec.comps.length === 1 && TOGGLABLE[spec.comps[0]] ? true : false);
  var sw = tg ? h('div', { class: 'k-sw2', role: 'switch', title: I18n.t("cadeditor.ui.kit.1b912026f4") }, [h('i', {})]) : h('span', { class: 'k-swph' });
  var head = h('div', { class: 'k-chead' }, [
    h('div', { class: 'k-cico' }, [iconEl]),
    h('div', { class: 'k-ctx' }, [h('div', { class: 'k-ctitle' }, [spec.title, badge]), spec.desc ? h('div', { class: 'k-cdesc', text: spec.desc }) : null]),
    valEl, reset, sw, chev,
  ]);
  var body = h('div', { class: 'k-cbody' });
  var el = h('div', { class: 'k-card' + (spec.span === 2 ? ' wide' : '') + (spec.bare ? ' bare' : '') + (spec.cls ? ' ' + spec.cls : ''), 'data-card': spec.id || '' }, [head, body, h('div', { class: 'k-div' })]);
  var card = { el: el, body: body, comps: spec.comps || [], live: [], spec: spec };
  var ckey = 'card:' + (spec.id || spec.title);
  /* 默认折叠：只有用户展开过的才展开。折叠的卡片在“懒加载”模式下只建卡片头，展开时才建内容 */
  var collapsed = typeof SETTINGS_BUILD !== 'undefined' && SETTINGS_BUILD ? false : (UIOpen[ckey] === undefined ? true : !!UIOpen[ckey]);
  if (tg && !(typeof tg === 'object' ? tg.get() : ctx.has(card0comp(spec)))) { if (UIOpen[ckey] === undefined) collapsed = false; }
  function applyCollapse() { el.classList.toggle('collapsed', collapsed); chev.classList.toggle('up', collapsed); }
  head.addEventListener('click', function (e) { if (e.target.closest && (e.target.closest('.k-reset') || e.target.closest('.k-sw2'))) return; if (card.onHead && card.onHead(e)) return; collapsed = !collapsed; UIOpen[ckey] = collapsed;
    if (collapsed) { chev.classList.toggle('up', true); uiSlide(body, false, function () { applyCollapse(); }); }
    else { applyCollapse(); uiSlide(body, true); } });
  head.insertBefore(sumEl, valEl);
  applyCollapse();
  /* 外部（折叠全部）改折叠状态时走这里，保证闭包里的状态、箭头、记忆三者一致 */
  card.setCollapsed = function (v) { collapsed = !!v; UIOpen[ckey] = collapsed; applyCollapse(); };
  activate(reset, function () { card.comps.forEach(function (c) { ctx.reset(c); }); });
  function isOn() { return typeof tg === 'object' ? tg.get() : ctx.has(card.comps[0]); }
  if (tg) {
    card.toggleEl = sw;
    activate(sw, function (e) {
      if (e && e.stopPropagation) e.stopPropagation();
      var on = !isOn(), c0 = card.comps[0];
      if (typeof tg === 'object') { tg.set(on); return; }
      if (!on) { ctx.disable(c0); return; }
      if (ctx.modified(c0) && intentOf(Store.doc(), c0) === 'remove') ctx.reset(c0);
      else if (card.make) card.make();
      else ctx.enable(c0, defaultFor(CIDX[c0].schema), I18n.t("cadeditor.ui.kit.e96fada457", (CIDX[c0].name)));
    });
    el.classList.toggle('off', !isOn());
  }
  card.update = function () {
    var previousReads = ComponentReads; ComponentReads = card.depends || (card.depends = {});
    try {
    var mod = card.comps.some(function (c) { return ctx.modified(c); });
    el.classList.toggle('mod', mod);
    if (tg) sw.classList.toggle('on', isOn());
    if (spec.value) { var v = spec.value(ctx); valEl.textContent = v === undefined || v === null ? '' : v; }
    sumEl.textContent = spec.summary ? (spec.summary(ctx) || '') : '';
    for (var i = 0; i < card.live.length; i++) card.live[i]();
    } finally { ComponentReads = previousReads; }
  };
  card.update();
  if (KLAZY && collapsed && !spec.eager) throw new LazyCard(card);
  return card;
};
  organized.redrawRegistryPage = function redrawRegistryPage(kinds) {
  if ($('detailwin') && (kinds || []).indexOf('component_schema') >= 0) (UI.detailRefresh || []).forEach(function (refresh) { refresh(); });
  if (typeof weActive === 'function' && weActive()) { if ((kinds || []).some(function (k) { return k === 'item_defaults_one' || k === 'item_meta_one' || k === 'item_meta'; })) { drawWorldTop(); drawWorldFoot(); } return; }
  if (!Store.docs.length || (typeof weActive === 'function' && weActive())) return;
  if (settingsDeferRefresh(function () { redrawRegistryPage(['component_schema','item_meta_one']); })) {
    if (UI.windowCategory !== windowCategory()) applyWinStyle();
    return;
  }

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
  if (!(UI.tab === 'item-stack' && (UI.cmdFmt === 'tree' || UI.cmdFmt === 'snbt' && raw && raw.view && raw.view.parentNode === $('edbody')))) drawTabBody();

  if (refreshShell) drawFooter();
}
/* 打开时游戏数据（组件表等）还在陆续送来，页面会一次次重画。数据没到齐就盖一层加载动画，到齐了淡出；已经到过的世界里再打开不会出现 */
/* 列表里的一行加载提示：数据还在读时代替空白 */;
  function bind(name, replacement) {
    if (typeof global[name] !== 'function') return;
    original[name] = global[name];
    global[name] = replacement;
  }
  var drawBody=organized.drawTabBody;
  organized.drawTabBody=function () { var result=drawBody.apply(this,arguments); if (UI.tab!=='settings') settingsCompactHeader(null); return result; };
  bind('wRaw',function (schema,value,commit) {
    var box=original.wRaw(schema,value,commit); if (!enabled()) return box;
    box.classList.add('setting-data-editor');
    var input=box.querySelector('textarea');
    input.setAttribute('rows','8');input.style.resize='none';
    function fit() { input.style.height='auto'; var lines=String(input.value || '').split('\n').length;input.style.height=Math.max(144,Math.min(360,input.scrollHeight || lines*16+16))+'px'; }
    input.addEventListener('input',fit);setTimeout(fit,0);fit();
    return box;
  });
  Object.keys(organized).forEach(function (name) {
    bind(name,function () {
      if (!enabled()) return original[name].apply(this,arguments);
      try { return organized[name].apply(this,arguments); }
      catch (e) {
        if (!(e instanceof LazyCard) && typeof EditorDiag !== 'undefined') EditorDiag.error('settings.layout.'+name,e);
        throw e;
      }
    });
  });
  function renderCurrent() {
    if (weActive()) {
      var tabs = weTabs();
      if (!tabs.some(function (t) { return t.id === WE.tab; }) && !(enabled() && settingsWorldTabId(WE.tab) === 'progress')) WE.tab = tabs[0].id;
      weRender();
    } else if (Store.docs.length) rebuild();
  }
  function change(on) {
    on = !!on;
    if (enabled() === on) return;
    var focused = document.activeElement;
    if (focused && focused.blur) focused.blur();
    flushPendingCode();
    var from = enabled() ? 'organized' : 'original', to = on ? 'organized' : 'original';
    routes[from] = {item:UI.tab,world:WE.tab,scroll:UI.bodyScroll};
    if ($('modal')) closeModal();
    Prefs.set('experimentalSettingsLayout',on);
    UI.tab = routes[to].item || null; WE.tab = routes[to].world || null;
    UI.bodyScroll = routes[to].scroll || {}; UI.autoDefaultTab = null;
    document.documentElement.setAttribute('data-settings-layout',on ? 'organized' : 'original');
    renderCurrent();
  }
  bind('advSettings',function (host,page) {
    original.advSettings(host,page);
    if (page !== 'ui') return;
    var choices = kSeg([
      {v:false,label:I18n.t('cadeditor.ui.settings.layout_original')},
      {v:true,label:I18n.t('cadeditor.ui.settings.layout_organized')}
    ],enabled(),change);
    choices.el.id = 'editor-settings-layout';
    host.querySelector('.set-list').appendChild(xRow({icon:uiIcon('sliders',14),title:I18n.t('cadeditor.ui.settings.layout_title'),sub:I18n.t('cadeditor.ui.settings.layout_hint'),right:choices.el}));
  });
  function refreshWorld() {
    if (!enabled() || !weActive() || WE.tab !== 'settings' || $('modal')) return;
    if (settingsDeferRefresh(refreshWorld)) return;
    var body = $('edbody'), top = body ? body.scrollTop : 0;
    try { drawWorldScreen(); if ($('edbody')) $('edbody').scrollTop = top; }
    catch (e) { if (typeof EditorDiag !== 'undefined') EditorDiag.error('world.settings.refresh',e); }
  }
  Reg.on(function (kind,kinds) {
    if ((kinds || [kind]).indexOf('entity_schema') >= 0 || (ES_WAIT && Reg.live())) refreshWorld();
  });
  function keyboard(e) {
    if (!enabled() || !weActive() || !(e.ctrlKey || e.metaKey) || !/^[1-9]$/.test(e.key || '')) return;
    if ($('modal')) return;
    var tab = weTabs()[Number(e.key)-1];
    e.preventDefault(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
    if (tab) { WE.tab = tab.id; weRender(); }
  }
  document.addEventListener('keydown',keyboard,true);
  var api = {enabled:enabled,change:change,original:original};
  return api;
})(this);

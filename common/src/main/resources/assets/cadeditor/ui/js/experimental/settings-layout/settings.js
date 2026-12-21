/* One settings page, stable sections, local search. This layer only composes existing
   controls; typed values, permissions, history and Apply remain owned by their hosts. */
var SETTINGS_BUILD = false;
var SETTING_GROUPS = [
  { id:'look', key:'cadeditor.ui.settings.appearance', icon:'palette', cats:['look'] },
  { id:'combat', key:'cadeditor.ui.settings.combat', icon:'sword', cats:['combat'] },
  { id:'dura', key:'cadeditor.ui.settings.durability', icon:'shield', cats:['dura','ench'] },
  { id:'use', key:'cadeditor.ui.settings.use', icon:'apple', cats:['use','equip','fx'] },
  { id:'entity', key:'cadeditor.ui.settings.entity', icon:'paw', cats:['variant'] },
  { id:'data', key:'cadeditor.ui.settings.other', icon:'chest', cats:['cont','book','live'] }
];
var SETTING_INLINE = { name:1, rarity:1, glint:1, maxDamage:1, damage:1, unbreakable:1, stack:1,
  attackDamage:1, attackSpeed:1, armorValue:1, armorToughness:1, knockbackResist:1, enchantable:1, food:1, cooldown:1 };
var SETTING_ATTRS = {attackDamage:'attack_damage',attackSpeed:'attack_speed',armorValue:'armor',armorToughness:'armor_toughness',knockbackResist:'knockback_resistance'};
var SETTING_TITLES = {attackDamage:'cadeditor.ui.cards2.fb6567f1b7',attackSpeed:'cadeditor.ui.cards2.bf1835a0e3',armorValue:'cadeditor.ui.cards2.e289369cd8',armorToughness:'cadeditor.ui.cards2.5cb7a29fae',knockbackResist:'cadeditor.ui.cards2.389ba2aaf1'};
function settingsState() {
  var owner = weActive() ? WE.w : Store.doc();
  if (!UI.settings || UI.settings.owner !== owner) UI.settings = { owner:owner, query:'', filter:'current', reveal:null, sections:[], cards:[] };
  return UI.settings;
}
function settingsTitle() { return I18n.t('cadeditor.ui.settings.title'); }
function settingsDeferRefresh(redraw) {
  if (weActive() ? WE.tab !== 'settings' : UI.tab !== 'settings') return false;
  var focused = document.activeElement;
  if (!focused || !focused.tagName || !/^(input|textarea)$/i.test(focused.tagName) || !focused.closest || !(focused.closest('#edbody') || focused.closest('#edtools') || focused.closest('#settings-topline'))) return false;
  focused._settingsRefresh = redraw;
  if (!focused._settingsBlur) {
    var owner = settingsState().owner;
    focused._settingsBlur = function () {
      focused.removeEventListener('blur',focused._settingsBlur); delete focused._settingsBlur;
      var callback = focused._settingsRefresh; delete focused._settingsRefresh;
      setTimeout(function () { if (settingsState().owner === owner && callback) callback(); },0);
    };
    focused.addEventListener('blur',focused._settingsBlur);
  }
  return true;
}
function settingsGroup(id) { return SETTING_GROUPS.filter(function (g) { return g.id === id; })[0] || SETTING_GROUPS[5]; }
function settingsSpecKey(spec) { return Array.isArray(spec) ? spec[0] : spec; }
function settingsContentTab(kind) {
  return (PAGES[kind] || []).filter(function (t) { return t.id === 'inside' || t.id === 'text'; })[0] || null;
}
function itemSettingEntries(kind) {
  var doc = Store.doc(), out = [], keys = {}, covered = {}, original = {}, changed = {}, content = settingsContentTab(kind), effective = effectiveView(doc);
  diffDoc(doc).forEach(function (d) { changed[d.cid] = true; });
  (PAGES[kind] || PAGES.generic).forEach(function (t) { t.cards.forEach(function (spec) { original[cardKey(spec)] = true; }); });
  function add(spec, suggested) {
    if (typeof spec === 'string' && spec.charAt(0) === '#') return;
    var key = cardKey(spec), base = settingsSpecKey(spec), cids = cardComps(spec);
    if (!CARDS[base] || keys[key]) return;
    if (!Reg.preview() && cids.length && cids.every(function (cid) { return Reg.entryState('data_component_type',Reg.full(cid))===false; }) && !cids.some(function (cid) { return effective[cid]!==undefined || doc.removed[cid]; })) return;
    var inContent = content && content.cards.some(function (x) { return cardKey(x) === key; });
    keys[key] = true;
    cids.forEach(function (cid) { covered[cid] = true; });
    var c = cids.length && CIDX[cids[0]], cat = c && c.cat, group = 'data';
    if (/^(egg|spawn|bucket)/.test(base)) group = 'entity';
    else SETTING_GROUPS.forEach(function (g) { if (g.cats.indexOf(cat) >= 0) group = g.id; });
    if (base === 'extraAttrs' || base === 'swing' || /^(attack|armor|knockback)/.test(base)) group = 'combat';
    if (base === 'enchants' || base === 'enchantable') group = 'dura';
    if (['name','lore','rarity','glint','tooltip','model','dye','trim'].indexOf(base) >= 0) group = 'look';
    var present = cids.some(function (cid) { return effective[cid] !== undefined; });
    if (SETTING_ATTRS[base]) present = (effective.attribute_modifiers || []).some(function (m) { return shortId(m.type) === SETTING_ATTRS[base]; });
    var modified = cids.some(function (cid) { return changed[cid]; });
    if (SETTING_ATTRS[base] && modified) {
      var before = effectiveView(baseOf(doc)).attribute_modifiers || [], after = effective.attribute_modifiers || [];
      function relevant(m) { return shortId(m.type) === SETTING_ATTRS[base]; }
      modified = !deepEq(before.filter(relevant),after.filter(relevant));
    }
    out.push({ spec:spec, key:key, base:base, cids:cids, meta:c, group:inContent ? 'data' : group, content:!!inContent, suggested:!!suggested,
      present:present,
      customized:!SETTING_ATTRS[base] && cids.some(function (cid) { return intentOf(doc,cid) !== 'inherit'; }), modified:modified });
  }
  (PAGES[kind] || PAGES.generic).forEach(function (t) { t.cards.forEach(function (spec) { if (cardApplies(settingsSpecKey(spec), Ctx.id(), kind)) add(spec, true); }); });
  UNIVERSAL.forEach(function (t) { t.cards.forEach(function (spec) { add(spec, !!original[cardKey(spec)]); }); });
  EDATA.comps.forEach(function (c) { if (!covered[c.id]) add(['auto', c.id], false); });
  return out;
}
function settingsEntryMatches(e, q) {
  if (!q) return true;
  var words = e.cids.map(function (cid) { var c = CIDX[cid]; return cid + ' ' + (c ? c.name + ' ' + c.desc : ''); }).join(' ');
  return kMatch(words + ' ' + e.base + ' ' + settingsEntryLabel(e) + ' ' + (SETTING_ATTRS[e.base] ? attrName(SETTING_ATTRS[e.base]) : ''), q);
}
function settingsEntryLabel(e) { return SETTING_TITLES[e.base] ? I18n.t(SETTING_TITLES[e.base]) : e.meta ? e.meta.name : e.base; }
function settingsFavoriteKeys() {
  var keys = Prefs.get('settingFavorites', []);
  return Array.isArray(keys) ? keys : [];
}
function settingsFavoriteButton(key) {
  if (key.length > 192 || !/^[A-Za-z0-9_.:/-]+$/.test(key)) return null;
  var icon = uiIcon('star', 16);
  var button = h('div', { class:'setting-star', role:'button' }, [icon]);
  function paint(on) {
    var label = on ? I18n.t('cadeditor.ui.settings.unfavorite') : I18n.t('cadeditor.ui.settings.favorite');
    button.classList.toggle('is-favorite', on);
    button.setAttribute('aria-pressed', String(on));
    button.setAttribute('aria-label', label);
    setTip(button, label);
  }
  paint(settingsFavoriteKeys().indexOf(key) >= 0);
  activate(button, function (event) {
    event.stopPropagation();
    var keys = settingsFavoriteKeys().slice(), index = keys.indexOf(key);
    if (index >= 0) keys.splice(index, 1);
    else {
      if (keys.length >= 64) { toast(I18n.t('cadeditor.ui.settings.favorites_limit', 64), 'warn'); return; }
      keys.push(key);
    }
    Prefs.set('settingFavorites', keys);
    paint(index < 0);
    if (settingsState().filter === 'favorites') drawItemSettings($('edbody'));
  });
  return button;
}
function settingsFavoriteOverlay(icon, key) {
  var button = settingsFavoriteButton(key);
  if (button) { icon.classList.add('setting-star-slot'); icon.appendChild(button); }
  return icon;
}
function settingsMarkFavorite(card, key) {
  var head = card.el.querySelector('.k-chead'), icon = head && head.querySelector('.k-cico');
  if (icon && icon.parentNode === head) settingsFavoriteOverlay(icon, key);
}
function settingsShowEntry(e, state, favorites) {
  if (!settingsEntryMatches(e, state.query)) return false;
  if (state.filter === 'favorites') return (favorites || settingsFavoriteKeys()).indexOf(e.key) >= 0;
  if (state.query || state.filter === 'all' || state.reveal && e.cids.indexOf(state.reveal) >= 0) return true;
  return e.present || e.customized || e.modified || e.suggested;
}
function settingsCompactHeader(top) {
  if(!top){
    if($('screen'))$('screen').classList.remove('item-pages');
    if($('edbody'))$('edbody').classList.remove('item-paged');
  }
  var bar=$('tabbar'); if (!bar || !bar.parentNode) return;
  var header=$('settings-topline');
  if (!header) { var parent=bar.parentNode; header=h('div',{id:'settings-topline',class:'settings-topline'}); parent.insertBefore(header,bar); header.appendChild(bar); }
  var previous=header.querySelector('.setting-tools-row');
  if (previous && previous!==top) previous.remove();
  if (top) header.appendChild(top);
}
function settingsMarkIncomplete(card) {
  if (!card || !card.el || card.el.querySelector('.setting-unfinished')) return;
  if (!card.spec || String(card.spec.id).indexOf('auto-')!==0) return;
  var raw=(card.comps || []).some(function (cid) { var c=CIDX[cid]; return c && c.live && c.schema && c.schema.t==='raw' && !AUTO_BODY[cid]; });
  if (!raw) return;
  var title=card.el.querySelector('.k-ctitle');
  if (title) title.appendChild(h('span',{class:'setting-unfinished',text:I18n.t('cadeditor.ui.settings.unfinished'),title:I18n.t('cadeditor.ui.settings.unfinished_hint')}));
}
function settingsJump(el, body) {
  body = body || $('edbody'); if (!el || !body) return;
  body.scrollTop = Math.max(0, body.scrollTop + (el.getBoundingClientRect().top - body.getBoundingClientRect().top) / uiScaleFactor() - 4);
  el.classList.add('setting-flash');
  setTimeout(function () { el.classList.remove('setting-flash'); }, 1200);
}
function settingsSection(body, id, label, icon) {
  var section = h('div', { class:'setting-section', id:'setting-section-' + id, 'data-setting-group':id });
  section.appendChild(h('div', { class:'setting-heading' }, [uiIcon(icon || 'sliders',14), h('span', {text:label})]));
  body.appendChild(section); settingsState().sections.push({id:id,label:label,el:section}); return section;
}
function settingsNav() {
  var host = $('setting-nav'); if (!host) return; clear(host);
  var state = settingsState();
  state.navSections = [];
  if (state.pages) {
    state.pages.forEach(function (page) {
      var tab=h('div',{class:'setting-page'+(state.page===page.id?' on':''),'data-page':page.id,role:'button',
        'aria-pressed':String(state.page===page.id),title:I18n.t(page.label),text:I18n.t(page.label)});
      activate(tab,function(){settingsSelectPage(state,page.id);});host.appendChild(tab);
      if(state.page===page.id)requestAnimationFrame(function(){
        if(host!==$('setting-nav') || tab.parentNode!==host)return;
        var rect=tab.getBoundingClientRect(), bounds=host.getBoundingClientRect();
        if(rect.left<bounds.left)host.scrollLeft-=(bounds.left-rect.left)/uiScaleFactor();
        else if(rect.right>bounds.right)host.scrollLeft+=(rect.right-bounds.right)/uiScaleFactor();
      });
    });
    return;
  }
  state.sections.forEach(function (s) {
    var cards = state.world && s.id === 'entity' ? Array.prototype.slice.call(s.el.querySelectorAll('.w-card')) : [];
    if (cards.length > 1) cards.forEach(function (el,i) { state.navSections.push({id:s.id+'-'+i,label:el._card.spec.title,el:el,section:s}); });
    else state.navSections.push(s);
  });
  state.navSections.forEach(function (s) {
    var b = h('div', {class:'ed-tab setting-jump',title:s.label}, [h('span', {text:s.label})]);
    activate(b, function () { settingsJump(s.el); }); host.appendChild(b); s.nav = b;
  });
}
function settingsUpdateLocation() {
  var body = $('edbody'); if (!body) return;
  var state = settingsState(), sections = state.navSections || [], top = body.getBoundingClientRect().top + 30, current = null;
  sections.forEach(function (s) {
    if (s.el.style.display === 'none' || s.section && s.section.el.style.display === 'none') return;
    if (!current || body.scrollTop > 0 && s.el.getBoundingClientRect().top <= top) current = s;
  });
  sections.forEach(function (s) { if (s.nav) s.nav.classList.toggle('on', s === current); });
  if (current && current.nav && current.nav.parentNode) edTabsFit(current.nav.parentNode);
}
function settingsToolbar(item) {
  var host = $('edtools'); if (!host) return; clear(host); host.classList.remove('code-tools'); host.classList.add('settings-tools'); host.style.display = '';
  var state = settingsState(), query = h('input', {class:'k-input setting-search',type:'text',value:state.query,placeholder:I18n.t('cadeditor.ui.settings.search'),spellcheck:'false','aria-label':I18n.t('cadeditor.ui.settings.search')});
  var timer = null;
  query.addEventListener('input', function () {
    state.query = query.value.trim(); clearTimeout(timer);
    timer = setTimeout(function () { if (settingsState() !== state || !$('edbody')) return; if (item) drawItemSettings($('edbody')); else settingsFilterWorld(); }, 100);
  });
  var search = kSearchBox(query, function (value) { state.query = value; if (item) drawItemSettings($('edbody')); else settingsFilterWorld(); });
  var searchIco = uiIcon('search',12); searchIco.classList.add('setting-search-ico'); search.el.appendChild(searchIco);
  var top = h('div', {class:'setting-tools-row'}, [search.el]);
  var navStrip = h('div', {class:'setting-nav ed-tabs',id:'setting-nav'});
  if (item) navStrip.addEventListener('wheel',function(e){
    if(!state.pages || !e.deltaY || Math.abs(e.deltaX)>Math.abs(e.deltaY))return;
    e.preventDefault();if(e.stopImmediatePropagation)e.stopImmediatePropagation();
    var now=Date.now();if(state.wheelAt!==undefined && now-state.wheelAt<120)return;
    state.wheelAt=now;
    var ids=state.pages.map(function(p){return p.id;});
    var next=ids[ids.indexOf(state.page)+(e.deltaY>0?1:-1)];
    if(next)settingsSelectPage(state,next);
  });
  if (typeof edTabsScroll === 'function') edTabsScroll(navStrip);
  var navRow = h('div', {class:'setting-navrow'}, [navStrip]);
  if (item) {
    var modes = [{v:'current',label:I18n.t('cadeditor.ui.settings.current')},{v:'all',label:I18n.t('cadeditor.ui.settings.all')},{v:'favorites',label:I18n.t('cadeditor.ui.settings.favorites'),icon:'star'}];
    top.appendChild(kBtn(I18n.t('cadeditor.ui.settings.add'), openAddSetting, {icon:'plus',title:I18n.t('cadeditor.ui.settings.add')}));
    function changeFilter(v){state.filter=v;buttons.set(v);dropdown.set(v);drawItemSettings($('edbody'));}
    var buttons=kSeg(modes,state.filter,changeFilter);
    var dropdown=kSelect(modes.map(function(m){return {v:m.v,label:m.label};}),state.filter,changeFilter,{width:146});
    dropdown.el.classList.add('page-filter');
    navRow.appendChild(buttons.el);navRow.appendChild(dropdown.el);
  }
  host.appendChild(navRow);
  settingsCompactHeader(top);
}
function settingsMissing(e) {
  var c = e.meta, cid = e.cids[0];
  var row = h('div', {class:'setting-missing','data-setting-key':e.key,'data-component':cid || ''});
  row.appendChild(settingsFavoriteOverlay(h('div', { class:'k-cico' }, [uiIcon(settingsGroup(e.group).icon, 16)]), e.key));
  row.appendChild(h('span',{class:'setting-missing-name',text:settingsEntryLabel(e)}));
  row.appendChild(h('span',{class:'setting-missing-state',text:I18n.t('cadeditor.ui.settings.absent')}));
  if (cid && c) row.appendChild(kBtn(I18n.t('cadeditor.ui.settings.add'),function () { addSetting(cid); },{icon:'plus'}));
  return row;
}
function settingsIsMissing(e) {
  var absent = !e.present && !e.customized && !e.modified && e.cids.length > 0;
  var direct = SETTING_INLINE[e.base] && (e.present || e.suggested);
  return !e.content && absent && !direct && e.base !== 'extraAttrs' && !/^(egg|spawn|bucket)/.test(e.base);
}
function settingsPresetToggle(card) {
  var presets = card.body && card.body.querySelector('.k-presets'), row = card.body && card.body.querySelector('.k-numrow');
  if (!presets || !row) return;
  var toggle = h('div', {class:'k-btn setting-preset-toggle',text:I18n.t('cadeditor.ui.picker.4563c57b51')});
  activate(toggle, function () { card.el.classList.toggle('presets-open'); });
  row.appendChild(toggle);
}
function settingsSortFavorites(body, entries, renderEntry) {
  var keys = settingsFavoriteKeys();
  entries.sort(function (a, b) { return keys.indexOf(a.key) - keys.indexOf(b.key); });
  var section = settingsSection(body, 'favorites', I18n.t('cadeditor.ui.settings.favorites'), 'star');
  var list = h('div', { class:'setting-favorites-list k-sortlist' });
  section.appendChild(list);
  function saveOrder() {
    var visible = Array.prototype.map.call(list.children, function (row) { return row.getAttribute('data-favorite-key'); });
    var next = 0;
    var ordered = settingsFavoriteKeys().map(function (key) { return visible.indexOf(key) < 0 ? key : visible[next++]; });
    Prefs.set('settingFavorites', ordered);
  }
  entries.forEach(function (entry) {
    var row = h('div', { class:'setting-favorite-row k-srow', 'data-favorite-key':entry.key });
    var content = h('div', { class:'setting-favorite-content' });
    if (!renderEntry(content, entry)) return;
    if (entries.length > 1) {
      var grip = kGrip(), label = I18n.t('cadeditor.ui.settings.favorites_reorder');
      setTip(grip, label);
      grip.setAttribute('tabindex', '0');
      grip.setAttribute('aria-label', label);
      grip.addEventListener('keydown', function (event) {
        var step = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
        if (!step) return;
        event.preventDefault(); event.stopPropagation();
        var rows = list.children, index = Array.prototype.indexOf.call(rows, row), target = rows[index + step];
        if (!target) return;
        list.insertBefore(row, step < 0 ? target : target.nextSibling);
        grip.focus();
        saveOrder();
      });
      row.appendChild(grip);
    }
    row.appendChild(content); list.appendChild(row);
  });
  kSortable(list, { holdMs: 240, onMove: saveOrder });
}
// Keep each field bound to its original card. Pages only select and order those cards.
var ITEM_SETTING_PAGES = [
  ['common','cadeditor.ui.picker.4563c57b51'],['effects','cadeditor.ui.picker.86a00cf742'],
  ['look','cadeditor.ui.eschema.86a63f23a0'],['combat','cadeditor.ui.pages.a642a31e11'],
  ['dura','cadeditor.ui.pages.5ad0c596f2'],['ench','cadeditor.ui.cards1.5cfebda177'],
  ['use','cadeditor.ui.vault.use'],['data','cadeditor.ui.detail.d2909f1647']
];
function settingsSelectPage(state,id){
  if(id===state.page || state!==settingsState() || UI.tab!=='settings')return;
  flushPendingCode();
  state.page=id;drawItemSettings($('edbody'));
}
function settingsPageEntries(state,kind,entries){
  state.pages=null;
  if(state.query || state.filter!=='current' || ['melee','tool','ranged','armor','potion','ebook'].indexOf(kind)<0)return entries;
  var groups={}, quick=['name','lore','attackDamage','attackSpeed','armorValue','armorToughness','unbreakable','enchants','extraAttrs'];
  entries.forEach(function(e){
    var id=e.group;
    if(e.base==='potion')id='effects';
    else if(kind==='potion'&&id!=='look'&&id!=='use')id='data';
    else if(e.base==='enchants'||e.base==='enchantable')id='ench';
    else if(id==='entity')id='data';
    (groups[id]||(groups[id]=[])).push(e);
  });
  if(kind!=='potion' && kind!=='ebook')groups.common=entries.filter(function(e){return quick.indexOf(e.base)>=0;})
    .sort(function(a,b){return quick.indexOf(a.base)-quick.indexOf(b.base);});
  var pages=ITEM_SETTING_PAGES.filter(function(p){return groups[p[0]] && groups[p[0]].length;})
    .map(function(p){return {id:p[0],label:p[1]};});
  if(!pages.length)return entries;
  state.pages=pages;
  var first=kind==='ebook' && groups.ench?'ench':pages[0].id;
  if(!groups[state.page] || !groups[state.page].length)state.page=first;
  if(state.reveal){
    var target=pages.find(function(page){return page.id!=='common' && groups[page.id].some(function(e){return e.cids.indexOf(state.reveal)>=0;});});
    if(target)state.page=target.id;
  }
  return groups[state.page];
}
function settingsDenseCard(card,e){
  var head=card.el.querySelector('.k-chead');if(!head)return;
  var desc=head.querySelector('.k-cdesc');
  if(desc)setTip(head.querySelector('.k-ctx'),desc.textContent);
  var reset=head.querySelector('.k-reset');
  if(reset){var label=reset.textContent;clear(reset).appendChild(uiIcon('refresh',14));reset.setAttribute('aria-label',label);setTip(reset,label);}
  var sprites={name:'name_tag',lore:'feather',attackDamage:'iron_sword',maxDamage:Ctx.id(),damage:'iron_sword',repair:'experience_bottle'};
  var slot=head.querySelector('.k-cico');
  if(slot && sprites[e.base])clear(slot).appendChild(itemIcon(sprites[e.base],16));
  if(!SETTING_ATTRS[e.base] && e.base!=='maxDamage' && e.base!=='damage' && e.base!=='enchantable')return;
  var number=card.body.querySelector('.k-num');if(!number || !reset)return;
  card.el.classList.add('setting-number');
  if(SETTING_ATTRS[e.base] || e.base==='maxDamage'){
    var effect=card.body.querySelector('.k-effect');
    if(effect){
      function hint(){
        setTip(head.querySelector('.k-ctx'),[card.spec.desc,effect.textContent].filter(Boolean).join(' '));
        effect.classList.add('setting-hint');
      }
      hint();card.live.push(hint);
    }
  }
  head.insertBefore(number,reset);
  number.addEventListener('click',function(event){event.stopPropagation();});
}
function drawItemSettings(body, tab) {
  if (!body) return;
  var state = settingsState(), top = body.scrollTop, kind = kindOfItem(Store.doc().id);
  var favorites = settingsFavoriteKeys(), favoriteView = state.filter === 'favorites';
  tab = tab || tabsOfKind(kind)[0];
  var entries = (tab.settingsEntries || itemSettingEntries(kind)).filter(function (e) { return settingsShowEntry(e,state,favorites); });
  /* Current view lists what the item has; features it lacks live behind the add button. */
  var hideMissing = !state.query && state.filter === 'current', hidden = 0;
  if (hideMissing) entries = entries.filter(function (e) { if (settingsIsMissing(e) && !(e.suggested && (e.base==='enchants'||e.base==='potion'))) { hidden++; return false; } return true; });
  entries=settingsPageEntries(state,kind,entries);
  var paged=!!state.pages, page=paged?state.page:null;
  var scrollKey=page || state.filter+(state.query?'?':'');
  if(!state.offsets)state.offsets={};
  if(body._settingsOwner===state)state.offsets[body._settingsKey]=top;
  body._settingsOwner=state;body._settingsKey=scrollKey;
  body.classList.toggle('item-paged',paged);
  $('screen').classList.toggle('item-pages',paged);
  if($('setting-nav'))$('setting-nav').classList.toggle('page-strip',paged);
  clear(body); body.classList.add('settings-body'); state.sections = []; state.cards = []; state.world = false;
  UI.page = {tab:tab,cards:state.cards};
  function renderEntry(section, e) {
    if (e.content) {
      var icon = settingsFavoriteOverlay(h('div', { class:'k-cico' }, [uiIcon(settingsGroup(e.group).icon, 16)]), e.key);
      section.appendChild(h('div',{class:'setting-progress-row','data-setting-key':e.key},[icon,h('span',{class:'grow',text:settingsEntryLabel(e)}),kBtn(I18n.t('cadeditor.ui.settings.open'),function () { UI.tab='content';drawTabbar();drawTabBody(); },{icon:'forward'})]));
      return true;
    }
    var direct=(page==='effects' && e.base==='potion') || (page==='ench' && e.base==='enchants');
    if (settingsIsMissing(e) && !direct && !(page==='common'&&e.base==='enchants')) { section.appendChild(settingsMissing(e)); return true; }
    var card; SETTINGS_BUILD = direct || (!!SETTING_INLINE[e.base] && !(page==='common' && e.base==='name'));
    var inline=SETTINGS_BUILD;
    try { card = page==='effects' && e.base==='potion' ? CARDS.potion() : makeCard(e.spec); } finally { SETTINGS_BUILD = false; }
    if (!card) return false;
    settingsMarkIncomplete(card);
    try { card.update(); } catch (error) { if (typeof EditorDiag !== 'undefined') EditorDiag.error('settings.card.update',error); }
    card.el.setAttribute('data-setting-key', e.key); card.el.setAttribute('data-component',e.cids.join(' '));
    card.el.classList.add('setting-card');
    if (inline) { card.el.classList.add('setting-inline'); card.onHead = function () { return true; }; if(!direct)settingsPresetToggle(card); }
    if(paged)settingsDenseCard(card,e);
    settingsMarkFavorite(card, e.key);
    section.appendChild(card.el); state.cards.push(card);
    if (state.reveal && e.cids.indexOf(state.reveal) >= 0) { card.el.classList.add('setting-flash'); state.target = card.el; }
    return true;
  }
  // Build each section off the live tree. Favorites keeps its attached drag root.
  var fragment = !favoriteView && document.createDocumentFragment ? document.createDocumentFragment() : body;
  if (favoriteView && entries.length) settingsSortFavorites(body, entries, renderEntry);
  if(paged){
    var group=page==='common'?null:settingsSection(fragment,page,I18n.t(state.pages.find(function(p){return p.id===page;}).label),page==='ench'?'enchant':page==='effects'?'flask':settingsGroup(entries[0].group).icon);
    if(group && (page==='ench'||page==='effects'))group.classList.add('setting-special');
    entries.forEach(function(e){
      if(page==='common'){
        var id=e.base==='name'||e.base==='lore'?'look':'combat';
        if(!group || group.id!=='setting-section-'+id){
          group=settingsSection(fragment,id,I18n.t(settingsGroup(id).key),settingsGroup(id).icon);
          var heading=group.firstChild;
          var destination=state.pages.find(function(p){return p.id===id;});
          if(destination){
            var shortcut=h('div',{class:'setting-shortcut'},[I18n.t(destination.label),uiIcon('next',10)]);
            activate(shortcut,function(){settingsSelectPage(state,id);});heading.appendChild(h('div',{class:'grow'}));heading.appendChild(shortcut);
          }
        }
      }
      renderEntry(group,e);
    });
  }else if (!favoriteView) SETTING_GROUPS.forEach(function (g) {
    var list = entries.filter(function (e) { return e.group === g.id; }); if (!list.length) return;
    var section = settingsSection(fragment,g.id,I18n.t(g.key),g.icon);
    list.forEach(function (e) { renderEntry(section, e); });
  });
  if (fragment !== body) body.appendChild(fragment);
  if (!state.sections.length) body.appendChild(xEmpty(I18n.t(favoriteView && !state.query ? 'cadeditor.ui.settings.favorites_empty' : 'cadeditor.ui.settings.empty')));
  if (hidden && !paged) body.appendChild(h('div',{class:'setting-more'},[kBtn(I18n.t('cadeditor.ui.settings.add') + ' · ' + hidden,openAddSetting,{icon:'plus'})]));
  settingsNav();
  restoreEditorScroll(body, state.query ? 0 : (state.offsets[scrollKey]||0));
  if (state.target) { var target = state.target; state.target = null; setTimeout(function () { if (target.parentNode) settingsJump(target,body); },0); }
  state.reveal = null;
  if (!body._settingScroll) { body._settingScroll = true; body.addEventListener('scroll',settingsUpdateLocation); }
  decorate(); paintProblems();
  requestAnimationFrame(function () {
    if ($('edbody') === body && UI.page && UI.page.tab === tab) settingsUpdateLocation();
  });
}
function settingsWorldParts() {
  var w = WE.w, parts = [];
  function add(id,key,icon,draw) { parts.push({id:id,label:I18n.t(key),icon:icon,draw:draw}); }
  if (w.player) {
    if (!w.player.preset) { add('status','cadeditor.ui.worldedit.6320b4a872','heart',wpStatusTab); add('abilities','cadeditor.ui.worldedit.5c5374dd95','wind',wpAbilitiesTab); }
    add('attributes','cadeditor.ui.worldedit.ba2a555e94','sliders',wpAttrTab);
    if (!w.player.preset && !w.player.offline) add('position','cadeditor.ui.worldedit.65f03b7a23','compass',function (b) { if (wpCommandCaps()) wpCommandPosition(b); else pxPosition(b); });
  } else if (w.kind === 'entity') {
    add('entity','cadeditor.ui.settings.entity','paw',weEntityTab);
    if (evSimpleGroups().length) parts.push({id:'specific',label:evSimpleTabInfo().label,icon:'sliders',draw:evSimpleTab});
    if (evHasRelations()) add('relations','cadeditor.ui.worldedit.253aaff19a','users',evRelationTab);
    if (evGroup('pose')) add('pose','cadeditor.ui.worldedit.94049dba4d','user',evPoseTab);
    if (evGroup('item_frame')) add('frame','cadeditor.ui.worldedit.69dee9b158','image',evFrameTab);
    if (evGroup('painting')) add('painting','cadeditor.ui.worldedit.de9f18b00a','image',evPaintingTab);
    if (evGroup('display')) add('display','cadeditor.ui.worldedit.c742537502','cube',evDisplayTab);
    if (evGroup('riding')) add('riding','cadeditor.ui.worldedit.54df03d398','users',evRidingTab);
    if (evGroup('generic')) add('other','cadeditor.ui.worldedit.863edfe5ac','sliders',EV_SIMPLE_TAB.generic);
  } else {
    if (weViewGroups().length) parts.push({id:'block',label:weViewTabInfo().label,icon:weViewTabInfo().icon,draw:weViewTab});
    if (weStateSchema().length || weTypeSchema().length > 1) add('state','cadeditor.ui.rules.a528d413f7','sliders',weStateTab);
    if (w.type === 'minecraft:mob_spawner' || w.type === 'minecraft:trial_spawner') add('spawner','cadeditor.ui.pages.c9a4b1a5a5','paw',weSpawnerTab);
    if (weViews().generic && weViews().generic.value) add('other','cadeditor.ui.worldedit.863edfe5ac','sliders',function (b) { WEV.generic(b,'generic'); });
  }
  return parts;
}
function drawWorldSettings(body) {
  var state = settingsState(); state.sections = []; state.cards = []; state.world = true;
  body.classList.add('settings-body');
  settingsWorldParts().forEach(function (p) {
    var section = settingsSection(body,p.id,p.label,p.icon);
    p.draw(section); foldify(section,'settings:' + p.id);
  });
  settingsToolbar(false); settingsNav(); settingsFilterWorld();
  if (!body._settingScroll) { body._settingScroll = true; body.addEventListener('scroll',settingsUpdateLocation); }
}
function settingsFilterWorld() {
  var state = settingsState(), q = state.query, count = 0;
  var first = null;
  state.sections.forEach(function (s) {
    var matches = !q || kMatch(s.label + ' ' + s.el.textContent,q);
    s.el.style.display = matches ? '' : 'none'; if (s.nav) s.nav.style.display = matches ? '' : 'none';
    if (matches) {
      count++;
      Array.prototype.forEach.call(s.el.querySelectorAll('.w-card'),function (el) { if (q && el._card && kMatch(el.textContent,q)) el._card.setCollapsed(false); });
      Array.prototype.forEach.call(s.el.querySelectorAll('.x-row, .k-xrow, .es-gearl, .k-chead'),function (el) {
        var hit = !!q && kMatch(el.textContent,q); el.classList.toggle('setting-match',hit);
        if (hit && !first) first = el;
      });
    }
  });
  var old = $('setting-empty'); if (old) old.remove();
  if (!count) $('edbody').appendChild(h('div',{class:'k-empty',id:'setting-empty',text:I18n.t('cadeditor.ui.settings.empty')}));
  (state.navSections || []).forEach(function (s) { if (s.nav && s.section) s.nav.style.display = s.section.el.style.display; });
  if (q && first) settingsJump(first);
  settingsUpdateLocation();
}
function settingsWorldTabId(id) {
  if (['pstat','pabil','pattr','ppos','entity','ents','pose','frame','painting','display','relations','riding','gents','view','state','spawner','gview'].indexOf(id) >= 0) return 'settings';
  if (['prec','padv','pstats','poff'].indexOf(id) >= 0) return 'progress';
  return id;
}
function settingsProgressEntries() {
  var p = WE.w.player, entries = []; if (!p || p.preset || p.offline) return entries;
  function add(id,key,icon) { entries.push({id:id,label:I18n.t(key),icon:icon}); }
  add('prec','cadeditor.ui.worldedit.f25ff1efa2','book');
  if (p.self) add('padv','cadeditor.ui.worldedit.52b0e1703d','trophy');
  add('pstats','cadeditor.ui.worldedit.89abe8c6ac','scroll');
  if (p.self) add('poff','cadeditor.ui.worldedit.7d9c25abe0','users');
  return entries;
}
function drawSettingsProgress(body) {
  settingsProgressEntries().forEach(function (e) {
    var row = h('div',{class:'setting-progress-row'},[uiIcon(e.icon,18),h('span',{class:'grow',text:e.label}),kBtn(I18n.t('cadeditor.ui.settings.open'),function () { WE.tab=e.id; weRender(); },{icon:'forward'})]); body.appendChild(row);
  });
}

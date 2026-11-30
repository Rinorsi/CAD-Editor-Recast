/* 工具包 · 第二部分：大数字、等级、拖拽排序、右键菜单、所见即所得文字编辑器。 */

/* ---------- 大数字 / 等级 ---------- */
function fmtInt(n) { var s = String(Math.round(n)); var neg = s.charAt(0) === '-'; if (neg) s = s.substring(1); s = s.replace(/\B(?=(\d{3})+(?!\d))/g, ','); return (neg ? '-' : '') + s; }
function bigText(n) { var a = Math.abs(n); if (a >= 1e8) return I18n.t("cadeditor.ui.kit2.fe53fdcd86", (+(n / 1e8).toFixed(2))); if (a >= 1e4) return I18n.t("cadeditor.ui.kit2.2f2da9a7f3", (+(n / 1e4).toFixed(2))); return null; }
function numBig(n) { var b = bigText(n); return fmtNum(n) + (b ? '（' + b + '）' : ''); }
function levelText(n) { return n >= 1 && n <= 10 ? roman(n) : fmtInt(n); }

/* ---------- 拖拽排序 ----------
   container 的直接子元素带 .k-srow，行里的 .k-grip 是把手。放手时 o.onMove(from, to)。o.grid=true 用二维就近。 */
/* FLIP：重排前记位置，重排后让每一行从旧位置滑到新位置（180ms，out 曲线） */
function flipMove(container, mutate) {
  var scale = typeof uiScaleFactor === 'function' ? uiScaleFactor() : 1;
  var els = Array.prototype.slice.call(container.children), first = els.map(function (e) { return e.getBoundingClientRect().top; });
  mutate();
  els.forEach(function (e, i) {
    var d = (first[i] - e.getBoundingClientRect().top) / scale; if (!d) return;
    e.style.transition = 'none'; e.style.transform = 'translateY(' + d + 'px)';
    requestAnimationFrame(function () { requestAnimationFrame(function () { e.style.transition = 'transform 180ms cubic-bezier(0.2, 0.8, 0.2, 1)'; e.style.transform = ''; }); });
  });
}
function kSortable(container, o) {
  o = o || {};
  container.addEventListener('mousedown', function (e) {
    if (e.button !== undefined && e.button !== 0) return;
    var grip = e.target.closest ? e.target.closest('.k-grip') : null;
    if (!grip) return;
    var row = grip.closest('.k-srow');
    if (!row || row.parentNode !== container) return;
    e.preventDefault();
    var rows = function () { return Array.prototype.slice.call(container.children).filter(function (c) { return c.classList.contains('k-srow'); }); };
    var from = rows().indexOf(row), pressX = e.clientX, pressY = e.clientY;
    var active = false, finished = false, hold = null;
    function start() {
      if (finished) return;
      if (o.holdMs && !inDocument(container)) { up(); return; }
      active = true;
      row.classList.add('drag'); container.classList.add('sorting'); snd('minecraft:entity.item.pickup', 0.3, 1.5);
    }
    var move = function (ev) {
      if (o.holdMs && !inDocument(container)) { up(); return; }
      if (!active) {
        if (Math.abs(ev.clientX - pressX) > 5 || Math.abs(ev.clientY - pressY) > 5) up();
        return;
      }
      var others = rows().filter(function (r) { return r !== row; });
      if (!others.length) return;
      var best = null, bd = 1e12, after = false;
      others.forEach(function (r) {
        var b = r.getBoundingClientRect(), cx = b.left + b.width / 2, cy = b.top + b.height / 2;
        var dx = o.grid ? ev.clientX - cx : 0, dy = ev.clientY - cy, d = dx * dx + dy * dy;
        if (d < bd) { bd = d; best = r; after = o.grid ? (ev.clientY > cy + 2 || (Math.abs(ev.clientY - cy) <= b.height / 2 && ev.clientX > cx)) : ev.clientY > cy; }
      });
      if (best) { var ref = after ? best.nextSibling : best; if (ref !== row && row.nextSibling !== ref) flipMove(container, function () { container.insertBefore(row, ref); }); }
    };
    var up = function () {
      if (finished) return;
      finished = true;
      if (hold !== null) clearTimeout(hold);
      document.removeEventListener('mousemove', move); document.removeEventListener('mouseup', up);
      if (!active) return;
      row.classList.remove('drag'); container.classList.remove('sorting');
      if (o.holdMs && !inDocument(container)) return;
      var to = rows().indexOf(row);
      snd('minecraft:block.wool.place', 0.4, 1.2);
      if (to !== from && o.onMove) o.onMove(from, to);
    };
    document.addEventListener('mousemove', move); document.addEventListener('mouseup', up);
    if (o.holdMs) hold = setTimeout(start, o.holdMs); else start();
  });
}
function kGrip() { return h('div', { class: 'k-grip', title: I18n.t("cadeditor.ui.kit2.f787d2260a") }, [uiIcon('drag', 12)]); }

/* ---------- 右键菜单 ---------- */
function kMenu(x, y, items) {
  kPopClose();
  var box = h('div', { class: 'k-pop k-menu' });
  items.forEach(function (it) {
    if (it.sep) { box.appendChild(h('div', { class: 'k-msep' })); return; }
    var row = h('div', { class: 'k-mi' + (it.danger ? ' dng' : '') + (it.dis ? ' dis' : '') }, [it.icon ? uiIcon(it.icon, 12) : h('span', { class: 'k-mi0' }), h('span', { class: 'lb', text: it.label }), it.kbd ? h('span', { class: 'kb', text: it.kbd }) : null]);
    row.addEventListener('mousedown', function (e) { e.preventDefault(); e.stopPropagation(); if (it.dis) return; kPopClose(); it.run(); });
    box.appendChild(row);
  });
  document.getElementById('overlays').appendChild(box);
  var scale = typeof uiScaleFactor === 'function' ? uiScaleFactor() : 1; x /= scale; y /= scale;
  var vw = window.innerWidth / scale, vh = window.innerHeight / scale, hh = items.length * 22 + 8;
  /* 宽度跟着内容走：中文约 12 像素、半角约 6 像素，加图标和左右留白 */
  function textPx(t) { var n = 0; String(t || '').split('').forEach(function (c) { n += c.charCodeAt(0) > 255 ? 12 : 6; }); return n; }
  var w = 80; items.forEach(function (it) { if (it.sep) return; w = Math.max(w, textPx(it.label) + (it.kbd ? textPx(it.kbd) + 14 : 0) + 44); });
  w = Math.min(w, 260);
  box.setAttribute('style', 'left:' + Math.max(4, Math.min(x, vw - w - 6)) + 'px;top:' + Math.max(4, Math.min(y, vh - hh - 6)) + 'px;width:' + w + 'px');
  KPop.el = box; KPop.owner = null;
}
var lastCtx = 0;
function onContext(el, getItems) {
  function show(e) { var t = Date.now(); if (t - lastCtx < 80) return; lastCtx = t; var items = getItems(e); if (items && items.length) kMenu(e.clientX, e.clientY, items); }
  el.addEventListener('contextmenu', function (e) { e.preventDefault(); show(e); });
  el.addEventListener('mousedown', function (e) { if (e.button === 2) { e.preventDefault(); show(e); } });
}

/* ---------- 书本编辑器（成书 / 书与笔共用） ----------
   一次编辑一页：工具栏在上；左边写字，右边是同高的书页预览，两边滚动同步。
   页脚一行：左边是本页操作（插入、复制、删除），中间是居中的页码（页多时折叠成 1 … 5 6 [7] 8 9 … 100，点 … 跳页），右边是页数。
   右键页码可移动、复制、插入或删除那一页；PageUp / PageDown 翻页。
   o = { kind: 'written'|'writable', get(): 页数组, save(pages, label), maxPages(), maxChars()（undefined=读取中、null=没有上限）, key }
   页可以是 {raw, filtered}（游戏的过滤文本）：只改 raw，filtered 原样保留。 */
function bookFiltered(p) { return isObj(p) && p.raw !== undefined && Object.keys(p).every(function (k) { return k === 'raw' || k === 'filtered'; }); }
/* 页码窗口：总数 ≤ 9 全部列出；否则首页、末页、当前页前后各 2 页，中间用 … 代替。返回 [0, '…', 4, 5, 6, …] */
function bookPagerItems(total, at) {
  if (total <= 9) { var all = []; for (var i = 0; i < total; i++) all.push(i); return all; }
  var lo = Math.max(1, Math.min(at - 2, total - 6)), hi = Math.min(total - 2, Math.max(at + 2, 5)), out = [0];
  if (lo > 1) out.push('…');
  for (var j = lo; j <= hi; j++) out.push(j);
  if (hi < total - 2) out.push('…');
  out.push(total - 1);
  return out;
}
function kBookEditor(o) {
  var codes = o.kind === 'writable', key = o.key || 'book:' + o.kind;
  var root = h('div', { class: 'k-book' }), at = UIOpen[key] || 0, seen = '', ed = null;
  function pages() { var l = o.get(); return Array.isArray(l) ? clone(l) : []; }
  function raw(p) { return bookFiltered(p) ? p.raw : p; }
  function put(list, label) { seen = JSON.stringify(list); o.save(list, label); }
  function maxPages() { return o.maxPages ? o.maxPages() : null; }
  function setAt(i, n) { at = Math.max(0, Math.min(i, n - 1)); UIOpen[key] = at; }

  var edHost = h('div', { class: 'k-book-ed' });
  var pgBody = h('div', { class: 'k-bookpg-b' }), paper = h('div', { class: 'k-bookpg' }, [pgBody]);
  var note = h('div', { class: 'k-book-note' });
  var acts = h('div', { class: 'k-book-acts' }), pager = h('div', { class: 'k-book-pager' }), info = h('div', { class: 'k-book-info' });
  var foot = h('div', { class: 'k-book-foot' }, [acts, pager, info]);
  root.appendChild(edHost); root.appendChild(note); root.appendChild(foot);
  root.addEventListener('keydown', function (e) {
    if (e.key === 'PageUp') { e.preventDefault(); go(at - 1); }
    else if (e.key === 'PageDown') { e.preventDefault(); go(at + 1); }
  });

  function go(i) { var l = pages(); if (!l.length) return; i = Math.max(0, Math.min(l.length - 1, i)); if (i === at) return; setAt(i, l.length); drawAll(true); }
  function insert(i, page) {
    var l = pages(), m = maxPages();
    if (typeof m === 'number' && l.length >= m) { toast(I18n.t("cadeditor.ui.kit2.6d4da57b8d", (m)), 'error', 'book-max'); return; }
    i = Math.max(0, Math.min(i, l.length)); l.splice(i, 0, page); put(l, I18n.t("cadeditor.ui.kit2.5cc302cb3d", (i + 1))); setAt(i, l.length); drawAll(true);
  }
  function remove(i) { var l = pages(); if (i < 0 || i >= l.length) return; l.splice(i, 1); put(l, I18n.t("cadeditor.ui.kit2.3159a03f08", (i + 1))); setAt(Math.min(at, l.length - 1), l.length); drawAll(); }
  function move(from, to) { var l = pages(); if (to < 0 || to >= l.length || from === to) return; var x = l.splice(from, 1)[0]; l.splice(to, 0, x); put(l, I18n.t("cadeditor.ui.kit2.3ce05c0632", (from + 1))); setAt(to, l.length); drawAll(); }
  function setPage(v) {
    var l = pages(); if (at >= l.length) return;
    var p = l[at]; if (bookFiltered(p)) { p = clone(p); p.raw = v; l[at] = p; } else l[at] = v;
    put(l, I18n.t("cadeditor.ui.kit2.4f66f7c56d", (at + 1)));
  }
  function pageMenu(i) {
    var n = pages().length;
    return [
      { label: I18n.t("cadeditor.ui.kit2.4fda16fdd3"), icon: 'plus', run: function () { insert(i, ''); } },
      { label: I18n.t("cadeditor.ui.kit2.5e6a9c4e56"), icon: 'plus', run: function () { insert(i + 1, ''); } },
      { label: I18n.t("cadeditor.ui.kit2.99276f18d2"), icon: 'copy', run: function () { insert(i + 1, clone(pages()[i])); } },
      { sep: 1 },
      { label: I18n.t("cadeditor.ui.kit2.ac5cabbd1b"), icon: 'back', dis: i === 0, run: function () { move(i, i - 1); } },
      { label: I18n.t("cadeditor.ui.kit2.265648665b"), icon: 'forward', dis: i >= n - 1, run: function () { move(i, i + 1); } },
      { label: I18n.t("cadeditor.ui.kit2.b213e1acd8"), icon: 'up', dis: i === 0, run: function () { move(i, 0); } },
      { label: I18n.t("cadeditor.ui.kit2.4d88bb535e"), icon: 'down', dis: i >= n - 1, run: function () { move(i, n - 1); } },
      { sep: 1 },
      { label: I18n.t("cadeditor.ui.kit2.9623f116ab"), icon: 'trash', danger: 1, run: function () { remove(i); } }
    ];
  }
  function iconBtn(icon, tip, fn, cls) { return kBtn('', fn, { icon: icon, title: tip, cls: 'k-book-ib' + (cls ? ' ' + cls : '') }); }
  function jumpPop(anchor, n) {
    var inp = h('input', { class: 'k-input', type: 'text', placeholder: '1 – ' + n });
    function ok() { var v = parseInt(inp.value, 10); if (!isNaN(v)) { kPopClose(); go(v - 1); } }
    inp.addEventListener('change', ok);
    kPopover(anchor, h('div', { class: 'k-pickbox' }, [kHint(I18n.t("cadeditor.ui.kit2.712ee795cf")), inp, kBtn(I18n.t("cadeditor.ui.kit2.afd0b9482d"), ok, { cls: 'pri' })]), { width: 150 });
    setTimeout(function () { if (inp.focus) inp.focus(); }, 0);
  }
  function paintFoot() {
    var l = pages(), n = l.length, m = maxPages();
    clear(acts); clear(pager); clear(info);
    acts.appendChild(iconBtn('plus', I18n.t("cadeditor.ui.kit2.62486c1fa1"), function () { insert(n ? at + 1 : 0, ''); }, typeof m === 'number' && n >= m ? 'dis' : ''));
    acts.appendChild(iconBtn('copy', I18n.t("cadeditor.ui.kit2.99276f18d2"), function () { if (n) insert(at + 1, clone(pages()[at])); }, n ? '' : 'dis'));
    acts.appendChild(iconBtn('trash', I18n.t("cadeditor.ui.kit2.9623f116ab"), function () { remove(at); }, 'dng' + (n ? '' : ' dis')));
    var prev = iconBtn('back', I18n.t("cadeditor.ui.kit2.e954052b5e"), function () { go(at - 1); }, at <= 0 ? 'dis' : '');
    var next = iconBtn('forward', I18n.t("cadeditor.ui.kit2.9b73dadd0e"), function () { go(at + 1); }, at >= n - 1 ? 'dis' : '');
    pager.appendChild(prev);
    bookPagerItems(n, at).forEach(function (i) {
      if (i === '…') { var gap = h('div', { class: 'k-book-pn gap', text: '…', title: I18n.t("cadeditor.ui.kit2.69a9b10a2a") }); activate(gap, function () { jumpPop(gap, n); }); pager.appendChild(gap); return; }
      var b = h('div', { class: 'k-book-pn' + (i === at ? ' on' : ''), text: String(i + 1), title: I18n.t("cadeditor.ui.kit2.7dac322785", (i + 1)) });
      activate(b, function () { go(i); }); onContext(b, function () { return pageMenu(i); });
      pager.appendChild(b);
    });
    pager.appendChild(next);
    info.textContent = I18n.t("cadeditor.ui.kit2.49841c5030", (n), (typeof m === 'number' ? ' / ' + m : ''));
    setTip(info, typeof m === 'number' ? I18n.t("cadeditor.ui.kit2.dc0288a54c", (m)) : m === undefined ? I18n.t("cadeditor.ui.kit2.88f01e9a82") : '');
  }
  /* 游戏里的书页：宽 114、最多 14 行、每行 9（游戏像素）。界面字号固定 12px，游戏字体里 6 像素宽的数字在这里宽 9.0508，所以放大倍数是固定的 */
  var BOOK_W = 114, BOOK_N = 14, BOOK_LH = 9, bookS = 1.5085;
  function pageStyle(el, extra) {
    bookS = (typeof UI !== 'undefined' && UI.font === 'smooth') ? 1.5085 : 1.5;   /* 游戏字体 12px 下正好 1.5 倍；平滑字体的数字略宽 */
    el.setAttribute('style', 'width:' + Math.round(BOOK_W * bookS) + 'px;line-height:' + (BOOK_LH * bookS).toFixed(2) + 'px;overflow-wrap:anywhere;' + (extra || ''));
  }
  /* 放得下返回 -1；放不下返回该在哪个下标切开（尽量在空白处，切口后面的内容挪到下一页）。
     先把每个段落放进各自的块里，一次排版就知道累计行数；再把溢出的那一段逐字拆开，一次排版找到第一个落到第 15 行的字 */
  function fitIndex(text, sty) {
    pageStyle(pgBody); clear(pgBody);
    var lh = BOOK_LH * bookS, def = { color: '#000000' };
    var paras = [], start = 0;
    for (var i = 0; i <= text.length; i++) if (i === text.length || text.charAt(i) === '\n') {
      var d = h('div'); renderRuns(d, {}, i > start ? rdRuns(text, sty, start, i) : [{ text: '\u00A0' }], def); pgBody.appendChild(d);
      paras.push({ el: d, s: start, e: i }); start = i + 1;
    }
    var cum = 0, hit = -1, rem = 0;
    for (var p = 0; p < paras.length; p++) {
      var n = Math.max(1, Math.round(paras[p].el.clientHeight / lh));
      if (cum + n > BOOK_N) { hit = p; rem = BOOK_N - cum; break; }
      cum += n;
    }
    if (hit < 0) return -1;
    var P = paras[hit];
    if (rem <= 0) return Math.max(1, P.s);
    clear(pgBody);
    var runs = []; for (var c = P.s; c < P.e; c++) runs = runs.concat(rdRuns(text, sty, c, c + 1));
    var host = h('div'); renderRuns(host, {}, runs, def); pgBody.appendChild(host);
    var hr = host.getBoundingClientRect(), sc = host.clientHeight ? hr.height / host.clientHeight : 1, kids = host.children, at2 = P.e;
    for (var j = 0; j < kids.length; j++) {
      var line = Math.floor((kids[j].getBoundingClientRect().top - hr.top) / sc / lh + 0.2);
      if (line >= rem) { at2 = P.s + j; break; }
    }
    for (var q = at2; q > Math.max(P.s + 1, at2 - 60); q--) if (/\s/.test(text.charAt(q - 1))) return q;
    return Math.max(1, at2);
  }
  function rdVal(t) { var runs = rdRuns(t.text, t.sty); return codes ? rdCodes(runs) : tcBuild({}, runs); }
  function withRaw(p, v) { if (bookFiltered(p)) { p = clone(p); p.raw = v; return p; } return v; }
  /* 当前页写满了：多出来的挪到下一页开头（下一页再满就继续往后），最后一页满了就加新页 */
  function flow() {
    if (!ed || ed.raw || !document.body.contains || !document.body.contains(pgBody)) return;
    try { flowRun(); } finally { paintPaper(); }
  }
  function flowRun() {
    var l = pages(), j = at, carry = null, caretPage = null, caret = ed.caretPos(), changed = false, guard = 0;
    var maxP = maxPages();
    while (j < l.length && guard++ < 200) {
      var ld = j === at ? ed.slice(0, ed.length()) : rdLoad(raw(l[j]), codes, 0);
      if (!ld) break;
      if (carry) { ld = { text: carry.text + ld.text, sty: carry.sty.concat(ld.sty) }; }
      var k = fitIndex(ld.text, ld.sty);
      if (k < 0) { if (carry) { l[j] = withRaw(l[j], rdVal(ld)); changed = true; } break; }
      var head = { text: ld.text.slice(0, k), sty: ld.sty.slice(0, k) }, tail = { text: ld.text.slice(k), sty: ld.sty.slice(k) };
      if (j === at && caret >= k) caretPage = { page: at + 1, pos: caret - k };
      if (j + 1 >= l.length) {
        if (typeof maxP === 'number' && l.length >= maxP) { toast(I18n.t("cadeditor.ui.kit2.624d43e3a7", (maxP)), 'error', 'book-flow'); return; }
        l.push('');
      }
      l[j] = withRaw(l[j], rdVal(head)); changed = true; carry = tail; j++;
    }
    if (!changed) return;
    put(l, I18n.t("cadeditor.ui.kit2.6ca704982b"));
    if (caretPage) { setAt(caretPage.page, l.length); drawAll(true); if (ed && ed.setCaret) ed.setCaret(caretPage.pos); }
    else { drawAll(true); if (ed && ed.setCaret) ed.setCaret(Math.min(caret, ed.length())); }
    toast(I18n.t("cadeditor.ui.kit2.ce057ebb56", (BOOK_N)), 'info', 'book-flow');
  }
  function paintPaper() {
    pageStyle(pgBody, 'min-height:' + Math.round(BOOK_N * BOOK_LH * bookS) + 'px;border-bottom:1px dashed #b0a07a;');
    if (ed && !ed.raw) renderRuns(pgBody, {}, ed.runs(), { color: '#000000', placeholder: I18n.t("cadeditor.ui.kit2.2f38ab5a28") });
    else clear(pgBody);
  }
  function drawEditor(focus) {
    clear(edHost); clear(note); ed = null; var l = pages();
    if (!l.length) {
      edHost.appendChild(h('div', { class: 'k-book-empty' }, [h('span', { class: 'k-sub', text: I18n.t("cadeditor.ui.kit2.29fbb3a0d7") }), kBtn(I18n.t("cadeditor.ui.kit2.61556539e9"), function () { insert(0, ''); }, { icon: 'plus', cls: 'pri' })]));
      return;
    }
    var p = l[at];
    ed = kRichDoc(raw(p), { mode: codes ? 'codes' : 'component', multiline: true, preview: false, paper: 'book', aside: paper,
      placeholder: I18n.t("cadeditor.ui.kit2.7b207cfd82", (at + 1)), def: { color: '#000000', placeholder: I18n.t("cadeditor.ui.kit2.2f38ab5a28") }, max: codes ? o.maxChars : undefined,
      onChange: function (v) { setPage(v); flow(); }, onRender: paintPaper });
    edHost.appendChild(ed.el);
    if (ed.raw) note.appendChild(kHint(I18n.t("cadeditor.ui.kit2.da34ae760d"), 'hint'));
    if (bookFiltered(p) && p.filtered !== undefined) note.appendChild(kHint(I18n.t("cadeditor.ui.kit2.c5c3a4cc8b")));
    if (focus && ed.focus) ed.focus();
  }
  function drawAll(focus) { var l = pages(); seen = JSON.stringify(l); setAt(at, l.length); drawEditor(focus); paintPaper(); paintFoot(); }
  /* 撤销 / 重做 / 外部修改：内容不是这里刚写的，就重新载入 */
  function refresh() { if (JSON.stringify(pages()) !== seen) drawAll(); else { paintFoot(); if (ed && ed.recount) ed.recount(); } }
  drawAll();
  return { el: root, refresh: refresh };
}

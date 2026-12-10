var ItemTreeStates = new WeakMap();

function itemTreeType(node) {
  if (node.k === 'arr') return node.p + '[]';
  if (node.k === 'num') return { b: 'Byte', s: 'Short', i: 'Int', l: 'Long', f: 'Float', d: 'Double', d0: 'Double' }[node.t];
  return { obj: 'Compound', list: 'List', str: 'String', bool: 'Byte' }[node.k];
}

function drawItemTree(host) {
  if (typeof EditorScripts !== "undefined") EditorScripts.feature("code");
  var draft = Store.doc(), base = snapOf(draft), root = nbtParse(stackSnbt(draft)), blocked = !!itemRawBlocked();
  var state = ItemTreeStates.get(draft);
  if (!state) {
    state = { allOpen: false, exceptions: new Set(['[]', '["components"]']), limits: new Map(), rowLimit: 400 };
    ItemTreeStates.set(draft, state);
  }
  var tree = h('div', { class: 'item-tree kc-field' }), rowsLeft, moreRows;
  var foldMenu = kcFoldMenu(function () { setAllOpen(false); }, function () { setAllOpen(true); });
  edCodeTools(h('div', { class: 'kc-bar' }, [h('div', { class: 'kc-actions' }, [foldMenu])]));
  host.appendChild(h('div', { class: 'pad' }, [
    blocked ? h('div', { class: 'k-row' }, [
      h('span', { class: 'ed-err', text: I18n.t("cadeditor.ui.nbttree.blocked") }),
      kBtn('SNBT', function () { UI.cmdFmt = 'snbt'; drawTabBody(); }, { cls: 'sm' })
    ]) : null, tree
  ]));
  function at(node, path) {
    return path.reduce(function (parent, key) { return parent.k === 'obj' ? parent.map[key] : parent.items[key]; }, node);
  }
  function isOpen(pathId) { return state.allOpen !== state.exceptions.has(pathId); }
  function setOpen(pathId, open) {
    if (open === state.allOpen) state.exceptions.delete(pathId); else state.exceptions.add(pathId);
  }
  function setAllOpen(open) {
    state.allOpen = open;
    state.exceptions.clear();
    state.rowLimit = 400;
    paint();
    host.scrollTop = 0;
  }
  function storeEdit(change, expandPath) {
    if (!inDocument(tree) || Store.doc() !== draft || itemRawBlocked() || snapOf(draft) !== base) {
      throw new Error(I18n.t("cadeditor.ui.screens.622766f006"));
    }
    var next = nbtParse(stackSnbt(draft));
    change(next);
    if (expandPath) setOpen(JSON.stringify(expandPath), true);
    replaceItemStack(draft, nbtToJson(next), I18n.t("cadeditor.ui.nbttree.history"));
  }
  function edit(anchor, path, action) {
    var adding = action === 'add';
    var parentPath = adding ? path : path.slice(0, -1);
    var parent = at(root, parentPath), node = at(root, path), oldKey = path[path.length - 1];
    var named = parent.k === 'obj' && parentPath.length > 0;
    var component = parentPath.length === 1 && parentPath[0] === 'components';
    var keyLabel = I18n.t("cadeditor.ui.nbttree.key"), valueLabel = 'SNBT';
    var keyInput = named ? h('input', { class: 'k-input', type: 'text', value: adding ? '' : oldKey, spellcheck: 'false', 'aria-label': keyLabel }) : null;
    var valueInput = action !== 'rename' ? h('textarea', { class: 'ed-snbt', rows: '3', spellcheck: 'false', 'aria-label': valueLabel }) : null;
    if (valueInput) valueInput.value = adding ? (parent.k === 'arr' ? { B:'0b', I:'0', L:'0L' }[parent.p] : '{}') : nbtPrint(node, true);
    var err = h('div', { class: 'ed-err', role: 'alert' });
    function save() {
      try {
        var key = keyInput ? keyInput.value : oldKey;
        if (component) {
          var removed = key.charAt(0) === '!', id = fullId(removed ? key.slice(1) : key);
          if (!/^[a-z0-9_.-]+:[a-z0-9_./-]+$/.test(id)) throw new Error(I18n.t("cadeditor.ui.screens.8439bd6d3b"));
          key = (removed ? '!' : '') + id;
        }
        if (named && (adding || key !== oldKey) && parent.keys.indexOf(key) >= 0) throw new Error(I18n.t("cadeditor.ui.nbttree.duplicate"));
        var value = valueInput ? nbtParse(valueInput.value) : node;
        if (component && key.charAt(0) === '!' && (value.k !== 'obj' || value.keys.length)) throw new Error(I18n.t("cadeditor.ui.nbttree.removed_marker"));
        if (parent.k === 'arr' && (value.k !== 'num' || value.t !== { B:'b', I:'i', L:'l' }[parent.p])) {
          throw new Error(I18n.t("cadeditor.ui.nbttree.array_type", itemTreeType(parent)));
        }
        if (!adding && key === oldKey && nbtPrint(value) === nbtPrint(node)) { kPopClose(); return; }
        storeEdit(function (next) {
          var target = at(next, parentPath);
          if (target.k === 'obj') {
            if (adding) target.keys.push(key);
            else if (key !== oldKey) { target.keys[target.keys.indexOf(oldKey)] = key; delete target.map[oldKey]; }
            target.map[key] = value;
          } else if (adding) target.items.push(value);
          else target.items[key] = value;
        }, adding ? parentPath : null);
        kPopClose();
      } catch (error) {
        if (typeof EditorDiag !== 'undefined') EditorDiag.error('item.tree.edit', error);
        err.textContent = error.message;
      }
    }
    var enter = function (event) {
      if (event.key === 'Escape' || (event.key === 'Enter' && (event.target === keyInput || event.ctrlKey))) {
        event.preventDefault(); event.stopPropagation();
        if (event.key === 'Escape') kPopClose(); else save();
      }
    };
    var panel = h('div', { class: 'item-tree-edit' }, [
      keyInput ? h('label', {}, [h('span', { text: keyLabel }), keyInput]) : null,
      valueInput ? h('label', {}, [h('span', { text: valueLabel }), valueInput]) : null,
      err, h('div', { class: 'k-row' }, [kBtn(I18n.t("cadeditor.ui.common.save"), save, { cls: 'pri sm' }), kBtn(I18n.t("cadeditor.ui.common.cancel"), function () { kPopClose(); }, { cls: 'sm' })])
    ]);
    panel.addEventListener('keydown', enter);
    kPopover(anchor, panel, { width: 480, onClose: function () { if (inDocument(anchor)) anchor.focus(); } });
    (keyInput || valueInput).focus();
  }
  function drawNode(node, path, parent, hostNode) {
    rowsLeft--;
    var depth = path.length, key = path[depth - 1], pathId = JSON.stringify(path);
    var compound = node.k === 'obj', children = compound ? node.keys : node.items, open = isOpen(pathId);
    var marker = depth === 2 && path[0] === 'components' && key.charAt(0) === '!';
    var label = !depth ? I18n.t("cadeditor.ui.nbttree.root") : parent.k === 'obj' ? (key || '""') : '[' + key + ']';
    var type = itemTreeType(node);
    var glyph = node.k === 'obj' ? '{}' : node.k === 'list' ? '[]' : node.k === 'arr' ? type : type.charAt(0);
    var tone = node.k === 'obj' ? 'kc-key' : node.k === 'str' ? 'kc-str' : node.k === 'num' ? 'kc-num' : 'kc-bool';
    function flip() {
      if (KPop.owner && KPop.owner.closest('.item-tree') === tree) kPopClose();
      setOpen(pathId, !open);
      paint(pathId);
    }
    var toggle = h('span', { class: 'tree-control tree-toggle' });
    if (children && !marker) {
      toggle.appendChild(foldArrow(open, 10));
      toggle.setAttribute('role', 'button');
      toggle.setAttribute('aria-label', label);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('data-tree-toggle', pathId);
      activate(toggle, flip);
    }
    var value = marker ? I18n.t("cadeditor.ui.nbttree.removed") : children ? (compound ? '{' + children.length + '}' : '[' + children.length + ']') : nbtPrint(node);
    var valueCell = h('span', { class: 'tree-value ' + (marker ? 'removed' : children ? 'kc-p' : tone), text: value, title: children ? '' : value });
    var options = [], action = h('span', { class: 'tree-control tree-action' });
    function option(iconName, title, kind) {
      options.push({ icon: iconName, label: title, run: function () { edit(action, path, kind); } });
    }
    if (!blocked) {
      if (children && depth && !marker) option('plus', I18n.t("cadeditor.ui.nbttree.add"), 'add');
      if (!children) {
        var editLabel = I18n.t("cadeditor.ui.common.edit");
        valueCell.setAttribute('role', 'button');
        valueCell.setAttribute('aria-label', editLabel + ' ' + label);
        activate(valueCell, function () { edit(valueCell, path, 'edit'); });
        option('edit', editLabel, 'edit');
      } else if (depth >= 2 && parent.k === 'obj') option('edit', I18n.t("cadeditor.ui.nbttree.rename"), 'rename');
      if (depth >= 2) {
        options.push({ icon: 'trash', label: I18n.t("cadeditor.ui.common.delete"), danger: true, run: function () {
          try {
            storeEdit(function (next) {
              var owner = at(next, path.slice(0, -1));
              if (owner.k === 'obj') { owner.keys.splice(owner.keys.indexOf(key), 1); delete owner.map[key]; }
              else owner.items.splice(key, 1);
            });
          } catch (error) {
            if (typeof EditorDiag !== 'undefined') EditorDiag.error('item.tree.delete', error);
            toast(error.message, 'warn');
          }
        } });
      }
    }
    if (options.length) {
      var more = options.length > 1, actionLabel = more ? I18n.t("cadeditor.ui.common.more") : options[0].label;
      if (more) {
        action.setAttribute('aria-expanded', 'false');
        for (var dot = 0; dot < 3; dot++) action.appendChild(h('span', { class: 'tree-dot' }));
      } else action.appendChild(uiIcon(options[0].icon, 8));
      action.setAttribute('role', 'button');
      action.setAttribute('aria-label', actionLabel);
      setTip(action, actionLabel);
      activate(action, function () {
        if (!more) { options[0].run(); return; }
        if (KPop.owner === action) { kPopClose(); return; }
        var items = options.map(function (entry) {
          var item = h('div', { class: 'k-mi' + (entry.danger ? ' dng' : ''), role: 'button' }, [uiIcon(entry.icon, 8), h('span', { text: entry.label })]);
          activate(item, function () { kPopClose(); entry.run(); });
          return item;
        });
        kPopover(action, h('div', { class: 'k-menu' }, items), { width: 164, onClose: function () {
          action.setAttribute('aria-expanded', 'false');
          if (inDocument(action)) action.focus();
        } });
        action.setAttribute('aria-expanded', 'true');
        items[0].focus();
      });
    }
    var keyCell = h('span', { class: 'tree-key', text: label, title: label });
    if (children && !marker) keyCell.addEventListener('click', flip);
    var row = h('div', { class: 'tree-row' + (!depth ? ' tree-root' : '') + (children ? ' tree-branch' : '') + (marker ? ' tree-removed' : ''), 'data-tree-path': pathId }, [toggle,
      h('span', { class: 'tree-type ' + tone, text: glyph, title: type }),
      keyCell, !children ? h('span', { class: 'tree-colon kc-p', text: ':' }) : null,
      valueCell, h('span', { class: 'tree-fill' }), action
    ]);
    hostNode.appendChild(row);
    if (!open || !children || marker) return;
    var group = h('div', { class: 'tree-children' }), limit = state.limits.get(pathId) || 100;
    hostNode.appendChild(group);
    children.slice(0, limit).some(function (entry, index) {
      if (rowsLeft <= 0) { moreRows = true; return true; }
      var childKey = compound ? entry : index;
      drawNode(compound ? node.map[childKey] : entry, path.concat(childKey), node, group);
    });
    if (children.length > limit) group.appendChild(kBtn(I18n.t("cadeditor.ui.vault.show_more"), function () { state.limits.set(pathId, limit + 100); paint(pathId); }, { cls: 'sm' }));
  }
  function paint(focusPath) {
    rowsLeft = state.rowLimit; moreRows = false;
    clear(tree);
    drawNode(root, [], null, tree);
    if (moreRows) tree.appendChild(kBtn(I18n.t("cadeditor.ui.vault.show_more"), function () { state.rowLimit += 400; paint(); }, { cls: 'sm' }));
    if (focusPath !== undefined) Array.prototype.some.call(tree.querySelectorAll('[data-tree-toggle]'), function (button) {
      if (button.getAttribute('data-tree-toggle') !== focusPath) return false;
      button.focus(); return true;
    });
  }
  paint();
}

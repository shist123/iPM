/* iVault UI: item detail, masked values, large view. */
(function () {
  'use strict';
  const IV = globalThis.IV;
  const UI = IV.ui;
  const { h, icon, plate, colorize, grouped } = UI;

  const BULLETS = '••••••••••';
  const digits = (v) => v.replace(/[\s-]/g, '');

  function groupsOf(def, value) {
    if (def.format === 'card') return IV.model.groupCardNumber(value);
    if (def.format === 'iban') return IV.model.groupIban(value);
    return null;
  }

  function maskText(def, value) {
    if (def.mask === 'last4') return '•••• ' + digits(value).slice(-4);
    return BULLETS;
  }

  /** Every character with its position, so colour is never the only cue. */
  function largeView(label, value) {
    const sheet = UI.openSheet({ title: label, cancel: 'Done' });
    sheet.body.append(h('div', { class: 'cells' }, [...value].map((ch, i) => h('div', { class: 'cell' },
      h('b', null, colorize(ch)), h('small', { text: String(i + 1) }),
      ch !== ch.toLowerCase() ? h('small', { text: 'capital' }) : ch === ' ' ? h('small', { text: 'space' }) : null))));
  }

  /** A combination in unbreakable groups; long groups shrink to fit. */
  function codeGroups(value) {
    return grouped(value.split(/[\s-]+/).filter(Boolean), true).map((span) => { span.classList.add('grp'); return span; });
  }

  /**
   * One field row. o: {label, value, secret, mask, format, password, link, href, external, copyLabel, code, plain}
   */
  function fieldRow(o) {
    const masked = !!(o.secret || o.mask);
    const noun = o.label.toLowerCase();
    let shown = !masked;
    let timer = 0;
    const row = h('div', { class: 'frow' + (o.code ? ' code' : ''), 'data-field': o.key || o.label });
    const actions = [];
    const grow = h('div', { class: 'grow' }, h('div', { class: 'label', text: o.label }));
    const copyBtn = o.external ? null : UI.iconButton('copy', 'Copy ' + noun, () => doCopy());
    const doCopy = () => UI.copy(o.value, (o.copyLabel || o.label) + ' copied', row, copyBtn);

    let valueEl;
    if (o.href) {
      valueEl = h('a', { class: 'value', href: o.href, rel: 'noopener noreferrer', target: o.external ? '_blank' : null, text: o.value });
    } else if (o.plain) {
      valueEl = h('div', { class: 'value', text: o.value });
    } else {
      valueEl = h('button', { type: 'button', class: 'value' + (masked ? ' secret' : ''), onclick: doCopy });
    }

    function paint(fade) {
      if (o.href || o.plain) return;
      const groups = groupsOf(o, o.value);
      let content;
      if (!shown) content = [maskText(o, o.value)];
      else if (o.code) content = codeGroups(o.value);
      else if (groups) content = grouped(groups, masked);
      else content = masked ? colorize(o.value) : [o.value];
      /* Sized to the longest group when shown, to the row of dots when hidden. */
      if (o.code) {
        const longest = Math.max(1, ...o.value.split(/[\s-]+/).map((g) => g.length));
        const fit = shown ? 'max(12px, ' + (150 / longest).toFixed(1) + 'cqw)' : '7cqw';
        valueEl.style.fontSize = 'min(calc(var(--fs) * 1.75), ' + fit + ')';
      }
      if (!o.code && !o.mask) valueEl.classList.toggle('dots', !shown);
      valueEl.replaceChildren(...content.map((c) => (c.nodeType ? c : document.createTextNode(c))));
      valueEl.setAttribute('aria-label', shown ? o.label + ': ' + o.value + '. Copy' : o.label + ', hidden. Copy');
      if (fade) { valueEl.classList.remove('reveal-in'); void valueEl.offsetWidth; valueEl.classList.add('reveal-in'); }
    }

    grow.append(valueEl);
    if (masked) {
      const eye = UI.iconButton('eye', 'Show ' + noun, () => set(!shown));
      const set = (next) => {
        shown = next;
        clearTimeout(timer);
        if (shown) timer = UI.later(() => set(false), 30000);
        eye.replaceChildren(icon(shown ? 'eyeoff' : 'eye'));
        eye.setAttribute('aria-label', (shown ? 'Hide ' : 'Show ') + noun);
        eye.title = eye.getAttribute('aria-label');
        paint(true);
      };
      actions.push(eye);
    }
    if (o.password) {
      grow.append(UI.textButton('Large view', () => largeView(o.label, o.value), 'largeview'));
      let press = 0, long = false;
      valueEl.addEventListener('pointerdown', () => { long = false; press = UI.later(() => { long = true; largeView(o.label, o.value); }, 500); });
      for (const type of ['pointerup', 'pointerleave', 'pointercancel']) valueEl.addEventListener(type, () => clearTimeout(press));
      valueEl.addEventListener('click', (e) => { if (long) { e.stopImmediatePropagation(); long = false; } }, true);
      valueEl.addEventListener('contextmenu', (e) => e.preventDefault());
    }
    if (o.external && o.href) actions.push(h('a', { class: 'iconbtn accent', href: o.href, target: '_blank', rel: 'noopener noreferrer', 'aria-label': 'Open ' + noun }, icon('external')));
    if (copyBtn) actions.push(copyBtn);
    paint(false);
    if (o.code || o.face) {
      /* Buttons sit beside the label, so the value can use the whole width. */
      const head = h('div', { class: 'code-head' }, h('div', { class: o.face ? 'issuer' : 'label', text: o.face || o.label }), actions);
      row.append(head, valueEl);
    } else row.append(grow, ...actions);
    return row;
  }

  const telHref = (v) => {
    const n = v.replace(/[^0-9+*#,;]/g, '');
    return /\d/.test(n) ? 'tel:' + n.replace(/#/g, '%23') : null;
  };
  const mailHref = (v) => (/^[^\s@?&#]+@[^\s@?&#]+$/.test(v) ? 'mailto:' + encodeURIComponent(v).replace(/%40/g, '@') : null);

  function rowsFor(item, def) {
    const value = item.fields[def.key];
    if (def.kind === 'list') {
      const single = def.itemKind === 'tel' ? 'Phone' : 'Email';
      return value.map((v) => {
        const href = def.itemKind === 'tel' ? telHref(v) : mailHref(v);
        return fieldRow({ key: def.key, label: single, value: v, href, plain: false });
      });
    }
    if (!value) return [];
    if (def.kind === 'tel') return [fieldRow({ key: def.key, label: def.label, value, href: telHref(value) })];
    if (def.kind === 'url') {
      const url = IV.model.safeUrl(value);
      return [fieldRow({ key: def.key, label: def.label, value, href: url, external: !!url })];
    }
    return [fieldRow({
      key: def.key, label: def.label, value, secret: def.kind === 'secret', mask: def.mask, format: def.format,
      password: def.password, plain: def.kind === 'multiline', code: item.type === 'safe' && def.key === 'combination',
      copyLabel: def.password ? 'Password' : def.label,
    })];
  }

  /** The card itself holds the number: tap to copy, eye to reveal. */
  function cardFace(item) {
    const v = item.fields;
    const issuer = v.issuer || item.title;
    const def = IV.model.type('card').fields[0];
    const number = v.number
      ? fieldRow({ key: 'number', label: def.label, value: v.number, mask: def.mask, format: def.format, face: issuer })
      : h('div', { class: 'code-head' }, h('div', { class: 'issuer', text: issuer }));
    return h('div', { class: 'cardface' }, number,
      h('div', { class: 'foot-row' }, h('span', { text: v.cardholder }), h('span', { class: 'num', text: v.expiry })));
  }

  /** Masked rows for replaced passwords. */
  function historyGroup(item) {
    const rows = [];
    for (const key of IV.model.passwordKeys(item.type)) {
      for (const [i, old] of (item.history[key] || []).entries()) {
        rows.push(fieldRow({ key: 'history-' + key + '-' + i, label: 'Replaced ' + UI.dateText(old.at), value: old.value, secret: true, copyLabel: 'Previous password' }));
      }
    }
    if (!rows.length) return null;
    const clear = UI.textButton('Clear history', () => UI.confirm({
      title: 'Clear history?', text: 'The previous passwords for this item are deleted. This can’t be undone.', action: 'Clear history',
      onConfirm: (sheet, go, err) => {
        go.disabled = true;
        UI.guard(IV.vault.clearHistory(item.id), () => { sheet.close(); UI.refresh(); UI.focusOn('#edit'); UI.toast('History cleared'); },
          (x) => { go.disabled = false; err.replaceChildren(UI.errline(UI.errorText(x))); });
      },
    }), 'danger', { id: 'clear-history' });
    return h('section', { id: 'history' }, h('h2', { class: 'group-h' }, h('span', { text: 'Previous passwords' })),
      h('div', { class: 'group' }, rows), clear);
  }

  const group = (title, children) => h('section', null,
    title ? h('h2', { class: 'group-h' }, h('span', { text: title })) : null, h('div', { class: 'group' }, children));

  function noteBody(text) {
    const box = h('div', { class: 'group' });
    const btn = UI.textButton('Show note', () => {
      const body = h('div', { class: 'note-body reveal-in', text });
      box.replaceChildren(body,
        h('div', { class: 'row' }, UI.textButton('Hide note', () => box.replaceChildren(btn), ''),
          h('span', { class: 'grow' }), UI.iconButton('copy', 'Copy note', () => UI.copy(text, 'Note copied', body))));
    }, 'row');
    box.append(btn);
    return box;
  }

  function detail(item) {
    const type = IV.model.type(item.type);
    const star = UI.iconButton('star', item.favourite ? 'Remove from favourites' : 'Add to favourites', () => {
      star.disabled = true;
      UI.guard(IV.vault.save(Object.assign(IV.vault.get(item.id), { favourite: !item.favourite })), () => { UI.refresh(); UI.focusOn('#star'); },
        (e) => { star.disabled = false; UI.toast(UI.errorText(e)); });
    }, item.favourite ? 'accent' : '');
    star.setAttribute('aria-pressed', String(item.favourite));
    star.id = 'star';
    if (item.favourite) star.querySelector('svg').setAttribute('fill', 'currentColor');

    const body = h('div', { class: 'body' },
      h('div', { class: 'intro' }, plate(item.title),
        h('p', { class: 'foot meta center num', text: type.name + (item.updatedAt ? ' · Edited ' + UI.dateText(item.updatedAt) : '') })));
    if (item.type === 'card') body.append(cardFace(item));

    const groups = new Map();
    for (const def of type.fields) {
      if (def.key === 'notes' || def.key === 'body' || (item.type === 'card' && def.key === 'number')) continue;
      const rows = rowsFor(item, def);
      if (!rows.length) continue;
      if (!groups.has(def.group)) groups.set(def.group, []);
      groups.get(def.group).push(...rows);
    }
    if (item.type === 'contact' && item.fields.location) {
      const url = IV.model.mapsUrl(item.fields.location);
      const rows = [].concat(...groups.values()).filter((r) => r.getAttribute('data-field') === 'location');
      if (url && rows.length) {
        rows[0].querySelector('.grow').append(
          h('a', { class: 'textbtn addbtn', href: url, target: '_blank', rel: 'noopener noreferrer' }, 'Open in Maps', icon('external', 18)),
          h('div', { class: 'foot', text: 'Leaves iVault and sends this address to Apple Maps' }));
      }
    }
    for (const rows of groups.values()) body.append(group('', rows));

    if (item.type === 'note' && item.fields.body) body.append(noteBody(item.fields.body));
    if (item.custom.length) {
      body.append(group('Custom fields', item.custom.filter((c) => c.value || c.label).map((c) => fieldRow({
        key: 'custom', label: c.label || 'Value', value: c.value, secret: c.hidden,
      }))));
    }
    if (item.tags.length) {
      body.append(h('section', null, h('h2', { class: 'group-h' }, h('span', { text: 'Tags' })),
        h('div', { class: 'tags' }, item.tags.map((t) => h('span', { class: 'chip' }, h('span', { text: t }))))));
    }
    if (item.fields.notes) body.append(group('Notes', h('div', { class: 'note-body', text: item.fields.notes })));
    const past = historyGroup(item);
    if (past) body.append(past);
    body.append(UI.textButton('Delete item', () => confirmDelete(item), 'danger', { id: 'delete' }));

    const back = UI.textButton([icon('back'), 'Vault'], () => UI.closePush(), '', { 'data-act': 'back' });
    if (UI.S.state.tab !== 'vault') back.lastChild.textContent = UI.S.state.tab === 'security' ? 'Security' : 'Back';
    const edit = UI.textButton('Edit', () => UI.openForm(IV.vault.get(item.id)), 'strong', { id: 'edit' });
    return h('main', { class: 'screen detail' },
      h('header', { class: 'navbar' }, back, h('div', { class: 'right' }, star, edit)),
      h('div', { class: 'scroll' }, body));
  }

  function confirmDelete(item) {
    UI.confirm({
      title: 'Delete “' + item.title + '”?', text: 'This can’t be undone. An older backup may still contain it.',
      action: 'Delete item',
      onConfirm: (sheet, go, err) => {
        go.disabled = true;
        const ids = [...document.querySelectorAll('#main .row.split[data-id]')].map((r) => r.getAttribute('data-id'));
        const near = ids.slice(ids.indexOf(item.id) + 1).concat(ids.slice(0, ids.indexOf(item.id)).reverse()).find((x) => x !== item.id);
        UI.guard(IV.vault.remove(item.id), () => {
          sheet.close();
          UI.closePush();
          UI.refresh();
          UI.focusOn(near && '#main .row.split[data-id="' + CSS.escape(near) + '"] .row-main', '#main #add', '#main h1');
          UI.toast('Item deleted');
        }, (e) => { go.disabled = false; err.replaceChildren(UI.errline(UI.errorText(e))); });
      },
    });
  }

  UI.detail = detail;
})();

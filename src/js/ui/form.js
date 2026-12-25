/* iVault UI: type picker and add/edit form. */
(function () {
  'use strict';
  const IV = globalThis.IV;
  const UI = IV.ui;
  const { h, icon } = UI;

  const PLACEHOLDERS = { website: 'example.com', expiry: '08/29', iban: 'GB00 ABCD 0000 0000 0000 00', location: '' };
  const NUMERIC = ['accountNumber', 'routingNumber', 'number', 'expiry', 'cvv', 'pin'];
  const PLAIN = ['bank', 'holder', 'cardholder', 'issuer', 'name', 'location', 'address', 'notes', 'body'];

  function openPicker() {
    const sheet = UI.openSheet({ title: 'New item' });
    sheet.body.append(h('div', { class: 'group' }, IV.model.types.map((t) => h('button', {
      type: 'button', class: 'row tiled two', 'data-type': t.id,
      onclick: () => buildForm(sheet, IV.model.blank(t.id)),
    }, h('span', { class: 'tile' }, icon(t.id)),
    h('span', { class: 'grow' }, h('span', { class: 't', text: t.name }), h('span', { class: 's', text: t.description })),
    h('span', { class: 'end' }, icon('chevron'))))));
  }

  const openForm = (item) => buildForm(UI.openSheet({ title: '', tall: true }), item);

  function formatCard(input) {
    const caretAtEnd = input.selectionStart === input.value.length;
    const before = input.value.slice(0, input.selectionStart).replace(/\D/g, '').length;
    const out = IV.model.groupCardNumber(input.value.replace(/\D/g, '').slice(0, 19)).join(' ');
    if (out === input.value) return;
    input.value = out;
    if (!caretAtEnd) {
      let pos = 0, seen = 0;
      while (pos < out.length && seen < before) { if (/\d/.test(out[pos])) seen++; pos++; }
      input.setSelectionRange(pos, pos);
    }
  }

  function formatExpiry(input, e) {
    if (e.inputType && e.inputType.startsWith('delete')) return;
    let v = input.value.replace(/[^\d/]/g, '');
    if (/^[2-9]$/.test(v)) v = '0' + v;
    if (/^\d{3,}$/.test(v)) v = v.slice(0, 2) + '/' + v.slice(2);
    else if (/^\d{2}$/.test(v)) v += '/';
    input.value = v.slice(0, 7);
  }

  /** Repeatable inputs (phones, emails). */
  function listEditor(def, values) {
    const single = def.itemKind === 'tel' ? 'Phone' : 'Email';
    const rows = h('div', { class: 'repeat' });
    const add = (value, focus) => {
      const f = UI.field({ aria: single, type: def.itemKind, value, placeholder: def.itemKind === 'tel' ? '+1 202 555-0100' : 'name@example.com' });
      f.input.setAttribute('data-key', def.key);
      const line = h('div', null, f.root);
      f.wrap.append(UI.iconButton('close', 'Remove ' + single.toLowerCase(), () => line.remove()));
      rows.append(line);
      if (focus) f.input.focus();
    };
    (values.length ? values : ['']).forEach((v) => add(v, false));
    return {
      root: h('div', { class: 'field' }, h('div', { class: 'label', text: def.label }), rows,
        UI.textButton([icon('plus', 18), def.addLabel], () => add('', true), 'addbtn')),
      values: () => [...rows.querySelectorAll('input')].map((i) => i.value.trim()).filter(Boolean),
    };
  }

  function customEditor(custom) {
    const rows = h('div', { class: 'repeat' });
    const add = (c, focus) => {
      const label = UI.field({ label: 'Field name', value: c.label, plain: true });
      const value = UI.field({ label: 'Value', value: c.value, secret: true, noun: 'value' });
      let hidden = c.hidden;
      const eye = value.wrap.querySelector('button');
      const apply = (v) => {
        hidden = v;
        value.input.type = v ? 'password' : 'text';
        value.input.classList.remove('mono');
        eye.replaceChildren(icon('eye'));
        eye.setAttribute('aria-label', 'Show value');
        eye.hidden = !v;
      };
      apply(hidden);
      const hide = UI.toggleRow('Hide value', hidden, apply);
      const box = h('div', { class: 'group fields custom' }, label.root, value.root, hide.root,
        UI.textButton('Remove field', () => box.remove(), 'danger addbtn'));
      box.read = () => ({ label: label.input.value.trim(), value: value.input.value, hidden });
      rows.append(box);
      if (focus) label.input.focus();
    };
    custom.forEach((c) => add(c, false));
    return {
      root: h('div', { class: 'repeat' }, rows, UI.textButton([icon('plus', 18), 'Add field'], () => add({ label: '', value: '', hidden: false }, true), 'addbtn')),
      values: () => [...rows.children].map((b) => b.read()).filter((c) => c.label || c.value),
    };
  }

  function tagEditor(tags) {
    let list = tags.slice();
    const chips = h('div', { class: 'tags' });
    const f = UI.field({ id: 'tag-input', label: 'Tags', placeholder: 'work', enterkeyhint: 'enter' });
    const draw = () => {
      chips.hidden = !list.length;
      chips.replaceChildren(...list.map((t) => h('button', {
        type: 'button', class: 'chip', 'aria-label': 'Remove tag ' + t,
        onclick: () => { list = list.filter((x) => x !== t); draw(); },
      }, h('span', { text: t }), icon('close', 16))));
    };
    const commit = () => {
      for (const t of f.input.value.split(',').map((s) => s.trim()).filter(Boolean)) if (!list.includes(t)) list.push(t);
      f.input.value = '';
      draw();
    };
    f.input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } });
    f.input.addEventListener('input', () => { if (f.input.value.includes(',')) commit(); });
    f.input.addEventListener('blur', commit);
    draw();
    return { root: h('div', { class: 'group fields' }, f.root, chips), values: () => { const rest = f.input.value.trim(); return rest && !list.includes(rest) ? list.concat(rest) : list.slice(); } };
  }

  function buildForm(sheet, item) {
    const type = IV.model.type(item.type);
    const editing = !!item.id;
    sheet.setTitle((editing ? 'Edit ' : 'New ') + type.name.toLowerCase());
    sheet.setTall();
    const controls = {};
    const save = UI.textButton('Save', () => submit(), 'strong', { id: 'save' });
    sheet.setAction(save);

    const title = UI.field({ id: 'f-title', label: 'Title', value: item.title, plain: true });
    const stack = h('form', { class: 'sheet-form stack', novalidate: true, onsubmit: (e) => { e.preventDefault(); submit(); } });
    const failure = h('div', { id: 'form-error' });
    stack.append(failure, h('div', { class: 'group fields' }, title.root));
    let lastGroup = null;
    let box = null;

    for (const def of type.fields) {
      const value = item.fields[def.key];
      if (def.group !== lastGroup) { box = h('div', { class: 'group fields' }); stack.append(box); lastGroup = def.group; }
      if (def.kind === 'list') {
        controls[def.key] = listEditor(def, value);
        box.append(controls[def.key].root);
        continue;
      }
      const secret = def.kind === 'secret';
      const f = UI.field({
        id: 'f-' + def.key, label: def.label, secret, noun: def.label.toLowerCase(),
        multiline: def.kind === 'multiline', rows: def.key === 'body' ? 8 : 3,
        type: def.kind === 'url' ? 'url' : def.kind === 'tel' ? 'tel' : 'text',
        inputmode: NUMERIC.includes(def.key) ? 'numeric' : def.kind === 'url' ? 'url' : null,
        plain: PLAIN.includes(def.key), placeholder: PLACEHOLDERS[def.key],
        value: def.format === 'card' && value ? IV.model.groupCardNumber(value).join(' ') : value,
      });
      controls[def.key] = f;
      box.append(f.root);
      if (def.format === 'card') f.input.addEventListener('input', () => formatCard(f.input));
      if (def.format === 'expiry') f.input.addEventListener('input', (e) => formatExpiry(f.input, e));
      if (def.password) {
        box.append(UI.textButton('Generate', () => UI.openGenerator((made) => {
          f.input.value = made;
          f.input.dispatchEvent(new Event('input'));
        }), 'addbtn', { 'data-generate': def.key }));
      }
    }

    const custom = customEditor(item.custom);
    const tags = tagEditor(item.tags);
    const fav = UI.toggleRow('Favourite', item.favourite);
    stack.append(custom.root, tags.root, h('div', { class: 'group' }, fav.root));
    sheet.body.replaceChildren(stack);

    function collect() {
      const fields = {};
      for (const def of type.fields) {
        const c = controls[def.key];
        if (def.kind === 'list') fields[def.key] = c.values();
        else if (def.format === 'card') fields[def.key] = c.input.value.replace(/[\s-]/g, '');
        else fields[def.key] = c.input.value;
      }
      return {
        id: item.id, type: item.type, title: title.input.value, fields, custom: custom.values(),
        tags: tags.values(), favourite: fav.sw.getAttribute('aria-checked') === 'true',
        createdAt: item.createdAt, updatedAt: item.updatedAt, secretChangedAt: item.secretChangedAt,
      };
    }
    const snapshot = () => { const c = collect(); delete c.secretChangedAt; return JSON.stringify(c); };
    const initial = snapshot();
    sheet.dirty = () => snapshot() !== initial;

    const fieldFor = (key) => (key === 'title' ? title : controls[key]);
    function check(key) {
      const result = IV.model.validate(collect());
      const f = fieldFor(key);
      if (!f || !f.setError) return;
      if (result.errors[key]) f.setError(result.errors[key]);
      else if (result.warnings[key]) f.setWarning(result.warnings[key]);
      else f.setError('');
    }
    for (const key of ['title', 'website', 'expiry', 'number']) {
      const f = fieldFor(key);
      if (!f) continue;
      f.input.addEventListener('blur', () => { if (stack.isConnected && (key !== 'title' || f.input.value)) check(key); });
      f.input.addEventListener('input', () => { if (f.input.getAttribute('aria-describedby')) check(key); });
    }

    function submit() {
      if (save.disabled) return;
      failure.replaceChildren();
      const data = collect();
      const result = IV.model.validate(data);
      if (!result.ok) {
        const keys = ['title'].concat(type.fields.filter((d) => d.kind !== 'list').map((d) => d.key)).filter((k) => result.errors[k]);
        keys.forEach((k) => fieldFor(k).setError(result.errors[k]));
        if (keys.length) fieldFor(keys[0]).input.focus();
        else {
          failure.replaceChildren(UI.errline(Object.values(result.errors)[0]));
          sheet.body.scrollTop = 0;
        }
        return;
      }
      if (!data.id) { delete data.createdAt; delete data.updatedAt; delete data.secretChangedAt; }
      save.disabled = true;
      sheet.busy = true;
      UI.guard(IV.vault.save(data), (stored) => {
        sheet.busy = false;
        if (!stored) return;
        sheet.close();
        UI.refresh();
        const id = CSS.escape(stored.id);
        UI.focusOn('#edit', '#main .row.split[data-id="' + id + '"] .row-main', '#main #add', '#main h1');
        UI.toast('Item kept');
      }, (e) => {
        sheet.busy = false;
        save.disabled = false;
        failure.replaceChildren(UI.errline(UI.errorText(e)));
        sheet.body.scrollTop = 0;
      });
    }
  }

  Object.assign(UI, { openPicker, openForm });
})();

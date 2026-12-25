/* iVault UI: controls, toast, clipboard, error copy. */
(function () {
  'use strict';
  const IV = globalThis.IV;
  const UI = IV.ui;
  const { h, icon, animate } = UI;
  let seq = 0;
  let toastTimer = 0;

  const uid = () => 'f' + (++seq);

  const ERRORS = {
    STORAGE: 'Couldn’t keep that change. Try again.',
    NO_CRYPTO: 'This browser has no secure random numbers, so iVault won’t open here.',
    CONFLICT: 'The vault changed while you were working. Lock iVault, unlock it, then try again.',
    CORRUPT: 'The vault text is damaged and can’t be opened.',
    UNSUPPORTED: 'This was made by a newer version of iVault. Update iVault, then try again.',
    NOT_FOUND: 'That item is no longer in the vault.',
    VAULT_EXISTS: 'A vault is already open here. Unlock it instead.',
    NO_VAULT: 'There is no vault yet.',
    LIMIT_size: 'Your vault is full. Delete something, or shorten long notes, then try again.',
    LIMIT_items: 'iVault holds up to 2,000 items. Delete some first.',
    LIMIT_field: 'This backup has a field that is too long for iVault. Nothing was imported.',
    INVALID: 'Something in this item isn’t valid. Check the fields, then try again.',
    WRONG_PASSWORD: 'That password didn’t open the vault. Try again.',
    WEAK_PASSWORD: 'Too easy to guess. Add another word',
  };
  const errorText = (e) => (e && e.code === 'WEAK_PASSWORD' && e.details && e.details.reason === 'short'
    ? 'Use at least 12 characters'
    : (e && ERRORS[e.code === 'LIMIT' && e.details ? 'LIMIT_' + e.details.reason : e.code]) || 'Something went wrong. Try again.');

  function button(label, opts) {
    const o = Object.assign({ kind: 'primary', type: 'button' }, opts);
    return h('button', { type: o.type, class: 'btn btn-' + o.kind, id: o.id, onclick: o.onclick, disabled: o.disabled }, label);
  }
  const textButton = (label, onclick, cls, attrs) =>
    h('button', Object.assign({ type: 'button', class: 'textbtn ' + (cls || ''), onclick }, attrs), label);
  const iconButton = (name, label, onclick, cls) =>
    h('button', { type: 'button', class: 'iconbtn ' + (cls || ''), 'aria-label': label, title: label, onclick }, icon(name));

  /** Shows a spinner in the button until the returned function is called. */
  function busy(btn, label) {
    const old = [...btn.childNodes];
    const was = btn.disabled;
    btn.disabled = true;
    btn.classList.add('busy');
    btn.setAttribute('aria-busy', 'true');
    btn.replaceChildren(h('span', { class: 'spinner', 'aria-hidden': 'true' }), label);
    return () => {
      btn.disabled = was;
      btn.classList.remove('busy');
      btn.removeAttribute('aria-busy');
      btn.replaceChildren(...old);
    };
  }

  /**
   * Labelled input. secret: 'password' (a real password input) or 'mask' (hidden text).
   * Returns {root, input, wrap, setError, setWarning}.
   */
  function field(opts) {
    const o = Object.assign({ type: 'text' }, opts);
    const id = o.id || uid();
    const attrs = {
      id, class: 'input', name: o.name, placeholder: o.placeholder, inputmode: o.inputmode,
      autocomplete: o.autocomplete || 'off', enterkeyhint: o.enterkeyhint,
    };
    if (o.plain !== true) Object.assign(attrs, { autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false' });
    let input;
    if (o.multiline) {
      input = h('textarea', Object.assign(attrs, { rows: o.rows || 4 }));
    } else {
      input = h('input', Object.assign(attrs, { type: o.secret ? 'password' : o.type }));
    }
    input.value = o.value || '';
    const wrap = h('div', { class: 'inwrap' }, input);
    if (o.secret) {
      const eye = iconButton('eye', 'Show ' + (o.noun || 'password'), () => {
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        input.classList.toggle('mono', show);
        eye.replaceChildren(icon(show ? 'eyeoff' : 'eye'));
        eye.setAttribute('aria-label', (show ? 'Hide ' : 'Show ') + (o.noun || 'password'));
        eye.title = eye.getAttribute('aria-label');
      });
      wrap.append(eye);
    }
    const errId = id + 'e';
    const msg = h('div', { id: errId, hidden: true });
    const root = h('div', { class: 'field' }, o.label ? h('label', { for: id, text: o.label }) : null, wrap, msg);
    if (!o.label && o.aria) input.setAttribute('aria-label', o.aria);
    const show = (cls, text) => {
      msg.className = cls;
      msg.hidden = !text;
      msg.replaceChildren(...(text ? [icon('warn', 16), h('span', { text })] : []));
    };
    return {
      root, input, wrap,
      setError(text) {
        show('errline', text);
        if (text) { input.setAttribute('aria-invalid', 'true'); input.setAttribute('aria-describedby', errId); }
        else { input.removeAttribute('aria-invalid'); input.removeAttribute('aria-describedby'); }
      },
      setWarning(text) {
        show('warnline', text);
        input.removeAttribute('aria-invalid');
        if (text) input.setAttribute('aria-describedby', errId);
      },
    };
  }

  function meter() {
    const word = h('div', { class: 'foot word num' });
    const bars = h('div', { class: 'bars', 'aria-hidden': 'true' }, [0, 1, 2, 3].map(() => h('div', { class: 'seg' }, h('i'))));
    const root = h('div', { class: 'meter', 'data-score': '0' }, bars, word);
    return {
      root,
      set(score, text) {
        root.setAttribute('data-score', String(score));
        word.textContent = text;
      },
    };
  }
  const scoreOfBits = (bits) => (bits < 40 ? 1 : bits < 60 ? 2 : bits < 80 ? 3 : 4);
  const SCORE_WORDS = ['', 'Weak', 'Fair', 'Good', 'Strong'];

  function switchControl(label, checked, onchange) {
    const b = h('button', {
      type: 'button', class: 'switch', role: 'switch', 'aria-checked': String(!!checked), 'aria-label': label,
      onclick: () => {
        const next = b.getAttribute('aria-checked') !== 'true';
        b.setAttribute('aria-checked', String(next));
        if (onchange) onchange(next);
      },
    });
    return b;
  }
  function toggleRow(label, checked, onchange, help) {
    const sw = switchControl(label, checked, onchange);
    const note = h('span', { class: 'foot', hidden: !help, text: help || '' });
    return { root: h('div', { class: 'toggle-row' }, h('div', { class: 'grow' }, h('div', { text: label }), note), sw), sw, note };
  }

  function segmented(options, value, onchange, label) {
    const root = h('div', { class: 'segmented', role: 'group', 'aria-label': label });
    for (const [val, text] of options) {
      root.append(h('button', {
        type: 'button', 'aria-pressed': String(val === value), text,
        onclick: (e) => {
          for (const b of root.children) b.setAttribute('aria-pressed', String(b === e.currentTarget));
          onchange(val);
        },
      }));
    }
    return root;
  }

  function clearToast() {
    clearTimeout(toastTimer);
    for (const el of document.querySelectorAll('.toast')) el.remove();
    document.getElementById('live').textContent = '';
  }
  /* The toast takes its own strip below the content, so it never lies over a control. */
  function toast(text) {
    clearToast();
    document.getElementById('live').textContent = text;
    const el = h('div', { class: 'toast', 'aria-hidden': 'true' }, h('div', { text }));
    const sheet = UI.S.sheets[UI.S.sheets.length - 1];
    const gate = document.getElementById('gate').firstElementChild;
    (sheet ? sheet.panel : gate || document.getElementById('toast')).append(el);
    animate(el, [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'translateY(0)' }], 200);
    toastTimer = setTimeout(clearToast, Math.max(2500, text.length * 55));
  }

  /** Copies inside a tap, without the async clipboard (a data: page has none). @returns {boolean} */
  function copySync(value) {
    const before = document.activeElement;
    const area = h('textarea', { class: 'sr', readonly: true });
    area.value = value;
    document.getElementById('app').append(area);
    area.focus({ preventScroll: true });
    area.select();
    area.setSelectionRange(0, area.value.length);
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    area.value = '';
    area.remove();
    if (before && before.isConnected && before !== document.body) before.focus({ preventScroll: true });
    return ok;
  }

  function writeClipboard(value) {
    const fallback = () => (copySync(value) ? Promise.resolve() : Promise.reject(new Error('copy')));
    if (!navigator.clipboard || !navigator.clipboard.writeText) return fallback();
    return navigator.clipboard.writeText(value).catch(fallback);
  }

  /** Copies, flashes the row and turns the copy icon into a tick for 1.5s. */
  function copy(value, message, row, btn) {
    return writeClipboard(value).then(() => {
      if (row && row.isConnected) { row.classList.add('flash'); setTimeout(() => row.classList.remove('flash'), 250); }
      if (btn && btn.isConnected) {
        btn.replaceChildren(icon('tick'));
        setTimeout(() => btn.replaceChildren(icon('copy')), 1500);
      }
      toast(message);
    }, () => toast('Couldn’t copy. Show the value and copy it by hand.'));
  }

  function empty(iconName, head, sub, label, onclick) {
    return h('div', { class: 'empty' }, icon(iconName, 48), h('h2', { text: head }),
      sub ? h('p', { class: 'sub', text: sub }) : null,
      label ? button(label, { kind: 'secondary', onclick }) : null);
  }

  const errline = (text) => h('div', { class: 'errline', role: 'alert' }, icon('warn', 16), h('span', { text }));

  /** Row tile: a monogram for named things, an icon for codes and notes. */
  function tile(item) {
    const letters = item.type === 'safe' || item.type === 'note' ? '' : UI.monogram(item.title);
    return [h('span', { class: 'tile', 'aria-hidden': 'true' }, letters || icon(item.type)),
      h('span', { class: 'sr', text: IV.model.type(item.type).name + ': ' })];
  }

  /** Focuses the first of these that exists and can take focus. */
  function focusOn(...selectors) {
    for (const selector of selectors) {
      const el = selector && document.querySelector(selector);
      if (el && !el.disabled && !el.closest('[inert]')) { el.focus({ preventScroll: true }); return; }
    }
  }
  /* The heading, not a button, so no ring appears out of nowhere. */
  const fallbackFocus = () => focusOn('#push [data-act="back"]', '#main h1', '#lock-password');

  Object.assign(UI, {
    tile, focusOn, fallbackFocus, uid, errorText, button, textButton, iconButton, busy, field, meter, scoreOfBits, SCORE_WORDS,
    switchControl, toggleRow, segmented, toast, clearToast, copy, copySync, writeClipboard, empty, errline,
  });
})();

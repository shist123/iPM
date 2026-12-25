/* iVault UI: session state, tabs, push screen, sheets and the lock path. */
(function () {
  'use strict';
  const IV = globalThis.IV;
  const UI = IV.ui;
  const { h, icon, animate } = UI;
  const $ = (id) => document.getElementById(id);

  const TABS = [['vault', 'Vault', 'vault'], ['generator', 'Generator', 'generator'],
    ['security', 'Security', 'check'], ['settings', 'Settings', 'settings']];

  /* Everything that may describe vault content lives in `state` and is rebuilt on lock. */
  const fresh = () => ({ tab: 'vault', query: '', filter: 'all', detailId: null, scroll: {} });
  /* pickingUntil: how long a system picker may hide the page without the immediate lock. */
  const S = { gen: 0, state: fresh(), sheets: [], timers: new Set(), pickingUntil: 0, deferred: 0, picking: false, notice: '' };
  const PICK_MS = 60000;

  function holdForPicker() { S.pickingUntil = Date.now() + PICK_MS; }

  /** A timer that lock() cancels. */
  function later(fn, ms) {
    const t = setTimeout(() => { S.timers.delete(t); fn(); }, ms);
    S.timers.add(t);
    return t;
  }

  /** Runs `then`/`fail` only if nothing locked the vault meanwhile. */
  function guard(promise, then, fail) {
    const born = S.gen;
    return promise.then(
      (v) => { if (born === S.gen) return then(v); return undefined; },
      (e) => {
        if (born !== S.gen) return undefined;
        if (e && e.code === 'LOCKED') return lock();
        if (!(e && e.code)) console.warn('iVault: unexpected error');
        return fail ? fail(e) : UI.toast(UI.errorText(e));
      });
  }

  /* ---- sheets ---- */
  function setInert() {
    const n = S.sheets.length;
    for (const id of ['push', 'tabs', 'gate', 'savebar']) $(id).inert = n > 0;
    $('main').inert = n > 0 || !!S.state.detailId;
    S.sheets.forEach((s, i) => { s.layer.inert = i < n - 1; });
    $('tabs').hidden = n > 0 || !IV.vault.isUnlocked;
    UI.syncHistory();
  }

  /**
   * @param {{title: string, action?: HTMLElement, cancel?: string, dirty?: () => boolean, tall?: boolean}} o
   * @returns {{body, setTitle, setAction, close, layer, dirty}}
   */
  function openSheet(o) {
    const opener = document.activeElement;
    const titleId = UI.uid();
    const title = h('h2', { id: titleId, text: o.title });
    const slot = h('div', null, o.action || null);
    const body = h('div', { class: 'sheet-b' });
    const sheet = { body, dirty: o.dirty || null, opener };
    const cancel = UI.textButton(o.cancel || 'Cancel', () => sheet.request(), '', { 'data-act': 'cancel' });
    const panel = h('div', { class: 'sheet' + (o.tall ? ' tall' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId, tabindex: '-1' },
      h('div', { class: 'sheet-h' }, o.cancel === false ? h('span') : cancel, title, slot), body);
    const scrim = h('div', { class: 'scrim', onclick: () => sheet.request() });
    sheet.layer = h('div', { class: 'layer' }, scrim, panel);
    sheet.panel = panel;
    sheet.setTitle = (t) => { title.textContent = t; };
    sheet.setAction = (el) => slot.replaceChildren(...(el ? [el] : []));
    sheet.setTall = () => panel.classList.add('tall');

    sheet.close = () => {
      const i = S.sheets.indexOf(sheet);
      if (i < 0) return;
      S.sheets.splice(i, 1);
      setInert();
      const layer = sheet.layer;
      layer.inert = true;
      animate(scrim, [{ opacity: 1 }, { opacity: 0 }], 240);
      animate(panel, [{ transform: 'translateY(0)' }, { transform: 'translateY(100%)' }], 240).then(() => layer.remove());
      if (opener && opener !== document.body && opener.isConnected) opener.focus({ preventScroll: true });
      else if (S.sheets.length) S.sheets[S.sheets.length - 1].panel.focus({ preventScroll: true });
      else UI.fallbackFocus();
    };
    /* Close asked by the person: a dirty form asks first. */
    sheet.request = () => {
      if (sheet.busy) return;
      if (sheet.dirty && sheet.dirty()) {
        confirm({ title: 'Discard changes?', text: 'What you typed won’t be saved.', cancel: 'Keep editing',
          action: 'Discard', onConfirm: (c) => { c.close(); sheet.close(); } });
      } else sheet.close();
    };

    panel.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') return;
      const all = [...panel.querySelectorAll('button, input, textarea, select, a[href]')]
        .filter((el) => !el.disabled && !el.hidden && el.offsetParent !== null);
      if (!all.length) return;
      const first = all[0], last = all[all.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === panel)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });

    S.sheets.push(sheet);
    $('sheets').append(sheet.layer);
    UI.dragDismiss(sheet);
    setInert();
    animate(scrim, [{ opacity: 0 }, { opacity: 1 }], 320);
    animate(panel, [{ transform: 'translateY(100%)' }, { transform: 'translateY(0)' }], 320);
    panel.focus({ preventScroll: true });
    return sheet;
  }

  function confirm(o) {
    /* One way out only: the button below the action. */
    const sheet = openSheet({ title: o.title, cancel: false });
    const err = h('div');
    const go = UI.button(o.action, { kind: 'danger', id: 'confirm-action', onclick: () => o.onConfirm(sheet, go, err) });
    sheet.body.append(h('p', { class: 'center', text: o.text }), err,
      h('div', { class: 'stack' }, go, UI.button(o.cancel || 'Cancel', { kind: 'secondary', onclick: () => sheet.close() })));
    return sheet;
  }

  const closeAllSheets = () => { S.sheets.length = 0; $('sheets').replaceChildren(); setInert(); };

  /* ---- screens ---- */
  /** A tab screen with a large title and a compact bar once scrolled. */
  function screen(title, trailing) {
    const body = h('div', { class: 'body' });
    const bar = h('div', { class: 'bar', text: title, 'aria-hidden': 'true' });
    const scroll = h('div', { class: 'scroll', onscroll: () => bar.classList.toggle('on', scroll.scrollTop > 44) },
      h('header', { class: 'head' }, h('h1', { class: 'title-l', tabindex: '-1', text: title }), trailing || null), body);
    return { root: h('main', { class: 'screen' }, bar, scroll), body, scroll };
  }

  function renderTabs() {
    $('tabs').replaceChildren(...TABS.map(([id, label, ic]) => h('button', {
      type: 'button', 'data-tab': id, 'aria-current': S.state.tab === id ? 'page' : null,
      onclick: () => show(id),
    }, icon(ic, 24), label)));
  }

  /** Shows a tab from scratch. */
  function show(tab) {
    if (!IV.vault.isUnlocked) return lock();
    if (S.state.tab !== tab) S.state.scroll = {};
    S.state.tab = tab;
    closePush(true);
    renderTabs();
    refresh();
    return undefined;
  }

  /** Re-renders the current tab (and the open detail) after data changed. */
  function refresh() {
    if (!IV.vault.isUnlocked) return;
    const old = $('main').querySelector('.scroll');
    const top = old ? old.scrollTop : 0;
    const focused = document.activeElement && document.activeElement.id;
    UI.renderSave();
    const view = UI.views[S.state.tab]();
    $('main').replaceChildren(view.root);
    view.scroll.scrollTop = top;
    if (S.state.detailId) {
      if (IV.vault.get(S.state.detailId)) openDetail(S.state.detailId, true);
      else closePush(true);
    }
    if (document.activeElement === document.body && !S.sheets.length) UI.focusOn(focused && '#' + CSS.escape(focused), '#push [data-act="back"]', '#main #add', '#main h1');
  }

  function openDetail(id, silent) {
    const item = IV.vault.get(id);
    if (!item) return;
    const old = $('push').querySelector('.scroll');
    const top = old && S.state.detailId === id ? old.scrollTop : 0;
    S.state.detailId = id;
    const view = UI.detail(item);
    $('push').replaceChildren(view);
    $('main').inert = true;
    UI.syncHistory();
    view.querySelector('.scroll').scrollTop = top;
    if (!silent) {
      animate(view, [{ transform: 'translateX(100%)' }, { transform: 'translateX(0)' }], 300);
      view.querySelector('[data-act="back"]').focus({ preventScroll: true });
    }
  }

  function closePush(instant) {
    const view = $('push').firstElementChild;
    const id = S.state.detailId;
    S.state.detailId = null;
    $('main').inert = S.sheets.length > 0;
    UI.syncHistory();
    if (!view) return;
    if (instant) { $('push').replaceChildren(); return; }
    view.inert = true;
    animate(view, [{ transform: 'translateX(0)' }, { transform: 'translateX(100%)' }], 300).then(() => view.remove());
    const row = $('main').querySelector('[data-id="' + CSS.escape(id || '') + '"] button');
    if (row) row.focus({ preventScroll: true });
  }

  /* ---- lock ---- */
  /** Synchronous: when it returns, no decrypted content is left in the DOM or in UI state. */
  function lock() {
    S.gen++;
    /* One plain line about work that was lost. Never anything about the items. */
    if (S.picking) S.notice = 'iVault locked while a file was being chosen. Unlock, then choose it again.';
    else if (S.sheets.some((s) => s.dirty && s.dirty())) S.notice = 'iVault locked. What you were typing wasn’t saved.';
    S.picking = false;
    S.deferred = 0;
    IV.vault.lock();
    S.timers.forEach(clearTimeout);
    S.timers.clear();
    UI.clearToast();
    for (const el of document.querySelectorAll('#app input, #app textarea')) if (el.type !== 'file') el.value = '';
    for (const el of document.querySelectorAll('#app .toast')) el.remove();
    document.getElementById('file-input').onchange = null;
    document.getElementById('file-input').value = '';
    closeAllSheets();
    $('push').replaceChildren();
    $('main').replaceChildren();
    $('tabs').replaceChildren();
    $('main').inert = false;
    S.state = fresh();
    S.pickingUntil = 0;
    UI.applyTheme('system'); // the chosen theme is inside the encrypted data
    UI.renderSave();
    UI.showLock();
  }

  /** Lock screen or setup leaves; app screens show. */
  function enter() {
    const gate = $('gate');
    const old = gate.firstElementChild;
    S.state = fresh();
    gate.replaceChildren();
    renderTabs();
    setInert();
    UI.applyTheme(IV.vault.prefs().theme);
    refresh();
    S.pickingUntil = 0;
    /* Unlock, create, restore or import may finish while the app is hidden. */
    if (document.visibilityState === 'hidden' && IV.vault.prefs().autoLock === 0) { lock(); return; }
    if (!old) { UI.askPendingExport(); UI.askSaved(); return; }
    old.inert = true;
    for (const el of old.querySelectorAll('input')) el.value = '';
    gate.append(old);
    animate(old, [{ opacity: 1, transform: 'translateY(0)' }, { opacity: 0, transform: 'translateY(-100%)' }], 320)
      .then(() => old.remove());
    UI.fallbackFocus();
    UI.askPendingExport();
    UI.askSaved();
  }

  /** A line for the lock screen, shown now or when it next appears. */
  function notify(text) {
    const el = $('lock-notice');
    if (el) el.textContent = text;
    else S.notice = text;
  }

  /** Replaces whatever is on the gate (setup, lock, errors). */
  function setGate(node) {
    closeAllSheets();
    $('gate').replaceChildren(node);
    $('tabs').hidden = true;
  }

  /** Opens the file picker. `done` gets the file text. */
  function pickFile(done) {
    const input = $('file-input');
    const settle = () => { S.picking = false; S.pickingUntil = 0; };
    const bad = () => UI.toast('This isn’t an iVault backup, or it’s damaged');
    input.value = '';
    input.onchange = () => {
      const file = input.files && input.files[0];
      settle();
      input.value = '';
      input.onchange = null;
      if (!file) return;
      if (file.size > IV.vault.MAX_BACKUP_BYTES) { UI.toast('This backup is larger than iVault can hold. Nothing was imported.'); return; }
      guard(file.text(), done, bad);
    };
    input.oncancel = settle;
    holdForPicker();
    S.picking = true;
    input.click();
  }

  Object.assign(UI, {
    S, notify, holdForPicker, PICK_MS, later, guard, openSheet, confirm, screen, show, refresh, openDetail, closePush, lock, enter, setGate, pickFile,
    views: {},
  });
})();

/* iVault UI: boot, auto-lock, privacy cover, keyboard and viewport. */
(function () {
  'use strict';
  const IV = globalThis.IV;
  const UI = IV.ui;
  const { h, plate } = UI;
  const $ = (id) => document.getElementById(id);
  let lastActivity = Date.now();
  let lastTick = performance.now();
  const stamp = () => { lastActivity = Date.now(); lastTick = performance.now(); };
  const IDLE_WHEN_IMMEDIATE = 60000;

  /* Timers are suspended in the background, so compare timestamps. */
  function expired() {
    const limit = IV.vault.prefs().autoLock || IDLE_WHEN_IMMEDIATE;
    const wall = Date.now() - lastActivity;
    /* A clock set backwards is treated as time up; the monotonic clock covers smaller changes. */
    return wall < 0 || Math.max(wall, performance.now() - lastTick) >= limit;
  }
  const lockIfExpired = () => { if (IV.vault.isUnlocked && expired()) UI.lock(); };
  function activity() {
    lockIfExpired();
    stamp();
  }

  function cover() {
    const el = $('cover');
    if (!el.firstChild) el.append(plate('iVault', true));
    el.hidden = false;
  }
  function hide() {
    cover();
    if (!IV.vault.isUnlocked || IV.vault.prefs().autoLock !== 0) return;
    if (within(UI.S.pickingUntil)) UI.S.deferred = UI.S.pickingUntil;
    else UI.lock();
  }
  /* True while a deferral is running; a clock set backwards ends it too. */
  const within = (until) => until > 0 && Date.now() < until && until - Date.now() <= UI.PICK_MS;
  function endDeferral() {
    const until = UI.S.deferred;
    if (!until) return;
    UI.S.deferred = 0;
    UI.S.pickingUntil = 0;
    if (!within(until) && IV.vault.isUnlocked && IV.vault.prefs().autoLock === 0) UI.lock();
  }
  function reveal() {
    endDeferral();
    lockIfExpired();
    $('cover').hidden = true;
  }

  function keys(e) {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'l' && IV.vault.isUnlocked) {
      e.preventDefault();
      UI.lock();
      return;
    }
    if (e.key === 'Escape') {
      const sheet = UI.S.sheets[UI.S.sheets.length - 1];
      if (sheet) { e.preventDefault(); sheet.request(); }
      else if (UI.S.state.detailId) { e.preventDefault(); UI.closePush(); }
      return;
    }
    if (e.key === '/' && !UI.S.sheets.length && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) {
      const search = $('search');
      if (search && !UI.S.state.detailId) { e.preventDefault(); search.focus(); }
    }
  }

  /* Keep content above the iOS keyboard. */
  function fit() {
    const vv = window.visualViewport;
    const app = $('app');
    if (!vv || window.innerWidth >= 600 || vv.scale > 1.01) { app.style.height = ''; app.style.top = ''; return; }
    app.style.height = vv.height + 'px';
    app.style.top = vv.offsetTop + 'px';
  }

  function fatal(text) {
    UI.setGate(h('main', { class: 'gate welcome' }, plate('iVault', true), h('p', { text, role: 'alert' })));
  }

  /* Left on the address in place of the vault text, so a reload is not taken for "no vault". Holds nothing. */
  const OPENED = '#opened';

  /* The vault text the shortcut put on the address: read once, then taken off. */
  function takeVaultText() {
    const reloaded = location.hash === OPENED;
    let text = reloaded ? '' : location.hash.slice(1);
    if (IV.handoff === 'append') {
      const block = document.querySelector('script[type="application/json"]');
      text = block ? block.textContent : '';
      if (block) block.remove();
    }
    /* WebKit may refuse this on a data: page; the text then stays, and a reload simply reads it again. */
    try { history.replaceState(history.state, '', location.href.split('#')[0] + OPENED); } catch (e) { /* stays */ }
    return { text: text.replace(/%(09|0a|0d|20)/gi, '').replace(/\s/g, ''), reloaded };
  }

  /* The vault text was taken off the address, so a reload has none. That is not the same as having no vault. */
  function showReloaded() {
    UI.setGate(h('main', { class: 'gate welcome', id: 'reloaded' }, plate('iVault', true),
      h('h1', { class: 'title', text: 'Run the iVault shortcut again' }),
      h('p', { class: 'sub', role: 'alert', text: 'This page was reloaded, so it no longer has your vault. Your files have not changed. ' +
        'Changes you had not saved are gone. Close this tab and run iVault.' })));
  }

  function boot() {
    if (!globalThis.crypto || !globalThis.crypto.getRandomValues) { fatal(UI.errorText({ code: 'NO_CRYPTO' })); return; }
    const { text, reloaded } = takeVaultText();
    const found = IV.store.boot(text);
    if (found === 'none' && reloaded && !UI.preview) showReloaded();
    else if (found === 'ok') UI.lock();
    else if (found === 'none') UI.showSetup();
    else UI.showDamaged(found);
  }

  for (const type of ['pointerdown', 'keydown', 'input', 'wheel', 'touchstart']) {
    document.addEventListener(type, activity, { capture: true, passive: true });
  }
  document.addEventListener('scroll', () => { if (!expired()) stamp(); }, { capture: true, passive: true });
  document.addEventListener('keydown', keys);
  /* A tap in the app means any system picker is gone. */
  document.addEventListener('pointerdown', () => { UI.S.pickingUntil = 0; UI.S.picking = false; }, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => (document.visibilityState === 'hidden' ? hide() : reveal()));
  window.addEventListener('pagehide', hide);
  window.addEventListener('pageshow', reveal);
  window.addEventListener('focus', lockIfExpired);
  setInterval(() => {
    lockIfExpired();
    if (UI.S.deferred && !within(UI.S.deferred)) endDeferral();
  }, 1000);
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', fit);
    window.visualViewport.addEventListener('scroll', fit);
  }

  UI.applyTheme('system');
  /* The appended block comes after this script, so wait for the whole page. */
  if (IV.handoff === 'append' && document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();

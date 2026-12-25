/* iVault UI: system back (history) and drag-to-dismiss. History entries carry only a depth number. */
(function () {
  'use strict';
  const UI = globalThis.IV.ui;
  let depth = (history.state && history.state.iv) || 0;
  let going = false;
  let queued = false;
  let off = false; // a data: page may not be allowed to add history entries

  const wanted = () => UI.S.sheets.length + (UI.S.state.detailId ? 1 : 0);

  function reconcile() {
    if (going || off) return;
    const want = wanted();
    try { while (depth < want) history.pushState({ iv: ++depth }, ''); } catch (e) { off = true; return; }
    if (depth > want) { going = true; history.go(want - depth); }
  }
  /** Called after any layer opens or closes; several changes in one task count once. */
  function syncHistory() {
    if (queued) return;
    queued = true;
    queueMicrotask(() => { queued = false; reconcile(); });
  }

  window.addEventListener('popstate', (e) => {
    depth = (e.state && e.state.iv) || 0;
    if (going) { going = false; reconcile(); return; }
    while (wanted() > depth) {
      const sheet = UI.S.sheets[UI.S.sheets.length - 1];
      if (!sheet) { UI.closePush(); break; }
      const before = UI.S.sheets.length;
      sheet.request(); // a dirty form asks first, a busy sheet stays
      if (UI.S.sheets.length >= before) break;
    }
    reconcile();
  });

  /** Drag the sheet down by its header, or by its content when that is scrolled to the top. */
  function dragDismiss(sheet) {
    const { panel, body } = sheet;
    const header = panel.querySelector('.sheet-h');
    let start = null;
    let pulled = 0;
    const begin = (y) => { start = y; pulled = 0; };
    const move = (y) => {
      if (start === null) return false;
      pulled = y - start;
      if (pulled < 8) { panel.style.transform = ''; return false; }
      panel.style.transform = 'translateY(' + pulled + 'px)';
      return true;
    };
    const end = () => {
      if (start === null) return;
      start = null;
      panel.style.transform = '';
      if (pulled > 100) sheet.request();
    };

    header.addEventListener('pointerdown', (e) => begin(e.clientY));
    header.addEventListener('pointermove', (e) => {
      if (move(e.clientY) && !header.hasPointerCapture(e.pointerId)) header.setPointerCapture(e.pointerId);
    });
    header.addEventListener('pointerup', end);
    header.addEventListener('pointercancel', () => { pulled = 0; end(); });

    body.addEventListener('touchstart', (e) => {
      if (body.scrollTop <= 0 && !e.target.closest('input, textarea, select')) begin(e.touches[0].clientY);
    }, { passive: true });
    body.addEventListener('touchmove', (e) => { if (move(e.touches[0].clientY)) e.preventDefault(); }, { passive: false });
    body.addEventListener('touchend', end);
    body.addEventListener('touchcancel', () => { pulled = 0; end(); });
  }

  Object.assign(UI, { syncHistory, dragDismiss });
})();

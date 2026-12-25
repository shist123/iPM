/* iVault UI: getting the vault text back to the iPhone through the "iVault Save" shortcut.
   The page cannot tell whether a file was written, so it asks and never claims it. */
(function () {
  'use strict';
  const IV = globalThis.IV;
  const UI = IV.ui;
  const { h } = UI;
  const SHORTCUT = 'shortcuts://run-shortcut?name=iVault%20Save&input=clipboard';
  const STUCK = 'Treat your changes as not saved; they are only on this screen. Tap Save to try again. If it still says ' +
    'Not saved, unlock, open Settings, tap Copy encrypted backup, keep that in a note, then check the iVault Save shortcut.';
  /* The desktop preview is opened from a file: there is no shortcut to save through. */
  const preview = location.protocol !== 'data:';
  let leaving = false;

  /* Nothing stops an old tab from replacing a newer vault (dated copies keep both), so ask when another tab could
     have saved: this page is over an hour old, or was out of sight long enough to run iVault and save there.
     A trip to the save shortcut and back takes a few seconds, so ordinary saving is never asked. */
  const HOUR = 3600000, AWAY = 30000;
  const opened = Date.now();
  let hiddenAt = 0, longAway = false, hourAsked = false;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
    if (hiddenAt && Date.now() - hiddenAt >= AWAY) longAway = true;
    hiddenAt = 0;
  });
  const mayBeOld = () => longAway || (!hourAsked && Date.now() - opened > HOUR);

  /** The one question, then either the save or the safe way round. */
  function askOld(after) {
    const sheet = UI.openSheet({ title: 'Before you save' });
    const yes = () => {
      sheet.setTitle('Don’t save from this tab');
      sheet.body.replaceChildren(
        h('p', { id: 'old-route', text: 'Copy a backup of this tab and paste it into a note. Run the iVault shortcut again and unlock. ' +
          'In Settings tap Paste a backup, paste, choose Merge, then Save there.' }),
        h('div', { class: 'stack' }, UI.button('Copy encrypted backup', { id: 'old-copy', onclick: () => {
          UI.toast(UI.copySync(IV.store.load()) ? 'Backup copied. Paste it into a note.' : 'Couldn’t copy the backup.');
        } })));
    };
    sheet.body.append(
      h('p', { class: 'center strong', id: 'old-question', text: 'Did you change your vault in another iVault tab since opening this one?' }),
      h('div', { class: 'stack' },
        UI.button('No, save', { id: 'old-no', onclick: () => {
          hourAsked = hourAsked || Date.now() - opened > HOUR;
          longAway = false;
          sheet.close();
          send(after);
        } }),
        UI.button('Yes, or I’m not sure', { kind: 'secondary', id: 'old-yes', onclick: yes })));
  }

  /** Call straight from a tap: copying needs it. `after` runs once the shortcut has been opened. */
  function saveNow(after) {
    if (mayBeOld()) askOld(after);
    else send(after);
  }

  function send(after) {
    const text = IV.store.offer();
    if (!UI.copySync(text)) {
      IV.store.giveUp();
      UI.toast('Couldn’t copy the vault, so nothing was sent to Shortcuts.');
      return;
    }
    leaving = true;
    location.href = SHORTCUT;
    setTimeout(() => { leaving = false; }, 1000);
    if (after) after();
  }

  /** The question and its answers. `done` removes it; `again` shows it after a retry. */
  function question(done, again, stuck) {
    return [
      h('p', { class: 'center strong', text: 'Did Shortcuts say Saved?' }),
      h('p', { class: 'foot center', text: 'iVault can’t see your files. Answer after Shortcuts has finished.' }),
      h('div', { class: 'stack' },
        UI.button('Yes', { id: 'saved-yes', onclick: () => { IV.store.confirm(); done(); UI.refresh(); UI.toast('Marked as saved'); } }),
        UI.button('Try again', { kind: 'secondary', id: 'saved-retry', onclick: () => { done(); saveNow(again); } }),
        UI.textButton('It said Not saved, or something else', () => { IV.store.giveUp(); done(); stuck(); }, '', { id: 'saved-other' })),
    ];
  }

  function askSaved() {
    if (preview || !IV.vault.isUnlocked || !IV.store.asking) return;
    const sheet = UI.openSheet({ title: 'Check the save', cancel: false });
    sheet.busy = true; // only an answer closes it
    sheet.body.append(...question(() => sheet.close(), askSaved, () => {
      const info = UI.openSheet({ title: 'Not marked as saved' });
      info.body.append(h('p', { id: 'stuck', text: STUCK }));
    }));
  }

  function lockBox(box) {
    const redraw = () => renderSave();
    if (IV.store.asking) {
      box.replaceChildren(...question(redraw, redraw, () => { box.replaceChildren(); renderSave(); UI.notify(STUCK); }));
    } else if (IV.store.dirty) {
      box.replaceChildren(h('p', { class: 'center strong', text: 'Not saved to your iPhone yet' }),
        UI.button('Save changes', { kind: 'secondary', id: 'lock-save', onclick: () => saveNow() }));
    } else box.replaceChildren();
    box.hidden = !box.firstChild;
  }

  /** Brings the bar and the lock screen up to date. */
  function renderSave() {
    const bar = document.getElementById('savebar');
    const show = !preview && IV.vault.isUnlocked && IV.store.dirty;
    bar.hidden = !show;
    if (!show) bar.replaceChildren();
    else if (!bar.firstChild) {
      bar.append(h('span', { class: 'grow', text: 'Not saved to your iPhone yet' }),
        UI.button('Save', { id: 'bar-save', onclick: () => saveNow(askSaved) }));
    }
    const box = document.getElementById('save-box');
    if (box && !preview) lockBox(box);
  }

  window.addEventListener('beforeunload', (e) => {
    if (!IV.store.dirty || leaving) return;
    e.preventDefault();
    e.returnValue = '';
  });
  /* A locked page changes the store without a screen change, so follow the store. */
  IV.store.onChange(() => queueMicrotask(renderSave));

  Object.assign(UI, { preview, saveNow, askSaved, renderSave });
})();

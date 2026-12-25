/* iVault UI: restoring onto a page that has no usable vault, pasting a backup, damaged vault text. */
(function () {
  'use strict';
  const IV = globalThis.IV;
  const UI = IV.ui;
  const { h, plate } = UI;

  const BAD = 'This isn’t an iVault backup, or it’s damaged';
  const badBackup = (e) => UI.toast(e.code === 'UNSUPPORTED' ? UI.errorText(e) : BAD);

  /** Sheet with a box to paste a backup or the contents of ivault-vault.txt into. */
  function pasteSheet(done) {
    const sheet = UI.openSheet({ title: 'Paste a backup' });
    const box = UI.field({ id: 'paste-text', label: 'Backup text, or the contents of an ivault-copy file', multiline: true, rows: 6 });
    box.input.addEventListener('input', () => box.setError(''));
    sheet.body.append(h('form', { class: 'stack', novalidate: true, onsubmit: (e) => {
      e.preventDefault();
      const text = box.input.value.trim();
      if (!text) { box.input.focus(); return; }
      if (text.length > IV.vault.MAX_BACKUP_BYTES) { box.setError('This backup is larger than iVault can hold.'); return; }
      UI.guard(IV.vault.inspect(text), () => { sheet.close(); done(text); },
        (x) => box.setError(x.code === 'UNSUPPORTED' ? UI.errorText(x) : BAD));
    } }, box.root, UI.button('Continue', { type: 'submit', id: 'paste-go' })));
    box.input.focus();
  }

  /* A backup file or an ivault-copy file. The backup takes the place of whatever the page holds; the file changes only when saved. */
  function restoreText(text) {
    UI.askBackupPassword(text, (password, sheet) => IV.vault.inspect(text, password).then(() => {
      IV.store.forget();
      return IV.vault.import(text, password, 'merge');
    }).then(() => { sheet.close(); UI.enter(); }));
  }
  const restoreFile = () => UI.pickFile((text) => UI.guard(IV.vault.inspect(text), () => restoreText(text), badBackup));
  const restorePaste = () => pasteSheet(restoreText);

  /** The shortcut passed something that cannot be read. Never shown as a fresh start. */
  function showDamaged(kind) {
    const newer = kind === 'newer';
    UI.setGate(h('main', { class: 'gate welcome', id: 'damaged' },
      plate('iVault', true),
      h('div', { class: 'stack' },
        h('h1', { class: 'title', text: newer ? 'This vault needs a newer iVault' : 'The vault text is damaged' }),
        h('p', { class: 'sub', role: 'alert', text: newer ? 'It was saved by a newer version. Replace ivault-app.txt, then run the shortcut again.'
          : 'Shortcuts passed a vault that can’t be read. Your file has not been changed. Close this tab and run iVault again.' }),
        h('p', { class: 'sub', text: 'If it happens again, restore the newest ivault-copy file that opens, or a backup. Nothing in your files changes until you save.' })),
      h('div', { class: 'spacer' }),
      h('div', { class: 'actions' },
        UI.button('Restore from a copy or backup', { id: 'damaged-restore', onclick: restoreFile }),
        UI.textButton('Paste a backup', restorePaste, '', { id: 'damaged-paste' }))));
  }

  Object.assign(UI, { pasteSheet, restoreFile, restorePaste, showDamaged, badBackup });
})();

/* iVault UI: Settings, backup export and import, change password. */
(function () {
  'use strict';
  const IV = globalThis.IV;
  const UI = IV.ui;
  const { h, icon } = UI;

  const isSample = IV.model.isSample;

  function savePrefs(patch) {
    try { IV.vault.setPrefs(patch); UI.renderSave(); return true; } catch (e) { UI.toast(UI.errorText(e)); return false; }
  }

  const section = (title, children, footer) => h('section', null,
    title ? h('h2', { class: 'group-h' }, h('span', { text: title })) : null,
    h('div', { class: 'group' }, children),
    footer ? h('p', { class: 'foot group-f num', text: footer }) : null);

  const action = (id, label, onclick, cls) =>
    h('button', { type: 'button', class: 'row textrow ' + (cls || ''), id, onclick }, h('span', { class: 'grow', text: label }));

  const backupName = (ms) => {
    const d = new Date(ms), two = (n) => String(n).padStart(2, '0');
    return 'iVault-backup-' + d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()) + '.ivault';
  };

  function recordBackup(at) {
    if (!IV.vault.isUnlocked) return;
    IV.store.exportPending = null;
    if (savePrefs({ lastBackup: at })) UI.refresh();
    UI.toast('Backup saved. It opens with your current master password.');
  }

  /*
   * The browser never says whether a download was kept, so ask before recording it. The question
   * stays pending in memory until answered, and returns after a lock.
   */
  function askPendingExport() {
    const at = IV.store.exportPending;
    if (at === null || !IV.vault.isUnlocked) return;
    const name = backupName(at);
    const sheet = UI.openSheet({ title: 'Check your backup', cancel: false });
    sheet.body.append(
      h('p', { class: 'center', text: 'iVault can’t tell whether the download worked. Look for ' + name + ' in Files or your downloads.' }),
      h('div', { class: 'stack' },
        UI.button('I can see the file', { id: 'export-seen', onclick: () => { sheet.close(); recordBackup(at); } }),
        UI.button('It isn’t there', { kind: 'secondary', id: 'export-missing', onclick: () => {
          sheet.close();
          IV.store.exportPending = null;
          UI.toast('No backup recorded. Use Copy encrypted backup instead.');
        } })));
  }

  function copyBackup() {
    if (!IV.vault.isUnlocked) return;
    if (UI.copySync(IV.vault.exportBackup())) UI.toast('Backup copied. Paste it into a note and keep it.');
    else UI.toast('Couldn’t copy the backup.');
  }

  /* ---- export ---- */
  function exportBackup() {
    if (!IV.vault.isUnlocked) return;
    const name = backupName(Date.now());
    const text = IV.vault.exportBackup();
    const download = () => {
      const url = URL.createObjectURL(new Blob([text], { type: 'application/octet-stream' }));
      const a = h('a', { href: url, download: name, class: 'sr' });
      document.getElementById('app').append(a);
      IV.store.exportPending = Date.now();
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      askPendingExport();
    };
    if (UI.isIos() && navigator.canShare) {
      const file = new File([text], name, { type: 'application/octet-stream' });
      if (navigator.canShare({ files: [file] })) {
        UI.holdForPicker();
        navigator.share({ files: [file] }).then(() => { UI.S.pickingUntil = 0; recordBackup(Date.now()); }, (e) => {
          UI.S.pickingUntil = 0;
          if (!e || e.name !== 'AbortError') download();
        });
        return;
      }
    }
    download();
  }

  /* ---- import ---- */
  function pickMode(text) {
    UI.askBackupPassword(text, (password, sheet) =>
      IV.vault.inspect(text, password).then((info) => { if (IV.vault.isUnlocked) chooseMode(sheet, text, password, info.count); }));
  }
  const importBackup = () => UI.pickFile((text) => UI.guard(IV.vault.inspect(text), () => pickMode(text), UI.badBackup));
  const pasteImport = () => UI.pasteSheet(pickMode);

  const items = (n) => n + (n === 1 ? ' item' : ' items');
  function outcome(mode, result) {
    if (mode === 'replace') return 'Imported ' + items(result.imported);
    const parts = [];
    if (result.added) parts.push('added ' + items(result.added));
    if (result.updated) parts.push('updated ' + result.updated);
    if (result.kept) parts.push(result.kept + (result.kept === 1 ? ' kept as a separate copy' : ' kept as separate copies'));
    const text = parts.join(', ');
    return text ? text[0].toUpperCase() + text.slice(1) : 'Nothing new to import';
  }

  function chooseMode(sheet, text, password, count) {
    const err = h('div');
    const run = (mode, btn) => {
      const done = UI.busy(btn, 'Importing');
      merge.disabled = replace.disabled = true;
      sheet.busy = true;
      UI.guard(IV.vault.import(text, password, mode), (result) => {
        sheet.busy = false;
        sheet.close();
        UI.refresh();
        UI.toast(outcome(mode, result));
      }, (e) => {
        sheet.busy = false;
        done();
        merge.disabled = replace.disabled = false;
        err.replaceChildren(UI.errline(UI.errorText(e)));
      });
    };
    const merge = UI.button('Merge with this vault', { id: 'import-merge', onclick: () => run('merge', merge) });
    const replace = UI.button('Replace this vault', { kind: 'secondary', id: 'import-replace', onclick: () => {
      const here = IV.vault.list().length;
      if (!here) { run('replace', replace); return; }
      UI.confirm({
        title: 'Replace this vault?',
        text: 'Your ' + items(here) + ' here will be deleted and replaced by ' + count + ' from the backup.',
        action: 'Replace',
        onConfirm: (ask) => { ask.close(); run('replace', replace); },
      });
    } });
    sheet.setTitle('Import backup');
    sheet.body.replaceChildren(
      h('p', { class: 'center num', text: 'This backup holds ' + count + (count === 1 ? ' item.' : ' items.') }),
      h('p', { class: 'sub center', text: 'Merge keeps the newer copy of each item, and can bring back items you deleted. Replace removes items that aren’t in the backup.' }),
      err, h('div', { class: 'stack' }, merge, count ? replace : null,
        count ? null : h('p', { class: 'foot center', text: 'This backup is empty, so it can’t replace your vault.' })));
  }

  /* ---- master password ---- */
  function changePassword() {
    const current = UI.field({ id: 'cp-current', label: 'Current password', secret: true, autocomplete: 'current-password' });
    const next = UI.field({ id: 'cp-new', label: 'New password', secret: true, autocomplete: 'new-password' });
    const again = UI.field({ id: 'cp-again', label: 'Type it again', secret: true, autocomplete: 'new-password' });
    const meter = UI.meter();
    const err = h('div');
    const go = UI.button('Change password', { type: 'submit', id: 'cp-go' });
    const sheet = UI.openSheet({ title: 'Master password', tall: true, dirty: () => !!(current.input.value || next.input.value || again.input.value) });
    next.input.addEventListener('input', () => {
      const s = IV.generate.strength(next.input.value);
      meter.set(s.score, s.label);
      next.setError('');
    });
    again.input.addEventListener('input', () => again.setError(''));
    current.input.addEventListener('input', () => current.setError(''));
    sheet.body.append(h('form', { class: 'stack', novalidate: true, onsubmit: (e) => {
      e.preventDefault();
      if (go.disabled) return;
      err.replaceChildren();
      const value = next.input.value;
      const s = IV.generate.strength(value);
      if (!current.input.value) { current.setError('Current password is wrong'); current.input.focus(); return; }
      if ([...value.normalize('NFKC')].length < 12) { next.setError('Use at least 12 characters'); next.input.focus(); return; }
      if (s.score < 2) { next.setError('Too easy to guess. Add another word'); next.input.focus(); return; }
      if (value !== again.input.value) { again.setError('The passwords don’t match'); again.input.focus(); return; }
      const done = UI.busy(go, 'Changing password');
      sheet.busy = true;
      const born = UI.S.gen;
      const change = IV.vault.changePassword(current.input.value, value);
      /* If the app locks meanwhile, the lock screen still says which password works. */
      change.then(() => { if (born !== UI.S.gen) UI.notify('Your password was changed. Unlock with the new one.'); },
        () => { if (born !== UI.S.gen) UI.notify('Your password was not changed. Unlock with the old one.'); });
      UI.guard(change, () => {
        sheet.busy = false;
        sheet.close();
        UI.renderSave();
        passwordChanged();
      }, (x) => {
        sheet.busy = false;
        done();
        if (x.code === 'WRONG_PASSWORD') { current.setError('Current password is wrong'); current.input.focus(); current.input.select(); }
        else if (x.code === 'WEAK_PASSWORD') next.setError(UI.errorText(x));
        else err.replaceChildren(UI.errline(UI.errorText(x)));
      });
    } }, current.root, next.root, meter.root, again.root, err, go));
  }

  function passwordChanged() {
    const sheet = UI.openSheet({ title: 'Password changed', cancel: false });
    sheet.body.append(
      h('p', { id: 'cp-done', text: 'Now tap Save. Older dated copies (ivault-copy files) and older backups still open with the old password.' }),
      h('p', { text: 'Once you have run iVault again and the new password opens your vault, you can delete the older copies in Files.' }),
      h('div', { class: 'stack' }, UI.button('OK', { id: 'cp-ok', onclick: () => sheet.close() })));
  }

  /* ---- samples ---- */
  function removeSamples() {
    const ids = IV.vault.list().filter(isSample).map((i) => i.id);
    UI.confirm({
      title: 'Remove sample items?', text: ids.length + (ids.length === 1 ? ' made-up item is' : ' made-up items are') + ' deleted. Items you added stay.',
      action: 'Remove sample items',
      onConfirm: (sheet, go, err) => {
        go.disabled = true;
        sheet.busy = true;
        const run = async () => { for (const id of ids) await IV.vault.remove(id); };
        UI.guard(run(), () => { sheet.busy = false; sheet.close(); UI.refresh(); UI.toast('Sample items removed'); },
          (e) => { sheet.busy = false; go.disabled = false; err.replaceChildren(UI.errline(UI.errorText(e))); UI.refresh(); });
      },
    });
  }

  Object.assign(UI, { askPendingExport });

  UI.views.settings = () => {
    const view = UI.screen('Settings');
    const prefs = IV.vault.prefs();

    const select = h('select', { id: 'autolock', 'aria-label': 'Lock after' },
      [[0, 'Immediately'], [60000, '1 minute'], [300000, '5 minutes'], [900000, '15 minutes']]
        .map(([v, t]) => h('option', { value: String(v), text: t })));
    select.value = String(prefs.autoLock);
    select.addEventListener('change', () => savePrefs({ autoLock: Number(select.value) }));

    const theme = UI.segmented([['system', 'System'], ['light', 'Light'], ['dark', 'Dark']], prefs.theme,
      (v) => { savePrefs({ theme: v }); UI.applyTheme(v); }, 'Appearance');

    view.body.append(...[
      section('Auto-lock', h('div', { class: 'toggle-row select-wrap' }, h('span', { class: 'grow', text: 'Lock after' }), select),
        'iVault locks after this long without use, in front or in the background. Immediately locks as soon as you leave, except while you choose or share a backup file: then you have up to a minute to come back.'),
      h('section', null, h('h2', { class: 'group-h' }, h('span', { text: 'Appearance' })), theme),
      section('Master password', action('change-password', 'Change master password', changePassword),
        'Older dated copies (ivault-copy files) still open with the old password. Delete them in Files once the new one is confirmed to open.'),
      section('Backup', [action('export', 'Export encrypted backup', exportBackup), action('export-copy', 'Copy encrypted backup', copyBackup),
        action('import', 'Import backup', importBackup), action('import-paste', 'Paste a backup', pasteImport)],
      prefs.lastBackup ? 'Last backup: ' + UI.dateText(prefs.lastBackup)
        : 'No backup yet. ivault-vault.txt and the dated ivault-copy files in iCloud Drive are your only copies.'),
      section('Clipboard', action('clear-clipboard', 'Clear clipboard', () => {
        UI.writeClipboard(' ').then(() => UI.toast('Clipboard overwritten'), () => UI.toast('Couldn’t clear it. Copy something else over it.'));
      }), 'Replaces what was last copied with a blank space. Clipboard history tools and your other devices may keep their own copy.'),
      IV.vault.list().some(isSample) ? section('Sample data', action('remove-samples', 'Remove sample items', removeSamples)) : null,
      section('', action('lock-now', 'Lock now', () => UI.lock())),
      section('', action('erase', 'Erase and start again', () => UI.openErase(), 'danger')),
    ].filter(Boolean));
    return view;
  };
})();

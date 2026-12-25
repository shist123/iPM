/* iVault UI: setup, lock screen, start again. */
(function () {
  'use strict';
  const IV = globalThis.IV;
  const UI = IV.ui;
  const { h, icon, plate, animate } = UI;
  const MAX_TRIES = 5, WAIT = 30000;

  /* ---- attempt delay: counted in memory only, so reopening the page starts over ---- */
  let tries = { n: 0, until: 0 };
  const readTries = () => ({ n: tries.n, until: Math.min(tries.until, Date.now() + WAIT) });
  function writeTries(t) { tries = t || { n: 0, until: 0 }; }

  /* ---- lock ---- */
  function showLock() {
    const pw = UI.field({ id: 'lock-password', label: 'Master password', secret: true, autocomplete: 'current-password', enterkeyhint: 'go' });
    const msg = h('div', { class: 'errline msg', role: 'alert' });
    const unlock = UI.button('Unlock', { type: 'submit', id: 'unlock' });
    let working = false;
    let tick = 0;

    const say = (text) => msg.replaceChildren(...(text ? [h('span', { text })] : []));
    function countdown() {
      clearTimeout(tick);
      if (!form.isConnected) return;
      let t = readTries();
      if (t.n >= MAX_TRIES && !t.until) { t = { n: 0, until: Date.now() + WAIT }; writeTries(t); }
      const left = Math.ceil((t.until - Date.now()) / 1000);
      if (left > 0) {
        unlock.disabled = true;
        say('Too many tries. Wait ' + left + ' seconds.');
        tick = setTimeout(countdown, 250);
      } else if (unlock.disabled && !working) {
        unlock.disabled = false;
        say('');
      }
    }

    function submit(e) {
      e.preventDefault();
      if (working || unlock.disabled) return;
      const value = pw.input.value;
      if (!value) { pw.input.focus(); return; }
      working = true;
      say('');
      pw.input.removeAttribute('aria-invalid');
      const done = UI.busy(unlock, 'Unlocking');
      const before = readTries().n;
      writeTries({ n: before + 1, until: 0 });
      UI.guard(IV.vault.unlock(value), () => {
        writeTries(null);
        pw.input.value = '';
        UI.enter();
      }, (error) => {
        working = false;
        done();
        if (error.code === 'NO_VAULT') { writeTries(null); UI.showSetup(); return; }
        if (error.code !== 'WRONG_PASSWORD') {
          writeTries(before ? { n: before, until: 0 } : null);
          say(UI.errorText(error));
          if (error.code === 'CORRUPT') rescue.hidden = false;
          return;
        }
        pw.input.setAttribute('aria-invalid', 'true');
        say(UI.errorText(error));
        animate(pw.wrap, UI.reduced() ? [{ opacity: 1 }, { opacity: 1 }] : [0, 6, -6, 6, -6, 0].map((x) => ({ transform: 'translateX(' + x + 'px)' })), 280);
        pw.input.focus();
        pw.input.select();
        countdown();
      });
    }

    const form = h('form', { onsubmit: submit, novalidate: true }, pw.root, msg, unlock);
    const rescue = h('div', { class: 'stack', id: 'rescue', hidden: true },
      h('p', { class: 'foot center', text: 'Your file has not been changed. Run iVault again, or restore.' }),
      UI.button('Restore from a backup', { kind: 'secondary', id: 'corrupt-restore', onclick: UI.restoreFile }),
      UI.textButton('Paste a backup', UI.restorePaste, '', { id: 'corrupt-paste' }));
    const notice = h('p', { class: 'foot center', id: 'lock-notice', role: 'status', text: UI.S.notice });
    UI.S.notice = '';
    msg.id = UI.uid();
    pw.input.setAttribute('aria-describedby', msg.id);
    UI.setGate(h('main', { class: 'gate lock' },
      h('div', { class: 'top' }), h('h1', { class: 'sr', text: 'iVault is locked' }), plate('iVault', true),
      notice, form, rescue, h('div', { class: 'stack', id: 'save-box' }), h('div', { class: 'spacer' }),
      UI.preview ? previewNote() : null,
      UI.textButton('Erase and start again', openErase, 'erase')));
    UI.renderSave();
    countdown();
    if (!document.hidden) pw.input.focus({ preventScroll: true });
  }

  /* ---- erase ---- */
  function openErase() {
    const sheet = UI.openSheet({ title: 'Start again?' });
    const word = UI.field({ id: 'erase-word', label: 'Type ERASE to confirm', autocomplete: 'off' });
    const go = UI.button('Erase and start again', { kind: 'danger', id: 'erase-go', disabled: true, type: 'submit' });
    word.input.addEventListener('input', () => { go.disabled = word.input.value.trim() !== 'ERASE'; });
    sheet.body.append(
      h('p', { text: 'Every item is removed from this page, and you set up a new, empty vault.' }),
      h('p', { text: UI.preview ? 'This is a desktop preview, so there is no file to change.'
        : 'Your files are not touched now. Saving the new vault replaces ivault-vault.txt; dated ivault-copy files of the old one stay. To remove every copy, delete ivault-vault.txt and all ivault-copy files in the Files app.' }),
      h('form', { class: 'stack', onsubmit: (e) => {
        e.preventDefault();
        if (go.disabled) return;
        go.disabled = true;
        sheet.busy = true;
        /* erase() locks at once; strip the screen first, then report on the gate. */
        const erasing = IV.vault.erase();
        UI.lock();
        erasing.then(() => {
          writeTries(null);
          UI.showSetup();
          UI.toast('Removed from this page');
        }, (error) => UI.toast(UI.errorText(error)));
      } }, word.root, go));
  }

  function applyTheme(theme) {
    if (theme === 'light' || theme === 'dark') document.documentElement.setAttribute('data-theme', theme);
    else document.documentElement.removeAttribute('data-theme');
    for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
      const dark = theme === 'dark' || (theme !== 'light' && meta.media.includes('dark'));
      meta.content = dark ? '#0F1011' : '#F1F2F1';
    }
  }

  /* ---- setup ---- */
  const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  const previewNote = () => h('p', { class: 'warnline foot center', id: 'preview-note',
    text: 'Desktop preview. Nothing is written anywhere: the vault is gone when this tab closes.' });

  function showSetup() {
    const note = UI.preview ? previewNote() : h('div', { class: 'warnbox', id: 'found-note' }, icon('warn'),
      h('p', { text: IV.store.base() === '0' ? 'If you already have a vault, stop. Shortcuts did not find it. Check that ivault-vault.txt ' +
        'is in iCloud Drive > Shortcuts, or restore the newest ivault-copy file.'
        : 'Saving a new vault replaces ivault-vault.txt. Dated ivault-copy files of the old one stay in iCloud Drive > Shortcuts.' }));
    UI.setGate(h('main', { class: 'gate welcome' },
      plate('iVault', true),
      h('div', { class: 'stack' },
        h('h1', { class: 'title', text: 'Your own deposit box' }),
        h('p', { class: 'sub', text: 'Passwords, cards and codes, encrypted into one file in your iCloud Drive. No account, no server.' }),
        note),
      h('div', { class: 'spacer' }),
      h('div', { class: 'actions' },
        UI.button('Set up iVault', { id: 'setup-start', onclick: () => showCreate(false) }),
        UI.textButton('Restore from a backup', UI.restoreFile, '', { id: 'setup-restore' }),
        UI.textButton('Paste a backup', UI.restorePaste, '', { id: 'setup-paste' }),
        UI.textButton('Look around with sample items', () => showCreate(true), '', { id: 'setup-sample' }))));
  }

  function showCreate(sample) {
    const pw = UI.field({ id: 'new-password', label: 'Master password', secret: true, autocomplete: 'new-password' });
    const again = UI.field({ id: 'again-password', label: 'Type it again', secret: true, autocomplete: 'new-password' });
    const meter = UI.meter();
    const box = h('input', { type: 'checkbox', id: 'accept' });
    const why = h('div', { class: 'foot center', id: 'why' });
    const create = UI.button('Create vault', { type: 'submit', id: 'create', disabled: true });
    let working = false;

    function check() {
      const a = pw.input.value, b = again.input.value;
      const s = IV.generate.strength(a);
      meter.set(s.score, s.label);
      const short = [...a.normalize('NFKC')].length < IV.vault.MIN_PASSWORD;
      const reason = short ? 'Use at least 12 characters' : s.score < 2 ? 'Too easy to guess. Add another word'
        : a !== b ? 'The passwords don’t match' : !box.checked ? 'Tick the box to accept there’s no recovery' : '';
      if (a === b) again.setError('');
      why.textContent = reason;
      create.disabled = working || !!reason;
    }
    pw.input.addEventListener('input', check);
    again.input.addEventListener('input', check);
    box.addEventListener('change', check);
    pw.input.addEventListener('blur', () => {
      const a = pw.input.value;
      pw.setError(!a ? '' : [...a].length < 12 ? 'Use at least 12 characters'
        : IV.generate.strength(a).score < 2 ? 'Too easy to guess. Add another word' : '');
    });
    pw.input.addEventListener('focus', () => pw.setError(''));
    again.input.addEventListener('blur', () => again.setError(
      again.input.value && again.input.value !== pw.input.value ? 'The passwords don’t match' : ''));

    const failure = h('div');
    function submit(e) {
      e.preventDefault();
      if (create.disabled) return;
      working = true;
      failure.replaceChildren();
      const done = UI.busy(create, 'Creating vault');
      const password = pw.input.value;
      const run = async () => {
        await IV.vault.create(password);
        if (sample) for (const item of IV.demo.items()) await IV.vault.save(item);
      };
      UI.guard(run(), () => {
        pw.input.value = again.input.value = '';
        UI.enter();
      }, (error) => {
        working = false;
        done();
        if (error.code === 'VAULT_EXISTS') { UI.lock(); return; }
        failure.replaceChildren(UI.errline(UI.errorText(error)));
        check();
      });
    }

    why.textContent = 'Use at least 12 characters';
    UI.setGate(h('main', { class: 'gate' },
      UI.textButton([icon('back'), 'Back'], showSetup, 'back'),
      h('form', { class: 'stack', onsubmit: submit, novalidate: true },
        h('h1', { class: 'title', text: 'Choose a master password' }),
        h('p', { class: 'sub', text: 'At least 12 characters. A few unrelated words are easy to remember and hard to guess.' }),
        pw.root, meter.root, again.root,
        h('div', { class: 'warnbox' }, icon('warn'), h('p', null,
          h('strong', { text: 'There is no way to recover this password.' }),
          ' If you forget it, nobody can open your vault or your backups. Write it down and keep it somewhere safe.')),
        h('label', { class: 'check' }, box, h('span', { text: 'I understand it can’t be recovered' })),
        failure, why, create)));
  }

  /** Sheet asking for a backup's password; `next(password, sheet)` returns a promise. */
  function askBackupPassword(text, next) {
    const sheet = UI.openSheet({ title: 'Backup password' });
    const pw = UI.field({ id: 'backup-password', label: 'Enter the password for this backup', secret: true, autocomplete: 'off', noun: 'password' });
    const go = UI.button('Continue', { type: 'submit', id: 'backup-go' });
    sheet.body.append(h('form', { class: 'stack', novalidate: true, onsubmit: (e) => {
      e.preventDefault();
      if (go.disabled || !pw.input.value) return;
      const done = UI.busy(go, 'Opening');
      sheet.busy = true;
      pw.setError('');
      UI.guard(next(pw.input.value, sheet), () => { sheet.busy = false; done(); }, (error) => {
        sheet.busy = false;
        done();
        pw.setError(error.code === 'WRONG_PASSWORD' ? 'That password doesn’t open this backup'
          : error.code === 'CORRUPT' ? 'This isn’t an iVault backup, or it’s damaged' : UI.errorText(error));
        pw.input.focus();
        pw.input.select();
      });
    } }, pw.root, go));
    pw.input.focus();
  }

  Object.assign(UI, { showLock, showSetup, openErase, applyTheme, askBackupPassword, isIos });
})();

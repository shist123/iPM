// Nothing refuses an older tab now, so: every version is kept, the old-tab question, reload, recovering
// from a missing or unreadable file, restoring a dated copy, and a password change.
import path from 'node:path';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { suite, shots } from './harness.mjs';
import { phone, tapSave, saveAndConfirm } from './shortcuts.mjs';
import { PW, PW2, titles, noSheet, tab, openItem, unlock, unlocked, locked, create, addNote } from './helpers.mjs';

const shot = (p, name) => p.shot(path.join(shots, name + '.png'));
const asked = (p) => p.ev('!!document.getElementById("old-question")');
const hide = (p, state) => p.ev(`(() => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => '${state}' });
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => ${state === 'hidden'} });
  document.dispatchEvent(new Event('visibilitychange'));
})()`);
const away = async (p, ms) => {
  await hide(p, 'hidden');
  await p.ev(`window.__skew += ${ms}`);
  await hide(p, 'visible');
};
const enterVault = async (p, ph, pw = PW) => {
  assert.equal(await ph.open(p), 'Opened');
  await unlock(p, pw);
  await unlocked(p);
};
const restore = async (p, button, file, pw = PW) => {
  await p.click(button);
  await p.setFile(file);
  await p.wait('!!document.getElementById("backup-password")');
  await p.type('#backup-password', pw);
  await p.click('#backup-go');
  await unlocked(p);
};

await suite('history', async ({ newPage, step, work }) => {
  const ph = phone();
  const p = await newPage();
  await p.scheme('light');
  const onDisk = (name, to) => {
    const file = path.join(work, to);
    writeFileSync(file, ph.files.get(name));
    return file;
  };

  await step('add, save, return, add, save: never asked, and every version is kept', async () => {
    await ph.open(p);
    await create(p, PW);
    const clips = [];
    for (const title of ['One', 'Two', 'Three']) {
      await addNote(p, title);
      await p.click('#bar-save');
      assert.equal(await asked(p), false);
      await away(p, 8000); // in Shortcuts
      clips.push(await p.ev('window.__clip'));
      assert.equal(ph.save(clips.at(-1)), 'Saved');
      await p.click('#saved-yes');
      await noSheet(p);
    }
    assert.deepEqual(ph.copies().map((n) => ph.vault(n)), clips);
    assert.equal(ph.vault(), clips[2]);
  });

  await step('a tab hidden long enough for another save is asked once, with a safe way round', async () => {
    const old = await newPage();
    await enterVault(old, ph);
    await addNote(p, 'From the new tab');
    await saveAndConfirm(p, ph);
    const newest = ph.vault();
    await away(old, 45000);
    await addNote(old, 'From the old tab');
    await old.click('#bar-save');
    await old.has('Did you change your vault in another iVault tab since opening this one?');
    assert.equal(old.log.shortcuts.length, 0, 'sent before the answer');
    await shot(old, '110-old-tab');
    await old.click('#old-yes');
    await old.has('choose Merge');
    await old.click('#old-copy');
    const backup = await old.ev('window.__clip');
    assert.match(backup, /^IVAULT1\./);
    await shot(old, '111-old-tab-route');
    assert.equal(ph.vault(), newest);
    /* The route it describes: a fresh tab, paste, Merge, Save. */
    const fresh = await newPage();
    await enterVault(fresh, ph);
    await tab(fresh, 'settings');
    await fresh.click('#import-paste');
    await fresh.type('#paste-text', backup);
    await fresh.click('#paste-go');
    await fresh.wait('!!document.getElementById("backup-password")');
    await fresh.type('#backup-password', PW);
    await fresh.click('#backup-go');
    await fresh.click('#import-merge');
    await noSheet(fresh);
    await saveAndConfirm(fresh, ph);
    await enterVault(p, ph);
    assert.deepEqual(await titles(p), ['From the new tab', 'From the old tab', 'One', 'Three', 'Two']);
  });

  await step('a tab over an hour old is asked once; "No" saves, and it is not asked again', async () => {
    await p.ev('window.__skew += 3601000');
    await p.ev('window.dispatchEvent(new Event("focus"))');
    await locked(p);
    await unlock(p, PW);
    await unlocked(p);
    await addNote(p, 'Late');
    await p.click('#bar-save');
    await p.wait('!!document.getElementById("old-question")');
    await saveAndConfirm(p, ph, '#old-no');
    await addNote(p, 'Later');
    await saveAndConfirm(p, ph); // tapSave fails if the question holds the shortcut back
    assert.equal(await asked(p), false);
  });

  await step('a reload says to run the shortcut again, never that no vault was found', async () => {
    for (const open of [false, true]) {
      await ph.open(p);
      if (open) {
        await unlock(p, PW);
        await unlocked(p);
        await openItem(p, 'One'); // adds a history entry
      }
      await p.reload();
      await p.has('Run the iVault shortcut again');
      const text = await p.ev('document.body.innerText');
      assert.ok(!/did not find|Set up iVault/.test(text), text);
      assert.equal(await p.ev('!!document.querySelector("#setup-start, #setup-restore")'), false);
      assert.equal(await p.ev('location.hash'), '#opened', 'the mark, and nothing of the vault');
    }
    await shot(p, '112-reloaded');
  });

  await step('a tab reloaded before there was any vault says the same', async () => {
    const none = await newPage();
    await phone().open(none);
    await none.has('If you already have a vault, stop. Shortcuts did not find it.');
    await none.has('restore the newest ivault-copy file');
    await none.reload();
    await none.has('Run the iVault shortcut again');
  });

  await step('missing, empty or foreign vault file: restore a dated copy, then save works', async () => {
    const copy = onDisk(ph.copies().at(-1), 'ivault-copy-newest.txt');
    const want = ph.vault();
    for (const [bad, button] of [[undefined, '#setup-restore'], ['', '#setup-restore'], ['shopping list', '#damaged-restore'],
      [want.slice(0, 200), '#damaged-restore']]) {
      if (bad === undefined) ph.files.delete('ivault-vault.txt');
      else ph.files.set('ivault-vault.txt', bad);
      await ph.open(p);
      const kept = ph.copies().length;
      await restore(p, button, copy);
      await saveAndConfirm(p, ph);
      assert.equal(ph.copies().length, kept + 1);
      await enterVault(p, ph);
      assert.equal((await titles(p)).length, 7);
    }
  });

  await step('restoring an older dated copy by paste brings that version back', async () => {
    ph.files.delete('ivault-vault.txt');
    await ph.open(p);
    await p.click('#setup-paste');
    await p.type('#paste-text', ph.vault(ph.copies()[0]));
    await p.click('#paste-go');
    await p.wait('!!document.getElementById("backup-password")');
    await p.type('#backup-password', PW);
    await p.click('#backup-go');
    await unlocked(p);
    assert.deepEqual(await titles(p), ['One']);
    await saveAndConfirm(p, ph);
  });

  await step('password change: told about old copies; the new one opens after reopening', async () => {
    const before = ph.copies().at(-1);
    await tab(p, 'settings');
    await p.has('Older dated copies (ivault-copy files) still open with the old password.');
    await p.click('#change-password');
    await p.type('#cp-current', PW);
    await p.type('#cp-new', PW2);
    await p.type('#cp-again', PW2);
    await p.click('#cp-go');
    await p.has('older backups still open with the old password');
    await shot(p, '113-password-changed');
    await p.click('#cp-ok');
    await noSheet(p);
    await saveAndConfirm(p, ph);
    await ph.open(p);
    await unlock(p, PW);
    await p.has('That password didn’t open the vault.');
    await unlock(p, PW2);
    await unlocked(p);
    /* The older copy still takes the old password, as the app says. */
    assert.ok(await p.ev(`IV.vault.inspect(${JSON.stringify(ph.vault(before))}, ${JSON.stringify(PW)}).then((r) => r.count === 1)`));
  });

  await step('no network requests, console errors or CSP violations', async () => {
    assert.deepEqual(p.log.requests.filter((u) => !/^(about|blob|data|shortcuts):/.test(u)), []);
    assert.deepEqual(await p.ev('window.__csp'), []);
    assert.deepEqual(p.log.errors, []);
  });
});

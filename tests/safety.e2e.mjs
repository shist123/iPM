// What can go wrong on the way: damaged and cut fragments, locking with unsaved changes, leaving the
// page, a large vault, the appended-block fallback and the desktop preview.
import path from 'node:path';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { build } from '../scripts/build.mjs';
import { sleep } from './cdp.mjs';
import { suite, openApp, shots, PREVIEW } from './harness.mjs';
import { phone, tapSave, saveAndConfirm } from './shortcuts.mjs';
import { PW, titles, noSheet, tab, unlock, unlocked, locked, create, addNote, DOM_TEXT, assertWiped } from './helpers.mjs';

const shot = (p, name) => p.shot(path.join(shots, name + '.png'));
const DAMAGED = 'The vault text is damaged';
const bend = (text) => {
  const parts = text.split('.'), b = Buffer.from(parts[3], 'base64url');
  b[b.length - 1] ^= 1;
  return [...parts.slice(0, 3), b.toString('base64url')].join('.');
};
const hide = (p, state) => p.ev(`(() => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => '${state}' });
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => ${state === 'hidden'} });
  document.dispatchEvent(new Event('visibilitychange'));
})()`);

await suite('safety', async ({ newPage, step, work }) => {
  const ph = phone();
  const p = await newPage();
  await p.scheme('light');
  let good, backup;

  await step('make a vault and a backup', async () => {
    await ph.open(p);
    await create(p, PW);
    await addNote(p, 'Heron Memo');
    await saveAndConfirm(p, ph);
    good = ph.files.get('ivault-vault.txt');
    backup = path.join(work, 'one.ivault');
    writeFileSync(backup, await p.ev('IV.vault.exportBackup()'));
  });

  await step('damaged and truncated fragments never look like a fresh start', async () => {
    for (const bad of [good.slice(0, -100), good.slice(0, 40), good.slice(0, 5), 'something else', good + 'AA', good.replace('.', ',')]) {
      await openApp(p, bad);
      await p.has(DAMAGED);
      assert.equal(await p.ev('!!document.querySelector("#setup-start, #lock-password")'), false, bad.slice(0, 30));
    }
    await openApp(p, 'IVAULT2' + good.slice(7));
    await p.has('This vault needs a newer iVault');
    await openApp(p, good.slice(0, -100));
    await p.has(DAMAGED);
    await shot(p, '104-damaged');
    assert.equal(ph.files.get('ivault-vault.txt'), good);
  });

  await step('restore from the damaged screen, then save over the broken file', async () => {
    await p.click('#damaged-restore');
    await p.setFile(backup);
    await p.wait('!!document.getElementById("backup-password")');
    await p.type('#backup-password', PW);
    await p.click('#backup-go');
    await unlocked(p);
    assert.deepEqual(await titles(p), ['Heron Memo']);
    await saveAndConfirm(p, ph);
    assert.ok(ph.copies().map((n) => ph.vault(n)).includes(good), 'the earlier version is still there');
    good = ph.files.get('ivault-vault.txt');
  });

  await step('a body damaged in the file shows at unlock, and a dated copy can be pasted', async () => {
    await openApp(p, bend(good));
    await locked(p);
    await unlock(p, PW);
    await p.has('The vault text is damaged and can’t be opened.');
    await p.click('#corrupt-paste');
    await p.type('#paste-text', 'not a backup');
    await p.click('#paste-go');
    await p.has('This isn’t an iVault backup, or it’s damaged');
    await p.type('#paste-text', ph.vault(ph.copies()[0]));
    await shot(p, '105-paste');
    await p.click('#paste-go');
    await p.wait('!!document.getElementById("backup-password")');
    await p.type('#backup-password', PW);
    await p.click('#backup-go');
    await unlocked(p);
    assert.equal(await p.ev('IV.store.base()'), good.split('.')[1]);
  });

  await step('lock with unsaved changes: only ciphertext stays, and Save changes works without unlocking', async () => {
    await ph.open(p);
    await unlock(p, PW);
    await unlocked(p);
    await addNote(p, 'Badger Locker');
    await p.ev('IV.ui.lock()');
    await locked(p);
    assert.equal(await p.ev('IV.vault.isUnlocked'), false);
    assertWiped(await p.ev(DOM_TEXT), 'locked with changes');
    await p.has('Not saved to your iPhone yet');
    await shot(p, '106-lock-unsaved');
    const r = await tapSave(p, ph, '#lock-save');
    assert.equal(r.message, 'Saved');
    await p.has('Did Shortcuts say Saved?');
    await shot(p, '107-lock-asking');
    const again = await tapSave(p, ph, '#saved-retry');
    assert.equal(again.clip, r.clip);
    await p.click('#saved-yes');
    await p.wait('!document.querySelector("#lock-save, #saved-yes")');
    await ph.open(p);
    await unlock(p, PW);
    await unlocked(p);
    assert.deepEqual(await titles(p), ['Badger Locker', 'Heron Memo']);
  });

  await step('"Immediately": leaving for Shortcuts locks, and the question waits on the lock screen', async () => {
    await p.ev('IV.vault.setPrefs({ autoLock: 0 }); IV.ui.renderSave()');
    const r = await tapSave(p, ph);
    await hide(p, 'hidden');
    await hide(p, 'visible');
    await locked(p);
    assertWiped(await p.ev(DOM_TEXT), 'left for Shortcuts');
    await p.has('Did Shortcuts say Saved?');
    assert.equal(await p.ev('IV.store.load()'), r.clip);
    await unlock(p, PW);
    await unlocked(p);
    await p.has('Did Shortcuts say Saved?');
    await p.click('#saved-yes');
    await noSheet(p);
    assert.equal(await p.ev('IV.store.dirty'), false);
  });

  await step('leaving the page warns only while something is unsaved', async () => {
    const before = p.log.unloads;
    await p.goto('about:blank');
    assert.equal(p.log.unloads, before, 'warned with nothing to lose');
    await ph.open(p);
    await unlock(p, PW);
    await unlocked(p);
    await addNote(p, 'Unsaved');
    await p.goto('about:blank');
    assert.equal(p.log.unloads, before + 1);
  });

  await step('a 300-item vault: save, reopen, unlock, edit, save', async () => {
    const big = phone();
    await big.open(p);
    await create(p, PW);
    const items = Array.from({ length: 300 }, (_, i) => ({ id: 'i' + i, type: 'login', title: 'Account number ' + i,
      fields: { username: `person${i}@example.com`, password: 'Zx9!kQ2#mB7$pL4&' + i, website: `site${i}.example.com`, notes: 'A short note about it.' } }));
    const file = path.join(work, 'big.ivault');
    writeFileSync(file, await p.ev(`IV.crypto.create(${JSON.stringify(PW)}, { items: ${JSON.stringify(items)} }).then((r) => IV.crypto.serialize(r.envelope))`));
    await p.ev(`IV.vault.import(${JSON.stringify(await (async () => (await import('node:fs')).readFileSync(file, 'utf8'))())}, ${JSON.stringify(PW)}, 'replace').then(() => IV.ui.refresh())`);
    let t = Date.now();
    const clip = await saveAndConfirm(p, big);
    console.log(`#   save ${Date.now() - t} ms, vault text ${clip.length} bytes, URL ${big.app.length + clip.length + 1} bytes`);
    t = Date.now();
    await big.open(p);
    await unlock(p, PW);
    await unlocked(p);
    console.log(`#   reopen and unlock ${Date.now() - t} ms`);
    assert.equal(await p.ev('IV.vault.list().length'), 300);
    t = Date.now();
    await addNote(p, 'The 301st');
    console.log(`#   adding one item ${Date.now() - t} ms`);
    await saveAndConfirm(p, big);
    assert.equal(big.vault(big.copies()[0]), clip);
    assert.equal(big.copies().length, 2);
    await big.open(p);
    await unlock(p, PW);
    await unlocked(p);
    assert.equal(await p.ev('IV.vault.list().length'), 301);
  });

  await step('fallback build: the appended block, the same loop, every version kept', async () => {
    const alt = phone({ app: build({ handoff: 'append' }).appTxt, mode: 'append' });
    await alt.open(p);
    await p.has('If you already have a vault, stop.');
    await create(p, PW);
    await addNote(p, 'Appended');
    await saveAndConfirm(p, alt);
    const first = alt.files.get('ivault-vault.txt');
    await alt.open(p);
    await locked(p);
    assert.equal(await p.ev('!!document.querySelector("script[type=\\"application/json\\"]")'), false, 'block left in the page');
    await unlock(p, PW);
    await unlocked(p);
    assert.deepEqual(await titles(p), ['Appended']);
    await addNote(p, 'Second');
    await saveAndConfirm(p, alt);
    assert.deepEqual(alt.copies().map((n) => alt.files.get(n)), [first, alt.files.get('ivault-vault.txt')]);
    assert.equal(alt.save('nonsense'), 'Not saved');
    await alt.open(p);
    await unlock(p, PW);
    await unlocked(p);
    assert.deepEqual(await titles(p), ['Appended', 'Second']);
    await openApp(p, Buffer.from('<script type="application/json">IVAULT1.cut').toString('base64'), alt.app, 'append');
    await p.has(DAMAGED);
    assert.deepEqual(await p.ev('window.__csp'), []);
  });

  await step('desktop preview: kept in memory, says so, and offers no save', async () => {
    const d = await newPage({ width: 1100, height: 800 });
    await d.scheme('light');
    await d.goto(PREVIEW);
    await d.has('Desktop preview. Nothing is written anywhere');
    await shot(d, '108-preview');
    await create(d, PW);
    await addNote(d, 'Preview only');
    await sleep(100);
    assert.equal(await d.ev('!!document.querySelector("#bar-save")'), false);
    await tab(d, 'settings');
    await d.click('#lock-now');
    await locked(d);
    assert.equal(await d.ev('!!document.querySelector("#lock-save")'), false);
    await d.has('Desktop preview.');
    assert.deepEqual(await d.ev('window.__csp'), []);
    assert.deepEqual(d.log.errors, []);
    await noSheet(d);
  });
});

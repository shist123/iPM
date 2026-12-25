// The whole loop on the real data: URL with both shortcuts acted out:
// create > add six types > save > reopen > unlock > edit > save, and what a save leaves behind.
import path from 'node:path';
import assert from 'node:assert/strict';
import { suite, shots } from './harness.mjs';
import { phone, tapSave, saveAndConfirm } from './shortcuts.mjs';
import {
  PW, PW2, ITEMS, SECRETS, TITLES, openItem, titles, toast, noSheet, tab, back, unlock, unlocked, locked, lockNow, create, DOM_TEXT, assertWiped,
} from './helpers.mjs';

/* Nothing readable may leave the page: not in the address, not on the clipboard. */
const hidden = (text, label) => {
  const raw = text + (text.startsWith('IVAULT1.') ? Buffer.from(text.split('.')[3], 'base64url').toString('latin1') : '');
  for (const s of SECRETS.concat(TITLES, PW, PW2)) assert.ok(!raw.includes(s), `${label}: "${s}"`);
};
const shot = (p, name) => p.shot(path.join(shots, name + '.png'));

await suite('loop', async ({ newPage, step }) => {
  const ph = phone();
  const p = await newPage();
  await p.scheme('light');

  await step('first run: no ivault-vault.txt, the warning, and nothing claims a save', async () => {
    await ph.open(p);
    await p.has('If you already have a vault, stop. Shortcuts did not find it.');
    await shot(p, '100-welcome-warning');
    await create(p, PW);
    await p.has('Not saved to your iPhone yet');
    assert.equal(p.log.shortcuts.length, 0);
    await shot(p, '101-save-bar');
  });

  await step('first save writes ivault-vault.txt, after a Yes', async () => {
    const r = await tapSave(p, ph);
    assert.equal(r.message, 'Saved');
    await p.has('Did Shortcuts say Saved?');
    assert.equal(await p.ev('IV.store.dirty'), true, 'not saved until the person says so');
    await shot(p, '102-did-it-save');
    await p.key('Escape', 27);
    await p.has('Did Shortcuts say Saved?');
    await p.click('#saved-yes');
    await noSheet(p);
    await p.wait('!document.querySelector("#bar-save")');
    assert.equal(ph.files.get('ivault-vault.txt'), r.clip);
    assert.deepEqual(ph.copies().map((n) => ph.vault(n)), [r.clip]);
  });

  await step('a changed app file is not opened', async () => {
    const app = ph.files.get('ivault-app.txt');
    const other = await newPage();
    for (const changed of [app + '\n', app.slice(0, -4) + 'AAAA', 'data:text/html;base64,PHA+ZmFrZTwvcD4=']) {
      ph.files.set('ivault-app.txt', changed);
      assert.equal(await ph.open(other), 'iVault app file changed');
    }
    ph.files.set('ivault-app.txt', app);
    assert.equal(await other.ev('location.href'), 'about:blank');
  });

  await step('add all six types; each leaves the bar until saved', async () => {
    for (const [type, item] of Object.entries(ITEMS)) {
      await p.click('#add');
      await p.click(`[data-type="${type}"]`);
      await p.type('#f-title', item.title);
      for (const [key, value] of Object.entries(item.fields)) await p.type('#f-' + key, value);
      await p.click('#save');
      await noSheet(p);
      await toast(p, 'Item kept');
      await p.wait('!!document.querySelector("#bar-save")', 'save offered');
    }
    assert.deepEqual(await titles(p), [...TITLES].sort());
  });

  await step('save, then reopen through the shortcut: the fragment is read and cleared', async () => {
    const before = ph.files.get('ivault-vault.txt');
    const clip = await saveAndConfirm(p, ph);
    hidden(clip, 'clipboard');
    assert.deepEqual(ph.copies().map((n) => ph.vault(n)), [before, clip]);
    assert.equal(clip.split('.')[2], before.split('.')[1], 'based on the file it replaces');
    await ph.open(p);
    await locked(p);
    assert.equal(await p.ev('location.hash'), '#opened', 'vault text left in the address');
    hidden(await p.ev('location.href'), 'address');
    assertWiped(await p.ev(DOM_TEXT), 'lock screen');
    await unlock(p, PW);
    await unlocked(p);
    assert.deepEqual(await titles(p), [...TITLES].sort());
    assert.equal(await p.ev('!!document.querySelector("#bar-save")'), false, 'opening is not a change');
    assert.match(await p.ev('document.getElementById("saved-at").textContent'), /^Vault last saved \d{1,2} \w+ \d{4}.*\d\d:\d\d$/);
    await shot(p, '109-last-saved');
  });

  await step('edit and save again', async () => {
    await openItem(p, 'Zebra Mail');
    await p.click('#edit');
    await p.type('#f-title', 'Zebra Mail Two');
    await p.click('#save');
    await noSheet(p);
    await back(p);
    await saveAndConfirm(p, ph);
  });

  await step('an older genuine copy put back opens, showing its own older date; a changed one does not', async () => {
    const now = ph.files.get('ivault-vault.txt'), older = ph.vault(ph.copies().at(-2));
    const stamp = () => p.ev('IV.vault.savedAt()');
    const latest = await stamp();
    ph.files.set('ivault-vault.txt', older);
    const copy = await newPage();
    await ph.open(copy);
    await unlock(copy, PW);
    await unlocked(copy);
    assert.ok(await copy.ev('IV.vault.savedAt()') < latest);
    assert.ok(await copy.ev('!!document.getElementById("saved-at")'));
    /* Its revision numbers are bound to the data: claiming to be newer fails. */
    const parts = older.split('.');
    ph.files.set('ivault-vault.txt', [parts[0], now.split('.')[1], ...parts.slice(2)].join('.'));
    await ph.open(copy);
    await unlock(copy, PW);
    await copy.has('The vault text is damaged and can’t be opened.');
    ph.files.set('ivault-vault.txt', now);
  });

  await step('Try again sends the same text; every version is kept', async () => {
    await p.click('#add');
    await p.click('[data-type="note"]');
    await p.type('#f-title', 'Retry note');
    await p.click('#save');
    await noSheet(p);
    const before = ph.copies().map((n) => ph.vault(n));
    const first = await tapSave(p, ph);
    const again = await tapSave(p, ph, '#saved-retry');
    assert.equal(again.clip, first.clip);
    assert.equal(again.message, 'Saved');
    assert.deepEqual(ph.copies().map((n) => ph.vault(n)), [...before, first.clip, first.clip]);
    await p.click('#saved-yes');
    await noSheet(p);
    assert.equal(await p.ev('IV.store.dirty'), false);
  });

  await step('something else on the clipboard writes nothing, and "Not saved" gets plain advice', async () => {
    const files = [...ph.files];
    for (const other of ['', 'hello', 'IVAULT2.abc', ' IVAULT1.x']) assert.equal(ph.save(other), 'Not saved');
    assert.deepEqual([...ph.files], files);
    await p.click('#add');
    await p.click('[data-type="note"]');
    await p.type('#f-title', 'Another note');
    await p.click('#save');
    await noSheet(p);
    await tapSave(p, ph);
    await p.click('#saved-other');
    await p.has('Treat your changes as not saved');
    await shot(p, '103-not-saved');
    await p.click('[data-act="cancel"]');
    await noSheet(p);
    assert.equal(await p.ev('IV.store.dirty'), true);
    await saveAndConfirm(p, ph);
  });

  await step('lock: no plaintext in the DOM, the address or the clipboard', async () => {
    await openItem(p, 'Walrus Bank');
    await p.click('[aria-label="Show account number"]');
    await back(p);
    await p.click('#add');
    await p.click('[data-type="note"]');
    await p.type('#f-title', 'Retry note');
    await p.click('#save');
    await noSheet(p);
    await saveAndConfirm(p, ph);
    await lockNow(p);
    assertWiped(await p.ev(DOM_TEXT), 'after lock');
    hidden(await p.ev('location.href'), 'address after lock');
    hidden(await p.ev('window.__clip || ""'), 'clipboard after lock');
    hidden(await p.ev('IV.store.load()'), 'vault text after lock');
  });

  await step('no network, no console errors, no CSP violations', async () => {
    for (const page of [p]) {
      assert.deepEqual(page.log.requests.filter((u) => !/^(about|blob|data|shortcuts):/.test(u)), []);
      assert.deepEqual(await page.ev('window.__csp'), []);
      assert.deepEqual(page.log.errors, []);
    }
  });
});

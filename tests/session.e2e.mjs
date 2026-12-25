// Locking on the real data: URL: wipe, attempt delay, auto-lock, privacy cover, start again, samples.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { sleep } from './cdp.mjs';
import { suite, openApp } from './harness.mjs';
import {
  PW, ITEMS, SECRETS, TITLES, openItem, titles, toast, noSheet, tab, back, unlock, unlocked, locked, lockNow, create, eraseVault, DOM_TEXT, assertWiped, addNote, startImport,
} from './helpers.mjs';

await suite('session', async ({ newPage, step, work }) => {
  const p = await newPage();
  await p.scheme('light');
  await openApp(p);
  let backup;

  await step('six items to work with', async () => {
    await create(p, PW);
    await p.ev(`(async () => { for (const [type, item] of Object.entries(${JSON.stringify(ITEMS)})) {
      await IV.vault.save({ type, title: item.title, fields: { ...item.fields, ...(type === 'card' ? { expiry: '09/31' } : {}) } });
    } IV.ui.refresh(); })()`);
    backup = path.join(work, 'six.ivault');
    writeFileSync(backup, await p.ev('IV.vault.exportBackup()'));
  });

  await step('lock wipes every secret from the DOM synchronously (detail open, revealed, sheet open)', async () => {
    await tab(p, 'vault');
    await openItem(p, 'Zebra Mail');
    await p.click('[aria-label="Show password"]');
    await p.click('#edit');
    assert.ok((await p.ev(DOM_TEXT)).includes('Tr0ub-Kestrel'));
    const after = await p.ev(`(() => {
      const fields = [...document.querySelectorAll('input,textarea')];
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'l', ctrlKey: true, bubbles: true, cancelable: true }));
      return ${DOM_TEXT} + fields.map((f) => f.value).join('|');
    })()`);
    assertWiped(after, 'Ctrl+L');
    await locked(p);
  });

  await step('unlock after reopening; the attempt delay is in memory only', async () => {
    const reopen = async () => openApp(p, await p.ev('IV.store.load()'));
    await reopen();
    await locked(p);
    assertWiped(await p.ev(DOM_TEXT), 'after reopening');
    for (let i = 0; i < 5; i++) {
      await unlock(p, 'wrong password number ' + i);
      await p.wait('!document.getElementById("unlock").classList.contains("busy") && !!document.querySelector(".lock .msg span")');
    }
    await p.has('Too many tries. Wait');
    assert.equal(await p.ev('document.getElementById("unlock").disabled'), true);
    await p.ev('window.__skew = 31000');
    await p.wait('!document.getElementById("unlock").disabled', 'delay over');
    await unlock(p, PW);
    await unlocked(p);
    assert.equal((await titles(p)).length, 6);
  });

  const setVisibility = (state) => p.ev(`(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => '${state}' });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => ${state === 'hidden'} });
    document.dispatchEvent(new Event('visibilitychange'));
    return { covered: !document.getElementById('cover').hidden, text: ${DOM_TEXT} };
  })()`);
  const setAutoLock = async (ms) => {
    await tab(p, 'settings');
    await p.ev(`(() => { const s = document.getElementById('autolock'); s.value = '${ms}'; s.dispatchEvent(new Event('change')); })()`);
    await tab(p, 'vault');
  };

  await step('auto-lock: idle time by timestamp', async () => {
    await openItem(p, 'Zebra Mail');
    await p.click('[aria-label="Show password"]');
    await p.ev('window.__skew += 50000');
    await sleep(1500);
    assert.equal(await p.ev('!!document.querySelector("#push .detail")'), true, 'not locked before the limit');
    await p.ev('window.__skew += 70000');
    await locked(p);
    assertWiped(await p.ev(DOM_TEXT), 'idle lock');
    await unlock(p, PW);
    await unlocked(p);
  });

  await step('privacy cover and background time', async () => {
    await setAutoLock(300000);
    let r = await setVisibility('hidden');
    assert.equal(r.covered, true);
    r = await setVisibility('visible');
    assert.equal(r.covered, false);
    assert.equal(await p.ev('!!document.querySelector("#tabs button")'), true);
    await setVisibility('hidden');
    await p.ev('window.__skew += 301000');
    r = await setVisibility('visible');
    assertWiped(r.text, 'background lock');
    await locked(p);
    await unlock(p, PW);
    await unlocked(p);
  });

  await step('auto-lock "Immediately" locks on hide', async () => {
    await setAutoLock(0);
    await openItem(p, 'Walrus Bank');
    const r = await setVisibility('hidden');
    assert.equal(r.covered, true);
    assertWiped(r.text, 'immediate lock');
    await setVisibility('visible');
    await locked(p);
    await unlock(p, PW);
    await unlocked(p);
    await setAutoLock(60000);
  });

  await step('erase, then restore from backup on an empty device', async () => {
    await eraseVault(p);
    assert.equal(await p.ev('IV.store.load()'), null);
    await p.click('#setup-restore');
    await p.setFile(backup);
    await p.wait('!!document.getElementById("backup-password")');
    await p.type('#backup-password', PW);
    await p.click('#backup-go');
    await unlocked(p);
    assert.deepEqual(await titles(p), [...TITLES].sort());
    await eraseVault(p);
  });

  await step('sample items: audit counts, then remove them', async () => {
    await create(p, PW, true);
    assert.equal((await titles(p)).length, 14);
    await tab(p, 'security');
    await p.has('5 passwords need attention');
    const counts = await p.ev(`Object.fromEntries([...document.querySelectorAll('[data-section]')].map((s) => [s.dataset.section, s.querySelector('h2 .num').textContent]))`);
    assert.deepEqual(counts, { weak: '2', reused: '2', old: '3' });
    await p.click('[data-section="weak"] .row-main');
    await p.wait('!!document.querySelector("#push .detail")');
    await back(p);
  });

  await step('remove sample items keeps the rest', async () => {
    await tab(p, 'vault');
    await addNote(p, 'Mine To Keep');
    await tab(p, 'settings');
    await p.click('#remove-samples');
    await p.click('#confirm-action');
    await noSheet(p);
    await toast(p, 'Sample items removed');
    await tab(p, 'vault');
    assert.deepEqual(await titles(p), ['Mine To Keep']);
  });

  await step('no network requests, no console errors or CSP violations', async () => {
    assert.deepEqual(p.log.requests.filter((u) => !/^(about|blob|data):/.test(u)), []);
    assert.deepEqual(await p.ev('window.__csp'), []);
    assert.deepEqual(p.log.errors, []);
  });
});

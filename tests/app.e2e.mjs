// The app itself, on the real data: URL: items, forms, search, generator, backup, master password.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { sleep } from './cdp.mjs';
import { suite, openApp } from './harness.mjs';
import {
  PW, PW2, ITEMS, SECRETS, TITLES, openItem, titles, toast, noSheet, tab, back, unlock, unlocked, lockNow, addNote, startImport, DOM_TEXT, assertWiped,
} from './helpers.mjs';

await suite('app', async ({ browser, newPage, step, work }) => {
  const p = await newPage();
  await browser.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: work });
  await p.scheme('light');
  await openApp(p);

  await step('data: page: welcome with the warning, strict CSP, no WebCrypto needed', async () => {
    await p.wait('!!document.querySelector("#setup-start")');
    await p.has('If you already have a vault, stop. Shortcuts did not find it.');
    assert.equal(await p.ev('!!(crypto.subtle)'), false, 'a data: page has no WebCrypto');
    const csp = await p.ev('document.querySelector("meta[http-equiv]").content');
    for (const part of ["default-src 'none'", "connect-src 'none'", "base-uri 'none'", "form-action 'none'"]) assert.ok(csp.includes(part), part);
    assert.ok(!/unsafe|worker-src|img-src/.test(csp), csp);
    assert.equal(await p.ev('document.querySelectorAll("[style]:not(#app)").length'), 0);
  });

  await step('setup validation', async () => {
    await p.click('#setup-start');
    const why = () => p.ev('document.getElementById("why").textContent');
    const disabled = () => p.ev('document.getElementById("create").disabled');
    assert.equal(await why(), 'Use at least 12 characters');
    await p.type('#new-password', 'short');
    assert.equal(await why(), 'Use at least 12 characters');
    await p.type('#new-password', 'password1234');
    assert.equal(await why(), 'Too easy to guess. Add another word');
    await p.has('Weak');
    await p.type('#new-password', PW);
    await p.type('#again-password', PW + 'x');
    assert.equal(await why(), 'The passwords don’t match');
    await p.type('#again-password', PW);
    assert.equal(await why(), 'Tick the box to accept there’s no recovery');
    assert.equal(await disabled(), true);
    await p.click('#accept');
    assert.equal(await disabled(), false);
  });

  await step('create vault, empty state', async () => {
    await p.click('#create');
    await unlocked(p);
    await p.has('Nothing in the box yet');
  });

  await step('add all six types', async () => {
    for (const [type, item] of Object.entries(ITEMS)) {
      await p.click('#add');
      await p.click(`[data-type="${type}"]`);
      await p.type('#f-title', item.title);
      for (const [key, value] of Object.entries(item.fields)) await p.type('#f-' + key, value);
      if (type === 'contact') {
        await p.type('input[data-key="phones"]', '+1 202 555-0172');
        await p.type('input[data-key="emails"]', 'lynx.person@example.org');
      }
      if (type === 'login') {
        await p.click('button', 'Add field');
        await p.type('.custom input[type="text"]', 'Recovery code');
        await p.type('.custom .field:nth-of-type(2) input', 'custom-hidden-4411');
        await p.click('.custom .switch');
        await p.type('#tag-input', 'personal,');
      }
      await p.click('#save');
      await noSheet(p);
      await toast(p, 'Item kept');
    }
    assert.deepEqual(await titles(p), [...TITLES].sort());
  });

  await step('form validation, dirty check, Escape', async () => {
    await p.click('#add');
    await p.click('[data-type="card"]');
    await p.click('#save');
    await p.has('Give this item a title');
    await p.type('#f-title', 'Temp');
    await p.type('#f-number', '4242424242424241');
    assert.equal(await p.ev('document.getElementById("f-number").value'), '4242 4242 4242 4241');
    await p.type('#f-expiry', '13/29');
    await p.click('#save');
    await p.has('Enter a month and year, like 08/29');
    await p.has('This card number looks mistyped');
    await p.key('Escape', 27);
    await p.has('Discard changes?');
    await p.click('#confirm-action');
    await noSheet(p);
    assert.equal((await titles(p)).length, 6);
  });

  await step('a failed save keeps the form and its contents', async () => {
    await p.ev(`window.__put = IV.store.put; IV.store.put = () => { throw new IV.Error('STORAGE'); }`);
    await p.click('#add');
    await p.click('[data-type="note"]');
    await p.type('#f-title', 'Will not save');
    await p.type('#f-body', 'kept text');
    await p.click('#save');
    await p.has('Couldn’t keep that change. Try again.');
    assert.equal(await p.ev('document.getElementById("f-body").value'), 'kept text');
    await p.ev('IV.store.put = window.__put');
    await p.click('[data-act="cancel"]');
    await p.click('#confirm-action');
    await noSheet(p);
  });

  await step('edit all six types', async () => {
    for (const item of Object.values(ITEMS)) {
      await openItem(p, item.title);
      await p.click('#edit');
      await p.type('#f-title', item.title + ' II');
      await p.click('#save');
      await noSheet(p);
      await p.wait(`document.querySelector('#push .plate .txt').textContent === ${JSON.stringify(item.title + ' II')}`);
      await p.click('#edit');
      await p.type('#f-title', item.title);
      await p.click('#save');
      await noSheet(p);
      await back(p);
    }
    assert.deepEqual(await titles(p), [...TITLES].sort());
  });

  await step('reveal, mask, large view, copy, links', async () => {
    await openItem(p, 'Zebra Mail');
    const value = (key) => p.ev(`document.querySelector('[data-field="${key}"] .value').textContent`);
    assert.equal(await value('password'), '••••••••••');
    assert.ok(!(await p.ev(DOM_TEXT)).includes('Tr0ub-Kestrel'), 'masked password is not in the DOM');
    await p.click('[aria-label="Show password"]');
    assert.equal(await value('password'), 'Tr0ub-Kestrel-93!');
    assert.ok(await p.ev(`!!document.querySelector('[data-field="password"] .r-d') && !!document.querySelector('[data-field="password"] .r-s')`));
    await p.click('[aria-label="Hide password"]');
    assert.equal(await value('password'), '••••••••••');
    await p.click('[data-field="password"] [aria-label="Copy password"]');
    await toast(p, 'Password copied');
    assert.equal(await p.ev('window.__clip'), 'Tr0ub-Kestrel-93!');
    await p.click('[data-field="username"] .value');
    await toast(p, 'Username copied');
    assert.equal(await p.ev('window.__clip'), 'quill@example.com');
    assert.equal(await p.ev(`document.querySelector('a.value').getAttribute('href')`), 'https://mail.example.com/');
    assert.equal(await p.ev(`[...document.querySelectorAll('#push a')].every((a) => a.rel === 'noopener noreferrer')`), true);
    await p.click('button', 'Large view');
    assert.equal(await p.ev('document.querySelectorAll(".cell").length'), 17);
    await p.click('[data-act="cancel"]');
    await noSheet(p);
    await back(p);
    await openItem(p, 'Otter Card');
    assert.equal(await value('number'), '•••• 4444');
    await p.click('[aria-label="Show card number"]');
    await p.click('[data-field="number"] [aria-label="Copy card number"]');
    assert.equal(await p.ev('window.__clip'), '5555555555554444');
    await back(p);
    await openItem(p, 'Heron Memo');
    assert.ok(!(await p.ev(DOM_TEXT)).includes('heron memo body'));
    await p.click('button', 'Show note');
    await p.has('The heron memo body text is private.');
    await back(p);
    await p.click('[aria-label="Copy combination for Badger Locker"]');
    await toast(p, 'Combination copied');
    assert.equal(await p.ev('window.__clip'), '31-07-45');
  });

  await step('favourite all six types', async () => {
    for (const item of Object.values(ITEMS)) {
      await openItem(p, item.title);
      await p.click('#star');
      await p.wait('document.getElementById("star").getAttribute("aria-pressed") === "true"');
      await back(p);
    }
    await p.has('Favourites');
    assert.equal(await p.ev('document.querySelectorAll("#main .row-main").length'), 12);
    await openItem(p, 'Heron Memo');
    await p.click('#star');
    await p.wait('document.getElementById("star").getAttribute("aria-pressed") === "false"');
    await back(p);
    assert.equal(await p.ev('document.querySelectorAll("#main .row-main").length'), 11);
  });

  await step('search and filter chips, "/" focuses search', async () => {
    await p.key('/', 191);
    assert.equal(await p.ev('document.activeElement.id'), 'search');
    for (const [query, title] of [['quill@', 'Zebra Mail'], ['harbour', 'Walrus Bank'], ['otter trust', 'Otter Card'],
      ['basement', 'Badger Locker'], ['heron', 'Heron Memo'], ['quarry', 'Lynx Contact']]) {
      await p.type('#search', query);
      assert.deepEqual(await titles(p), [title], query);
    }
    await p.type('#search', 'Tr0ub');
    await p.has('No matches for “Tr0ub”');
    await p.click('button', 'Clear search');
    for (const [filter, title] of [['login', 'Zebra Mail'], ['bank', 'Walrus Bank'], ['card', 'Otter Card'],
      ['safe', 'Badger Locker'], ['note', 'Heron Memo'], ['contact', 'Lynx Contact']]) {
      await p.click(`[data-filter="${filter}"]`);
      assert.deepEqual(await titles(p), [title]);
    }
    await p.click('[data-filter="all"]');
  });

  await step('generator tab and generator inside the form', async () => {
    await tab(p, 'generator');
    const out = () => p.ev('document.getElementById("gen-output").textContent');
    const first = await out();
    assert.equal(first.length, 20);
    await p.click('#gen-new');
    assert.notEqual(await out(), first);
    await p.click('#gen-copy');
    assert.equal(await p.ev('window.__clip'), await out());
    await p.ev(`(() => { const s = document.querySelector('input[type=range]'); s.value = '32'; s.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    assert.equal((await out()).length, 32);
    for (const label of ['Capital letters', 'Lowercase', 'Symbols']) await p.click(`[aria-label="${label}"]`);
    assert.match(await out(), /^\d{32}$/);
    assert.equal(await p.ev('document.querySelector(\'[aria-label="Digits"]\').disabled'), true);
    for (const label of ['Capital letters', 'Lowercase', 'Symbols']) await p.click(`[aria-label="${label}"]`);
    await p.click('button', 'Passphrase');
    assert.equal((await out()).split('-').length, 7);
    await p.has('About 77 bits');
    await p.click('button', 'Random');
    await tab(p, 'vault');
    await openItem(p, 'Zebra Mail');
    await p.click('#edit');
    await p.click('[data-generate="password"]');
    const made = await out();
    await p.click('#gen-use');
    await p.wait('document.querySelectorAll("#sheets .layer").length === 1');
    assert.equal(await p.ev('document.getElementById("f-password").value'), made);
    await p.click('[data-act="cancel"]');
    await p.click('#confirm-action');
    await noSheet(p);
    await back(p);
  });

  let backup;
  await step('export backup', async () => {
    await tab(p, 'settings');
    await p.has('No backup yet');
    await p.click('#export');
    await p.click('#export-seen');
    await toast(p, 'Backup saved. It opens with your current master password.');
    await p.has('Last backup:');
    await p.click('#export-copy');
    const copied = JSON.parse(await p.ev('window.__clip'));
    assert.equal(copied.format, 'iVault');
    for (let i = 0; i < 100 && !readdirSync(work).some((f) => f.endsWith('.ivault')); i++) await sleep(100);
    const name = readdirSync(work).find((f) => f.endsWith('.ivault'));
    assert.match(name, /^iVault-backup-\d{4}-\d{2}-\d{2}\.ivault$/);
    backup = path.join(work, name);
    const text = readFileSync(backup, 'utf8');
    assert.equal(JSON.parse(text).format, 'iVault');
    for (const s of SECRETS.concat(TITLES)) assert.ok(!text.includes(s), s);
  });

  await step('delete all six types', async () => {
    await tab(p, 'vault');
    for (const item of Object.values(ITEMS)) {
      await openItem(p, item.title);
      await p.click('#delete');
      await p.has('This can’t be undone');
      await p.click('#confirm-action');
      await noSheet(p);
      await toast(p, 'Item deleted');
      await p.wait('!document.querySelector("#push .detail")');
    }
    await p.has('Nothing in the box yet');
  });

  await step('import: wrong password, bad file, merge, replace', async () => {
    await addNote(p, 'Only Here');
    await startImport(p, backup, 'wrong wrong wrong');
    await p.has('That password doesn’t open this backup');
    await p.click('[data-act="cancel"]');
    await noSheet(p);
    const junk = path.join(work, 'junk.ivault');
    writeFileSync(junk, 'not a backup');
    await p.click('#import');
    await p.setFile(junk);
    await toast(p, 'This isn’t an iVault backup, or it’s damaged');
    await startImport(p, backup, PW);
    await p.click('#import-merge');
    await noSheet(p);
    await toast(p, 'Added 6 items');
    await tab(p, 'vault');
    assert.deepEqual(await titles(p), TITLES.concat('Only Here').sort());
    await startImport(p, backup, PW);
    await p.click('#import-replace');
    await p.click('#confirm-action');
    await noSheet(p);
    await tab(p, 'vault');
    assert.deepEqual(await titles(p), [...TITLES].sort());
  });

  await step('change master password', async () => {
    await tab(p, 'settings');
    await p.click('#change-password');
    await p.type('#cp-current', 'not the current one');
    await p.type('#cp-new', PW2);
    await p.type('#cp-again', PW2);
    await p.click('#cp-go');
    await p.has('Current password is wrong');
    await p.type('#cp-current', PW);
    await p.click('#cp-go');
    await p.has('older backups still open with the old password');
    await p.click('#cp-ok');
    await noSheet(p);
    await lockNow(p);
    await unlock(p, PW);
    await p.has('That password didn’t open the vault. Try again.');
    await unlock(p, PW2);
    await unlocked(p);
  });

  await step('the vault text holds no plaintext, and the page can store nothing', async () => {
    const text = await p.ev('IV.store.load()');
    assert.match(text, /^IVAULT1\.[0-9a-f]{12}\.0\.[A-Za-z0-9_-]+$/);
    const raw = text + Buffer.from(text.split('.')[3], 'base64url').toString('latin1');
    for (const s of SECRETS.concat(TITLES, PW, PW2, 'personal', 'Recovery code')) assert.ok(!raw.includes(s), `"${s}" found in the vault text`);
    assert.equal(await p.ev('(() => { try { localStorage.length; return "open"; } catch (e) { return e.name; } })()'), 'SecurityError');
    assert.deepEqual(p.log.requests.filter((u) => !/^(about|blob|data):/.test(u)), []);
    assert.deepEqual(await p.ev('window.__csp'), []);
    assert.deepEqual(p.log.errors, []);
  });
});

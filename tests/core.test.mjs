import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { loadApp } from './load.mjs';

const IV = loadApp();

beforeEach(() => {
  IV.vault.lock();
  IV.store.boot('');
});

const PW = 'violet harbor gentle anchor';
const PW2 = 'copper meadow silent lantern';
const code = (c) => (e) => e.code === c;
const login = (title, password = 'Zx9!kQ2#mB7$', more = {}) =>
  ({ type: 'login', title, fields: { username: 'u@example.com', password }, ...more });
const stored = () => IV.store.load();
const envelopeOf = (text) => IV.crypto.unpack(text).envelope;
/* The file holds what the page holds, as after a confirmed save. */
const saved = () => { IV.store.offer(); IV.store.confirm(); };
const flip = (b64) => { const b = Buffer.from(b64, 'base64'); b[0] ^= 1; return b.toString('base64'); };
/** Flips one bit at `offset` of the binary envelope inside a vault text. */
const bend = (text, offset) => {
  const parts = text.split('.'), b = Buffer.from(parts[3], 'base64url');
  b[offset < 0 ? b.length + offset : offset] ^= 1;
  return [...parts.slice(0, 3), b.toString('base64url')].join('.');
};
async function fresh(items = []) {
  await IV.vault.create(PW);
  for (const i of items) await IV.vault.save(i);
}

test('crypto round trip, NFKC, data key in memory, fresh IVs', async () => {
  const { envelope, key } = await IV.crypto.create('ｆｕｌｌｗｉｄｔｈ password', { a: 'é' });
  assert.equal(key.length, 32);
  const opened = await IV.crypto.open(IV.crypto.parse(IV.crypto.serialize(envelope)), 'fullwidth password');
  assert.deepEqual(opened.data, { a: 'é' });
  assert.deepEqual(opened.key, key);
  const a = IV.crypto.seal(envelope, key, { a: 1 });
  const b = IV.crypto.seal(envelope, key, { a: 1 });
  assert.notEqual(a.payload.iv, b.payload.iv);
  assert.notEqual(a.payload.data, b.payload.data);
  assert.equal(envelope.kdf.iterations, 1600000);
});

test('wrong password and tampering are rejected (backup file form)', async () => {
  await fresh([login('Mail')]);
  const good = IV.vault.exportBackup();
  const cases = [
    [(e) => { e.payload.data = flip(e.payload.data); }, 'CORRUPT'],
    [(e) => { e.payload.iv = flip(e.payload.iv); }, 'CORRUPT'],
    [(e) => { e.wrappedKey.iv = flip(e.wrappedKey.iv); }, 'WRONG_PASSWORD'],
    [(e) => { e.wrappedKey.data = flip(e.wrappedKey.data); }, 'WRONG_PASSWORD'],
    [(e) => { e.kdf.salt = flip(e.kdf.salt); }, 'WRONG_PASSWORD'],
    [(e) => { e.kdf.iterations = 1600001; }, 'WRONG_PASSWORD'],
    [(e) => { e.kdf.iterations = 599999; }, 'CORRUPT'],
    [(e) => { e.kdf.iterations = 5000001; }, 'CORRUPT'],
    [(e) => { e.kdf.iterations = '600000'; }, 'CORRUPT'],
    [(e) => { e.kdf.salt = Buffer.alloc(15).toString('base64'); }, 'CORRUPT'],
    [(e) => { e.payload.iv = Buffer.alloc(16).toString('base64'); }, 'CORRUPT'],
    [(e) => { e.kdf.hash = 'SHA-1'; }, 'UNSUPPORTED'],
    [(e) => { e.version = 2; }, 'UNSUPPORTED'],
    [(e) => { e.cipher = 'AES-128-GCM'; }, 'UNSUPPORTED'],
    [(e) => { delete e.payload; }, 'CORRUPT'],
  ];
  for (const [mutate, expected] of cases) {
    const e = JSON.parse(good);
    mutate(e);
    await assert.rejects(IV.vault.inspect(JSON.stringify(e), PW), code(expected), `${mutate} -> ${expected}`);
  }
  assert.deepEqual(await IV.vault.inspect(good, PW), { count: 1 });
});

test('the vault text: one URL-safe line, revisions bound, tampering and truncation rejected', async () => {
  await fresh([login('Mail')]);
  const good = stored();
  IV.vault.lock();
  assert.match(good, /^IVAULT1\.[0-9a-f]{12}\.0\.[A-Za-z0-9_-]+$/);
  await assert.rejects(IV.vault.unlock('not the password at all'), code('WRONG_PASSWORD'));
  const [magic, rev, base, body] = good.split('.');
  const cases = [
    [[magic, rev.replace(/.$/, (c) => (c === '0' ? '1' : '0')), base, body].join('.'), 'CORRUPT'],
    [[magic, rev, '0123456789ab', body].join('.'), 'CORRUPT'],
    [bend(good, -1), 'CORRUPT'], [bend(good, 81), 'CORRUPT'], [bend(good, 21), 'WRONG_PASSWORD'],
    [bend(good, 40), 'WRONG_PASSWORD'], [bend(good, 6), 'WRONG_PASSWORD'], [bend(good, 96), 'CORRUPT'],
    [bend(good, 0), 'UNSUPPORTED'], [good.slice(0, -1), 'CORRUPT'], [good.slice(0, -4), 'CORRUPT'],
    [good.slice(0, 200), 'CORRUPT'], [good.slice(0, 20), 'CORRUPT'], [good + 'AAAA', 'CORRUPT'],
    ['IVAULT2' + good.slice(7), 'UNSUPPORTED'],
  ];
  for (const [text, expected] of cases) {
    IV.store.forget();
    IV.store.put(text);
    await assert.rejects(IV.vault.unlock(PW), code(expected), `${text.slice(0, 40)} (${text.length}) -> ${expected}`);
    assert.equal(IV.vault.isUnlocked, false);
  }
  assert.equal(IV.store.boot(good), 'ok');
  await IV.vault.unlock(PW);
  assert.equal(IV.vault.list().length, 1);
});

test('boot: a damaged, cut or newer text is never treated as no vault', async () => {
  await fresh([login('Mail')]);
  const good = stored(), rev = good.split('.')[1];
  IV.vault.lock();
  assert.equal(IV.store.boot(''), 'none');
  assert.deepEqual([IV.store.load(), IV.store.base()], [null, '0']);
  for (const bad of ['x', 'IVAULT', good.slice(0, 3), good.slice(0, -100), good + '.', 'garbage']) {
    assert.equal(IV.store.boot(bad), 'damaged', bad.slice(0, 40));
    assert.equal(IV.store.load(), null);
  }
  assert.equal(IV.store.boot(good.slice(0, -100)), 'damaged');
  assert.equal(IV.store.base(), rev, 'a restore must be able to replace that file');
  assert.equal(IV.store.boot('IVAULT9' + good.slice(7)), 'newer');
  assert.equal(IV.store.boot(good), 'ok');
  assert.deepEqual([IV.store.base(), IV.store.dirty], [rev, false]);
});

test('revisions: dirty until confirmed, each change based on the confirmed one', async () => {
  await fresh();
  assert.equal(IV.store.dirty, true);
  const first = IV.store.offer();
  assert.equal(IV.store.asking, true);
  IV.store.confirm();
  assert.deepEqual([IV.store.dirty, IV.store.asking], [false, false]);
  await IV.vault.save(login('One'));
  const second = stored();
  await IV.vault.save(login('Two'));
  const third = stored();
  assert.deepEqual([second.split('.')[2], third.split('.')[2]], [first.split('.')[1], first.split('.')[1]]);
  assert.notEqual(second.split('.')[1], third.split('.')[1]);
  IV.store.offer();
  IV.store.giveUp();
  assert.equal(IV.store.dirty, true, 'not marked saved without a yes');
  saved();
  await IV.vault.save(login('Three'));
  assert.equal(stored().split('.')[2], third.split('.')[1]);
});

test('lock overwrites the data key bytes', async () => {
  const spy = IV.crypto.wipe;
  await fresh();
  const wiped = [];
  IV.crypto.wipe = (...a) => { wiped.push(...a); spy(...a); };
  IV.vault.lock();
  IV.crypto.wipe = spy;
  assert.equal(wiped.length, 1);
  assert.ok(wiped[0].length === 32 && wiped[0].every((x) => x === 0));
});

test('create enforces the password rule and refuses to overwrite', async () => {
  await assert.rejects(IV.vault.create('short'), code('WEAK_PASSWORD'));
  await assert.rejects(IV.vault.create('password1234'), code('WEAK_PASSWORD'));
  assert.equal(await IV.vault.exists(), false);
  await IV.vault.create(PW);
  await assert.rejects(IV.vault.create(PW2), code('VAULT_EXISTS'));
  assert.equal(await IV.vault.exists(), true);
});

test('CRUD returns copies, manages timestamps, validates', async () => {
  await fresh();
  const a = await IV.vault.save(login('Mail'));
  assert.ok(a.id && a.createdAt && a.secretChangedAt.password);
  a.fields.password = 'mutated';
  IV.vault.list()[0].title = 'mutated';
  assert.equal(IV.vault.get(a.id).fields.password, 'Zx9!kQ2#mB7$');
  assert.equal(IV.vault.get(a.id).title, 'Mail');
  const b = await IV.vault.save({ ...IV.vault.get(a.id), title: 'Mail 2' });
  assert.equal(b.secretChangedAt.password, a.secretChangedAt.password);
  assert.ok(b.updatedAt > a.updatedAt);
  await new Promise((r) => setTimeout(r, 5));
  const c = await IV.vault.save({ ...b, fields: { ...b.fields, password: 'New#Value99xy' } });
  assert.ok(c.secretChangedAt.password > a.secretChangedAt.password);
  await assert.rejects(IV.vault.save(login('  ')), (e) => e.code === 'INVALID' && !!e.details.errors.title);
  await assert.rejects(IV.vault.remove('nope'), code('NOT_FOUND'));
  await Promise.all([IV.vault.save(login('One')), IV.vault.save(login('Two'))]);
  await IV.vault.remove(c.id);
  IV.vault.lock();
  assert.throws(() => IV.vault.list(), code('LOCKED'));
  await IV.vault.unlock(PW);
  assert.deepEqual(IV.vault.list().map((i) => i.title).sort(), ['One', 'Two']);
});

test('the vault text holds no plaintext; preferences travel inside it', async () => {
  const demo = IV.demo.items();
  await fresh(demo);
  IV.vault.setPrefs({ theme: 'dark', autoLock: 0, lastBackup: 5, count: 14, title: 'Demo Visa' });
  const dump = stored();
  const strings = new Set([PW]);
  const walk = (v, key) => {
    // id/type/label keys are schema words, not user data
    if (typeof v === 'string') { if (v.length >= 4) strings.add(v); } else if (v && typeof v === 'object') {
      for (const [k, x] of Object.entries(v)) walk(x, k);
    }
  };
  walk(demo);
  assert.ok(strings.size > 60);
  // The blob is random base64, so decode it too: a clear-text copy would show up either way.
  const decoded = Buffer.from(dump.split('.')[3], 'base64url').toString('utf8');
  for (const s of strings) {
    const spaced = /[^A-Za-z0-9_-]/.test(s) || s.length >= 8; // short base64-like text can occur by chance
    if (spaced) assert.ok(!dump.includes(s), `found "${s}" in the vault text`);
    assert.ok(!decoded.includes(s), `found "${s}" in the decoded envelope`);
  }
  IV.vault.lock();
  assert.deepEqual(IV.vault.prefs(), { autoLock: 60000, theme: 'system', lastBackup: null }, 'defaults while locked');
  await IV.vault.unlock(PW);
  assert.deepEqual(IV.vault.prefs(), { autoLock: 0, theme: 'dark', lastBackup: 5 });
});

test('change password', async () => {
  await fresh([login('Mail')]);
  const before = envelopeOf(stored());
  await assert.rejects(IV.vault.changePassword('wrong wrong wrong', PW2), code('WRONG_PASSWORD'));
  await assert.rejects(IV.vault.changePassword(PW, 'abc'), code('WEAK_PASSWORD'));
  await IV.vault.changePassword(PW, PW2);
  const after = envelopeOf(stored());
  assert.notEqual(after.kdf.salt, before.kdf.salt);
  assert.notEqual(after.payload.iv, before.payload.iv);
  await IV.vault.save(login('Later'));
  IV.vault.lock();
  await assert.rejects(IV.vault.unlock(PW), code('WRONG_PASSWORD'));
  await IV.vault.unlock(PW2);
  assert.equal(IV.vault.list().length, 2);
});

test('changing the password replaces the data key', async () => {
  await fresh([login('Mail')]);
  const old = IV.crypto.unpack(stored());
  const oldKey = (await IV.crypto.open(old.envelope, PW, old)).key;
  await IV.vault.changePassword(PW, PW2);
  const next = IV.crypto.unpack(stored());
  const decrypt = async (raw, v) => crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: Buffer.from(v.envelope.payload.iv, 'base64'), tagLength: 128,
      additionalData: new TextEncoder().encode(JSON.stringify(['iVault', 1, 'vault-data', 'AES-256-GCM', v.rev, v.base])) },
    await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']), Buffer.from(v.envelope.payload.data, 'base64'));
  await decrypt(oldKey, old); // control: the parameters are right
  await assert.rejects(decrypt(oldKey, next));
  // The old header and wrapped key still unwrap with the old password, but open nothing new.
  await assert.rejects(IV.crypto.open({ ...next.envelope, kdf: old.envelope.kdf, wrappedKey: old.envelope.wrappedKey }, PW, next), code('CORRUPT'));
});

test('backup: inspect, merge, replace, restore to empty device, bad input', async () => {
  await fresh([login('Old name', undefined, { id: 'a' }), login('Only in backup', undefined, { id: 'b' })]);
  const backup = IV.vault.exportBackup();
  await IV.vault.save({ ...IV.vault.get('a'), title: 'Newer name' });
  await IV.vault.remove('b');
  await IV.vault.save(login('Only here', undefined, { id: 'c' }));
  assert.deepEqual(await IV.vault.inspect(backup, PW), { count: 2 });
  await assert.rejects(IV.vault.import(backup, 'wrong wrong wrong', 'merge'), code('WRONG_PASSWORD'));
  for (const bad of ['', 'not json', '{}', '[]', 'null', backup.slice(0, 80)]) {
    await assert.rejects(IV.vault.import(bad, PW, 'replace'), code('CORRUPT'), bad);
  }
  await assert.rejects(IV.vault.import(backup, PW, 'overwrite'), code('INVALID'));
  assert.equal(IV.vault.list().length, 2);

  assert.deepEqual(await IV.vault.import(backup, PW, 'merge'), { imported: 1, total: 3, added: 1, updated: 0, kept: 0 });
  assert.deepEqual(IV.vault.list().map((i) => i.title).sort(), ['Newer name', 'Only here', 'Only in backup']);

  // A newer copy in the backup wins.
  await IV.vault.save({ ...IV.vault.get('a'), title: 'Newest name' });
  const newer = IV.vault.exportBackup();
  await IV.vault.import(backup, PW, 'replace');
  assert.deepEqual(IV.vault.list().map((i) => i.title).sort(), ['Old name', 'Only in backup']);
  await IV.vault.import(newer, PW, 'merge');
  assert.equal(IV.vault.get('a').title, 'Newest name');

  // Replace keeps this vault's master password.
  await IV.vault.changePassword(PW, PW2);
  await IV.vault.import(backup, PW, 'replace');
  IV.vault.lock();
  await assert.rejects(IV.vault.import(backup, PW, 'replace'), code('LOCKED'));
  await IV.vault.unlock(PW2);

  await IV.vault.erase();
  assert.equal(await IV.vault.exists(), false);
  assert.equal(stored(), null);
  assert.deepEqual(await IV.vault.import(backup, PW, 'merge'), { imported: 2, total: 2 });
  assert.equal(IV.vault.isUnlocked, true);
  IV.vault.lock();
  await IV.vault.unlock(PW);
});

test('lock during save, unlock and queued work', async () => {
  await fresh();
  const before = stored();
  const first = assert.rejects(IV.vault.save(login('In flight')), code('LOCKED'));
  const second = assert.rejects(IV.vault.save(login('Queued')), code('LOCKED'));
  IV.vault.lock();
  await first;
  await second;
  assert.equal(stored(), before, 'nothing written after lock');
  assert.throws(() => IV.vault.list(), code('LOCKED'));
  await IV.vault.unlock(PW);
  await IV.vault.save(login('Kept'));
  IV.vault.lock();
  const unlocking = assert.rejects(IV.vault.unlock(PW), code('LOCKED'));
  await new Promise((r) => setImmediate(r));
  IV.vault.lock();
  await unlocking;
  assert.equal(IV.vault.isUnlocked, false);
  await IV.vault.unlock(PW);
  assert.deepEqual(IV.vault.list().map((i) => i.title), ['Kept']);
});

test('a change that cannot be kept leaves the vault text and memory intact', async () => {
  await fresh([login('Keep', undefined, { id: 'k' })]);
  const backup = IV.vault.exportBackup();
  const before = stored();
  const put = IV.store.put;
  IV.store.put = () => { throw new IV.Error('STORAGE'); };
  try {
    await assert.rejects(IV.vault.save(login('Lost')), code('STORAGE'));
    await assert.rejects(IV.vault.remove('k'), code('STORAGE'));
    await assert.rejects(IV.vault.changePassword(PW, PW2), code('STORAGE'));
    await assert.rejects(IV.vault.import(backup, PW, 'replace'), code('STORAGE'));
  } finally { IV.store.put = put; }
  assert.equal(stored(), before);
  assert.deepEqual(IV.vault.list().map((i) => i.title), ['Keep']);
  await IV.vault.save(login('After'));
  assert.equal(IV.vault.list().length, 2);
});

test('a change made elsewhere is not overwritten', async () => {
  await fresh();
  IV.store.put(stored() + ' ');
  await assert.rejects(IV.vault.save(login('Stale')), code('CONFLICT'));
  assert.equal(IV.vault.list().length, 0);
});

test('a restore takes a dated copy of the vault as well as a backup file', async () => {
  await fresh([login('Mail')]);
  const previous = stored();
  await IV.vault.erase();
  assert.deepEqual(await IV.vault.inspect(previous + '\n', PW), { count: 1 });
  assert.deepEqual(await IV.vault.import(previous, PW, 'merge'), { imported: 1, total: 1 });
  const block = Buffer.from(`<script type="application/json">${previous}</script>`).toString('base64');
  assert.deepEqual(await IV.vault.inspect(block, PW), { count: 1 });
});

test('search never matches secrets or hidden fields', () => {
  const items = IV.demo.items();
  const secrets = [];
  for (const i of items) {
    for (const d of IV.model.type(i.type).fields) {
      if ((d.kind === 'secret' || d.mask) && i.fields[d.key]) secrets.push(i.fields[d.key]);
    }
    for (const c of i.custom) if (c.hidden) secrets.push(c.value);
  }
  assert.ok(secrets.length > 15);
  const only = (fields, custom) => [IV.model.normalise({ id: 'x', type: 'login', title: 'T', fields, custom })];
  for (const s of secrets) assert.equal(IV.model.search(items, s).length, 0, s);
  assert.equal(IV.model.search(only({ password: 'hunter2' }), 'hunter').length, 0);
  assert.equal(IV.model.search(only({}, [{ label: 'Recovery', value: 'zzz', hidden: true }]), 'zzz').length, 0);
  assert.equal(IV.model.search(items, 'bank of nowhere', 'card')[0].title, 'Demo Visa');
  assert.equal(IV.model.search(items, 'SHOPPING')[0].title, 'Pretend Books');
  assert.equal(IV.model.search(items, '', 'contact').length, 2);
});

test('model helpers', () => {
  const m = IV.model;
  assert.ok(m.luhn('4242 4242 4242 4242') && m.luhn('378282246310005'));
  assert.ok(!m.luhn('4242424242424241') && !m.luhn('abc') && !m.luhn(''));
  const card = { type: 'card', title: 'C', fields: { number: '4242424242424241', expiry: '13/29' } };
  const v = m.validate(card);
  assert.equal(v.errors.expiry, 'Enter a month and year, like 08/29');
  assert.ok(v.warnings.number);
  card.fields.expiry = '08/29';
  assert.equal(m.validate(card).ok, true);
  assert.deepEqual(m.groupCardNumber('4242424242424242'), ['4242', '4242', '4242', '4242']);
  assert.deepEqual(m.groupCardNumber('378282246310005'), ['3782', '822463', '10005']);
  assert.deepEqual(m.groupIban('gb82 west 1234'), ['GB82', 'WEST', '1234']);
  assert.equal(m.safeUrl('example.com'), 'https://example.com/');
  assert.equal(m.safeUrl('example.com:8080/a'), 'https://example.com:8080/a');
  assert.equal(m.safeUrl('http://example.com'), 'http://example.com/');
  for (const bad of ['javascript:alert(1)', 'JavaScript:1', 'data:text/html,x', 'file:///c:/x', 'ftp://example.com',
    'https://a:b@example.com', 'two words', 'nodot', '']) assert.equal(m.safeUrl(bad), null, bad);
  assert.equal(m.mapsUrl('1 Example St & Co'), 'https://maps.apple.com/?q=1%20Example%20St%20%26%20Co');
  const items = IV.demo.items();
  const sub = (t) => m.subtitle(items.find((i) => i.title === t));
  assert.equal(sub('Demo Visa'), 'Bank of Nowhere •••• 4242');
  assert.equal(sub('Spare key'), 'Note');
  assert.equal(sub('Everyday account'), 'Bank of Nowhere •••• 6789');
  assert.equal(new Set(items.map((i) => i.type)).size, 6);
  assert.equal(items.length, 14);
  for (const i of items) assert.deepEqual(m.validate(i), { ok: true, errors: {}, warnings: {} }, i.title);
});

test('generator classes, entropy and uniformity', () => {
  const g = IV.generate;
  for (let n = 0; n < 300; n++) {
    const { value } = g.password({ length: 8 });
    assert.equal(value.length, 8);
    for (const re of [/[A-Z]/, /[a-z]/, /\d/, /[^A-Za-z0-9]/]) assert.match(value, re);
  }
  assert.doesNotMatch(g.password({ length: 64, skipLookalikes: true }).value, /[l1IO0]/);
  assert.match(g.password({ upper: false, lower: false, symbols: false }).value, /^\d{20}$/);
  assert.ok(Math.abs(g.password({ upper: false, lower: false, symbols: false, length: 10 }).bits - 10 * Math.log2(10)) < 1e-9);
  const poolSize = Object.values(g.sets).join('').length;
  const full = g.password({ length: 8 }).bits;
  assert.ok(full < 8 * Math.log2(poolSize) && full > 45);
  assert.throws(() => g.password({ upper: false, lower: false, digits: false, symbols: false }), code('INVALID'));
  assert.throws(() => g.password({ length: 7 }), code('INVALID'));
  const counts = new Array(10).fill(0);
  for (let n = 0; n < 100000; n++) counts[g.randomInt(10)]++;
  for (const c of counts) assert.ok(Math.abs(c - 10000) < 600, String(counts)); // > 6 sigma
  const p = g.passphrase();
  assert.equal(p.value.split('-').length, 7);
  assert.equal(p.bits, 77);
  const q = g.passphrase({ words: 4, separator: ' ', capitalise: true, digit: true });
  assert.match(q.value, /^([A-Z][a-z]+\d? ){3}[A-Z][a-z]+\d?$/);
  assert.equal(q.value.replace(/\D/g, '').length, 1);
  assert.ok(Math.abs(q.bits - (44 + Math.log2(10) + 2)) < 1e-9);
});

test('typed strength', () => {
  const s = (v) => IV.generate.strength(v);
  assert.equal(s('').score, 0);
  for (const weak of ['password1234', 'qwertyuiop12', 'abcabcabcabc', 'Passw0rd!', 'aaaaaaaaaaaa']) {
    assert.equal(s(weak).label, 'Weak', weak);
  }
  assert.equal(s('mountain42').label, 'Weak');
  assert.equal(s(PW).label, 'Strong');
  assert.equal(s('property violet liberty anchor').label, 'Strong');
});

test('word list', () => {
  const w = IV.wordlist;
  assert.equal(w.length, 2048);
  assert.equal(new Set(w).size, 2048);
  assert.ok(w.every((x) => /^[a-z]{3,8}$/.test(x)));
});

test('audit', () => {
  const r = IV.audit.run(IV.demo.items());
  const titles = (a) => a.map((x) => x.title).sort();
  assert.deepEqual(titles(r.weak), ['Pretend Books', 'Savings pot']);
  assert.equal(r.reused.length, 1);
  assert.deepEqual(titles(r.reused[0].entries), ['Fictional Forum', 'Imaginary Streaming']);
  assert.deepEqual(titles(r.old), ['Pretend Books', 'Sample Utility Co', 'Savings pot']);
  assert.equal(r.checked, 7);
  assert.equal(r.attention, 5);
  assert.ok(!JSON.stringify(r).includes('Maple-Teapot'));
});

test('a later lock() does not cancel an erase', async () => {
  await fresh();
  const erasing = IV.vault.erase();
  IV.vault.lock();
  await erasing;
  assert.equal(await IV.vault.exists(), false);
});

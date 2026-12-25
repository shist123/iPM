// Core tests for review round 2. IVAULT_ROOT points at another tree to show they fail on older code.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { loadApp, base } from './load.mjs';

const IV = loadApp();
const PW = 'violet harbor gentle anchor';
beforeEach(() => {
  IV.vault.lock();
  IV.store.boot('');
});
const code = (c) => (e) => e.code === c;
const login = (id, password, more = {}) => ({ id, type: 'login', title: 'Item ' + id, fields: { username: 'u', password }, ...more });
const note = (id, body) => ({ id, type: 'note', title: 'N' + id, fields: { body } });
const backupOf = async (items) => IV.crypto.serialize((await IV.crypto.create(PW, { items })).envelope);
const with_ = (changes) => ({ ...IV.vault.get('a'), fields: { ...IV.vault.get('a').fields, ...changes } });

test('R3 replaced passwords are kept (last 5), encrypted, clearable, and survive export and import', async () => {
  await IV.vault.create(PW);
  await IV.vault.save(login('a', 'First-Pass-000!'));
  for (let i = 1; i <= 7; i++) await IV.vault.save(with_({ password: 'Next-Pass-00' + i + '!' }));
  const past = IV.vault.get('a').history.password;
  assert.deepEqual(past.map((e) => e.value), [6, 5, 4, 3, 2].map((i) => 'Next-Pass-00' + i + '!'));
  assert.ok(past.every((e) => Number.isFinite(e.at)));
  await IV.vault.save(with_({ username: 'other' }));
  assert.equal(IV.vault.get('a').history.password.length, 5);
  assert.equal(IV.model.search(IV.vault.list(), 'Next-Pass-006').length, 0);
  assert.ok(!(IV.store.load() + Buffer.from(IV.store.load().split('.')[3], 'base64url').toString('latin1')).includes('Next-Pass'));
  const backup = IV.vault.exportBackup();
  await IV.vault.clearHistory('a');
  assert.deepEqual(IV.vault.get('a').history, {});
  await IV.vault.import(backup, PW, 'replace');
  assert.equal(IV.vault.get('a').history.password.length, 5);
  // Bank online password too; history never reaches Security's findings.
  await IV.vault.save({ id: 'b', type: 'bank', title: 'B', fields: { onlinePassword: 'qwerty12345' } });
  await IV.vault.save({ ...IV.vault.get('b'), fields: { onlinePassword: 'Zx9!kQ2#mB7$pL4&' } });
  assert.equal(IV.vault.get('b').history.onlinePassword[0].value, 'qwerty12345');
  assert.ok(!IV.audit.run(IV.vault.list()).weak.some((w) => w.id === 'b'));
  assert.deepEqual(IV.model.normalise({ type: 'login', history: { password: [{ value: 5 }, null, { value: 'x', at: 1 }], junk: [] } }).history,
    { password: [{ value: 'x', at: Date.UTC(2000, 0, 1) }] });
});

test('R5 a believable newer item wins, is counted, and keeps the overwritten password', async () => {
  await IV.vault.create(PW);
  await IV.vault.save(login('a', 'Mine-Password-1!'));
  const soon = Date.now() + 2000;
  const backup = await backupOf([
    login('a', 'Theirs-Password-2!', { createdAt: soon, updatedAt: soon }),
    login('n', 'New-Password-3!', { createdAt: Date.now() + 1e11, updatedAt: Date.now() + 1e11 }),
  ]);
  const result = await IV.vault.import(backup, PW, 'merge');
  assert.deepEqual([result.added, result.updated, result.kept], [1, 1, 0]);
  for (const item of IV.vault.list()) assert.ok(item.updatedAt <= Date.now(), 'future time kept');
  assert.equal(IV.vault.get('a').fields.password, 'Theirs-Password-2!');
  assert.equal(IV.vault.get('a').history.password[0].value, 'Mine-Password-1!');
  const again = await IV.vault.import(backup, PW, 'merge');
  assert.deepEqual([again.added, again.updated, again.kept, again.imported], [0, 0, 0, 0]);
});

test('R3.1 an item dated in the future never overwrites: kept as a separate copy, only once', async () => {
  await IV.vault.create(PW);
  const title = 'T'.repeat(200);
  await IV.vault.save({ id: 'c', type: 'card', title, fields: { pin: '1111', notes: 'my notes' } });
  const future = Date.now() + 1e11;
  const backup = await backupOf([{ id: 'c', type: 'card', title, fields: { pin: '9999' }, createdAt: 1, updatedAt: future }]);
  const result = await IV.vault.import(backup, PW, 'merge');
  assert.deepEqual([result.added, result.updated, result.kept], [0, 0, 1]);
  assert.deepEqual([IV.vault.get('c').fields.pin, IV.vault.get('c').fields.notes], ['1111', 'my notes']);
  const other = IV.vault.list().find((i) => i.id !== 'c');
  assert.equal(other.fields.pin, '9999');
  assert.ok(other.title.endsWith(' (from backup)') && other.title.length === 200, other.title);
  assert.equal((await IV.vault.import(backup, PW, 'merge')).imported, 0);
  await IV.vault.save({ ...other, title: 'Renamed' });
  assert.equal((await IV.vault.import(backup, PW, 'merge')).imported, 0);
  assert.equal(IV.vault.list().length, 2);
});

test('R3.3 this device\'s previous passwords outrank the backup\'s, and no date is unprintable', async () => {
  await IV.vault.create(PW);
  await IV.vault.save(login('a', 'Real-Password-0!'));
  for (let i = 1; i <= 4; i++) await IV.vault.save(with_({ password: 'Real-Password-' + i + '!' }));
  const soon = Date.now() + 2000;
  const junk = [1, 2, 3, 4, 5].map((i) => ({ value: 'junk' + i, at: i === 1 ? 1e20 : i === 2 ? -1e20 : soon }));
  await IV.vault.import(await backupOf([login('a', 'Their-Password!', { updatedAt: soon, history: { password: junk } }),
    login('z', 'x', { createdAt: -1e20, updatedAt: 1e20, secretChangedAt: { password: 1e20 }, history: { password: junk } })]), PW, 'merge');
  const past = IV.vault.get('a').history.password.map((e) => e.value);
  assert.deepEqual(past, [4, 3, 2, 1, 0].map((i) => 'Real-Password-' + i + '!'));
  for (const item of IV.vault.list()) {
    const times = [item.createdAt, item.updatedAt, ...Object.values(item.secretChangedAt), ...(item.history.password || []).map((e) => e.at)];
    for (const t of times.filter((x) => x !== undefined)) assert.ok(t >= Date.UTC(2000, 0, 1) && t <= Date.now(), 'bad time ' + t);
  }
});

test('R3.4 node --test tests/ runs every test file', () => {
  const index = readFileSync(new URL('tests/index.js', base), 'utf8');
  for (const file of readdirSync(new URL('./', import.meta.url)).filter((f) => f.endsWith('.test.mjs'))) {
    assert.ok(index.includes(file), file + ' is not run');
  }
});

test('R6 a vault can never outgrow what its own backup import accepts', async () => {
  const body = 'x'.repeat(20000);
  const items = Array.from({ length: 397 }, (_, i) => note('n' + i, body));
  await IV.vault.import(await backupOf(items), PW, 'merge');
  let error = null;
  for (let i = 0; i < 6 && !error; i++) await IV.vault.save(note('extra' + i, body)).catch((e) => { error = e; });
  assert.equal(error && error.code, 'LIMIT');
  const text = IV.vault.exportBackup();
  assert.ok(text.length <= IV.vault.MAX_BACKUP_BYTES, 'export fits the import limit');
  await IV.vault.erase();
  assert.equal((await IV.vault.import(text, PW, 'merge')).total, IV.vault.list().length);
});

test('R11 fields, entries and item count are capped on save and import, without truncation', async () => {
  await IV.vault.create(PW);
  const big = 'y'.repeat(20001);
  const rejects = (item, key) => assert.rejects(IV.vault.save(item), (e) => e.code === 'INVALID' && !!e.details.errors[key], key);
  await rejects(note('a', big), 'body');
  await rejects({ ...note('a', ''), title: 't'.repeat(201) }, 'title');
  await rejects(login('a', 'p'.repeat(1001)), 'password');
  await rejects({ ...note('a', ''), tags: Array.from({ length: 31 }, (_, i) => 't' + i) }, 'tags');
  await rejects({ ...note('a', ''), custom: Array.from({ length: 31 }, () => ({ label: 'l', value: 'v' })) }, 'custom');
  await rejects({ type: 'contact', title: 'c', fields: { phones: Array(21).fill('1') } }, 'phones');
  await IV.vault.save(note('ok', 'y'.repeat(20000)));
  assert.equal(IV.vault.get('ok').fields.body.length, 20000);
  await assert.rejects(IV.vault.import(await backupOf([note('a', big)]), PW, 'merge'), code('LIMIT'));
  const many = Array.from({ length: 2001 }, (_, i) => note('m' + i, ''));
  await assert.rejects(IV.vault.import(await backupOf(many), PW, 'replace'), code('LIMIT'));
  assert.equal(IV.vault.list().length, 1);
});

test('R11 strength() reads a bounded amount of a huge value', () => {
  const t = performance.now();
  IV.generate.strength('ab'.repeat(150000) + '!');
  assert.ok(performance.now() - t < 150, 'took ' + Math.round(performance.now() - t) + ' ms');
});

test('R1 an edited sample is no longer a sample', async () => {
  await IV.vault.create(PW);
  const demo = IV.demo.items()[0];
  await IV.vault.save(demo);
  assert.equal(IV.model.isSample(IV.vault.get(demo.id)), true);
  await IV.vault.save({ ...IV.vault.get(demo.id), title: 'Now mine' });
  assert.equal(IV.model.isSample(IV.vault.get(demo.id)), false);
});

test('gap: the payload is padded to 4096-byte steps', async () => {
  const size = async (n) => Buffer.from((await IV.crypto.create(PW, { s: 'a'.repeat(n) })).envelope.payload.data, 'base64').length;
  assert.equal(await size(1), 4096 + 16);
  assert.equal(await size(3000), 4096 + 16);
  assert.equal(await size(5000), 8192 + 16);
});

test('gap: every wrap uses a fresh random IV and salt', async () => {
  const a = (await IV.crypto.create(PW, {})).envelope, b = (await IV.crypto.create(PW, {})).envelope;
  assert.notEqual(a.wrappedKey.iv, b.wrappedKey.iv);
  assert.notEqual(a.kdf.salt, b.kdf.salt);
  assert.notEqual(a.wrappedKey.data, b.wrappedKey.data);
});

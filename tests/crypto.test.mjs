// Every primitive the page uses, against published vectors and against node:crypto.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, createHmac, createCipheriv, createDecipheriv, pbkdf2Sync, randomBytes, randomInt, webcrypto } from 'node:crypto';
import { loadApp } from './load.mjs';

const IV = loadApp();
const hex = (b) => Buffer.from(b).toString('hex');
const bytes = (h) => new Uint8Array(Buffer.from(h, 'hex'));
const plain = (b) => new Uint8Array(b); // noble takes Uint8Array, not Buffer views of a pool
const PW = 'violet harbor gentle anchor';

test('PBKDF2: published vectors (RFC 7914 section 11)', () => {
  assert.equal(hex(IV.crypto.pbkdf2(plain(Buffer.from('passwd')), plain(Buffer.from('salt')), 1)),
    '55ac046e56e3089fec1691c22544b605f94185216dde0465e68b9d57c20dacbc');
  assert.equal(hex(IV.crypto.pbkdf2(plain(Buffer.from('Password')), plain(Buffer.from('NaCl')), 80000)),
    '4ddcd8f60b98be21830cee5ef22701f9641a4418d04c0414aeff08876b34ab56');
});

test('PBKDF2: random inputs match node:crypto, including passwords longer than one block', () => {
  for (const length of [0, 1, 31, 63, 64, 65, 129, 500]) {
    for (let i = 0; i < 4; i++) {
      const password = plain(randomBytes(length)), salt = plain(randomBytes(randomInt(1, 100))), rounds = randomInt(1, 300);
      assert.equal(hex(IV.crypto.pbkdf2(password, salt, rounds)), hex(pbkdf2Sync(password, salt, rounds, 32, 'sha256')), `${length}/${rounds}`);
    }
  }
});

test('SHA-256 and HMAC: vectors (FIPS 180, RFC 4231) and node:crypto', () => {
  const { sha256, hmac } = IV.noble;
  assert.equal(hex(sha256(new Uint8Array(0))), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  assert.equal(hex(sha256(plain(Buffer.from('abc')))), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  assert.equal(hex(hmac(sha256, plain(Buffer.from('Jefe')), plain(Buffer.from('what do ya want for nothing?')))),
    '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843');
  for (let i = 0; i < 200; i++) {
    const data = plain(randomBytes(randomInt(0, 300))), key = plain(randomBytes(randomInt(1, 150)));
    assert.equal(hex(sha256(data)), createHash('sha256').update(data).digest('hex'));
    assert.equal(hex(hmac(sha256, key, data)), createHmac('sha256', key).update(data).digest('hex'));
  }
});

const nodeSeal = (key, iv, aad, data) => {
  const c = createCipheriv('aes-256-gcm', key, iv);
  c.setAAD(aad);
  return Buffer.concat([c.update(data), c.final(), c.getAuthTag()]);
};
const nodeOpen = (key, iv, aad, sealed) => {
  const d = createDecipheriv('aes-256-gcm', key, iv);
  d.setAAD(aad);
  d.setAuthTag(sealed.subarray(sealed.length - 16));
  return Buffer.concat([d.update(sealed.subarray(0, sealed.length - 16)), d.final()]);
};

test('AES-256-GCM: published vectors (McGrew and Viega, test cases 13, 14, 16)', () => {
  const { gcm } = IV.noble;
  const zero = new Uint8Array(32), iv0 = new Uint8Array(12);
  assert.equal(hex(gcm(zero, iv0).encrypt(new Uint8Array(0))), '530f8afbc74536b9a963b4f1c4cb738b');
  assert.equal(hex(gcm(zero, iv0).encrypt(new Uint8Array(16))), 'cea7403d4d606b6e074ec5d3baf39d18d0d1c8a799996bf0265b98b5d48ab919');
  const key = bytes('feffe9928665731c6d6a8f9467308308feffe9928665731c6d6a8f9467308308');
  const iv = bytes('cafebabefacedbaddecaf888');
  const aad = bytes('feedfacedeadbeeffeedfacedeadbeefabaddad2');
  const p = bytes('d9313225f88406e5a55909c5aff5269a86a7a9531534f7da2e4c303d8a318a721c3c0c95956809532fcf0e2449a6b525b16aedf5aa0de657ba637b39');
  assert.equal(hex(gcm(key, iv, aad).encrypt(p)), '522dc1f099567d07f47f37a32a84427d643a8cdcbfe5c0c97598a2bd2555d1aa' +
    '8cb08e48590dbb3da7b08b1056828838c5f61e6393ba7a0abcc9f66276fc6ece0f4e1768cddf8853bb2d551b');
});

test('AES-256-GCM: random inputs match node:crypto in both directions, and tampering fails', () => {
  const { gcm } = IV.noble;
  for (let i = 0; i < 120; i++) {
    const key = plain(randomBytes(32)), iv = plain(randomBytes(12)), aad = plain(randomBytes(randomInt(0, 80)));
    const data = plain(randomBytes(randomInt(0, i < 110 ? 600 : 70000)));
    const ours = gcm(key, iv, aad).encrypt(data);
    assert.equal(hex(ours), hex(nodeSeal(key, iv, aad, data)));
    assert.equal(hex(nodeOpen(key, iv, aad, Buffer.from(ours))), hex(data));
    assert.equal(hex(gcm(key, iv, aad).decrypt(plain(nodeSeal(key, iv, aad, data)))), hex(data));
    for (const [k, n, a, c] of [[key, iv, aad, ours], [key, iv, aad.length ? aad : new Uint8Array(1), ours]].slice(0, 1)) {
      const bent = c.slice();
      bent[randomInt(0, bent.length)] ^= 1 << randomInt(0, 8);
      assert.throws(() => gcm(k, n, a).decrypt(bent));
      assert.throws(() => gcm(k, n, plain(Buffer.concat([a, Buffer.from([0])]))).decrypt(c));
      assert.throws(() => gcm(plain(randomBytes(32)), n, a).decrypt(c));
      assert.throws(() => gcm(k, plain(randomBytes(12)), a).decrypt(c));
      assert.throws(() => gcm(k, n, a).decrypt(c.slice(0, -1)));
    }
  }
});

/* The hosted app made envelopes with WebCrypto at 600,000 iterations. These are built the same way. */
async function oldBackup(password, data) {
  const s = webcrypto.subtle, enc = new TextEncoder();
  const b64 = (b) => Buffer.from(b).toString('base64');
  const salt = webcrypto.getRandomValues(new Uint8Array(16));
  const kdf = { name: 'PBKDF2', hash: 'SHA-256', iterations: 600000, salt: b64(salt) };
  const base = await s.importKey('raw', enc.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
  const kek = await s.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 }, base,
    { name: 'AES-GCM', length: 256 }, false, ['wrapKey', 'unwrapKey']);
  const key = await s.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt']);
  const aad = (list) => enc.encode(JSON.stringify(list));
  const wIv = webcrypto.getRandomValues(new Uint8Array(12)), pIv = webcrypto.getRandomValues(new Uint8Array(12));
  const wrapped = await s.wrapKey('raw', key, kek, { name: 'AES-GCM', iv: wIv, tagLength: 128,
    additionalData: aad(['iVault', 1, 'wrap-key', 'AES-256-GCM', kdf.name, kdf.hash, kdf.iterations, kdf.salt]) });
  const json = enc.encode(JSON.stringify(data));
  const padded = new Uint8Array(Math.ceil((json.length + 1) / 4096) * 4096).fill(32);
  padded.set(json);
  const payload = await s.encrypt({ name: 'AES-GCM', iv: pIv, tagLength: 128, additionalData: aad(['iVault', 1, 'vault-data', 'AES-256-GCM']) }, key, padded);
  return JSON.stringify({ format: 'iVault', version: 1, cipher: 'AES-256-GCM', kdf,
    wrappedKey: { iv: b64(wIv), data: b64(wrapped) }, payload: { iv: b64(pIv), data: b64(payload) } });
}

test('a backup made by the hosted version still opens and restores', async () => {
  const item = { id: 'a', type: 'login', title: 'Old mail', fields: { username: 'u', password: 'Old-Pass-123!' } };
  const file = await oldBackup('pässword of the old vault', { items: [item] });
  IV.store.boot('');
  assert.deepEqual(await IV.vault.inspect(file, 'pässword of the old vault'), { count: 1 });
  await assert.rejects(IV.vault.inspect(file, 'another password entirely'), (e) => e.code === 'WRONG_PASSWORD');
  await IV.vault.import(file, 'pässword of the old vault', 'merge');
  assert.equal(IV.vault.get('a').title, 'Old mail');
  assert.equal(IV.crypto.unpack(IV.store.load()).envelope.kdf.iterations, 600000, 'an old vault keeps its own count');
  IV.vault.lock();
  await IV.vault.unlock('pässword of the old vault');
});

test('envelopes made here open with node:crypto', async () => {
  const { envelope } = await IV.crypto.create(PW, { hello: 'world' });
  const from = (t) => Buffer.from(t, 'base64');
  const aad = (list) => Buffer.from(JSON.stringify(list));
  const sealed = (o) => [from(o.iv), from(o.data)];
  const k = envelope.kdf;
  const kek = pbkdf2Sync(PW, from(k.salt), k.iterations, 32, 'sha256');
  const [wIv, wData] = sealed(envelope.wrappedKey);
  const key = nodeOpen(kek, wIv, aad(['iVault', 1, 'wrap-key', 'AES-256-GCM', k.name, k.hash, k.iterations, k.salt]), wData);
  const [pIv, pData] = sealed(envelope.payload);
  assert.deepEqual(JSON.parse(nodeOpen(key, pIv, aad(['iVault', 1, 'vault-data', 'AES-256-GCM']), pData)), { hello: 'world' });
});

/* iVault crypto: PBKDF2-SHA256 key-encryption key wrapping a random AES-256-GCM data key.
   The page is a data: URL with no WebCrypto, so AES-GCM, SHA-256 and HMAC come from the vendored
   @noble libraries. Only the PBKDF2 inner loop is written here (it is about twice as fast). */
(function () {
  'use strict';
  const IV = globalThis.IV = globalThis.IV || {};

  /** Typed error. `code` is stable; `details` is optional extra data. */
  class IVError extends Error {
    constructor(code, message, details) {
      super(message || code);
      this.name = 'IVError';
      this.code = code;
      if (details !== undefined) this.details = details;
    }
  }
  IV.Error = IVError;

  const FORMAT = 'iVault';
  const VERSION = 1;
  /* For new vaults: about 0.85 s on the owner's iPhone. Older files used 600,000. */
  const ITERATIONS = 1600000;
  const MIN_ITERATIONS = 600000;
  const MAX_ITERATIONS = 5000000;
  const PAD = 4096;
  const TEXT_PREFIX = 'IVAULT1';
  const HEADER = 1 + 4 + 16 + 12 + 48 + 12 + 4;
  const enc = new TextEncoder();

  function random(n) {
    const c = globalThis.crypto;
    if (!c || !c.getRandomValues) throw new IVError('NO_CRYPTO');
    return c.getRandomValues(new Uint8Array(n));
  }
  const wipe = (...arrays) => { for (const a of arrays) if (a) a.fill(0); };

  function toB64(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return btoa(s);
  }
  function fromB64(text) {
    if (typeof text !== 'string' || text.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(text)) {
      throw new IVError('CORRUPT', 'Bad base64');
    }
    const s = atob(text);
    const out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }

  /* ---- PBKDF2-HMAC-SHA256, one 32-byte block ---- */
  const K = new Int32Array([0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
  const W = new Int32Array(64);

  /* One SHA-256 compression: state S plus 16-word block B, written to out. */
  function compress(S, B, out) {
    for (let i = 0; i < 16; i++) W[i] = B[i];
    for (let i = 16; i < 64; i++) {
      const x = W[i - 15], y = W[i - 2];
      W[i] = (W[i - 16] + W[i - 7] + ((x >>> 7 | x << 25) ^ (x >>> 18 | x << 14) ^ (x >>> 3)) +
        ((y >>> 17 | y << 15) ^ (y >>> 19 | y << 13) ^ (y >>> 10))) | 0;
    }
    let a = S[0], b = S[1], c = S[2], d = S[3], e = S[4], f = S[5], g = S[6], h = S[7];
    for (let i = 0; i < 64; i++) {
      const t1 = (h + ((e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7)) + ((e & f) ^ (~e & g)) + K[i] + W[i]) | 0;
      const t2 = (((a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    out[0] = S[0] + a; out[1] = S[1] + b; out[2] = S[2] + c; out[3] = S[3] + d;
    out[4] = S[4] + e; out[5] = S[5] + f; out[6] = S[6] + g; out[7] = S[7] + h;
  }

  const words = (bytes) => {
    const v = new DataView(bytes.buffer, bytes.byteOffset), w = new Int32Array(bytes.length / 4);
    for (let i = 0; i < w.length; i++) w[i] = v.getInt32(i * 4);
    return w;
  };

  /** @returns {Uint8Array} 32 bytes */
  function pbkdf2(password, salt, rounds) {
    const { sha256, hmac } = IV.noble;
    const start = new Int32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
    const pad = new Uint8Array(64);
    pad.set(password.length > 64 ? sha256(password) : password);
    const k = words(pad);
    const inner = new Int32Array(8), outer = new Int32Array(8);
    compress(start, k.map((x) => x ^ 0x36363636), inner);
    compress(start, k.map((x) => x ^ 0x5c5c5c5c), outer);
    const first = new Uint8Array(salt.length + 4);
    first.set(salt);
    first[salt.length + 3] = 1;
    const u1 = hmac(sha256, password, first);
    const u = words(u1), t = u.slice(), block = new Int32Array(16);
    block[8] = 0x80000000;
    block[15] = 768;
    for (let n = 1; n < rounds; n++) {
      block.set(u);
      compress(inner, block, u);
      block.set(u);
      compress(outer, block, u);
      for (let i = 0; i < 8; i++) t[i] ^= u[i];
    }
    const out = new Uint8Array(32), view = new DataView(out.buffer);
    for (let i = 0; i < 8; i++) view.setInt32(i * 4, t[i]);
    wipe(pad, k, inner, outer, u1, u, t, block, W);
    return out;
  }

  /* Lets "Unlocking" paint before the key derivation blocks the page. */
  const paint = () => new Promise((resolve) => {
    if (!globalThis.requestAnimationFrame) { setTimeout(resolve, 0); return; }
    requestAnimationFrame(() => setTimeout(resolve, 0));
    setTimeout(resolve, 100); // a hidden page gets no frames
  });

  const wrapAad = (kdf) => enc.encode(JSON.stringify(
    [FORMAT, VERSION, 'wrap-key', 'AES-256-GCM', kdf.name, kdf.hash, kdf.iterations, kdf.salt]));
  /* A vault text also binds its two revisions; a backup file (ctx null) does not. */
  const dataAad = (ctx) => enc.encode(JSON.stringify(
    [FORMAT, VERSION, 'vault-data', 'AES-256-GCM'].concat(ctx ? [ctx.rev, ctx.base] : [])));

  async function deriveKek(password, salt, iterations) {
    if (typeof password !== 'string') throw new IVError('WRONG_PASSWORD');
    await paint();
    const bytes = enc.encode(password.normalize('NFKC'));
    const kek = pbkdf2(bytes, salt, iterations);
    wipe(bytes);
    return kek;
  }

  function unwrap(envelope, kek) {
    const w = envelope.wrappedKey;
    try {
      return IV.noble.gcm(kek, fromB64(w.iv), wrapAad(envelope.kdf)).decrypt(fromB64(w.data));
    } catch (e) { throw new IVError('WRONG_PASSWORD'); } finally { wipe(kek); }
  }

  /** Re-encrypts `data` with a fresh IV. @returns {object} a new envelope */
  function seal(envelope, key, data, ctx) {
    const json = enc.encode(JSON.stringify(data));
    // Padded with JSON whitespace so the stored size does not track the item count closely.
    const plain = new Uint8Array(Math.ceil((json.length + 1) / PAD) * PAD).fill(32);
    plain.set(json);
    const iv = random(12);
    const out = IV.noble.gcm(key, iv, dataAad(ctx)).encrypt(plain);
    wipe(plain, json);
    return Object.assign({}, envelope, { payload: { iv: toB64(iv), data: toB64(out) } });
  }

  /**
   * Creates a new envelope with a new random data key.
   * @returns {Promise<{envelope: object, key: Uint8Array}>}
   */
  async function create(password, data, ctx) {
    const salt = random(16);
    const kdf = { name: 'PBKDF2', hash: 'SHA-256', iterations: ITERATIONS, salt: toB64(salt) };
    const kek = await deriveKek(password, salt, ITERATIONS);
    const key = random(32);
    const iv = random(12);
    const wrapped = IV.noble.gcm(kek, iv, wrapAad(kdf)).encrypt(key);
    wipe(kek);
    const envelope = {
      format: FORMAT, version: VERSION, cipher: 'AES-256-GCM',
      kdf, wrappedKey: { iv: toB64(iv), data: toB64(wrapped) }, payload: null,
    };
    return { envelope: seal(envelope, key, data, ctx), key };
  }

  /**
   * Decrypts a validated envelope.
   * @returns {Promise<{key: Uint8Array, data: object}>}
   * @throws {IVError} WRONG_PASSWORD (also altered KDF header or wrapped key) or CORRUPT
   */
  async function open(envelope, password, ctx) {
    const kek = await deriveKek(password, fromB64(envelope.kdf.salt), envelope.kdf.iterations);
    const key = unwrap(envelope, kek);
    try {
      const p = envelope.payload;
      const plain = IV.noble.gcm(key, fromB64(p.iv), dataAad(ctx)).decrypt(fromB64(p.data));
      const data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(plain));
      wipe(plain);
      return { key, data };
    } catch (e) {
      wipe(key);
      throw new IVError('CORRUPT', 'Vault data is damaged');
    }
  }

  /**
   * Changes the password. The current one is verified, then a NEW random data key is generated.
   * @returns {Promise<{envelope: object, key: Uint8Array}>}
   */
  async function rewrap(envelope, current, next, data, ctx) {
    const kek = await deriveKek(current, fromB64(envelope.kdf.salt), envelope.kdf.iterations);
    wipe(unwrap(envelope, kek)); // throws unless `current` is right
    return create(next, data, ctx);
  }

  /** Field checks shared by both file forms. @returns {object} envelope holding only known fields */
  function validate(e) {
    const obj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
    if (!obj(e) || e.format !== FORMAT) throw new IVError('CORRUPT', 'Not an iVault file');
    if (e.version !== VERSION || e.cipher !== 'AES-256-GCM') throw new IVError('UNSUPPORTED');
    const k = e.kdf, w = e.wrappedKey, p = e.payload;
    if (!obj(k) || !obj(w) || !obj(p)) throw new IVError('CORRUPT');
    if (k.name !== 'PBKDF2' || k.hash !== 'SHA-256') throw new IVError('UNSUPPORTED');
    if (!Number.isInteger(k.iterations) || k.iterations < MIN_ITERATIONS || k.iterations > MAX_ITERATIONS) {
      throw new IVError('CORRUPT', 'Iterations out of range');
    }
    if (fromB64(k.salt).length !== 16 || fromB64(w.iv).length !== 12 || fromB64(p.iv).length !== 12 ||
        fromB64(w.data).length !== 48 || fromB64(p.data).length < 16) {
      throw new IVError('CORRUPT', 'Wrong field length');
    }
    return {
      format: FORMAT, version: VERSION, cipher: 'AES-256-GCM',
      kdf: { name: k.name, hash: k.hash, iterations: k.iterations, salt: k.salt },
      wrappedKey: { iv: w.iv, data: w.data },
      payload: { iv: p.iv, data: p.data },
    };
  }

  /** Parses a backup file (JSON). Does not decrypt. Throws CORRUPT or UNSUPPORTED. */
  function parse(text) {
    let e;
    try { e = JSON.parse(text); } catch (x) { throw new IVError('CORRUPT', 'Not JSON'); }
    return validate(e);
  }

  /* ---- vault text: IVAULT1.<revision>.<base revision>.<base64url envelope> ---- */
  function pack(envelope, ctx) {
    const payload = fromB64(envelope.payload.data);
    const out = new Uint8Array(HEADER + payload.length);
    const view = new DataView(out.buffer);
    out[0] = VERSION;
    view.setUint32(1, envelope.kdf.iterations);
    out.set(fromB64(envelope.kdf.salt), 5);
    out.set(fromB64(envelope.wrappedKey.iv), 21);
    out.set(fromB64(envelope.wrappedKey.data), 33);
    out.set(fromB64(envelope.payload.iv), 81);
    view.setUint32(93, payload.length);
    out.set(payload, HEADER);
    const body = toB64(out).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return [TEXT_PREFIX, ctx.rev, ctx.base, body].join('.');
  }

  /**
   * @returns {{envelope: object, rev: string, base: string}}
   * @throws {IVError} CORRUPT (also a truncated text) or UNSUPPORTED
   */
  function unpack(text) {
    const m = /^IVAULT(\d+)\.([0-9a-f]{12})\.([0-9a-f]{12}|0)\.([A-Za-z0-9_-]+)$/.exec(text);
    if (!m) throw new IVError('CORRUPT', 'Not a vault text');
    if (m[1] !== '1') throw new IVError('UNSUPPORTED');
    const body = m[4].replace(/-/g, '+').replace(/_/g, '/');
    if (body.length % 4 === 1) throw new IVError('CORRUPT', 'Cut short');
    const b = fromB64(body + '==='.slice((body.length + 3) % 4));
    if (b.length < HEADER + 16) throw new IVError('CORRUPT', 'Cut short');
    if (b[0] !== VERSION) throw new IVError('UNSUPPORTED');
    const view = new DataView(b.buffer);
    if (view.getUint32(93) !== b.length - HEADER) throw new IVError('CORRUPT', 'Cut short');
    const part = (from, to) => toB64(b.subarray(from, to));
    const envelope = validate({
      format: FORMAT, version: VERSION, cipher: 'AES-256-GCM',
      kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations: view.getUint32(1), salt: part(5, 21) },
      wrappedKey: { iv: part(21, 33), data: part(33, 81) },
      payload: { iv: part(81, 93), data: part(HEADER) },
    });
    return { envelope, rev: m[2], base: m[3] };
  }

  const newRevision = () => Array.from(random(6), (x) => x.toString(16).padStart(2, '0')).join('');

  IV.crypto = {
    ITERATIONS, MIN_ITERATIONS, MAX_ITERATIONS, VERSION, create, open, seal, rewrap, parse, pack, unpack,
    pbkdf2, newRevision, wipe,
    /** @param {object} envelope @returns {string} */
    serialize: (envelope) => JSON.stringify(envelope),
  };
})();

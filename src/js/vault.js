/* iVault vault: the only holder of decrypted items and of the data key. */
(function () {
  'use strict';
  const IV = globalThis.IV = globalThis.IV || {};
  const MIN_PASSWORD = 12;
  /* The vault's JSON may not grow past this, so that its backup always fits the import limit:
     base64 of the data padded to 4096 bytes, plus the small header. */
  const MAX_DATA_BYTES = 8000000;
  const MAX_BACKUP_BYTES = Math.ceil((MAX_DATA_BYTES + 4096 + 16) / 3) * 4 + 4096;

  /* Preferences travel inside the encrypted data: the page has no storage of its own. */
  const PREF_CHECKS = {
    autoLock: (v) => Number.isFinite(v) && v >= 0,
    theme: (v) => v === 'system' || v === 'light' || v === 'dark',
    lastBackup: (v) => v === null || (Number.isFinite(v) && v >= 0),
  };
  const DEFAULT_PREFS = { autoLock: 60000, theme: 'system', lastBackup: null };
  function cleanPrefs(from, into) {
    const out = Object.assign({}, into || DEFAULT_PREFS);
    for (const k of Object.keys(PREF_CHECKS)) if (from && PREF_CHECKS[k](from[k])) out[k] = from[k];
    return out;
  }

  let state = null; // { key, envelope, raw, items, prefs }
  let epoch = 0; // bumped by lock(); stale work must not install state
  let tail = Promise.resolve();

  const copy = (v) => JSON.parse(JSON.stringify(v));
  const err = (code, message, details) => new IV.Error(code, message, details);

  /** One vault operation at a time. Work queued before a lock() is refused. */
  function queued(fn) {
    const born = epoch;
    const p = tail.then(() => {
      if (born !== epoch) throw err('LOCKED');
      return fn(born);
    });
    tail = p.catch(() => {});
    return p;
  }

  const need = () => { if (!state) throw err('LOCKED'); return state; };

  function checkNewPassword(password) {
    const s = typeof password === 'string' ? password.normalize('NFKC') : '';
    if ([...s].length < MIN_PASSWORD) throw err('WEAK_PASSWORD', 'Use at least 12 characters', { reason: 'short' });
    if (IV.generate.strength(s).score < 2) {
      throw err('WEAK_PASSWORD', 'Too easy to guess. Add another word', { reason: 'weak' });
    }
  }

  const dataBytes = (items) => new TextEncoder().encode(JSON.stringify({ items })).length;

  /** Adds a replaced password to a history list, newest first. */
  const remember = (list, value, at) => [{ value, at }, ...(list || [])].slice(0, IV.model.LIMITS.history);

  /** Refuses a backup that breaks the limits, then pulls timestamps from the future back to now. */
  function admit(items, now) {
    if (items.some((i) => Object.keys(IV.model.tooLong(i)).length)) throw err('LIMIT', 'Field too long', { reason: 'field' });
    const past = (t) => Math.min(t, now);
    return items.map((item) => {
      const out = copy(item);
      for (const k of ['createdAt', 'updatedAt']) if (k in out) out[k] = past(out[k]);
      for (const k of Object.keys(out.secretChangedAt)) out.secretChangedAt[k] = past(out.secretChangedAt[k]);
      for (const list of Object.values(out.history)) for (const e of list) e.at = past(e.at);
      return out;
    });
  }

  function checkRoom(items) {
    if (items.length > IV.model.LIMITS.items) throw err('LIMIT', 'Too many items', { reason: 'items' });
    if (dataBytes(items) > MAX_DATA_BYTES) throw err('LIMIT', 'Vault full', { reason: 'size' });
  }

  const content = (i) => JSON.stringify([i.type, i.title, i.fields, i.custom, i.tags, i.favourite]);

  /* Clocks of two devices can differ a little; further ahead than this is not believable. */
  const CLOCK_SKEW = 5 * 60000;
  const fromFuture = (i, now) => [i.createdAt, i.updatedAt, ...Object.values(i.secretChangedAt)].some((t) => t > now + CLOCK_SKEW);

  /** The incoming item as a separate one. Its id follows from its content, so it is only added once. */
  function separateCopy(item) {
    const bytes = new TextEncoder().encode(JSON.stringify([item.id, content(item)]));
    const hash = IV.noble.sha256(bytes);
    const suffix = ' (from backup)';
    const title = [...item.title];
    while (title.join('').length > IV.model.LIMITS.title - suffix.length) title.pop();
    const id = 'copy-' + Array.from(hash.slice(0, 16), (x) => x.toString(16).padStart(2, '0')).join('');
    return Object.assign(copy(item), { id, title: title.join('') + suffix });
  }

  /**
   * The newer copy of an item. This device's previous passwords come first, so the backup's can
   * only take the places left over.
   */
  function combine(mine, theirs, now) {
    const out = copy(theirs);
    for (const k of IV.model.passwordKeys(out.type)) {
      let list = mine.history[k] || [];
      const old = mine.type === theirs.type ? mine.fields[k] : '';
      if (old && old !== out.fields[k]) list = remember(list.filter((e) => e.value !== old), old, now);
      const seen = new Set(list.map((e) => e.value));
      for (const e of theirs.history[k] || []) {
        if (list.length >= IV.model.LIMITS.history) break;
        if (!seen.has(e.value)) { list = list.concat(e); seen.add(e.value); }
      }
      if (list.length) out.history[k] = list;
    }
    return out;
  }

  function readItems(data) {
    try {
      if (!data || !Array.isArray(data.items)) throw err('CORRUPT');
      const items = data.items.map(IV.model.normalise);
      if (items.some((i) => !i.id) || new Set(items.map((i) => i.id)).size !== items.length) throw err('CORRUPT');
      return items;
    } catch (e) { throw err('CORRUPT', 'Vault data is damaged'); }
  }

  const context = () => ({ rev: IV.crypto.newRevision(), base: IV.store.base() });

  /** Encrypts `items` into a new vault text at once; memory changes only if that worked. */
  function commit(s, items, prefs = s.prefs) {
    const savedAt = Date.now();
    /* Shrinking is always allowed, so an over-full vault can be repaired. */
    if (dataBytes(items) > MAX_DATA_BYTES && dataBytes(items) > dataBytes(s.items)) throw err('LIMIT', 'Vault full', { reason: 'size' });
    const ctx = context();
    const envelope = IV.crypto.seal(s.envelope, s.key, { items, prefs, savedAt }, ctx);
    const raw = IV.crypto.pack(envelope, ctx);
    IV.store.put(raw, s.raw);
    Object.assign(s, { envelope, raw, items, prefs, savedAt });
  }

  /**
   * Creates an empty vault and leaves it unlocked. It is not on the iPhone until saved.
   * @param {string} password at least 12 characters, strength Fair or better
   * @returns {Promise<void>} VAULT_EXISTS, WEAK_PASSWORD, NO_CRYPTO, LOCKED
   */
  function create(password) {
    return queued(async (born) => {
      if (IV.store.load() !== null) throw err('VAULT_EXISTS');
      checkNewPassword(password);
      const prefs = cleanPrefs();
      const ctx = context();
      const savedAt = Date.now();
      const { envelope, key } = await IV.crypto.create(password, { items: [], prefs, savedAt }, ctx);
      const raw = IV.crypto.pack(envelope, ctx);
      IV.store.put(raw, null);
      if (born === epoch) state = { key, envelope, raw, items: [], prefs, savedAt };
      else IV.crypto.wipe(key);
    });
  }

  /** @returns {Promise<boolean>} whether a vault is loaded */
  const exists = async () => IV.store.load() !== null;

  /**
   * @param {string} password
   * @returns {Promise<void>} NO_VAULT, WRONG_PASSWORD, CORRUPT, UNSUPPORTED, NO_CRYPTO, LOCKED
   */
  function unlock(password) {
    return queued(async (born) => {
      const raw = IV.store.load();
      if (raw === null) throw err('NO_VAULT');
      const { envelope, rev, base } = IV.crypto.unpack(raw);
      const { key, data } = await IV.crypto.open(envelope, password, { rev, base });
      const items = readItems(data);
      if (born !== epoch) { IV.crypto.wipe(key); throw err('LOCKED'); }
      const savedAt = Number.isFinite(data.savedAt) ? data.savedAt : null;
      state = { key, envelope, raw, items, prefs: cleanPrefs(data.prefs), savedAt };
    });
  }

  /** Drops the key and items immediately (synchronous). The key bytes are overwritten, best effort. */
  function lock() {
    epoch++;
    if (state) { IV.crypto.wipe(state.key); state.key = null; state.items = []; }
    state = null;
  }

  /** @returns {object[]} copies of all items, unsorted. LOCKED */
  const list = () => copy(need().items);

  /** @returns {{autoLock: number, theme: string, lastBackup: number|null}} defaults while locked */
  const prefs = () => Object.assign({}, state ? state.prefs : DEFAULT_PREFS);

  /** @returns {number|null} when the current vault text was made, from inside the encrypted data */
  const savedAt = () => (state ? state.savedAt : null);

  /** Changes preferences; invalid or unknown ones are ignored. LOCKED */
  function setPrefs(patch) {
    const s = need();
    const next = cleanPrefs(patch, s.prefs);
    if (JSON.stringify(next) !== JSON.stringify(s.prefs)) commit(s, s.items, next);
  }

  /** @param {string} id @returns {object|null} copy. LOCKED */
  function get(id) {
    const item = need().items.find((i) => i.id === id);
    return item ? copy(item) : null;
  }

  /**
   * Inserts (no id or unknown id) or updates an item. createdAt, updatedAt and secretChangedAt are
   * managed here; a new item may supply its own (demo data).
   * @param {object} item
   * @returns {Promise<object|null>} stored copy; null if lock() ran while it was being written.
   *   INVALID (details.errors), LOCKED (nothing changed), CONFLICT
   */
  function save(item) {
    let input;
    try {
      const check = IV.model.validate(item);
      if (!check.ok) throw err('INVALID', 'Invalid item', { errors: check.errors });
      input = IV.model.normalise(item);
    } catch (e) { return Promise.reject(e); }
    return queued(async () => {
      const s = need();
      const now = Date.now();
      const out = copy(input);
      out.id = out.id || IV.model.newId();
      const prev = s.items.find((i) => i.id === out.id);
      if (prev) {
        out.createdAt = prev.createdAt;
        out.updatedAt = Math.max(now, prev.updatedAt + 1);
      } else {
        out.createdAt = out.createdAt === undefined ? now : out.createdAt;
        out.updatedAt = out.updatedAt === undefined ? now : out.updatedAt;
      }
      const supplied = out.secretChangedAt;
      out.secretChangedAt = {};
      for (const k of IV.model.passwordKeys(out.type)) {
        if (!out.fields[k]) continue;
        const same = prev && prev.type === out.type && prev.fields[k] === out.fields[k];
        out.secretChangedAt[k] = same ? (prev.secretChangedAt[k] || prev.createdAt)
          : (!prev && supplied[k] !== undefined ? supplied[k] : now);
      }
      if (prev) {
        out.history = copy(prev.history);
        for (const k of IV.model.passwordKeys(out.type)) {
          const old = prev.type === out.type ? prev.fields[k] : '';
          if (old && old !== out.fields[k]) out.history[k] = remember(out.history[k], old, now);
        }
      } else if (s.items.length >= IV.model.LIMITS.items) throw err('LIMIT', 'Too many items', { reason: 'items' });
      const items = prev ? s.items.map((i) => (i.id === out.id ? out : i)) : s.items.concat(out);
      commit(s, items);
      return copy(out);
    });
  }

  /** @param {string} id @returns {Promise<void>} NOT_FOUND, LOCKED, STORAGE, CONFLICT */
  function remove(id) {
    return queued(async () => {
      const s = need();
      const items = s.items.filter((i) => i.id !== id);
      if (items.length === s.items.length) throw err('NOT_FOUND');
      commit(s, items);
    });
  }

  /** Forgets an item's previous passwords. @param {string} id @returns {Promise<void>} NOT_FOUND, LOCKED, STORAGE */
  function clearHistory(id) {
    return queued(async () => {
      const s = need();
      const prev = s.items.find((i) => i.id === id);
      if (!prev) throw err('NOT_FOUND');
      const out = Object.assign(copy(prev), { history: {}, updatedAt: Math.max(Date.now(), prev.updatedAt + 1) });
      commit(s, s.items.map((i) => (i.id === id ? out : i)));
    });
  }

  /**
   * @param {string} current @param {string} next
   * @returns {Promise<void>} WRONG_PASSWORD, WEAK_PASSWORD, LOCKED, CONFLICT
   */
  function changePassword(current, next) {
    return queued(async () => {
      const s = need();
      checkNewPassword(next);
      const ctx = context();
      const savedAt = Date.now();
      const out = await IV.crypto.rewrap(s.envelope, current, next, { items: s.items, prefs: s.prefs, savedAt }, ctx);
      const raw = IV.crypto.pack(out.envelope, ctx);
      IV.store.put(raw, s.raw);
      if (state !== s) { IV.crypto.wipe(out.key); return; }
      IV.crypto.wipe(s.key);
      Object.assign(s, { envelope: out.envelope, key: out.key, raw, savedAt });
    });
  }

  /**
   * A backup file of the current vault; it opens with the current master password.
   * Synchronous so it can be used directly in a tap handler.
   * @returns {string} LOCKED
   */
  function exportBackup() {
    const s = need();
    return IV.crypto.serialize(IV.crypto.seal(s.envelope, s.key, { items: s.items, prefs: s.prefs }));
  }

  /** A backup is a backup file or the contents of ivault-vault.txt or an ivault-copy file. */
  function readBackup(text) {
    let t = String(text).trim();
    /* With the appended-block fallback the file holds base64 of a <script> block around the text. */
    if (t.startsWith('PHNjcmlwdCB0eXBlPSJhcHBsaWNhdGlvbi9qc29uIj')) {
      try { t = atob(t).replace(/^<[^>]*>|<[^>]*>$/g, ''); } catch (e) { throw err('CORRUPT', 'Cut short'); }
    }
    if (!t.startsWith('IVAULT')) return { envelope: IV.crypto.parse(t), ctx: null };
    const v = IV.crypto.unpack(t);
    return { envelope: v.envelope, ctx: { rev: v.rev, base: v.base } };
  }

  async function openBackup(text, password) {
    const { envelope, ctx } = readBackup(text);
    const { key, data } = await IV.crypto.open(envelope, password, ctx);
    return { envelope, key, items: readItems(data), prefs: cleanPrefs(data.prefs) };
  }

  /**
   * Checks a backup without changing anything. Works while locked.
   * @param {string} text @param {string} [password] omit to validate the header only
   * @returns {Promise<{count?: number}>} CORRUPT, UNSUPPORTED, WRONG_PASSWORD
   */
  async function inspect(text, password) {
    if (password === undefined) { readBackup(text); return {}; }
    const backup = await openBackup(text, password);
    IV.crypto.wipe(backup.key);
    return { count: backup.items.length };
  }

  /**
   * With no loaded vault, restores the backup (its password becomes the master password) and unlocks.
   * Otherwise the vault must be unlocked and keeps its own master password: 'replace' takes the
   * backup's items; 'merge' adds them, keeping the newer updatedAt for a shared id, except that an
   * item dated in the future never overwrites: it is added beside the local one. Items deleted
   * here but present in the backup come back on merge.
   * @param {string} text @param {string} password @param {'merge'|'replace'} mode
   * @returns {Promise<{imported: number, total: number}>}
   *   CORRUPT, UNSUPPORTED, WRONG_PASSWORD, LOCKED, INVALID, CONFLICT
   */
  function importBackup(text, password, mode) {
    if (mode !== 'merge' && mode !== 'replace') return Promise.reject(err('INVALID', 'Unknown import mode'));
    return queued(async (born) => {
      const backup = await openBackup(text, password);
      const now = Date.now();
      const incoming = admit(backup.items, now);
      /* Judged before the times were pulled back to now. */
      const doubtful = new Set(backup.items.filter((i) => fromFuture(i, now)).map((i) => i.id));
      if (IV.store.load() === null) {
        checkRoom(incoming);
        const ctx = context();
        const savedAt = Date.now();
        const envelope = IV.crypto.seal(backup.envelope, backup.key, { items: incoming, prefs: backup.prefs, savedAt }, ctx);
        const raw = IV.crypto.pack(envelope, ctx);
        IV.store.put(raw, null);
        if (born === epoch) state = { key: backup.key, envelope, raw, items: incoming, prefs: backup.prefs, savedAt };
        return { imported: incoming.length, total: incoming.length };
      }
      IV.crypto.wipe(backup.key);
      const s = need();
      if (mode === 'replace') {
        checkRoom(incoming);
        commit(s, incoming);
        return { imported: incoming.length, total: incoming.length };
      }
      const byId = new Map(s.items.map((i) => [i.id, i]));
      let added = 0, updated = 0, kept = 0;
      for (const item of incoming) {
        const mine = byId.get(item.id);
        if (!mine) { byId.set(item.id, item); added++; }
        else if (content(item) === content(mine)) continue;
        else if (doubtful.has(item.id)) {
          const other = separateCopy(item);
          if (!byId.has(other.id)) { byId.set(other.id, other); kept++; }
        } else if ((item.updatedAt || 0) > (mine.updatedAt || 0)) {
          byId.set(item.id, combine(mine, item, now));
          updated++;
        }
      }
      const items = [...byId.values()];
      if (added + updated + kept) {
        checkRoom(items);
        commit(s, items);
      }
      return { imported: added + updated + kept, total: items.length, added, updated, kept };
    });
  }

  /**
   * Locks and drops the vault from the page. No file is touched: saving a new vault afterwards
   * replaces ivault-vault.txt. Works while locked. @returns {Promise<void>}
   */
  function erase() {
    lock();
    // Not through queued(): a later lock() (app hidden) must not cancel an erase.
    const p = tail.then(() => IV.store.forget());
    tail = p.catch(() => {});
    return p;
  }

  IV.vault = {
    MIN_PASSWORD, MAX_BACKUP_BYTES, create, exists, unlock, lock, list, get, save, remove, clearHistory, changePassword,
    exportBackup, inspect, import: importBackup, erase, prefs, setPrefs, savedAt,
    /** @returns {boolean} */
    get isUnlocked() { return state !== null; },
  };
})();

/* iVault item model: field definitions (DESIGN.md section 7), validation, display helpers, search. */
(function () {
  'use strict';
  const IV = globalThis.IV = globalThis.IV || {};

  const f = (key, label, kind, extra) => Object.assign({ key, label, kind }, extra);
  const notes = f('notes', 'Notes', 'multiline', { group: 3 });

  /** Item types in picker order. `group` numbers the visual field groups; `mask: 'last4'` fields show their last four. */
  const types = [
    { id: 'login', name: 'Login', plural: 'Logins', description: 'Website or app password', fields: [
      f('username', 'Username', 'text', { group: 0 }),
      f('password', 'Password', 'secret', { group: 0, password: true }),
      f('website', 'Website', 'url', { group: 1 }),
      notes] },
    { id: 'bank', name: 'Bank account', plural: 'Banks', description: 'Account numbers and online banking', fields: [
      f('bank', 'Bank', 'text', { group: 0 }),
      f('holder', 'Account holder', 'text', { group: 0 }),
      f('accountNumber', 'Account number', 'number', { group: 1, mask: 'last4' }),
      f('routingNumber', 'Routing number', 'number', { group: 1 }),
      f('iban', 'IBAN', 'text', { group: 1, mask: 'last4', format: 'iban' }),
      f('swift', 'SWIFT/BIC', 'text', { group: 1 }),
      f('pin', 'PIN', 'secret', { group: 1, numeric: true }),
      f('onlineUsername', 'Online username', 'text', { group: 2 }),
      f('onlinePassword', 'Online password', 'secret', { group: 2, password: true }),
      f('phone', 'Phone', 'tel', { group: 3 }),
      f('notes', 'Notes', 'multiline', { group: 4 })] },
    { id: 'card', name: 'Card', plural: 'Cards', description: 'Number, expiry, CVV and PIN', fields: [
      f('number', 'Card number', 'number', { group: 0, mask: 'last4', format: 'card' }),
      f('expiry', 'Expiry', 'number', { group: 0, format: 'expiry' }),
      f('cvv', 'CVV', 'secret', { group: 0, numeric: true }),
      f('pin', 'PIN', 'secret', { group: 0, numeric: true }),
      f('cardholder', 'Cardholder', 'text', { group: 0 }),
      f('issuer', 'Issuer', 'text', { group: 1 }),
      f('phone', 'Phone', 'tel', { group: 1 }),
      f('notes', 'Notes', 'multiline', { group: 2 })] },
    { id: 'safe', name: 'Safe or code', plural: 'Codes', description: 'Combinations and door codes', fields: [
      f('name', 'Name', 'text', { group: 0 }),
      f('location', 'Location', 'text', { group: 0 }),
      f('combination', 'Combination', 'secret', { group: 1 }),
      f('notes', 'Notes', 'multiline', { group: 2 })] },
    { id: 'note', name: 'Secure note', plural: 'Notes', description: 'Anything else in words', fields: [
      f('body', 'Note', 'multiline', { group: 0 })] },
    { id: 'contact', name: 'Contact', plural: 'Contacts', description: 'Phones, emails and address', fields: [
      f('name', 'Name', 'text', { group: 0 }),
      f('phones', 'Phones', 'list', { group: 1, itemKind: 'tel', addLabel: 'Add phone' }),
      f('emails', 'Emails', 'list', { group: 2, itemKind: 'email', addLabel: 'Add email' }),
      f('address', 'Street address', 'multiline', { group: 3 }),
      f('location', 'Location', 'text', { group: 4 }),
      f('notes', 'Notes', 'multiline', { group: 5 })] },
  ];

  /** Upper bounds, in characters or entries. Checked on save and import; nothing is ever truncated. */
  const LIMITS = Object.freeze({
    title: 200, text: 500, secret: 1000, url: 2048, multiline: 20000, address: 2000, tel: 64, number: 64, email: 254,
    listEntries: 20, customFields: 30, customLabel: 100, customValue: 5000, tags: 30, tag: 50, items: 2000, history: 5,
  });
  const limitFor = (d) => (d.key === 'address' ? LIMITS.address : LIMITS[d.kind] || LIMITS.text);

  /* Times outside this range are pulled to its edge. The far edge is loose here so that an import
     can still tell a future time from a believable one. */
  const EARLIEST = Date.UTC(2000, 0, 1), LATEST = Date.UTC(9999, 0, 1);
  const when = (t) => Math.min(Math.max(t, EARLIEST), LATEST);

  /** @param {string} id @returns {object|null} type definition */
  const type = (id) => types.find((t) => t.id === id) || null;

  /** @param {string} typeId @returns {string[]} keys of fields that are account passwords */
  const passwordKeys = (typeId) => (type(typeId) ? type(typeId).fields.filter((d) => d.password).map((d) => d.key) : []);

  /** @returns {string} random 128-bit hex id */
  function newId() {
    return Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)),
      (b) => b.toString(16).padStart(2, '0')).join('');
  }

  const str = (v) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');

  /**
   * Returns a clean copy holding only known fields. Timestamps are kept when present.
   * @param {object} raw @returns {object} item
   * @throws {IV.Error} INVALID for an unknown type
   */
  function normalise(raw) {
    const t = raw && type(raw.type);
    if (!t) throw new IV.Error('INVALID', 'Unknown item type', { errors: { type: 'Unknown item type' } });
    const src = raw.fields || {};
    const fields = {};
    for (const d of t.fields) {
      if (d.kind === 'list') {
        fields[d.key] = (Array.isArray(src[d.key]) ? src[d.key] : []).map((v) => str(v).trim()).filter(Boolean);
      } else fields[d.key] = str(src[d.key]);
    }
    const item = {
      id: str(raw.id), type: t.id, title: str(raw.title).trim(), fields,
      custom: (Array.isArray(raw.custom) ? raw.custom : [])
        .map((c) => ({ label: str(c && c.label), value: str(c && c.value), hidden: !!(c && c.hidden) }))
        .filter((c) => c.label || c.value),
      tags: [...new Set((Array.isArray(raw.tags) ? raw.tags : []).map((v) => str(v).trim()).filter(Boolean))],
      favourite: !!raw.favourite,
      secretChangedAt: {},
      history: {},
    };
    for (const k of ['createdAt', 'updatedAt']) if (Number.isFinite(raw[k])) item[k] = when(raw[k]);
    for (const k of passwordKeys(t.id)) {
      const v = raw.secretChangedAt && raw.secretChangedAt[k];
      if (Number.isFinite(v)) item.secretChangedAt[k] = when(v);
      const past = raw.history && raw.history[k];
      const kept = (Array.isArray(past) ? past : [])
        .filter((e) => e && typeof e.value === 'string' && e.value && Number.isFinite(e.at))
        .slice(0, LIMITS.history).map((e) => ({ value: e.value, at: when(e.at) }));
      if (kept.length) item.history[k] = kept;
    }
    return item;
  }

  /** @param {string} typeId @returns {object} empty unsaved item (no id or timestamps) */
  function blank(typeId) {
    const item = normalise({ type: typeId });
    delete item.id;
    return item;
  }

  const digitsOf = (s) => str(s).replace(/[\s-]/g, '');

  /** @param {string} number @returns {boolean} true for 12-19 digits passing the Luhn check */
  function luhn(number) {
    const d = digitsOf(number);
    if (!/^\d{12,19}$/.test(d)) return false;
    let sum = 0;
    for (let i = 0; i < d.length; i++) {
      let n = Number(d[d.length - 1 - i]);
      if (i % 2) { n *= 2; if (n > 9) n -= 9; }
      sum += n;
    }
    return sum % 10 === 0;
  }

  /**
   * Accepts only web addresses; adds https:// when no scheme is given.
   * @param {string} value @returns {string|null} safe absolute http(s) URL
   */
  function safeUrl(value) {
    const s = str(value).trim();
    if (!s || /[\s\u0000-\u001f\u007f\\]/.test(s)) return null;
    const hasScheme = /^[a-z][a-z0-9+.-]*:(?!\d)/i.test(s);
    if (hasScheme && !/^https?:\/\//i.test(s)) return null;
    try {
      const u = new URL(hasScheme ? s : 'https://' + s);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
      if (u.username || u.password) return null;
      const h = u.hostname;
      if (!(h.includes('.') || h === 'localhost' || h.startsWith('['))) return null;
      return u.href;
    } catch (e) { return null; }
  }

  /** @param {string} query address or place @returns {string|null} Apple Maps link */
  function mapsUrl(query) {
    const q = str(query).trim();
    if (!q) return null;
    try { return 'https://maps.apple.com/?q=' + encodeURIComponent(q); } catch (e) { return null; }
  }

  /**
   * Display groups for a card number: 4-6-5 for 15 digits (or 34/37 prefix), else fours.
   * @param {string} value @returns {string[]} groups; join them for input formatting
   */
  function groupCardNumber(value) {
    const d = digitsOf(value);
    if (d.length === 15 || (d.length < 15 && /^3[47]/.test(d))) {
      return [d.slice(0, 4), d.slice(4, 10), d.slice(10)].filter(Boolean);
    }
    return d.match(/.{1,4}/g) || [];
  }

  /** @param {string} value @returns {string[]} IBAN in groups of four, upper case */
  const groupIban = (value) => str(value).replace(/\s/g, '').toUpperCase().match(/.{1,4}/g) || [];

  /** A sample item from demo data that the person has never changed. */
  const isSample = (item) => /^demo-\d+$/.test(item.id) && item.updatedAt === item.createdAt;

  /**
   * @param {object} item raw or normalised
   * @returns {Object<string,string>} one message per key that is over its limit
   */
  function tooLong(item) {
    const errors = {};
    const t = item && type(item.type);
    if (!t) return errors;
    const long = (v, max) => str(v).length > max;
    const say = (key, label, max) => { errors[key] = label + ' is too long. Use ' + max + ' characters or fewer.'; };
    const v = item.fields || {};
    if (long(item.title, LIMITS.title)) say('title', 'Title', LIMITS.title);
    for (const d of t.fields) {
      if (d.kind === 'list') {
        const list = Array.isArray(v[d.key]) ? v[d.key] : [];
        const max = LIMITS[d.itemKind];
        if (list.length > LIMITS.listEntries) errors[d.key] = d.label + ': keep ' + LIMITS.listEntries + ' or fewer.';
        else if (list.some((x) => long(x, max))) say(d.key, d.label.replace(/s$/, ''), max);
      } else if (long(v[d.key], limitFor(d))) say(d.key, d.label, limitFor(d));
    }
    const custom = Array.isArray(item.custom) ? item.custom : [];
    if (custom.length > LIMITS.customFields) errors.custom = 'Keep ' + LIMITS.customFields + ' custom fields or fewer.';
    else if (custom.some((c) => c && long(c.label, LIMITS.customLabel))) say('custom', 'A field name', LIMITS.customLabel);
    else if (custom.some((c) => c && long(c.value, LIMITS.customValue))) say('custom', 'A custom value', LIMITS.customValue);
    const tags = Array.isArray(item.tags) ? item.tags : [];
    if (tags.length > LIMITS.tags) errors.tags = 'Keep ' + LIMITS.tags + ' tags or fewer.';
    else if (tags.some((x) => long(x, LIMITS.tag))) say('tags', 'A tag', LIMITS.tag);
    if (Object.values(item.history || {}).some((list) => [].concat(list).some((e) => e && long(e.value, LIMITS.secret)))) {
      errors.history = 'A previous password is too long.';
    }
    return errors;
  }

  /**
   * @param {object} item
   * @returns {{ok: boolean, errors: Object<string,string>, warnings: Object<string,string>}}
   * keys are 'title', 'type' or a field key
   */
  function validate(item) {
    const errors = {}, warnings = {};
    const t = item && type(item.type);
    if (!t) return { ok: false, errors: { type: 'Unknown item type' }, warnings };
    const v = item.fields || {};
    if (!str(item.title).trim()) errors.title = 'Give this item a title';
    if (t.id === 'login' && str(v.website).trim() && !safeUrl(v.website)) {
      errors.website = 'Enter a web address, like example.com';
    }
    if (t.id === 'card') {
      const exp = str(v.expiry).trim();
      if (exp && !/^(0[1-9]|1[0-2])\/(\d{2}|\d{4})$/.test(exp)) errors.expiry = 'Enter a month and year, like 08/29';
      if (str(v.number).trim() && !luhn(v.number)) {
        warnings.number = 'This card number looks mistyped. Check it, or save it as it is';
      }
    }
    Object.assign(errors, tooLong(item));
    return { ok: Object.keys(errors).length === 0, errors, warnings };
  }

  const last4 = (v) => (digitsOf(v) ? '•••• ' + digitsOf(v).slice(-4) : '');

  /** @param {object} item @returns {string} row subtitle; never a secret or note text */
  function subtitle(item) {
    const v = item.fields || {};
    switch (item.type) {
      case 'login': {
        if (v.username) return v.username;
        const url = safeUrl(v.website);
        return url ? new URL(url).hostname.replace(/^www\./, '') : '';
      }
      case 'bank': return [v.bank, last4(v.accountNumber || v.iban)].filter(Boolean).join(' ');
      case 'card': return [v.issuer, last4(v.number)].filter(Boolean).join(' ');
      case 'safe': return v.location || '';
      case 'note': return 'Note';
      case 'contact': return (v.phones && v.phones[0]) || (v.emails && v.emails[0]) || '';
      default: return '';
    }
  }

  // Allow-list: anything not named here is never searched.
  const SEARCHABLE = ['username', 'onlineUsername', 'website', 'bank', 'holder', 'issuer', 'cardholder',
    'name', 'location', 'phones', 'emails', 'address', 'notes', 'body'];
  const fold = (s) => s.normalize('NFKC').toLowerCase();

  function haystack(item) {
    const parts = [item.title || '', ...(item.tags || [])];
    const t = type(item.type);
    for (const d of t ? t.fields : []) {
      if (d.kind !== 'secret' && SEARCHABLE.includes(d.key)) parts.push([].concat(item.fields[d.key] || []).join('\n'));
    }
    for (const c of item.custom || []) if (!c.hidden) parts.push(c.label, c.value);
    return fold(parts.join('\n'));
  }

  /**
   * @param {object[]} items
   * @param {string} [query] every word must match
   * @param {string} [filter] 'all' or a type id
   * @returns {object[]} matches sorted A-Z by title
   */
  function search(items, query, filter) {
    const words = fold(str(query)).split(/\s+/).filter(Boolean);
    return items
      .filter((i) => !filter || filter === 'all' || i.type === filter)
      .filter((i) => { if (!words.length) return true; const h = haystack(i); return words.every((w) => h.includes(w)); })
      .sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }));
  }

  IV.model = {
    LIMITS, isSample, tooLong, types, type, passwordKeys, newId, normalise, blank, validate, subtitle, search,
    luhn, safeUrl, mapsUrl, groupCardNumber, groupIban,
  };
})();

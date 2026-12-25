/* iVault audit: weak, reused and old passwords (login and online-bank passwords only). */
(function () {
  'use strict';
  const IV = globalThis.IV = globalThis.IV || {};
  const YEAR = 365 * 24 * 60 * 60 * 1000;

  /**
   * @param {object[]} items @param {number} [now] ms
   * @returns {{checked: number, attention: number,
   *   weak: Array<{id,title,type,field}>,
   *   reused: Array<{count: number, entries: Array<{id,title,type,field}>}>,
   *   old: Array<{id,title,type,field,since: number}>}}
   * checked = passwords examined; attention = distinct passwords with any finding.
   * No password values are returned.
   */
  function run(items, now) {
    const at = Number.isFinite(now) ? now : Date.now();
    const weak = [], old = [], byValue = new Map(), flagged = new Set();
    let checked = 0;
    const sorted = [...items].sort((a, b) => a.title.localeCompare(b.title));
    for (const item of sorted) {
      for (const field of IV.model.passwordKeys(item.type)) {
        const value = item.fields[field];
        if (!value) continue;
        checked++;
        const ref = { id: item.id, title: item.title, type: item.type, field };
        const key = item.id + ':' + field;
        if (IV.generate.strength(value).score <= 2) { weak.push(ref); flagged.add(key); }
        const since = (item.secretChangedAt && item.secretChangedAt[field]) || item.createdAt;
        if (Number.isFinite(since) && at - since >= YEAR) {
          old.push(Object.assign({ since }, ref));
          flagged.add(key);
        }
        if (!byValue.has(value)) byValue.set(value, []);
        byValue.get(value).push(ref);
      }
    }
    const reused = [];
    for (const entries of byValue.values()) {
      if (entries.length < 2) continue;
      reused.push({ count: entries.length, entries });
      for (const e of entries) flagged.add(e.id + ':' + e.field);
    }
    return { checked, attention: flagged.size, weak, reused, old };
  }

  IV.audit = { run };
})();

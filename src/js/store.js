/* iVault storage: there is none in the browser. This holds the vault text (ciphertext only) in memory,
   and which revision the file on the iPhone is believed to hold. The "iVault Save" shortcut writes it. */
(function () {
  'use strict';
  const IV = globalThis.IV = globalThis.IV || {};

  let current = null; // vault text
  let confirmed = '0'; // revision in ivault-vault.txt, as far as the page knows; '0' means none
  let attempt = null; // revision handed to the shortcut and not yet answered
  let listeners = [];

  const revOf = (text) => text.split('.')[1];
  const changed = () => { for (const fn of listeners) fn(); };

  IV.store = {
    /**
     * Takes the text the shortcut passed in.
     * @returns {'none'|'ok'|'damaged'|'newer'} A damaged text is never treated as no vault.
     */
    boot(text) {
      current = null;
      confirmed = '0';
      attempt = null;
      if (!text) return 'none';
      try {
        const v = IV.crypto.unpack(text);
        current = text;
        confirmed = v.rev;
        return 'ok';
      } catch (e) {
        /* If the start survived, the next text records which revision it came after. */
        const m = /^IVAULT\d+\.([0-9a-f]{12})\./.exec(text);
        if (m) confirmed = m[1];
        return e.code === 'UNSUPPORTED' ? 'newer' : 'damaged';
      }
    },
    /** @returns {string|null} the vault text */
    load: () => current,
    /** @returns {string} the file's revision as last known; written into the next text, checked by nothing */
    base: () => confirmed,
    /** Replaces the vault text in memory. CONFLICT when it is not `expected`. */
    put(text, expected) {
      if (expected !== undefined && current !== expected) throw new IV.Error('CONFLICT');
      current = text;
      changed();
    },
    /** Whether there are changes the person has not confirmed as written. */
    get dirty() { return current !== null && revOf(current) !== confirmed; },
    /** Whether the person was sent to Shortcuts and has not said what happened. */
    get asking() { return attempt !== null; },
    /** @returns {string} the text to put on the clipboard for the save shortcut */
    offer() {
      attempt = revOf(current);
      changed();
      return current;
    },
    /** The person says Shortcuts showed "Saved". */
    confirm() {
      if (attempt !== null) confirmed = attempt;
      attempt = null;
      changed();
    },
    /** Stops asking without recording a save. */
    giveUp() {
      attempt = null;
      changed();
    },
    /** Drops the vault from memory. The revision of the file is kept, so a new vault can replace it. */
    forget() {
      current = null;
      attempt = null;
      changed();
    },
    /** A time only, kept while the page lives: a download nobody has confirmed yet. */
    exportPending: null,
    onChange(fn) { listeners.push(fn); },
  };
})();

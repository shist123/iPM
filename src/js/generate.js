/* iVault generator and typed-password strength estimate. Needs wordlist.js for passphrases. */
(function () {
  'use strict';
  const IV = globalThis.IV = globalThis.IV || {};

  const SETS = {
    upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    lower: 'abcdefghijklmnopqrstuvwxyz',
    digits: '0123456789',
    symbols: '!@#$%^&*-_=+?.:;~()[]{}',
  };
  const LOOKALIKES = /[l1IO0]/g;

  /** Uniform integer in [0, n) by rejection sampling. @param {number} n 1 to 2^32 */
  function randomInt(n) {
    if (!Number.isInteger(n) || n < 1 || n > 0x100000000) throw new IV.Error('INVALID', 'Bad range');
    const limit = 0x100000000 - (0x100000000 % n);
    const buf = new Uint32Array(1);
    do { globalThis.crypto.getRandomValues(buf); } while (buf[0] >= limit);
    return buf[0] % n;
  }

  const intIn = (v, min, max, name) => {
    if (!Number.isInteger(v) || v < min || v > max) throw new IV.Error('INVALID', name + ' out of range');
    return v;
  };

  /**
   * Random password with at least one character of every selected class. The whole string is
   * resampled until that holds, so the result is uniform over all qualifying strings.
   * @param {{length?: number, upper?: boolean, lower?: boolean, digits?: boolean, symbols?: boolean,
   *   skipLookalikes?: boolean}} [opts] length 8-64, default 20; classes default on
   * @returns {{value: string, bits: number}} bits is log2 of the number of possible results
   */
  function password(opts) {
    const o = Object.assign({ length: 20, upper: true, lower: true, digits: true, symbols: true }, opts);
    const length = intIn(o.length, 8, 64, 'length');
    const classes = Object.keys(SETS).filter((k) => o[k])
      .map((k) => (o.skipLookalikes ? SETS[k].replace(LOOKALIKES, '') : SETS[k]));
    if (!classes.length) throw new IV.Error('INVALID', 'Select at least one character class');
    const pool = classes.join('');
    let value;
    do {
      value = '';
      for (let i = 0; i < length; i++) value += pool[randomInt(pool.length)];
    } while (!classes.every((set) => [...value].some((ch) => set.includes(ch))));

    // Inclusion-exclusion: fraction of pool^length strings that contain every class.
    let fraction = 0;
    for (let mask = 0; mask < (1 << classes.length); mask++) {
      let removed = 0, sign = 1;
      classes.forEach((set, i) => { if (mask & (1 << i)) { removed += set.length; sign = -sign; } });
      fraction += sign * Math.pow((pool.length - removed) / pool.length, length);
    }
    return { value, bits: length * Math.log2(pool.length) + Math.log2(fraction) };
  }

  /**
   * @param {{words?: number, separator?: string, capitalise?: boolean, digit?: boolean}} [opts]
   *   words 4-10 (default 7); separator '-', '.' or ' '; digit is appended to one random word
   * @returns {{value: string, bits: number}}
   */
  function passphrase(opts) {
    const o = Object.assign({ words: 7, separator: '-' }, opts);
    const count = intIn(o.words, 4, 10, 'words');
    if (!['-', '.', ' '].includes(o.separator)) throw new IV.Error('INVALID', 'Bad separator');
    const list = IV.wordlist;
    const words = [];
    for (let i = 0; i < count; i++) {
      const w = list[randomInt(list.length)];
      words.push(o.capitalise ? w[0].toUpperCase() + w.slice(1) : w);
    }
    let bits = count * Math.log2(list.length);
    if (o.digit) {
      words[randomInt(count)] += String(randomInt(10));
      bits += Math.log2(10) + Math.log2(count);
    }
    return { value: words.join(o.separator), bits };
  }

  const COMMON = new Set(('password passw0rd passwort qwerty qwertyuiop azerty letmein welcome admin ' +
    'administrator login iloveyou monkey dragon master sunshine princess football baseball soccer ' +
    'superman batman trustno shadow michael jennifer jordan hunter harley ranger buster thomas robert ' +
    'charlie andrew daniel jessica ashley amanda nicole joshua matthew abc abcdef abcd secret access ' +
    'mustang corvette ferrari porsche mercedes computer internet freedom whatever starwars pokemon ' +
    'naruto liverpool arsenal chelsea barcelona yankees cowboys eagles lakers summer winter spring ' +
    'autumn flower cheese chocolate cookie banana orange purple ginger pepper maggie tigger killer ' +
    'hockey golfer soccer1 lovely loveme angel angels friend friends family hello hellothere nothing ' +
    'changeme default guest test testing temp pass passpass apple samsung google facebook ivault ' +
    'vault qazwsx zaqwsx asdf asdfgh asdfghjkl zxcvbn zxcvbnm 123456 1234567 12345678 123456789 ' +
    '1234567890 111111 000000 123123 654321 666666 121212 112233 987654321 123321 ' +
    'qwerty123 password1 password123 iloveyou1 sunshine1 welcome1 letmein123 admin123').split(' '));

  const RUNS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm', '01234567890', 'abcdefghijklmnopqrstuvwxyz'];
  const LEET = { '@': 'a', '4': 'a', '0': 'o', '1': 'i', '!': 'i', '3': 'e', '$': 's', '5': 's', '7': 't' };

  function isCommon(lower) {
    const bare = lower.replace(/[^a-z]+$/, '');
    const plain = bare.replace(/[@401!3$57]/g, (c) => LEET[c]);
    const squashed = lower.replace(/[\s._-]/g, '');
    if ([lower, bare, plain, squashed].some((s) => COMMON.has(s))) return true;
    // A common entry that makes up at least half of the password.
    for (const word of COMMON) if (word.length >= 6 && word.length * 2 >= lower.length && lower.includes(word)) return true;
    return false;
  }

  function hasKeyboardRun(lower) {
    const covered = new Array(lower.length).fill(false);
    let longest = 0;
    for (const row of RUNS) {
      for (const seq of [row, [...row].reverse().join('')]) {
        for (let i = 0; i < lower.length; i++) {
          let n = 0;
          while (i + n < lower.length && seq.includes(lower.slice(i, i + n + 1))) n++;
          if (n >= 4) { longest = Math.max(longest, n); covered.fill(true, i, i + n); }
        }
      }
    }
    // Short runs hide inside ordinary words ("property"), so they must be a large share to count.
    return longest >= 5 || covered.filter(Boolean).length * 3 >= lower.length && longest >= 4;
  }

  /**
   * Estimate for a typed password (DESIGN.md section 7).
   * @param {string} typed
   * @returns {{bits: number, score: number, label: string}} score 0 (empty) or 1-4: Weak, Fair, Good, Strong
   */
  function strength(typed) {
    /* Only the start is examined: some checks below grow with the square of the length. */
    const s = typeof typed === 'string' ? typed.slice(0, 256).normalize('NFKC').slice(0, 256) : '';
    if (!s) return { bits: 0, score: 0, label: '' };
    const pool = (/[a-z]/.test(s) ? 26 : 0) + (/[A-Z]/.test(s) ? 26 : 0) +
      (/\d/.test(s) ? 10 : 0) + (/[^a-zA-Z0-9]/.test(s) ? 33 : 0);
    let bits = [...s].length * Math.log2(pool);
    const lower = s.toLowerCase();
    if (/^\p{L}+\d+[^\p{L}\d\s]*$/u.test(s) || /^(.+?)\1+$/u.test(s) || /(.)\1{3}/u.test(s) ||
        isCommon(lower) || hasKeyboardRun(lower)) bits /= 2;
    const score = bits < 40 ? 1 : bits < 60 ? 2 : bits < 80 ? 3 : 4;
    return { bits: Math.round(bits), score, label: ['Weak', 'Fair', 'Good', 'Strong'][score - 1] };
  }

  IV.generate = { password, passphrase, strength, randomInt, sets: SETS };
})();

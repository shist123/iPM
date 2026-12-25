/* iVault demo data. Everything here is fictional; card numbers are published test numbers. */
(function () {
  'use strict';
  const IV = globalThis.IV = globalThis.IV || {};
  const DAY = 24 * 60 * 60 * 1000;

  /**
   * @param {number} [now] ms
   * @returns {object[]} 14 fictional items, all six types, including weak, reused and old passwords
   */
  function items(now) {
    const t = Number.isFinite(now) ? now : Date.now();
    let n = 0;
    const make = (type, title, fields, ageDays, extra) => {
      const at = t - ageDays * DAY;
      const secretChangedAt = {};
      for (const k of IV.model.passwordKeys(type)) if (fields[k]) secretChangedAt[k] = at;
      return IV.model.normalise(Object.assign(
        { id: 'demo-' + (++n), type, title, fields, createdAt: at, updatedAt: at, secretChangedAt }, extra));
    };
    return [
      make('login', 'Example Mail', { username: 'robin@example.com', password: 'Vq7#mZp2!rLd9xWe4tKs',
        website: 'https://mail.example.com' }, 40, { favourite: true, tags: ['personal'] }),
      make('login', 'Pretend Books', { username: 'robin.demo', password: 'sunshine2019',
        website: 'books.example.com' }, 500, { tags: ['shopping'] }),
      make('login', 'Imaginary Streaming', { username: 'robin@example.com', password: 'Maple-Teapot-77',
        website: 'tv.example.com' }, 120),
      make('login', 'Fictional Forum', { username: 'robin_reads', password: 'Maple-Teapot-77',
        website: 'forum.example.com', notes: 'Made-up account for the demo.' }, 200),
      make('login', 'Sample Utility Co', { username: 'account-0042', password: 'Hk3$wQ8z!nB5vJ2m',
        website: 'https://utility.example.com' }, 410),
      make('bank', 'Everyday account', { bank: 'Bank of Nowhere', holder: 'Robin Sample',
        accountNumber: '000123456789', routingNumber: '000000000', iban: 'GB82WEST12345698765432',
        swift: 'DEMOGB2L', pin: '0000', onlineUsername: 'robin.sample',
        onlinePassword: 'Gf4!tY9#pL2@xC7$', phone: '+1 202 555-0142' }, 90, { favourite: true }),
      make('bank', 'Savings pot', { bank: 'Makebelieve Credit Union', holder: 'Robin Sample',
        accountNumber: '000987654321', onlineUsername: 'robins', onlinePassword: 'qwerty12345',
        phone: '+1 202 555-0188' }, 700),
      make('card', 'Demo Visa', { number: '4242424242424242', expiry: '08/29', cvv: '123', pin: '0000',
        cardholder: 'ROBIN SAMPLE', issuer: 'Bank of Nowhere', phone: '+1 202 555-0142' }, 60),
      make('card', 'Demo Amex', { number: '378282246310005', expiry: '03/28', cvv: '1234',
        cardholder: 'ROBIN SAMPLE', issuer: 'Example Express' }, 300),
      make('safe', 'Garden shed padlock', { name: 'Shed padlock', location: 'Back garden',
        combination: '00-11-22' }, 30),
      make('safe', 'Office door', { name: 'Side entrance', location: '1 Example Street',
        combination: '2468#' }, 450, { tags: ['work'] }),
      make('note', 'Spare key', { body: 'Invented note: the spare key is under the third imaginary flowerpot.' }, 15),
      make('contact', 'Alex Placeholder', { name: 'Alex Placeholder', phones: ['+1 202 555-0111'],
        emails: ['alex@example.com'], address: '1 Example Street\nSampletown', location: 'Sampletown' }, 75,
      { custom: [{ label: 'Relation', value: 'Neighbour', hidden: false }] }),
      make('contact', 'Dr Sam Fictional', { name: 'Sam Fictional', phones: ['+1 202 555-0199'],
        emails: ['clinic@example.org'] }, 250, { custom: [{ label: 'Patient code', value: 'ZX-0000', hidden: true }] }),
    ];
  }

  IV.demo = { items };
})();

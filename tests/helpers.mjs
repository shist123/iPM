// Test data and page actions shared by the end-to-end run.
import assert from 'node:assert/strict';

export const PW = 'violet harbor gentle anchor';
export const PW2 = 'copper meadow silent lantern';

/* One item of each type: what to type, and which strings must never leak. */
export const ITEMS = {
  login: { title: 'Zebra Mail', fields: { username: 'quill@example.com', password: 'Tr0ub-Kestrel-93!', website: 'mail.example.com', notes: 'loginnote alpha' } },
  bank: { title: 'Walrus Bank', fields: { bank: 'Harbour Mutual', holder: 'Quill Person', accountNumber: '55512340987', routingNumber: '021999888', iban: 'GB33BUKB20201555555555', swift: 'BUKBGB22', pin: '8642', onlineUsername: 'quillbank', onlinePassword: 'Onl1ne#Secret-77', phone: '+1 202 555-0170', notes: 'banknote beta' } },
  card: { title: 'Otter Card', fields: { number: '5555555555554444', expiry: '0931', cvv: '737', pin: '9173', cardholder: 'QUILL PERSON', issuer: 'Otter Trust', phone: '+1 202 555-0171' } },
  safe: { title: 'Badger Locker', fields: { name: 'Locker 12', location: 'Gym basement', combination: '31-07-45', notes: 'safenote gamma' } },
  note: { title: 'Heron Memo', fields: { body: 'The heron memo body text is private.' } },
  contact: { title: 'Lynx Contact', fields: { name: 'Lynx Person', address: '9 Quarry Lane', location: 'Quarryton' } },
};
export const SECRETS = ['Tr0ub-Kestrel-93!', 'quill@example.com', '55512340987', 'GB33BUKB20201555555555', 'Onl1ne#Secret-77',
  '5555555555554444', '31-07-45', 'heron memo body', 'loginnote alpha', 'Quarry Lane', 'quillbank', 'Harbour Mutual',
  'lynx.person@example.org', '+1 202 555-0172', 'custom-hidden-4411'];
export const TITLES = Object.values(ITEMS).map((i) => i.title);

/* ---- shared actions ---- */
export const rowSel = (title) => `#main .row.split[data-id] .row-main`;
export const openItem = (p, title) => p.wait(`[...document.querySelectorAll('#main .row-main')].find((b) => b.querySelector('.t').textContent === ${JSON.stringify(title)})?.setAttribute('data-target', '1'), !!document.querySelector('[data-target]')`)
  .then(() => p.click('[data-target="1"]')).then(() => p.ev(`document.querySelector('[data-target]')?.removeAttribute('data-target')`))
  .then(() => p.wait('!!document.querySelector("#push .detail")'));
export const titles = (p) => p.ev(`[...new Set([...document.querySelectorAll('#main .row-main .t')].map((e) => e.textContent))].sort()`);
export const toast = (p, text) => p.wait(`document.querySelector('.toast')?.textContent === ${JSON.stringify(text)}`, 'toast ' + text);
export const noSheet = (p) => p.wait('!document.querySelector("#sheets .layer")', 'sheet closed');
export const tab = async (p, name) => { await p.click(`#tabs [data-tab="${name}"]`); };
export const back = async (p) => { await p.click('[data-act="back"]'); await p.wait('!document.querySelector("#push .detail")'); };
export const unlock = async (p, pw) => {
  await p.type('#lock-password', pw);
  await p.key('Enter', 13);
};
export const unlocked = (p) => p.wait('!document.querySelector("#gate > *") && !!document.querySelector("#tabs button")', 'unlocked');
export const locked = (p) => p.wait('!!document.querySelector("#lock-password")', 'lock screen');
export const lockNow = async (p) => { await tab(p, 'settings'); await p.click('#lock-now'); await locked(p); };

export async function create(p, password, sample) {
  await p.click(sample ? '#setup-sample' : '#setup-start');
  await p.type('#new-password', password);
  await p.type('#again-password', password);
  await p.click('#accept');
  await p.click('#create');
  await unlocked(p);
}
export async function eraseVault(p) {
  await tab(p, 'settings');
  await p.click('#erase');
  await p.type('#erase-word', 'ERASE');
  await p.click('#erase-go');
  await p.wait('!!document.querySelector("#setup-start")', 'setup after erase');
}

/** Everything text-bearing in the document, including live form values. */
export const DOM_TEXT = `document.documentElement.outerHTML + [...document.querySelectorAll('input,textarea,select')].map((e) => e.value).join('|') + document.title`;
export const assertWiped = (text, label) => {
  for (const s of SECRETS.concat(TITLES, PW, PW2)) assert.ok(!text.includes(s), `${label}: "${s}" still in the document`);
};

export const addNote = async (p, title) => {
  await tab(p, 'vault');
  await p.click('#add');
  await p.click('[data-type="note"]');
  await p.type('#f-title', title);
  await p.click('#save');
  await noSheet(p);
};
export const startImport = async (p, file, password) => {
  await tab(p, 'settings');
  await p.click('#import');
  await p.setFile(file);
  await p.wait('!!document.getElementById("backup-password")');
  await p.type('#backup-password', password);
  await p.click('#backup-go');
};

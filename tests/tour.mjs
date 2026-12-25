// Visits every main screen, checks for sideways overflow at four widths and saves screenshots.
import path from 'node:path';

const WIDTHS = [320, 375, 393, 430];

export async function tour(p, shots, a) {
  const snap = async (name) => {
    await p.wait('!document.querySelector(".toast")', 'toast gone', 20000);
    for (const scheme of ['light', 'dark']) {
      await p.scheme(scheme);
      for (const w of WIDTHS) {
        await p.size(w);
        await p.noOverflow(name + ' ' + scheme);
      }
      await p.size(393);
      await p.shot(path.join(shots, `${name}-${scheme}.png`));
    }
    await p.scheme('light');
  };
  const closeSheet = async () => { await p.click('[data-act="cancel"]'); await a.noSheet(p); };
  const detail = async (title, name, before) => {
    await a.openItem(p, title);
    if (before) await before();
    await snap(name);
    await a.back(p);
  };

  await a.tab(p, 'vault');
  await snap('10-vault');
  await p.type('#search', 'nothing matches this');
  await snap('11-search-empty');
  await p.type('#search', '');
  await detail('Example Mail', '20-detail-login', () => p.click('[aria-label="Show password"]'));
  await detail('Demo Visa', '21-detail-card');
  await detail('Everyday account', '22-detail-bank');
  await detail('Garden shed padlock', '23-detail-code', () => p.click('[aria-label="Show combination"]'));
  await detail('Spare key', '24-detail-note');
  await detail('Dr Sam Fictional', '25-detail-contact');

  await a.openItem(p, 'Example Mail');
  await p.click('button', 'Large view');
  await snap('26-large-view');
  await closeSheet();
  await p.click('#delete');
  await snap('27-delete-confirm');
  await p.click('.sheet .btn-secondary', 'Cancel');
  await a.noSheet(p);
  await p.click('#edit');
  await snap('31-edit-login');
  await closeSheet();
  await a.back(p);

  await p.click('#add');
  await snap('28-type-picker');
  await p.click('[data-type="card"]');
  await p.type('#f-title', 'A very long card title that has to be cut short somewhere sensible');
  await snap('30-add-card');
  await p.click('[data-act="cancel"]');
  await p.click('#confirm-action');
  await a.noSheet(p);

  await a.tab(p, 'generator');
  await snap('40-generator');
  await p.click('button', 'Passphrase');
  await snap('41-generator-passphrase');
  await p.click('button', 'Random');
  await a.tab(p, 'security');
  await snap('50-security');
  await a.tab(p, 'settings');
  await snap('60-settings');
  await p.click('#change-password');
  await snap('61-change-password');
  await closeSheet();
  await p.click('#import');
  await p.setFile(a.backup);
  await p.wait('!!document.getElementById("backup-password")');
  await snap('62-import-password');
  await p.type('#backup-password', a.PW);
  await p.click('#backup-go');
  await p.wait('!!document.getElementById("import-merge")');
  await snap('63-import-choice');
  await closeSheet();
  await p.click('#erase');
  await snap('64-erase');
  await closeSheet();

  await a.lockNow(p);
  await snap('70-lock');
  await a.unlock(p, 'definitely the wrong one');
  await p.has('That password didn’t open the vault.');
  await snap('71-lock-wrong');
  await a.unlock(p, a.PW);
  await a.unlocked(p);

  // Setup and the empty vault need an erased device.
  await a.eraseVault(p);
  await snap('01-welcome');
  await p.click('#setup-start');
  await p.type('#new-password', a.PW);
  await p.type('#again-password', a.PW);
  await snap('02-create');
  await p.click('#accept');
  await p.click('#create');
  await a.unlocked(p);
  await snap('03-vault-empty');
  await a.tab(p, 'security');
  await snap('51-security-empty');
  await a.eraseVault(p);
  await p.click('#setup-sample');
  await p.type('#new-password', a.PW);
  await p.type('#again-password', a.PW);
  await p.click('#accept');
  await p.click('#create');
  await a.unlocked(p);
}

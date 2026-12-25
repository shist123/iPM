// Every main screen at four widths in light and dark, on the real data: URL, with screenshots.
import { writeFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { tour } from './tour.mjs';
import { suite, openApp, shots } from './harness.mjs';
import { PW, unlock, unlocked, openItem, tab, back, noSheet, lockNow, create, eraseVault } from './helpers.mjs';

await suite('tour', async ({ newPage, step, work }) => {
  const p = await newPage();
  await p.scheme('light');
  await openApp(p);
  await create(p, PW, true);
  const backup = path.join(work, 'demo.ivault');
  writeFileSync(backup, await p.ev('IV.vault.exportBackup()'));

  await step('layout at 320/375/393/430 in light and dark, screenshots at 393', async () => {
    await tour(p, shots, { PW, unlock, unlocked, openItem, tab, back, noSheet, lockNow, eraseVault, backup });
    assert.ok(readdirSync(shots).length > 40);
    assert.deepEqual(await p.ev('window.__csp'), []);
    assert.deepEqual(p.log.errors, []);
  });
});

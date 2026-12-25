// Browser checks for review round 2, on the real data: URL. Each is independent and reported separately.
// node tests/round2.e2e.mjs  and, at the same time,  node tests/round2.e2e.mjs layout
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { launch, openPage, sleep } from './cdp.mjs';
import { checks } from './round2.checks.mjs';
import { openApp } from './harness.mjs';

const shots = fileURLToPath(new URL('./shots/', import.meta.url));
const work = mkdtempSync(path.join(tmpdir(), 'ivault-r2-'));
const PW = 'violet harbor gentle anchor';
mkdirSync(shots, { recursive: true });

const browser = await launch();
/* `layout` runs the slow layout checks, anything else the behaviour checks: two files' worth, side by side. */
const layout = process.argv[2] === 'layout';
const label = layout ? 'round 2 layout' : 'round 2 behaviour';
const started = Date.now();
let passed = 0, failed = 0;
try {
  const p = await openPage(browser);
  await browser.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: work });
  await p.scheme('light');
  p.patience = 6000;

  const t = {
    p, PW, shots, work, assert, sleep,
    tap: p.click,
    /* A new Safari tab with an unlocked vault holding `items`. */
    async fresh(items = [], { autoLock } = {}) {
      await openApp(p);
      await p.wait('!!document.getElementById("setup-start")');
      await p.size(393);
      await p.ev(`(async () => { await IV.vault.create(${JSON.stringify(PW)}); for (const i of ${JSON.stringify(items)}) await IV.vault.save(i);
        ${autoLock === undefined ? '' : `IV.vault.setPrefs({ autoLock: ${autoLock} });`} IV.ui.enter(); })()`);
      await p.wait('!document.querySelector("#gate > *")');
      await p.settle();
    },
    async demo() {
      await openApp(p);
      return p.ev('IV.demo.items()');
    },
    async file(name, items, password = PW, prefs = undefined) {
      const text = await p.ev(`IV.crypto.create(${JSON.stringify(password)}, { items: ${JSON.stringify(items)}, prefs: ${JSON.stringify(prefs || {})} }).then((r) => IV.crypto.serialize(r.envelope))`);
      const file = path.join(work, name);
      writeFileSync(file, text);
      return file;
    },
    async open(title) {
      await p.ev(`[...document.querySelectorAll('#main .row-main')].find((b) => b.querySelector('.t').textContent === ${JSON.stringify(title)}).setAttribute('data-target', '1')`);
      await p.click('[data-target="1"]');
      await p.ev(`document.querySelector('[data-target]')?.removeAttribute('data-target')`);
      await p.wait('!!document.querySelector("#push .detail")');
      await p.settle();
    },
    tab: (name) => p.click(`#tabs [data-tab="${name}"]`),
    noSheet: () => p.wait('!document.querySelector("#sheets .layer")', 'sheet closed'),
    locked: () => p.wait('!!document.getElementById("lock-password")', 'lock screen'),
    toastText: (text) => p.wait(`(document.querySelector('.toast') || document.getElementById('toast')).textContent === ${JSON.stringify(text)}`, 'toast ' + text),
    visibility: (state) => p.ev(`(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => '${state}' });
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => ${state === 'hidden'} });
      document.dispatchEvent(new Event('visibilitychange'));
    })()`),
    unlocked: () => p.ev('IV.vault.isUnlocked'),
  };

  const only = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
  const slow = /^R(12|13|14|17|20|21|22|23)/;
  for (const [name, run] of checks) {
    if (slow.test(name) !== layout) continue;
    if (only && !only.test(name)) continue;
    try {
      await run(t);
      passed++;
      console.log('ok - ' + name);
    } catch (error) {
      failed++;
      console.log('not ok - ' + name + '\n    ' + String(error.message).split('\n').slice(0, 7).join('\n    '));
    }
  }
  console.log(`\n${label}: pass ${passed}, fail ${failed} (${Math.round((Date.now() - started) / 1000)} s)`);
  if (failed) process.exitCode = 1;
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}

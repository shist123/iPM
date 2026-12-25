// Shared by the browser test files. Each file runs on its own Chrome, so they can run at the same time.
import { mkdirSync, mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { launch, openPage } from './cdp.mjs';

export const root = fileURLToPath(new URL('../', import.meta.url));
export const shots = path.join(root, 'tests', 'shots');
/** The real thing the "iVault" shortcut opens. Build first: node scripts/build.mjs */
export const APP = readFileSync(path.join(root, 'dist', 'ivault-app.txt'), 'utf8');
export const PREVIEW = pathToFileURL(path.join(root, 'dist', 'ivault.html')).href;

/** Opens a page afresh, as a new Safari tab would: nothing is carried over but the URL. */
export async function openApp(p, vault = '', app = APP, mode = 'fragment') {
  await p.goto('about:blank');
  await p.goto(mode === 'append' ? app + vault : app + '#' + vault);
}

export async function suite(name, body) {
  mkdirSync(shots, { recursive: true });
  const work = mkdtempSync(path.join(tmpdir(), 'ivault-files-'));
  const browser = await launch();
  const pages = [];
  const started = Date.now();
  let passed = 0;
  const newPage = async (o) => { const p = await openPage(browser, o); pages.push(p); return p; };
  const step = async (title, fn) => {
    const t = Date.now();
    await fn();
    passed++;
    console.log(`ok ${passed} - ${title} (${Date.now() - t} ms)`);
  };
  try {
    await body({ browser, newPage, step, work });
    console.log(`\nPASS ${name}: ${passed} steps in ${Math.round((Date.now() - started) / 1000)} s`);
  } catch (error) {
    console.log(`\nFAIL ${name} after ${passed} steps: ${error.stack}`);
    const last = pages[pages.length - 1];
    if (last) {
      console.log('errors seen:', last.log.errors.slice(0, 10));
      await last.shot(path.join(shots, `failure-${name}.png`)).catch(() => {});
    }
    process.exitCode = 1;
  } finally {
    await browser.close();
    rmSync(work, { recursive: true, force: true });
  }
}

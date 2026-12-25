// Loads the app's sources into this process in the order the built page has them.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';
import { nobleBundle } from '../scripts/build.mjs';

/** IVAULT_ROOT points at another tree to show that tests fail on older code. */
export const base = process.env.IVAULT_ROOT ? pathToFileURL(path.resolve(process.env.IVAULT_ROOT) + path.sep) : new URL('../', import.meta.url);

export function loadApp() {
  if (!globalThis.IV || !globalThis.IV.noble) vm.runInThisContext(nobleBundle(), { filename: 'noble-bundle.js' });
  for (const name of ['crypto', 'store', 'model', 'wordlist', 'generate', 'audit', 'vault', 'demo']) {
    const url = new URL(`src/js/${name}.js`, base);
    vm.runInThisContext(readFileSync(url, 'utf8'), { filename: url.pathname });
  }
  return globalThis.IV;
}

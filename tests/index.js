// Lets `node --test tests/` work: Node 24 resolves a directory argument to its index.js.
// Each file gets its own suite, so one file's beforeEach does not reset the other's state.
import { describe } from 'node:test';
describe('core', async () => { await import('./core.test.mjs'); });
describe('crypto', async () => { await import('./crypto.test.mjs'); });
describe('build', async () => { await import('./build.test.mjs'); });
describe('shortcuts document', async () => { await import('./shortcuts.test.mjs'); });
describe('shortcut files', async () => { await import('./shortcut-files.test.mjs'); });
describe('review rounds', async () => { await import('./round2.test.mjs'); });

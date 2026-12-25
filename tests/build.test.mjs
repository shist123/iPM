// The build: deterministic, small enough, strict, and made from unmodified vendored files.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { build, appHash, HANDOFF } from '../scripts/build.mjs';

const at = (p) => new URL('../' + p, import.meta.url);

test('vendored @noble files match their SHA-256 list, licences included', () => {
  const list = readFileSync(at('src/vendor/noble/SHA256SUMS'), 'utf8').split('\n').filter((l) => /^[0-9a-f]{64} /.test(l));
  const listed = list.map((l) => l.split('*')[1]).sort();
  const present = ['hashes', 'ciphers'].flatMap((d) => readdirSync(at('src/vendor/noble/' + d)).map((f) => d + '/' + f)).sort();
  assert.deepEqual(listed, present);
  assert.ok(listed.includes('hashes/LICENSE') && listed.includes('ciphers/LICENSE'));
  for (const line of list) {
    const [sum, name] = line.split(' *');
    assert.equal(createHash('sha256').update(readFileSync(at('src/vendor/noble/' + name))).digest('hex'), sum, name);
  }
});

test('dist is what the sources build, twice the same, under 350 KB, with only hashed code', () => {
  const a = build(), b = build();
  assert.equal(HANDOFF, 'fragment');
  assert.equal(a.appTxt, b.appTxt);
  assert.equal(readFileSync(at('dist/ivault-app.txt'), 'utf8'), a.appTxt, 'run node scripts/build.mjs');
  assert.equal(readFileSync(at('dist/ivault.html'), 'utf8'), a.html);
  assert.ok(a.appTxt.length < 350000, a.appTxt.length + ' bytes');
  assert.match(a.appTxt, /^data:text\/html;base64,[A-Za-z0-9+/]+={0,2}$/);
  const file = readFileSync(at('dist/ivault-app.txt'));
  assert.ok(file.every((b) => b > 32 && b < 127 || b === 32), 'ASCII only, no newline, no byte order mark');
  const hash = readFileSync(at('dist/app-hash.txt'), 'utf8');
  assert.equal(hash, createHash('sha256').update(file).digest('hex'));
  assert.equal(hash, appHash(a.appTxt));
  assert.notEqual(appHash(a.appTxt.replace('A', 'B')), hash);
  assert.ok(!/sourceMappingURL|indexedDB|localStorage|serviceWorker|crypto\.subtle/.test(a.html));
  const script = a.html.match(/<script>([\s\S]*?)<\/script>/)[1];
  assert.ok(a.html.includes(`script-src 'sha256-${createHash('sha256').update(script).digest('base64')}'`));
});

test('the append fallback has app base64 that takes more base64 after it', () => {
  const { appTxt, html } = build({ handoff: 'append' });
  assert.ok(!appTxt.endsWith('='));
  const block = Buffer.from('<script type="application/json">IVAULT1.x</script>').toString('base64');
  assert.equal(Buffer.from(appTxt.split(',')[1] + block, 'base64').toString('utf8'), html + '<script type="application/json">IVAULT1.x</script>');
});

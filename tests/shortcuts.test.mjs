// docs/SHORTCUTS.md: short, the agreed actions, and a save that cannot lose an earlier version.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DOC, shortcuts } from './shortcuts-doc.mjs';

const names = (list) => list.map((a) => a.action);

test('the document is under 80 lines', () => {
  assert.ok(DOC.trimEnd().split('\n').length < 80);
});

test('both shortcuts are the agreed nine actions', () => {
  const { open, save } = shortcuts();
  assert.deepEqual(names(open), ['Get File', 'Generate Hash', 'If', 'Get File', 'Text', 'Open URLs', 'Otherwise', 'Show Alert', 'End If']);
  assert.deepEqual(names(save), ['Get Clipboard', 'If', 'Format Date', 'Save File', 'Save File', 'Show Alert', 'Otherwise', 'Show Alert', 'End If']);
});

test('the dated copy is written first and never overwritten; only ivault-vault.txt is', () => {
  const [first, second] = shortcuts().save.filter((a) => a.action === 'Save File');
  assert.deepEqual(first.path, [{ t: 'ivault-copy-' }, { v: 'SaveStamp' }, { t: '.txt' }]);
  assert.equal(first.overwrite, false);
  assert.deepEqual(second.path, [{ t: 'ivault-vault.txt' }]);
  assert.equal(second.overwrite, true);
});

test('every result has its own name', () => {
  for (const mode of ['fragment', 'append']) {
    const { open, save } = shortcuts(mode);
    const out = [...open, ...save].map((a) => a.out).filter(Boolean);
    assert.equal(new Set(out).size, out.length, out.join(' '));
  }
});

// The generated, unsigned shortcut files: the documented actions, the right app, sound variable references,
// and a create, save, reopen loop run from what is in the files.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generate, NAMES } from '../scripts/shortcuts.mjs';
import { readyOpen, shortcuts } from './shortcuts-doc.mjs';
import { run } from './shortcuts.mjs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const APP = read('dist/ivault-app.txt');
const files = Object.fromEntries(NAMES.map((n) => [n, read('dist/unsigned/' + n)]));

/* A strict reader for the XML property list subset the generator writes. */
function parsePlist(xml) {
  const body = /<plist version="1\.0">\n([\s\S]*)\n<\/plist>\n$/.exec(xml)[1];
  const all = body.match(/<[^>]+>[^<]*/g);
  let i = 0;
  const plain = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  function value() {
    const [, tag, inner] = /^<([^>]+)>([\s\S]*)$/.exec(all[i++]);
    if (tag === 'true/' || tag === 'false/') return tag === 'true/';
    if (tag === 'array/') return [];
    if (tag === 'dict/') return {};
    if (tag === 'string' || tag === 'integer') {
      assert.equal(all[i++].trim(), `</${tag}>`);
      return tag === 'string' ? plain(inner) : Number(inner);
    }
    assert.ok(tag === 'array' || tag === 'dict', tag);
    const out = tag === 'array' ? [] : {};
    while (!all[i].startsWith(`</${tag}>`)) {
      if (tag === 'array') { out.push(value()); continue; }
      const key = plain(/^<key>([\s\S]*)$/.exec(all[i++])[1]);
      assert.equal(all[i++].trim(), '</key>');
      out[key] = value();
    }
    i++;
    return out;
  }
  const out = value();
  assert.equal(i, all.length);
  return out;
}

const names = { 'documentpicker.open': 'Get File', gettext: 'Text', openurl: 'Open URLs', getclipboard: 'Get Clipboard',
  'format.date': 'Format Date', 'documentpicker.save': 'Save File', alert: 'Show Alert' };

/* The file's actions in the shape the document parser and the simulator use. */
function decode(workflow) {
  const known = new Map(); // UUID -> result name, only for actions already seen
  const ref = (t) => {
    if (t.Type === 'CurrentDate') return 'Current Date';
    assert.equal(t.Type, 'ActionOutput');
    assert.equal(known.get(t.OutputUUID), t.OutputName, 'refers to a result that does not exist yet');
    return t.OutputName;
  };
  const single = (p) => { assert.equal(p.WFSerializationType, 'WFTextTokenAttachment'); return ref(p.Value); };
  const parts = (p) => {
    if (typeof p === 'string') return [{ t: p }];
    assert.equal(p.WFSerializationType, 'WFTextTokenString');
    const { string, attachmentsByRange } = p.Value;
    const at = Object.entries(attachmentsByRange).map(([k, t]) => [Number(/^\{(\d+), 1\}$/.exec(k)[1]), t]).sort((a, b) => a[0] - b[0]);
    const marks = [...string].length && string.split('').flatMap((c, i) => (c === '\uFFFC' ? [i] : []));
    assert.deepEqual(at.map(([i]) => i), marks, 'every mark has exactly one variable, at its UTF-16 offset');
    const out = [];
    let from = 0;
    for (const [i, t] of at) {
      if (i > from) out.push({ t: string.slice(from, i) });
      out.push({ v: ref(t) });
      from = i + 1;
    }
    if (from < string.length) out.push({ t: string.slice(from) });
    return out;
  };
  return workflow.WFWorkflowActions.map((a) => {
    const id = a.WFWorkflowActionIdentifier.replace('is.workflow.actions.', ''), p = a.WFWorkflowActionParameters;
    const out = p.CustomOutputName;
    let r;
    if (id === 'conditional') {
      if (p.WFControlFlowMode === 1) return { action: 'Otherwise' };
      if (p.WFControlFlowMode === 2) return { action: 'End If' };
      assert.equal(p.WFCondition, 8);
      assert.equal(p.WFInput.Type, 'Variable');
      r = { action: 'If', input: single(p.WFInput.Variable), test: 'begins with', value: p.WFConditionalActionString };
    } else if (id === 'documentpicker.open') {
      r = { action: names[id], out, path: p.WFGetFilePath, picker: p.WFShowFilePicker, required: p.WFFileErrorIfNotFound };
    } else if (id === 'gettext') r = { action: names[id], out, parts: parts(p.WFTextActionText) };
    else if (id === 'openurl') r = { action: names[id], input: single(p.WFInput) };
    else if (id === 'getclipboard') r = { action: names[id], out };
    else if (id === 'format.date') {
      assert.deepEqual([p.WFDateFormatStyle, single(p.WFDate)], ['Custom', 'Current Date']);
      r = { action: names[id], out, format: p.WFDateFormat };
    } else if (id === 'documentpicker.save') {
      r = { action: names[id], input: single(p.WFInput), path: parts(p.WFFileDestinationPath), ask: p.WFAskWhereToSave, overwrite: p.WFSaveFileOverwrite };
    } else if (id === 'alert') r = { action: names[id], text: p.WFAlertActionMessage, cancel: p.WFAlertActionCancelButtonShown };
    else assert.fail('unexpected action ' + id);
    if (out) known.set(p.UUID, out);
    return r;
  });
}

const [open, save] = NAMES.map((n) => parsePlist(files[n]));

test('dist/unsigned is what the generator makes from the built app, the same every time', () => {
  assert.deepEqual(NAMES, ['iVault.shortcut', 'iVault Save.shortcut']);
  assert.deepEqual(generate(APP), generate(APP));
  assert.deepEqual(files, generate(APP), 'run node scripts/shortcuts.mjs');
});

test('the files hold the documented actions, settings and texts, with no import questions', () => {
  const doc = readyOpen();
  assert.deepEqual(doc[0], { action: 'Text', out: 'AppFile', app: true });
  assert.deepEqual(decode(open), [{ action: 'Text', out: 'AppFile', parts: [{ t: APP }] }, ...doc.slice(1)]);
  assert.deepEqual(decode(save), shortcuts().save);
  for (const w of [open, save]) {
    assert.deepEqual(w.WFWorkflowImportQuestions, []);
    assert.equal(w.WFWorkflowMinimumClientVersion, 900);
  }
});

test('the vault file and the clipboard go in as text', () => {
  const coerced = (t) => t.Aggrandizements?.[0].CoercionItemClass === 'WFStringContentItem';
  const address = open.WFWorkflowActions[2].WFWorkflowActionParameters.WFTextActionText.Value.attachmentsByRange;
  assert.ok(coerced(address[`{2, 1}`]));
  const p = save.WFWorkflowActions.map((a) => a.WFWorkflowActionParameters);
  for (const token of [p[1].WFInput.Variable, p[3].WFInput, p[4].WFInput]) assert.ok(coerced(token.Value));
});

test('one If, properly closed, under one grouping identifier', () => {
  const flow = save.WFWorkflowActions.map((a) => a.WFWorkflowActionParameters).filter((p) => 'WFControlFlowMode' in p);
  assert.deepEqual(flow.map((p) => p.WFControlFlowMode), [0, 1, 2]);
  assert.equal(new Set(flow.map((p) => p.GroupingIdentifier)).size, 1);
});

test('create, save, reopen with what is in the files', () => {
  const disk = new Map();
  let clock = Date.UTC(2026, 0, 1);
  const io = { files: disk, now: () => new Date(clock += 1000) };
  const first = run(decode(open), io);
  assert.equal(first.url, APP + '#', 'no vault file yet');
  const vault = (rev, base) => `IVAULT1.${rev}.${base}.QUJD`;
  const one = vault('aaaaaaaaaaaa', '0'), two = vault('bbbbbbbbbbbb', 'aaaaaaaaaaaa');
  for (const text of [one, two]) {
    assert.deepEqual(run(decode(save), { ...io, clipboard: text }).alerts, ['Saved']);
    assert.equal(run(decode(open), io).url, `${APP}#${text}`);
  }
  assert.deepEqual([...disk.entries()].filter(([n]) => n.startsWith('ivault-copy-')).map(([, v]) => v), [one, two]);
  const before = [...disk];
  assert.deepEqual(run(decode(save), { ...io, clipboard: 'shopping list' }).alerts, ['Not saved']);
  assert.deepEqual([...disk], before);
});

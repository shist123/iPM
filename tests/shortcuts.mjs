// The two Apple Shortcuts, run from the numbered actions in docs/SHORTCUTS.md (see shortcuts-doc.mjs).
// `phone.files` is iCloud Drive/Shortcuts.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { appHash } from '../scripts/build.mjs';
import { openApp, APP } from './harness.mjs';
import { shortcuts } from './shortcuts-doc.mjs';
import { sleep } from './cdp.mjs';

const OPEN_TAG = '<script type="application/json">';

/** Runs a list of actions. @returns {{alerts: string[], url: string|null}} */
export function run(actions, io) {
  const vars = {}, alerts = [], blocks = [];
  let url = null;
  const value = (name) => {
    if (name === 'Current Date') return io.now();
    assert.ok(name in vars, 'variable used before it exists: ' + name);
    return vars[name];
  };
  const join = (parts) => parts.map((p) => (p.t === undefined ? value(p.v) : p.t)).join('');
  for (const a of actions) {
    const skipped = blocks.some((b) => !b);
    if (a.action === 'If') {
      const want = a.value === '<64-character hash>' ? io.hash : a.value;
      blocks.push(skipped ? true : (a.test === 'is' ? value(a.input) === want : value(a.input).startsWith(want)));
    } else if (a.action === 'Otherwise') blocks.push(!blocks.pop());
    else if (a.action === 'End If') blocks.pop();
    if (['If', 'Otherwise', 'End If'].includes(a.action) || blocks.some((b) => !b)) continue;
    if (a.action === 'Get File') {
      assert.equal(a.picker, false);
      if (!io.files.has(a.path)) assert.ok(!a.required, 'Shortcuts error: no file ' + a.path);
      vars[a.out] = io.files.get(a.path) ?? '';
    } else if (a.action === 'Generate Hash') vars[a.out] = createHash('sha256').update(value(a.input)).digest('hex');
    else if (a.action === 'Text') vars[a.out] = join(a.parts);
    else if (a.action === 'Open URLs') url = value(a.input);
    else if (a.action === 'Show Alert') alerts.push(a.text);
    else if (a.action === 'Get Clipboard') vars[a.out] = io.clipboard;
    else if (a.action === 'Format Date') {
      assert.equal(a.format, 'yyyy-MM-dd-HHmmss');
      vars[a.out] = value('Current Date').toISOString().slice(0, 19).replace('T', '-').replaceAll(':', '');
    } else if (a.action === 'Base64 Encode') vars[a.out] = Buffer.from(value(a.input), 'utf8').toString('base64');
    else if (a.action === 'Save File') {
      assert.equal(a.ask, false);
      let name = join(a.path);
      /* What iOS does on a name clash with Overwrite off is unconfirmed; here it keeps both. */
      for (let n = 2; !a.overwrite && io.files.has(name); n++) name = join(a.path).replace(/\.txt$/, ` ${n}.txt`);
      io.files.set(name, value(a.input));
    }
  }
  assert.equal(blocks.length, 0, 'If without End If');
  return { alerts, url };
}

export function phone({ app = APP, mode = 'fragment' } = {}) {
  const files = new Map([['ivault-app.txt', app]]);
  const actions = shortcuts(mode);
  let clock = Date.UTC(2026, 0, 1, 9);
  const io = { files, hash: appHash(app), now: () => new Date(clock += 1000) };
  const plain = (raw) => (mode === 'append' && raw ? Buffer.from(raw, 'base64').toString('utf8').slice(OPEN_TAG.length, -'</script>'.length) : raw);
  return {
    files, app, mode,
    /** The vault text in a file (default ivault-vault.txt), or '' when there is no file. */
    vault: (name = 'ivault-vault.txt') => plain(files.get(name) || ''),
    /** Names of the dated copies, oldest first. */
    copies: () => [...files.keys()].filter((n) => n.startsWith('ivault-copy-')).sort(),
    /** Shortcut "iVault". @returns {Promise<string>} 'Opened', or what the alert says */
    async open(p) {
      const { alerts, url } = run(actions.open, io);
      if (url === null) return alerts.at(-1);
      const tail = url.slice(app.length);
      assert.ok(url.startsWith(app));
      await openApp(p, mode === 'append' ? tail : tail.slice(1), app, mode);
      return 'Opened';
    },
    /** Shortcut "iVault Save". @returns {string} what it shows */
    save: (clipboard) => run(actions.save, { ...io, clipboard: String(clipboard) }).alerts.at(-1),
  };
}

/**
 * Taps `button`, then runs the save shortcut on what the page put on the clipboard.
 * @returns {Promise<{message: string, clip: string}>}
 */
export async function tapSave(p, ph, button = '#bar-save') {
  const before = p.log.shortcuts.length;
  await p.ev('window.__clip = null');
  await p.click(button);
  for (let i = 0; i < 100 && p.log.shortcuts.length === before; i++) await sleep(50);
  assert.equal(p.log.shortcuts[before], 'shortcuts://run-shortcut?name=iVault%20Save&input=clipboard', 'the save shortcut was not opened');
  const clip = await p.ev('window.__clip');
  assert.match(clip, /^IVAULT1\.[0-9a-f]{12}\.(0|[0-9a-f]{12})\.[A-Za-z0-9_-]+$/, 'clipboard is not one URL-safe vault line');
  return { message: ph.save(clip), clip };
}

/** Save, read "Saved", answer Yes. */
export async function saveAndConfirm(p, ph, button) {
  const r = await tapSave(p, ph, button);
  assert.equal(r.message, 'Saved');
  await p.click('#saved-yes');
  await p.wait('!IV.store.dirty && !IV.store.asking && !document.querySelector("#bar-save, #saved-yes, #lock-save")', 'marked saved');
  return r.clip;
}

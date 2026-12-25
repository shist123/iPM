// Reads the numbered actions out of docs/SHORTCUTS.md, so the simulator does exactly what the document says.
// A line it does not understand is an error, never skipped.
import { readFileSync } from 'node:fs';

export const DOC = readFileSync(new URL('../docs/SHORTCUTS.md', import.meta.url), 'utf8').replace(/\r\n?/g, '\n');

/** Text pieces in order: `typed text` and **variables**. */
const parts = (s) => [...s.matchAll(/`([^`]*)`|\*\*([^*]+)\*\*/g)].map((m) => (m[1] === undefined ? { v: m[2] } : { t: m[1] }));
const flag = (s, label) => {
  const m = new RegExp(label + ' \\*\\*(on|off)\\*\\*').exec(s);
  if (!m) throw new Error(`"${label}" on/off missing: ${s}`);
  return m[1] === 'on';
};
const must = (re, s) => {
  const m = re.exec(s);
  if (!m) throw new Error('Not understood: ' + s);
  return m;
};

function parse(line) {
  const [, action, rest] = must(/^\*\*([^*]+)\*\*(.*)$/, line);
  const named = / Name the result \*\*([^*]+)\*\*\./.exec(rest);
  const out = named && named[1];
  const body = rest.replace(/ Name the result .*$/, '');
  switch (action) {
    case 'Get File':
      return { action, out, path: must(/Folder Shortcuts, Path `([^`]+)`/, body)[1],
        picker: flag(body, 'Show Document Picker'), required: flag(body, 'Error If Not Found') };
    case 'Generate Hash': return { action, out, input: must(/^: \*\*SHA256\*\* of \*\*(\w+)\*\*\.$/, body)[1] };
    case 'If': {
      const m = must(/^: \*\*(\w+)\*\* \*(is|begins with)\* `([^`]+)`/, body);
      return { action, input: m[1], test: m[2], value: m[3] };
    }
    case 'Text':
      if (/^: the whole of `ivault-app\.txt`\.$/.test(body)) return { action, out, app: true };
      return { action, out, parts: parts(body.split(' No spaces')[0]) };
    case 'Open URLs': return { action, input: must(/^: \*\*(\w+)\*\*\.$/, body)[1] };
    case 'Show Alert': return { action, text: must(/^: `([^`]+)`\. /, body)[1], cancel: flag(body, 'Show Cancel Button') };
    case 'Get Clipboard': return { action, out };
    case 'Format Date': return { action, out, format: must(/\*\*Current Date\*\*, Date Format \*\*Custom\*\*, Format String `([^`]+)`/, body)[1] };
    case 'Base64 Encode': return { action, out, input: must(/^: \*\*(\w+)\*\*, Line Breaks \*\*None\*\*\.$/, body)[1] };
    case 'Save File': {
      const path = must(/Folder Shortcuts, Path (.+?), Overwrite If File Exists/, body)[1];
      return { action, input: must(/^: \*\*(\w+)\*\*\./, body)[1], path: parts(path),
        ask: flag(body, 'Ask Where To Save'), overwrite: flag(body, 'Overwrite If File Exists') };
    }
    case 'Otherwise': case 'End If': return { action };
    default: throw new Error('Unknown action: ' + line);
  }
}

const section = (heading) => {
  const from = DOC.indexOf('\n## ' + heading);
  if (from < 0) throw new Error('No section ' + heading);
  const to = DOC.indexOf('\n## ', from + 1);
  return DOC.slice(from, to < 0 ? DOC.length : to);
};

function numbered(heading) {
  const lines = section(heading).split('\n').filter((l) => /^\d+\. /.test(l));
  lines.forEach((l, i) => { if (parseInt(l, 10) !== i + 1) throw new Error('Numbering broken at: ' + l); });
  return lines.map((l) => parse(l.replace(/^\d+\. /, '')));
}

/** The iVault the signed, ready-made file holds: the app inside, no hash. */
export const readyOpen = () => numbered('What the ready-made "iVault" holds');

/** @returns {{open: object[], save: object[]}} the two shortcuts; mode 'append' applies the fallback section. */
export function shortcuts(mode = 'fragment') {
  const open = numbered('Shortcut "iVault"\n');
  const save = numbered('Shortcut "iVault Save"');
  if (mode === 'append') {
    const text = section('Fallback');
    must(/In "iVault" action 5, leave out the `#`\./, text);
    const [, after] = must(/add after action (\d+) the two below/, text);
    const [, now, before] = must(/save \*\*(\w+)\*\* instead of \*\*(\w+)\*\*/, text);
    open[4].parts = open[4].parts.filter((p) => p.t !== '#');
    for (const a of save) if (a.action === 'Save File' && a.input === before) a.input = now;
    save.splice(Number(after), 0, ...text.split('\n').filter((l) => /^\d+[ab]\. /.test(l)).map((l) => parse(l.replace(/^\d+[ab]\. /, ''))));
  }
  return { open, save };
}

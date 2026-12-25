// Builds dist/ivault-app.txt (the whole app as a data: URL, for the "iVault" shortcut), its hash, and
// dist/ivault.html (the same page, opened from disk as a desktop preview). No dependencies.
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

/**
 * How the vault text reaches the page. Change this one flag to switch.
 *  'fragment' (default): the shortcut opens ivault-app.txt + '#' + ivault-vault.txt. The text cannot inject HTML.
 *  'append': fallback if iOS drops the '#' part. The shortcut opens ivault-app.txt + ivault-vault.txt, and
 *    ivault-vault.txt holds base64 of an inert <script type="application/json"> block.
 * docs/SHORTCUTS.md gives the shortcut changes each one needs.
 */
export const HANDOFF = 'fragment';

const src = new URL('../src/', import.meta.url);
const dist = new URL('../dist/', import.meta.url);
// The HTML parser turns CRLF into LF before hashing, so hash what the browser will see.
const read = (p) => readFileSync(new URL(p, src), 'utf8').replace(/\r\n?/g, '\n');
const sha = (s) => `'sha256-${createHash('sha256').update(s, 'utf8').digest('base64')}'`;

/** Drops comments that start a line, indentation and blank lines. Code is otherwise untouched. */
export function shrink(code) {
  const bare = code.replace(/^[ \t]*\/\*[\s\S]*?\*\//gm, '').replace(/^[ \t]*\/\/.*$/gm, '');
  for (const line of bare.split('\n')) {
    // Indentation is only safe to drop while no string runs over a line end.
    if ((line.match(/(?<!\\)`/g) || []).length % 2) throw new Error('Multi-line template literal: ' + line);
    if (/\\$/.test(line)) throw new Error('Continued line: ' + line);
  }
  return bare.split('\n').map((l) => l.trim()).filter(Boolean).join('\n') + '\n';
}

/* ---- vendored @noble (ES modules) turned into one plain script, in dependency order ---- */
const NOBLE = ['hashes/utils', 'hashes/_u64', 'hashes/_md', 'hashes/sha2', 'hashes/hmac',
  'ciphers/utils', 'ciphers/_polyval', 'ciphers/aes'];

function wrapModule(name) {
  const dir = name.split('/')[0];
  const names = [];
  let code = read(`vendor/noble/${name}.js`)
    .replace(/^import \* as (\w+) from ["']\.\/([\w]+)\.js["'];$/gm, (m, as, file) => `const ${as} = M['${dir}/${file}'];`)
    .replace(/^import \{([^}]*)\} from ["']\.\/([\w]+)\.js["'];$/gm, (m, list, file) => `const {${list}} = M['${dir}/${file}'];`)
    .replace(/^export (async function|function|const|class) (\w+)/gm, (m, kind, id) => { names.push(id); return `${kind} ${id}`; })
    .replace(/^export \{([^}]*)\};$/gm, (m, list) => { names.push(...list.split(',').map((s) => s.trim()).filter(Boolean)); return ''; })
    .replace(/^export default (\w+);$/gm, (m, id) => { names.push('default: ' + id); return ''; });
  if (/^\s*(import|export)\b/m.test(code)) throw new Error('Unhandled import or export in ' + name);
  code = shrink(code.replace(/^\/\/# sourceMappingURL=.*$/gm, ''));
  return `M['${name}'] = (() => {\n'use strict';\n${code}return {${names.join(', ')}};\n})();\n`;
}

export function nobleBundle() {
  return `(() => {\nconst M = {};\n${NOBLE.map(wrapModule).join('')}` +
    '(globalThis.IV = globalThis.IV || {}).noble = {sha256: M[\'hashes/sha2\'].sha256, hmac: M[\'hashes/hmac\'].hmac, gcm: M[\'ciphers/aes\'].gcm};\n})();\n';
}

/** @returns {{html: string, appTxt: string}} */
export function build({ handoff = HANDOFF } = {}) {
  if (handoff !== 'fragment' && handoff !== 'append') throw new Error('Unknown handoff ' + handoff);
  const template = read('index.html');
  const styles = [...template.matchAll(/<link rel="stylesheet" href="([^"]+)">\n/g)].map((m) => m[1]);
  const scripts = [...template.matchAll(/<script src="([^"]+)"><\/script>\n/g)].map((m) => m[1]);
  const css = '\n' + shrink(styles.map(read).join('\n'));
  const js = `\n(globalThis.IV = globalThis.IV || {}).handoff = '${handoff}';\n` +
    nobleBundle() + shrink(scripts.map(read).join('\n'));
  if (/<\/script|<!--/i.test(js) || /<\/style/i.test(css)) throw new Error('Source would break out of its inline tag');
  if (/innerHTML|outerHTML|insertAdjacentHTML/.test(js)) throw new Error('HTML injection API in source');

  const csp = ["default-src 'none'", `script-src ${sha(js)}`, `style-src ${sha(css)}`, "connect-src 'none'",
    "base-uri 'none'", "form-action 'none'"].join('; ');
  let html = template.replace('<!--CSP-->', () => `<meta http-equiv="Content-Security-Policy" content="${csp}">`);
  for (const [pattern, block] of [[/<link rel="stylesheet" href="[^"]+">\n/g, `<style>${css}</style>\n`],
    [/<script src="[^"]+"><\/script>\n/g, `<script>${js}</script>\n`]]) {
    let first = true;
    html = html.replace(pattern, () => {
      const out = first ? block : '';
      first = false;
      return out;
    });
  }
  // Appended base64 only joins cleanly when the app's own base64 has no '=' padding.
  if (handoff === 'append') html += ' '.repeat((3 - (Buffer.byteLength(html) % 3)) % 3);
  return { html, appTxt: 'data:text/html;base64,' + Buffer.from(html, 'utf8').toString('base64') };
}

/** What the "iVault" shortcut's Generate Hash (SHA-256) must give for ivault-app.txt. */
export const appHash = (appTxt) => createHash('sha256').update(appTxt, 'utf8').digest('hex');

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const { html, appTxt } = build();
  mkdirSync(dist, { recursive: true });
  rmSync(new URL('site/', dist), { recursive: true, force: true });
  writeFileSync(new URL('ivault.html', dist), html);
  rmSync(new URL('app.txt', dist), { force: true });
  // Plain ASCII, no byte order mark, no trailing newline: the file's bytes and its text hash the same.
  writeFileSync(new URL('ivault-app.txt', dist), appTxt);
  writeFileSync(new URL('app-hash.txt', dist), appHash(appTxt));
  console.log(`built dist/ivault.html (${Buffer.byteLength(html)} bytes) and dist/ivault-app.txt (${appTxt.length} bytes, handoff: ${HANDOFF})`);
  console.log(`expected SHA-256 for the "iVault" shortcut (also in dist/app-hash.txt):\n${appHash(appTxt)}`);
}

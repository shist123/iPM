// Fills in the CSP hashes in probe.html and writes the two data: links. Run: node probe/make.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const at = (name) => new URL(name, import.meta.url);
const PREFIX = 'data:text/html;charset=utf-8;base64,';
const BIG_URL = 350000;

// The HTML parser turns CRLF into LF before hashing, so hash and ship LF.
let html = readFileSync(at('probe.html'), 'utf8').replace(/\r\n?/g, '\n');
const hash = (tag) => `'sha256-${createHash('sha256')
  .update(html.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`))[1], 'utf8').digest('base64')}'`;
const csp = `default-src 'none'; script-src ${hash('script')}; style-src ${hash('style')}; `
  + "base-uri 'none'; form-action 'none'";
html = html.replace(/(http-equiv="Content-Security-Policy" content=")[^"]*"/, (_, head) => head + csp + '"');
writeFileSync(at('probe.html'), html);

const link = (page) => PREFIX + Buffer.from(page, 'utf8').toString('base64');
const small = link(html);
// Padding goes before the script, so a cut-off link shows "Page runs: NO".
const spare = Math.floor((BIG_URL - PREFIX.length) / 4) * 3 - Buffer.byteLength(html);
const big = link(html.replace('<!--PAD--><!--/PAD-->', () => `<!--PAD${'x'.repeat(spare - 3)}--><!--/PAD-->`));

writeFileSync(at('probe-link.txt'), small);
writeFileSync(at('probe-big-link.txt'), big);
console.log(`probe.html ${Buffer.byteLength(html)} B, link ${small.length} B, big link ${big.length} B`);

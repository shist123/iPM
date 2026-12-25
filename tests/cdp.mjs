// Minimal Chrome DevTools Protocol driver for tests/e2e.mjs (Node 24 built-ins only).
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Page-side hooks: a movable clock, a recording clipboard, CSP violation log. */
const HOOKS = `
  window.__skew = 0;
  const realNow = Date.now.bind(Date);
  window.__pskew = 0;
  const perf = performance.now.bind(performance);
  performance.now = () => perf() + window.__pskew;
  window.__long = [];
  const realTimeout = window.setTimeout.bind(window);
  window.setTimeout = (fn, ms, ...rest) => {
    const id = realTimeout(fn, ms, ...rest);
    if (ms === 30000) window.__long.push({ fn, id });
    return id;
  };
  Date.now = () => realNow() + window.__skew;
  window.__csp = [];
  document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI));
  window.__clip = null;
  document.addEventListener('copy', (e) => {
    window.__clip = e.target && e.target.value !== undefined ? e.target.value : String(getSelection());
  }, true);
  if (navigator.clipboard) Object.defineProperty(navigator.clipboard, 'writeText',
    { configurable: true, value: (t) => { window.__clip = t; return Promise.resolve(); } });
`;

export async function launch() {
  const profile = mkdtempSync(path.join(tmpdir(), 'ivault-e2e-'));
  const child = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile,
    '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-background-networking',
    '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
  const portFile = path.join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 200 && !(existsSync(portFile) && readFileSync(portFile, 'utf8').includes('\n')); i++) await sleep(100);
  const [port, wsPath] = readFileSync(portFile, 'utf8').split('\n');
  const ws = new WebSocket(`ws://127.0.0.1:${port}${wsPath}`);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let id = 0;
  const waiting = new Map(), listeners = [];
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id) {
      const w = waiting.get(msg.id);
      waiting.delete(msg.id);
      if (msg.error) w.reject(new Error(w.method + ': ' + msg.error.message));
      else w.resolve(msg.result);
    } else for (const l of listeners) l(msg);
  };
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    waiting.set(++id, { resolve, reject, method });
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });
  async function close() {
    try { await Promise.race([send('Browser.close'), sleep(3000)]); } catch { /* already gone */ }
    await sleep(500);
    // Only the process tree started above, by pid.
    if (child.exitCode === null) {
      try {
        if (process.platform === 'win32') execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
        else child.kill('SIGKILL');
      } catch { /* exited meanwhile */ }
    }
    for (let i = 0; i < 20; i++) {
      try { rmSync(profile, { recursive: true, force: true }); return; } catch { await sleep(300); }
    }
    console.log('warning: temp profile left at ' + profile);
  }
  return { send, on: (l) => listeners.push(l), close };
}

export async function openPage(browser, { width = 393, height = 852, init = '', userAgent } = {}) {
  const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
  const send = (m, p) => browser.send(m, p, sessionId);
  /* shortcuts: navigations the page asked for, and "Leave page?" dialogs (accepted). */
  const log = { errors: [], requests: [], shortcuts: [], unloads: 0 };
  browser.on((msg) => {
    if (msg.sessionId !== sessionId) return;
    const p = msg.params;
    if (msg.method === 'Runtime.exceptionThrown') log.errors.push(p.exceptionDetails.exception?.description || p.exceptionDetails.text);
    if (msg.method === 'Runtime.consoleAPICalled' && (p.type === 'error' || p.type === 'warning' || p.type === 'assert')) {
      log.errors.push('console: ' + p.args.map((a) => a.value ?? a.description).join(' '));
    }
    if (msg.method === 'Page.frameRequestedNavigation' && p.url.startsWith('shortcuts:')) log.shortcuts.push(p.url);
    if (msg.method === 'Log.entryAdded' && (p.entry.level === 'error' || p.entry.source === 'security') && !p.entry.text.includes('shortcuts:')) {
      log.errors.push('log: ' + p.entry.text + ' ' + (p.entry.url || ''));
    }
    if (msg.method === 'Network.requestWillBeSent') log.requests.push(p.request.url);
    if (msg.method === 'Page.javascriptDialogOpening') {
      if (p.type === 'beforeunload') log.unloads++;
      else log.errors.push('dialog opened: ' + p.message);
      send('Page.handleJavaScriptDialog', { accept: true }).catch(() => {});
    }
  });
  for (const d of ['Page', 'Runtime', 'Network', 'Log', 'DOM']) await send(d + '.enable');
  await send('Page.addScriptToEvaluateOnNewDocument', { source: HOOKS + init });
  await send('Page.setInterceptFileChooserDialog', { enabled: true });
  if (userAgent) await send('Emulation.setUserAgentOverride', { userAgent });

  const page = { send, log, width };
  page.size = async (w, h = 852) => {
    page.width = w;
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: false });
  };
  await page.size(width, height);
  page.scheme = (value) => send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value }] });

  page.ev = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception?.description || r.exceptionDetails.text) + '\n in ' + expression);
    return r.result.value;
  };
  page.patience = 15000;
  page.wait = async (expression, what = expression, ms = page.patience) => {
    const end = Date.now() + ms;
    for (;;) {
      let v = false;
      try { v = await page.ev(expression); } catch (e) { if (Date.now() > end) throw e; }
      if (v) return v;
      if (Date.now() > end) {
        const text = await page.ev('document.body.innerText.slice(0, 600)').catch(() => '');
        throw new Error('timed out waiting for ' + what + '\nscreen: ' + text);
      }
      await sleep(40);
    }
  };
  page.goto = async (url) => {
    await send('Page.navigate', { url });
    await page.wait('document.readyState === "complete"');
  };
  page.reload = async () => {
    await page.ev('window.__old = 1');
    await send('Page.reload');
    await page.wait('!window.__old && document.readyState === "complete"', 'reload');
  };

  const locate = (selector, text) => `(() => {
    const all = [...document.querySelectorAll(${JSON.stringify(selector)})];
    const text = ${JSON.stringify(text ?? null)};
    return all.find((e) => text === null || e.textContent.trim() === text);
  })()`;
  /** A real mouse click, only once the element is still and not covered. */
  page.click = async (selector, text) => {
    await send('Page.bringToFront'); // a background tab takes no mouse events
    let last = '';
    const point = await page.wait(`(() => {
      const el = ${locate(selector, text)};
      if (!el || el.disabled || el.closest('[inert]')) return null;
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const r = el.getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      const hit = document.elementFromPoint(x, y);
      if (!hit || !(el === hit || el.contains(hit))) return null;
      if (el.closest('.layer, #push, #gate') && [...el.closest('.layer, #push, #gate').getAnimations({ subtree: true })]
        .some((a) => a.playState === 'running' && a.effect.getTiming().iterations !== Infinity)) return null;
      return { x, y };
    })()`, 'clickable ' + selector + (text ? ' "' + text + '"' : '')).catch((e) => { last = e.message; throw new Error(last); });
    for (const type of ['mousePressed', 'mouseReleased']) {
      await send('Input.dispatchMouseEvent', { type, x: point.x, y: point.y, button: 'left', clickCount: 1 });
    }
  };
  page.type = async (selector, value) => {
    await page.click(selector);
    await page.ev(`document.querySelector(${JSON.stringify(selector)}).select()`);
    if (value) await send('Input.insertText', { text: value });
    else await page.key('Backspace', 8);
  };
  page.key = async (key, code, modifiers = 0) => {
    const extra = key === 'Enter' ? { text: '\r' } : {};
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key, windowsVirtualKeyCode: code, modifiers, ...extra });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key, windowsVirtualKeyCode: code, modifiers });
  };
  page.setFile = async (file) => {
    const { result } = await send('Runtime.evaluate', { expression: 'document.getElementById("file-input")' });
    await send('DOM.setFileInputFiles', { files: [file], objectId: result.objectId });
  };
  page.shot = async (file) => {
    await page.settle();
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(file, Buffer.from(data, 'base64'));
  };
  page.settle = () => page.wait(`document.getAnimations().every((a) => a.playState !== 'running' || a.effect.getTiming().iterations === Infinity)`, 'animations');
  page.has = (text) => page.wait(`document.body.innerText.includes(${JSON.stringify(text)})`, 'text "' + text + '"');
  /** No sideways scroll and nothing poking out, except inside the chip strip. */
  page.noOverflow = async (label) => {
    await page.settle();
    const bad = await page.ev(`(() => {
      const w = innerWidth, out = [];
      if (document.documentElement.scrollWidth > w) out.push('document ' + document.documentElement.scrollWidth);
      for (const el of document.querySelectorAll('#app *')) {
        if (el.closest('.chips, .sr, [hidden]') && !el.matches('.chips')) continue;
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        if (r.right > w + 0.5 || r.left < -0.5) out.push((el.id || el.className.baseVal === undefined && el.className || el.tagName) + ' ' + r.left + '..' + r.right);
        if (el.matches('.scroll, .sheet-b, .gate, .group, .body') && el.scrollWidth > el.clientWidth + 1) out.push(el.className + ' scrolls ' + el.scrollWidth + '>' + el.clientWidth);
      }
      return out.slice(0, 5);
    })()`);
    assert.deepEqual(bad, [], `horizontal overflow: ${label} at ${page.width}px`);
  };
  return page;
}

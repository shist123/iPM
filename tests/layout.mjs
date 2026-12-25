// Page-side layout checks used by round2.e2e.mjs. Each returns a list of problems.
const COMMON = `
  const layer = () => [...document.querySelectorAll('#sheets .layer .sheet')].pop()
    || document.querySelector('#gate > *') || document.querySelector('#push > *') || document.getElementById('app');
  /* The part of an element that can actually be seen, after scrolling containers clip it. */
  const seen = (el, r = el.getBoundingClientRect()) => {
    let { left, right, top, bottom } = r;
    for (let p = el.parentElement; p; p = p.parentElement) {
      if (getComputedStyle(p).overflowY === 'visible' && getComputedStyle(p).overflowX === 'visible') continue;
      const c = p.getBoundingClientRect();
      left = Math.max(left, c.left); right = Math.min(right, c.right); top = Math.max(top, c.top); bottom = Math.min(bottom, c.bottom);
    }
    return right - left > 1 && bottom - top > 1 ? { left, right, top, bottom } : null;
  };
  const shown = (el) => !el.closest('.sr, [hidden], .bar') && getComputedStyle(el).visibility !== 'hidden';
  const name = (el) => (el.id || el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 30);
`;

/** Text that collides with other text, is cut off, or leaves the screen. */
export const collisions = `(() => { ${COMMON}
  const root = layer(), boxes = [], bad = [];
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const el = n.parentElement;
    if (!n.data.trim() || !shown(el) || el.closest('#sheets .toast, select, textarea')) continue;
    const range = document.createRange();
    range.selectNodeContents(n);
    for (const r of range.getClientRects()) {
      const v = seen(el, r);
      if (v) boxes.push({ el, ...v });
      if (!el.closest('.chips') && (r.right > innerWidth + 1 || r.left < -1)) bad.push('off screen: ' + name(el));
    }
    for (let p = el; p && p !== root; p = p.parentElement) {
      if (p.matches('.chips, .scroll, .sheet-b, .gate, .group, #app')) break;
      if (getComputedStyle(p).overflowX !== 'visible' && p.scrollWidth > p.clientWidth + 1) { bad.push('cut off: ' + name(el)); break; }
    }
  }
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      if (a.el === b.el || a.el.contains(b.el) || b.el.contains(a.el) || a.el.closest('.letter-h') || b.el.closest('.letter-h')) continue;
      const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      /* Line boxes of neighbouring lines may touch by a few pixels of leading. */
      if (w > 2 && h > Math.min(a.bottom - a.top, b.bottom - b.top) * 0.3) bad.push('collide: ' + name(a.el) + ' / ' + name(b.el));
    }
  }
  return [...new Set(bad)].slice(0, 6);
})()`;

/** Controls whose tap target is under 44x44. */
export const smallTargets = `(() => { ${COMMON}
  const bad = [];
  for (let el of layer().querySelectorAll('button, a[href], input:not([type=file]), select, textarea')) {
    if (el.type === 'checkbox') el = el.closest('label') || el;
    if (!shown(el) || el.disabled || !seen(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.width >= 43.5 && r.height >= 43.5) continue;
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const hits = (x, y) => { const at = document.elementFromPoint(x, y); return !!at && (at === el || el.contains(at)); };
    if (!hits(cx, cy)) continue;
    const dx = r.width >= 43.5 ? 0 : 21.5, dy = r.height >= 43.5 ? 0 : 21.5;
    if (!(hits(cx - dx, cy - dy) && hits(cx + dx, cy + dy))) bad.push(name(el) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
  }
  return [...new Set(bad)].slice(0, 8);
})()`;

/** Controls that the visible toast lies over. */
export const coveredByToast = `(() => { ${COMMON}
  const toast = document.querySelector('.toast div') || document.querySelector('#toast > div');
  if (!toast) return ['no toast'];
  const t = toast.getBoundingClientRect(), bad = [];
  for (const el of document.querySelectorAll('#app button, #app a[href], #app input, #app select')) {
    if (el.closest('[hidden]') || el.type === 'file') continue;
    const top = document.querySelector('#sheets .layer');
    if (top && !el.closest('#sheets')) continue;
    const r = seen(el);
    if (r && Math.min(r.right, t.right) - Math.max(r.left, t.left) > 1 && Math.min(r.bottom, t.bottom) - Math.max(r.top, t.top) > 1) bad.push(name(el));
  }
  return bad.slice(0, 5);
})()`;

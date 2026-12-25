/* iVault UI: DOM building, icons, small helpers. No innerHTML anywhere. */
(function () {
  'use strict';
  const IV = globalThis.IV;
  const UI = IV.ui = {};

  function append(el, kids) {
    for (const k of kids) {
      if (k === null || k === undefined || k === false) continue;
      if (Array.isArray(k)) append(el, k);
      else el.append(k.nodeType ? k : document.createTextNode(String(k)));
    }
  }

  /** h('div', {class, onclick, text, ...attrs}, ...children) */
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'text') el.textContent = v;
      else if (k === 'value') el.value = v;
      else if (k === 'checked') el.checked = !!v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    append(el, kids);
    return el;
  }

  const P = (d) => ['path', { d }];
  const C = (cx, cy, r) => ['circle', { cx, cy, r }];
  const R = (x, y, width, height, rx) => ['rect', { x, y, width, height, rx }];
  const EYE = [P('M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z'), C(12, 12, 3)];
  const ICONS = {
    login: [C(8, 8, 4.5), P('M11.2 11.2 20 20M16.5 16.5 19 14M14 14l2-2')],
    bank: [P('M3.5 9 12 4l8.5 5zM6 11.5v5M10 11.5v5M14 11.5v5M18 11.5v5M4 17.5h16M3 20.5h18')],
    card: [R(3, 5.5, 18, 13, 2.5), P('M3 10h18M6.5 14.5h4')],
    safe: [R(3.5, 3.5, 17, 15, 2), C(12, 11, 3.5), P('M12 7.5V9M6.5 18.5v2M17.5 18.5v2')],
    note: [P('M6.5 3.5H14l4.5 4.5v12.5h-12zM14 3.5V8h4.5M9 12h7M9 15h7M9 18h4')],
    contact: [C(12, 8, 4), P('M4.5 20.5c1-4.2 4-6 7.5-6s6.5 1.8 7.5 6')],
    vault: [R(3.5, 3.5, 17, 17, 2.5), C(12, 10, 2.5), P('M11 12.300 10.200 16.500h3.600L13 12.300')],
    generator: [P('M4.500 10a8 8 0 0 1 13.500-4L20 8M20 3.500V8h-4.500M19.500 14A8 8 0 0 1 6 18l-2-2M4 20.500V16h4.500')],
    check: [P('M12 3 4.500 6v5.500c0 4.600 3.100 7.800 7.500 9.500 4.400-1.700 7.500-4.900 7.500-9.500V6zM8.500 12l2.500 2.500 4.500-5')],
    settings: [P('M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1'), C(15, 6, 2), C(9, 12, 2), C(17, 18, 2)],
    plus: [P('M12 5v14M5 12h14')],
    search: [C(11, 11, 6.5), P('M16 16l4 4')],
    star: [P('M12 3.500l2.600 5.300 5.900.900-4.250 4.100 1 5.800L12 16.900 6.750 19.600l1-5.800L3.500 9.700l5.900-.900z')],
    eye: EYE,
    eyeoff: EYE.concat([P('M4 4l16 16')]),
    copy: [R(8.5, 8.5, 11.5, 11.5, 2), P('M15.500 5.500V5A1.500 1.500 0 0 0 14 3.500H5A1.500 1.500 0 0 0 3.500 5v9A1.500 1.500 0 0 0 5 15.500h.500')],
    tick: [P('M5 12.500l4.500 4.500L19 7.500')],
    edit: [P('M4 20l1-4.500L15.500 5a2.100 2.100 0 0 1 3 3L8 18.500zM13.500 7l3.500 3.500')],
    trash: [P('M4.500 7h15M9.500 7V4.500h5V7M6.500 7l1 13h9l1-13M10 11v5M14 11v5')],
    chevron: [P('M9 5l7 7-7 7')],
    back: [P('M15 5l-7 7 7 7')],
    close: [P('M6 6l12 12M18 6 6 18')],
    lock: [R(5, 10.5, 14, 10, 2), P('M8 10.500V8a4 4 0 0 1 8 0v2.500')],
    external: [P('M13 4.500h6.500V11M19.500 4.500 11 13M17 14v4.500a1.500 1.500 0 0 1-1.500 1.500h-10A1.500 1.500 0 0 1 4 18.500v-10A1.500 1.500 0 0 1 5.500 7H10')],
    warn: [P('M12 4 2.800 20h18.400zM12 10v4.500M12 17.200v.300')],
  };

  const NS = 'http://www.w3.org/2000/svg';
  function icon(name, size) {
    const svg = document.createElementNS(NS, 'svg');
    const base = {
      viewBox: '0 0 24 24', width: size || 22, height: size || 22, fill: 'none', stroke: 'currentColor',
      'stroke-width': '1.75', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false',
    };
    for (const [k, v] of Object.entries(base)) svg.setAttribute(k, v);
    for (const [tag, attrs] of ICONS[name] || []) {
      const node = document.createElementNS(NS, tag);
      for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
      svg.append(node);
    }
    return svg;
  }

  /** The brass nameplate. */
  function plate(text, big) {
    return h('div', { class: 'plate' + (big ? ' big' : '') },
      h('span', { class: 'screw l', 'aria-hidden': 'true' }),
      h('span', { class: 'txt', text }),
      h('span', { class: 'screw r', 'aria-hidden': 'true' }));
  }

  /** Coloured spans, one per run of letters, digits or symbols. */
  function colorize(value) {
    return (String(value).match(/[0-9]+|[\p{L}\p{M}\s]+|[^0-9\p{L}\p{M}\s]+/gu) || []).map((run) =>
      h('span', { class: /^[0-9]/.test(run) ? 'r-d' : /^[\p{L}\p{M}\s]/u.test(run) ? 'r-l' : 'r-s', text: run }));
  }

  /** Display groups with margin gaps, so copied text has no spaces. */
  const grouped = (groups, colour) => groups.map((g, i) =>
    h('span', { class: i < groups.length - 1 ? 'gap' : '' }, colour ? colorize(g) : g));

  const reduced = () => !!(globalThis.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  /** Web Animations (allowed under the CSP). Resolves when done. */
  function animate(el, frames, ms) {
    if (!el.animate) return Promise.resolve();
    const fr = reduced() ? [{ opacity: frames[0].opacity === undefined ? 1 : frames[0].opacity },
      { opacity: frames[frames.length - 1].opacity === undefined ? 1 : frames[frames.length - 1].opacity }] : frames;
    const a = el.animate(fr, { duration: reduced() ? 120 : ms, easing: 'cubic-bezier(.32,.72,0,1)' });
    return a.finished.catch(() => {});
  }

  /* A stored time from a wrong clock must still print as a date. */
  const sane = (ms) => Math.min(Math.max(Number(ms) || 0, Date.UTC(2000, 0, 1)), Date.now());
  const dateText = (ms) => new Date(sane(ms)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const monthText = (ms) => new Date(sane(ms)).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });

  /** One or two letters from the start of the first two words. */
  function monogram(title) {
    const words = String(title).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    return words.slice(0, 2).map((w) => [...w][0].toUpperCase()).join('');
  }

  Object.assign(UI, { monogram, h, icon, plate, colorize, grouped, animate, reduced, dateText, monthText });
})();

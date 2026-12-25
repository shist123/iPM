/* iVault UI: generator, as a tab and as a sheet. */
(function () {
  'use strict';
  const IV = globalThis.IV;
  const UI = IV.ui;
  const { h, colorize } = UI;

  /* Settings only, never generated values. */
  const opts = {
    mode: 'random',
    random: { length: 20, upper: true, lower: true, digits: true, symbols: true, skipLookalikes: false },
    phrase: { words: 7, separator: '-', capitalise: false, digit: false },
  };

  function slider(label, min, max, value, onchange) {
    const id = UI.uid();
    const out = h('span', { class: 'num', text: String(value) });
    const input = h('input', { type: 'range', id, min, max, step: 1, value: String(value) });
    input.addEventListener('input', () => { out.textContent = input.value; onchange(Number(input.value)); });
    return h('div', { class: 'slider-row' }, h('div', { class: 'top' }, h('label', { for: id, text: label }), out), input);
  }

  /** @returns {{nodes: Node[], value: () => string}} */
  function body() {
    let current = '';
    const output = h('div', { class: 'output secret', id: 'gen-output' });
    const meter = UI.meter();
    const controls = h('div', { class: 'stack' });

    function make() {
      const result = opts.mode === 'random' ? IV.generate.password(opts.random) : IV.generate.passphrase(opts.phrase);
      current = result.value;
      output.classList.toggle('phrase', opts.mode !== 'random');
      output.replaceChildren(h('span', null, colorize(current)));
      const score = UI.scoreOfBits(result.bits);
      meter.set(score, UI.SCORE_WORDS[score] + ' · About ' + Math.round(result.bits) + ' bits');
    }

    function classSwitches() {
      const rows = [];
      const lockLast = () => {
        const on = rows.filter((r) => r.key && opts.random[r.key]);
        for (const r of rows) {
          if (!r.key) continue;
          const only = on.length === 1 && on[0] === r;
          r.row.sw.disabled = only;
          r.row.note.hidden = !only;
          r.row.note.textContent = only ? 'At least one kind stays on' : '';
        }
      };
      for (const [key, label] of [['upper', 'Capital letters'], ['lower', 'Lowercase'], ['digits', 'Digits'],
        ['symbols', 'Symbols'], ['skipLookalikes', 'Skip look-alikes (l 1 I O 0)']]) {
        const row = UI.toggleRow(label, opts.random[key], (v) => { opts.random[key] = v; lockLast(); make(); });
        rows.push({ key: key === 'skipLookalikes' ? null : key, row });
      }
      lockLast();
      return h('div', { class: 'group' }, rows.map((r) => r.row.root));
    }

    function draw() {
      if (opts.mode === 'random') {
        controls.replaceChildren(
          h('div', { class: 'group' }, slider('Length', 8, 64, opts.random.length, (v) => { opts.random.length = v; make(); })),
          classSwitches());
      } else {
        const sep = h('div', { class: 'toggle-row' }, h('span', { class: 'grow', text: 'Separator' }),
          UI.segmented([['-', '-'], ['.', '.'], [' ', 'space']], opts.phrase.separator, (v) => { opts.phrase.separator = v; make(); }, 'Separator'));
        controls.replaceChildren(
          h('div', { class: 'group' }, slider('Words', 4, 10, opts.phrase.words, (v) => { opts.phrase.words = v; make(); })),
          h('div', { class: 'group' }, sep,
            UI.toggleRow('Capitalise words', opts.phrase.capitalise, (v) => { opts.phrase.capitalise = v; make(); }).root,
            UI.toggleRow('Add a digit', opts.phrase.digit, (v) => { opts.phrase.digit = v; make(); }).root));
      }
      make();
    }

    const copy = UI.button('Copy', { kind: 'secondary', id: 'gen-copy', onclick: () => UI.copy(current, 'Password copied', output) });
    const fresh = UI.button('New one', { kind: 'secondary', id: 'gen-new', onclick: make });
    const mode = UI.segmented([['random', 'Random'], ['passphrase', 'Passphrase']], opts.mode, (v) => { opts.mode = v; draw(); }, 'Kind of password');
    draw();
    return {
      nodes: [h('div', { class: 'stack' }, output, meter.root, h('div', { class: 'pair' }, fresh, copy)), mode, controls],
      value: () => current,
    };
  }

  function openGenerator(use) {
    const sheet = UI.openSheet({ title: 'Generator', tall: true });
    const g = body();
    sheet.body.append(...g.nodes, UI.button('Use this password', { id: 'gen-use', onclick: () => { const v = g.value(); sheet.close(); use(v); } }));
  }

  UI.views.generator = () => {
    const view = UI.screen('Generator');
    view.body.append(...body().nodes);
    return view;
  };
  UI.openGenerator = openGenerator;
})();

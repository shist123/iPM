/* iVault UI: Security tab. */
(function () {
  'use strict';
  const IV = globalThis.IV;
  const UI = IV.ui;
  const { h, icon } = UI;

  function row(entry, reason) {
    return h('div', { class: 'row tiled split', 'data-id': entry.id },
      h('button', { type: 'button', class: 'row-main', onclick: () => UI.openDetail(entry.id) },
        UI.tile(entry),
        h('span', { class: 'grow' }, h('span', { class: 't', text: entry.title }), h('span', { class: 's num', text: reason })),
        h('span', { class: 'end' }, icon('chevron'))));
  }

  function section(key, title, count, groups) {
    return h('section', { 'data-section': key },
      h('h2', { class: 'group-h' }, h('span', { text: title }), h('span', { class: 'num', text: String(count) })),
      count ? h('div', { class: 'repeat' }, groups) : h('div', { class: 'group' }, h('div', { class: 'row' }, h('span', { class: 'meta', text: 'None' }))));
  }
  const group = (rows) => h('div', { class: 'group' }, rows);

  UI.views.security = () => {
    const view = UI.screen('Security');
    const r = IV.audit.run(IV.vault.list());
    if (!r.checked) {
      view.body.append(UI.empty('check', 'No passwords to check yet', 'Add a login or online banking password.', 'Add item', () => UI.openPicker()));
      return view;
    }
    const summary = !r.attention ? 'No problems found'
      : r.attention === 1 ? '1 password needs attention' : r.attention + ' passwords need attention';
    view.body.append(
      h('p', { class: 'summary num', id: 'summary', text: summary }),
      section('weak', 'Weak passwords', r.weak.length, group(r.weak.map((e) => row(e, 'Easy to guess')))),
      section('reused', 'Reused', r.reused.reduce((n, g) => n + g.entries.length, 0),
        r.reused.map((g) => group(g.entries.map((e) => row(e, 'Used on ' + g.count + ' items'))))),
      section('old', 'Not changed in a year', r.old.length, group(r.old.map((e) => row(e, 'Unchanged since ' + UI.monthText(e.since))))),
      h('p', { class: 'foot group-f', text: 'Checked on this iPhone. iVault can’t tell whether a password has appeared in a data breach.' }));
    return view;
  };
})();

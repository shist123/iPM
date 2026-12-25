/* iVault UI: vault list with search, type chips and favourites. */
(function () {
  'use strict';
  const IV = globalThis.IV;
  const UI = IV.ui;
  const { h, icon } = UI;

  const CHIPS = [['all', 'All'], ['login', 'Logins'], ['card', 'Cards'], ['bank', 'Banks'],
    ['safe', 'Codes'], ['note', 'Notes'], ['contact', 'Contacts']];
  const COPY = { login: ['password', 'Password'], card: ['number', 'Card number'], safe: ['combination', 'Combination'] };
  const A_TYPE = { login: 'a login', card: 'a card', bank: 'a bank account', safe: 'a code', note: 'a note', contact: 'a contact' };
  const PLURAL = { login: 'logins', card: 'cards', bank: 'banks', safe: 'codes', note: 'notes', contact: 'contacts' };

  function row(item) {
    const spec = COPY[item.type];
    const value = spec ? item.fields[spec[0]] : '';
    const sub = IV.model.subtitle(item);
    const main = h('button', { type: 'button', class: 'row-main', onclick: () => UI.openDetail(item.id) },
      UI.tile(item),
      h('span', { class: 'grow' }, h('span', { class: 't', text: item.title }),
        sub ? h('span', { class: 's num', text: sub }) : null),
      value ? null : h('span', { class: 'end' }, icon('chevron')));
    const el = h('div', { class: 'row tiled split' + (value ? ' has-copy' : ''), 'data-id': item.id }, main);
    if (value) {
      const btn = UI.iconButton('copy', 'Copy ' + spec[1].toLowerCase() + ' for ' + item.title, () => {
        const current = IV.vault.isUnlocked && IV.vault.get(item.id);
        if (current) UI.copy(current.fields[spec[0]], spec[1] + ' copied', el, btn);
      });
      el.append(btn);
    }
    return el;
  }

  const section = (title, items) => h('section', null,
    h('h2', { class: 'group-h' }, h('span', { text: title })), h('div', { class: 'group' }, items.map(row)));

  const INDEX_OVER = 12;
  const letterOf = (title) => {
    const first = [...title.normalize('NFD')][0] || '';
    return /\p{L}/u.test(first) ? first.toUpperCase() : '#';
  };
  /** All items with a sticky header per first letter. */
  function indexed(title, items) {
    const letters = new Map();
    for (const item of items) {
      const key = letterOf(item.title);
      if (!letters.has(key)) letters.set(key, []);
      letters.get(key).push(item);
    }
    return h('section', null, h('h2', { class: 'group-h' }, h('span', { text: title })),
      [...letters].map(([key, list]) => h('div', { class: 'letter' },
        h('h3', { class: 'letter-h', text: key }), h('div', { class: 'group' }, list.map(row)))));
  }

  function vaultView() {
    const state = UI.S.state;
    const add = UI.iconButton('plus', 'Add item', () => UI.openPicker(), 'accent');
    add.id = 'add';
    const view = UI.screen('Vault', add);
    const results = view.body;
    results.classList.add('results');
    const items = IV.vault.list();

    const input = h('input', {
      type: 'search', id: 'search', placeholder: 'Search', 'aria-label': 'Search', autocomplete: 'off',
      autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'search', value: state.query,
    });
    const clear = UI.iconButton('close', 'Clear search', () => { input.value = ''; input.focus(); change(); });
    const chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Filter by type' },
      CHIPS.map(([id, label]) => h('button', {
        type: 'button', class: 'chip', 'data-filter': id, 'aria-pressed': String(state.filter === id), text: label,
        onclick: (e) => {
          state.filter = id;
          for (const c of chips.children) c.setAttribute('aria-pressed', String(c === e.currentTarget));
          e.currentTarget.scrollIntoView({ inline: 'nearest', block: 'nearest' });
          draw();
        },
      })));

    function draw() {
      clear.hidden = !state.query;
      const found = IV.model.search(items, state.query, state.filter);
      const query = state.query.trim();
      if (!items.length) {
        results.replaceChildren(UI.empty('vault', 'Nothing in the box yet', 'Add a login, card or code to start.', 'Add item', () => UI.openPicker()));
      } else if (!found.length && query) {
        results.replaceChildren(UI.empty('search', 'No matches for “' + query + '”', 'Check the spelling or clear the filter.', 'Clear search', () => {
          state.filter = 'all';
          for (const c of chips.children) c.setAttribute('aria-pressed', String(c.getAttribute('data-filter') === 'all'));
          input.value = '';
          change();
        }));
      } else if (!found.length) {
        results.replaceChildren(UI.empty(state.filter, 'No ' + PLURAL[state.filter] + ' yet', '', 'Add ' + A_TYPE[state.filter], () => UI.openForm(IV.model.blank(state.filter))));
      } else {
        const favourites = state.filter === 'all' && !query ? found.filter((i) => i.favourite) : [];
        results.replaceChildren(...[favourites.length ? section('Favourites', favourites) : null,
          state.filter === 'all' && !query ? (found.length > INDEX_OVER ? indexed : section)('All items', found)
            : section(found.length + (found.length === 1 ? ' item' : ' items'), found)].filter(Boolean));
      }
    }
    function change() { state.query = input.value; draw(); }
    input.addEventListener('input', change);

    /* An older copy put back in place of the file opens normally, so show how old this one is. */
    const at = IV.vault.savedAt();
    if (at && !IV.store.dirty && !UI.preview) {
      view.scroll.insertBefore(h('p', { class: 'foot saved-at num', id: 'saved-at', text: 'Vault last saved ' +
        new Date(at).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) }), results);
    }
    view.scroll.insertBefore(h('div', { class: 'search' }, icon('search'), input, clear), results);
    view.scroll.insertBefore(chips, results);
    draw();
    return view;
  }

  UI.views.vault = vaultView;
})();

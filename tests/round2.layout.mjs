// Round 2 accessibility, layout and polish checks.
import { openApp } from './harness.mjs';
import path from 'node:path';

export function layoutChecks({ login, note, collisions, smallTargets }) {
  const zoom = (t, on) => t.p.ev(`document.documentElement.style.fontSize = '${on ? '32px' : ''}'`);

  /** Visits the main screens of an unlocked vault of sample items, calling `check(name)` on each. */
  async function walk(t, check) {
    const long = { ...login('long', 'An extraordinarily long item title that keeps going'), favourite: true };
    await t.fresh([...(await t.demo()), long]);
    const cancel = async () => { await t.tap('[data-act="cancel"]'); await t.noSheet(); };
    const back = async () => { await t.tap('[data-act="back"]'); await t.p.wait('!document.querySelector("#push .detail")'); };
    await check('10-vault');
    for (const [title, name] of [['Example Mail', '20-login'], ['Demo Visa', '21-card'], ['Everyday account', '22-bank'],
      ['Garden shed padlock', '23-code'], ['Dr Sam Fictional', '25-contact']]) {
      await t.open(title);
      await check(name);
      await back();
    }
    await t.open('Example Mail');
    await t.tap('button', 'Large view');
    await check('26-large-view');
    await cancel();
    await t.tap('#delete');
    await check('27-delete');
    await t.p.key('Escape', 27);
    await t.noSheet();
    await t.tap('#edit');
    await check('31-edit-login');
    await cancel();
    await back();
    await t.tap('#add');
    await check('28-picker');
    await t.tap('[data-type="contact"]');
    await check('30-add-contact');
    await cancel();
    await t.tab('generator');
    await check('40-generator');
    await t.tab('security');
    await check('50-security');
    await t.tab('settings');
    await check('60-settings');
    await t.tap('#change-password');
    await check('61-change-password');
    await cancel();
    await t.tap('#erase');
    await check('64-erase');
    await cancel();
    await t.tap('#lock-now');
    await t.locked();
    await check('70-lock');
    await t.p.ev('IV.vault.erase()');
    await openApp(t.p); // run the shortcut again, with no vault file
    await t.p.wait('!!document.getElementById("setup-start")');
    await check('01-welcome');
    await t.tap('#setup-start');
    await check('02-create');
  }

  return [
    ['R12 every visible input is named by its label in the accessibility tree', async (t) => {
      let count = 0;
      await walk(t, async (screen) => {
        const total = await t.p.ev('(window.__inputs = [...document.querySelectorAll("#app input, #app textarea, #app select")].filter((e) => e.type !== "file" && e.offsetParent && !e.closest("[inert]"))).length');
        for (let i = 0; i < total; i++) {
          const expected = await t.p.ev(`(() => { const e = window.__inputs[${i}]; return (e.labels[0]?.textContent || e.getAttribute('aria-label') || '').trim(); })()`);
          const { result } = await t.p.send('Runtime.evaluate', { expression: `window.__inputs[${i}]` });
          const { nodes } = await t.p.send('Accessibility.getPartialAXTree', { objectId: result.objectId, fetchRelatives: false });
          t.assert.ok(expected, `${screen}: input ${i} has no label`);
          t.assert.equal(nodes[0].name?.value?.trim(), expected, screen);
          count++;
        }
      });
      t.assert.ok(count >= 25, 'checked only ' + count);
    }],

    ['R12 lock screen shows its label, with the error between the field and Unlock', async (t) => {
      await t.fresh([]);
      await t.p.ev('IV.ui.lock()');
      t.assert.equal(await t.p.ev('document.querySelector(".lock label")?.textContent'), 'Master password');
      await t.p.type('#lock-password', 'wrong wrong wrong');
      await t.p.key('Enter', 13);
      await t.p.has('That password didn’t open the vault.');
      await t.p.settle();
      const [field, message, button] = await t.p.ev('["#lock-password", ".lock .msg", "#unlock"].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.top, r.bottom]; })');
      t.assert.ok(field[1] <= message[0] + 1 && message[1] <= button[0] + 1, JSON.stringify([field, message, button]));
    }],

    ['R13 200% text at 320px: nothing collides, is cut off or leaves the screen', async (t) => {
      const problems = [];
      await walk(t, async (screen) => {
        await t.p.size(320, 700);
        await zoom(t, true);
        await t.p.settle();
        const found = await t.p.ev(collisions);
        if (found.length) problems.push(screen + ': ' + found.join(' | '));
        await t.p.shot(path.join(t.shots, `big-${screen}.png`));
        await zoom(t, false);
        await t.p.size(393);
        await t.sleep(250);
        await t.p.settle();
      });
      t.assert.deepEqual(problems, []);
    }],

    ['R13 200% text at 320px: the remaining screens, sheets and states', async (t) => {
      const problems = [];
      const check = async (screen) => {
        await t.p.size(320, 700);
        await zoom(t, true);
        await t.p.settle();
        const found = await t.p.ev(collisions);
        if (found.length) problems.push(screen + ': ' + found.join(' | '));
        await t.p.shot(path.join(t.shots, `big-${screen}.png`));
        await zoom(t, false);
        await t.p.size(393);
        await t.sleep(250);
        await t.p.settle();
      };
      await t.fresh([]);
      await check('03-vault-empty');
      await t.tab('security');
      await check('51-security-empty');
      await t.tab('generator');
      await t.tap('button', 'Passphrase');
      await check('41-passphrase');
      const backup = await t.file('two.ivault', [login('y', 'Why'), login('z', 'Zed')]);
      await t.fresh([login('a', 'Mail', 'Old-Secret-111!'), note('n', 'Memo', 'Some words in a note')]);
      await t.p.type('#search', 'nothing matches this');
      await check('11-search-empty');
      await t.p.type('#search', '');
      await t.open('Memo');
      await t.tap('button', 'Show note');
      await check('24-note');
      await t.tap('[data-act="back"]');
      await t.p.wait('!document.querySelector("#push .detail")');
      await t.p.ev('IV.vault.save({ ...IV.vault.get("a"), fields: { username: "u", password: "New-Secret-222!" } }).then(() => IV.ui.refresh())');
      await t.open('Mail');
      await t.p.ev('document.getElementById("history").scrollIntoView()');
      await check('90-previous-passwords');
      await t.tap('#edit');
      await t.p.type('#f-title', 'changed');
      await t.p.key('Escape', 27);
      await check('91-discard');
      await t.fresh([login('a', 'Mail')]);
      await t.tab('settings');
      await t.tap('#export');
      await check('92-export-confirm');
      await t.tap('#export-seen');
      await check('93-toast');
      await t.tap('#import');
      await t.p.setFile(backup);
      await t.p.wait('!!document.getElementById("backup-password")');
      await check('62-import-password');
      await t.p.type('#backup-password', t.PW);
      await t.tap('#backup-go');
      await t.p.wait('!!document.getElementById("import-merge")');
      await check('63-import-choice');
      await t.tap('#import-replace');
      await check('94-replace-confirm');
      await t.p.ev('IV.ui.lock()');
      await t.p.type('#lock-password', 'wrong wrong wrong');
      await t.p.key('Enter', 13);
      await t.p.has('That password didn’t open the vault.');
      await check('71-lock-wrong');
      await t.p.ev('IV.ui.showSetup()');
      await check('00-welcome-warning');
      t.assert.deepEqual(problems, []);
    }],

    ['R13 Dynamic Type is wired behind @supports and leaves the default size alone', async (t) => {
      await t.fresh([]);
      const css = await t.p.ev('document.querySelector("style").textContent');
      t.assert.match(css, /@supports \(font: -apple-system-body\)[^@]*font: -apple-system-body/);
      t.assert.equal(await t.p.ev('getComputedStyle(document.body).fontSize'), '17px');
    }],

    ['R14 combinations never break inside a group and are centred under label-row buttons', async (t) => {
      await t.fresh([{ id: 'c', type: 'safe', title: 'Vault door', fields: { combination: '12-345678901234567890-7 31' } },
        { id: 'd', type: 'safe', title: 'Shed', fields: { combination: '31-07-45' } }]);
      for (const [title, big] of [['Vault door', false], ['Vault door', true], ['Shed', false]]) {
        await t.open(title);
        await t.p.size(320, 700);
        await zoom(t, big);
        await t.tap('[aria-label="Show combination"]');
        await t.p.settle();
        const r = await t.p.ev(`(() => {
          const row = document.querySelector('[data-field="combination"]'), v = row.querySelector('.value');
          const groups = [...v.querySelectorAll('.grp')];
          const boxes = groups.map((g) => g.getBoundingClientRect());
          const line = boxes.filter((b) => Math.abs(b.top - boxes[0].top) < 2);
          const mid = (Math.min(...line.map((b) => b.left)) + Math.max(...line.map((b) => b.right))) / 2;
          const box = row.getBoundingClientRect();
          const eye = row.querySelector('[aria-label="Hide combination"]').getBoundingClientRect();
          return { lines: groups.map((g) => g.getClientRects().length), off: line.length === groups.length ? mid - (box.left + box.width / 2) : 0,
            inside: boxes.every((b) => b.left >= box.left && b.right <= box.right + 1), above: eye.bottom <= boxes[0].top + 1 };
        })()`);
        t.assert.ok(r.lines.length && r.lines.every((n) => n === 1), 'broken group ' + JSON.stringify(r));
        t.assert.ok(Math.abs(r.off) <= 3, 'not centred ' + JSON.stringify(r));
        t.assert.ok(r.inside && r.above, JSON.stringify(r));
        await zoom(t, false);
        await t.p.size(393);
        await t.tap('[data-act="back"]');
        await t.p.wait('!document.querySelector("#push .detail")');
      }
    }],

    ['R17 every tap target is at least 44x44', async (t) => {
      const problems = [];
      await walk(t, async (screen) => {
        await t.p.settle();
        const found = await t.p.ev(smallTargets);
        if (found.length) problems.push(screen + ': ' + found.join(' | '));
      });
      t.assert.deepEqual(problems, []);
    }],

    ['R20 tiles: monogram for named items, icon for codes and notes, type read aloud', async (t) => {
      await t.fresh([login('a', 'Zebra mail'), note('n', 'Memo'), { id: 'c', type: 'safe', title: 'Door', fields: {} },
        { id: 'k', type: 'contact', title: 'Ann', fields: {} }]);
      const rows = await t.p.ev(`[...document.querySelectorAll('#main .row-main')].map((r) => [r.querySelector('.tile').textContent, !!r.querySelector('.tile svg'), r.querySelector('.sr')?.textContent])`);
      t.assert.deepEqual(rows, [['A', false, 'Contact: '], ['', true, 'Safe or code: '], ['', true, 'Secure note: '], ['ZM', false, 'Login: ']]);
    }],

    ['R21 over 12 items get sticky A-Z headers', async (t) => {
      const many = Array.from({ length: 60 }, (_, i) => login('i' + i, String.fromCharCode(65 + (i % 20)) + ' account ' + i));
      await t.fresh(many.slice(0, 12));
      t.assert.equal(await t.p.ev('document.querySelectorAll(".letter-h").length'), 0);
      await t.fresh(many);
      t.assert.equal(await t.p.ev('document.querySelectorAll(".letter-h").length'), 20);
      await t.p.shot(path.join(t.shots, '80-sixty-items-top.png'));
      await t.p.ev('document.querySelector("#main .scroll").scrollTop = 900');
      await t.sleep(200);
      const stuck = await t.p.ev('(() => { const top = document.querySelector("#main .bar").getBoundingClientRect().bottom; return [...document.querySelectorAll(".letter-h")].some((h) => Math.abs(h.getBoundingClientRect().top - top) < 3); })()');
      t.assert.ok(stuck, 'no header stuck under the bar');
      await t.p.shot(path.join(t.shots, '81-sixty-items-scrolled.png'));
    }],

    ['R22 form fields sit in grouped lists with hairlines, labels visible, errors clear', async (t) => {
      await t.fresh([]);
      await t.tap('#add');
      await t.tap('[data-type="bank"]');
      const r = await t.p.ev(`(() => {
        const fields = [...document.querySelectorAll('.sheet .field')];
        return { loose: fields.filter((f) => !f.closest('.group.fields')).length,
          unlabelled: fields.filter((f) => !f.querySelector('label, .label')?.offsetHeight).length,
          line: getComputedStyle(document.querySelector('.group.fields > * + *') || document.body, '::before').height };
      })()`);
      t.assert.deepEqual(r, { loose: 0, unlabelled: 0, line: '1px' });
      await t.tap('#save');
      t.assert.equal(await t.p.ev('getComputedStyle(document.getElementById("f-title")).borderTopWidth'), '2px');
    }],

    ['R23 card face is about 2:1 and holds the only number, with reveal and copy', async (t) => {
      await t.fresh(await t.demo());
      await t.open('Demo Visa');
      const r = await t.p.ev(`(() => {
        const face = document.querySelector('.cardface'), box = face.getBoundingClientRect();
        return { ratio: box.width / box.height, numbers: document.querySelectorAll('#push [data-field="number"]').length,
          onFace: !!face.querySelector('[data-field="number"] [aria-label="Show card number"]') && !!face.querySelector('[aria-label="Copy card number"]') };
      })()`);
      t.assert.ok(r.ratio > 1.8 && r.ratio < 2.2, 'ratio ' + r.ratio);
      t.assert.deepEqual([r.numbers, r.onFace], [1, true]);
      await t.tap('.cardface [aria-label="Show card number"]');
      t.assert.equal(await t.p.ev('document.querySelector(".cardface .value").textContent'), '4242424242424242');
    }],
  ];
}

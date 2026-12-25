// The round 2 checks: [name, async (t) => {}]. See round2.e2e.mjs for the helpers in `t`.
import path from 'node:path';
import { collisions, smallTargets, coveredByToast } from './layout.mjs';
import { layoutChecks } from './round2.layout.mjs';

const login = (id, title, password = 'Zx9!kQ2#mB7$pL4&', more = {}) =>
  ({ id, type: 'login', title, fields: { username: 'u@example.com', password }, ...more });
const note = (id, title, body = 'b') => ({ id, type: 'note', title, fields: { body } });
const DOM = 'document.getElementById("app").outerHTML';

export const checks = [
  ['R1 remove sample items keeps an edited sample', async (t) => {
    const demo = await t.demo();
    await t.fresh(demo);
    await t.p.ev('IV.vault.save({ ...IV.vault.get("demo-1"), title: "My real mail" }).then(() => IV.ui.refresh())');
    await t.tab('settings');
    await t.tap('#remove-samples');
    await t.tap('#confirm-action');
    await t.noSheet();
    t.assert.deepEqual(await t.p.ev('IV.vault.list().map((i) => i.title)'), ['My real mail']);
  }],

  ['R2 a download is recorded only after the person confirms it', async (t) => {
    await t.fresh([login('a', 'Mail')]);
    await t.tab('settings');
    await t.tap('#export');
    await t.sleep(300);
    t.assert.equal(await t.p.ev('IV.vault.prefs().lastBackup'), null, 'recorded before confirming');
    await t.tap('#export-missing');
    await t.noSheet();
    t.assert.equal(await t.p.ev('IV.vault.prefs().lastBackup'), null);
    await t.tap('#export');
    await t.tap('#export-seen');
    await t.toastText('Backup saved. It opens with your current master password.');
    t.assert.ok(await t.p.ev('IV.vault.prefs().lastBackup > 0'));
  }],

  ['gap: a cancelled share records nothing and does not download', async (t) => {
    await t.fresh([login('a', 'Mail')]);
    await t.p.ev(`(() => {
      Object.defineProperty(navigator, 'userAgent', { configurable: true, get: () => 'iPhone' });
      navigator.canShare = () => true;
      window.__downloads = 0;
      HTMLAnchorElement.prototype.click = function () { window.__downloads++; };
      navigator.share = () => Promise.reject(new DOMException('x', 'AbortError'));
    })()`);
    await t.tab('settings');
    await t.tap('#export');
    await t.sleep(300);
    t.assert.deepEqual(await t.p.ev('[IV.vault.prefs().lastBackup, window.__downloads, document.querySelectorAll(".layer").length]'), [null, 0, 0]);
    await t.p.ev('navigator.share = () => Promise.resolve()');
    await t.tap('#export');
    await t.p.wait('IV.vault.prefs().lastBackup > 0', 'recorded after share');
  }],

  ['R3.2 an unanswered download is asked about again after unlock, until answered', async (t) => {
    const prefs = () => t.p.ev('({ lastBackup: IV.vault.prefs().lastBackup, exportPending: IV.store.exportPending })');
    const again = async () => {
      await t.p.type('#lock-password', t.PW);
      await t.p.key('Enter', 13);
      await t.p.wait('!!document.getElementById("export-seen")', 'asked again after unlock');
      await t.p.settle();
    };
    for (const autoLock of [0, 60000]) {
      await t.fresh([login('a', 'Mail')], { autoLock });
      await t.tab('settings');
      await t.tap('#export');
      await t.p.wait('!!document.getElementById("export-seen")');
      const { exportPending } = await prefs();
      t.assert.ok(exportPending > 0);
      if (autoLock) await t.p.ev('IV.ui.lock()');
      else await t.visibility('hidden');
      await t.locked();
      await t.visibility('visible');
      await again();
      await t.tap('#export-seen');
      await t.noSheet();
      t.assert.deepEqual([(await prefs()).lastBackup, (await prefs()).exportPending], [exportPending, null]);
      await t.p.ev('IV.ui.lock(); IV.vault.unlock(' + JSON.stringify(t.PW) + ').then(() => IV.ui.enter())');
      await t.p.wait('!document.getElementById("lock-password")');
      t.assert.equal(await t.p.ev('!!document.getElementById("export-seen")'), false, 'asked after it was answered');
    }
  }],

  ['R3.1 a merge says how many were kept as separate copies', async (t) => {
    await t.fresh([login('a', 'One')]);
    const file = await t.file('future.ivault', [{ ...login('a', 'Changed'), updatedAt: 4e12 }]);
    await t.tab('settings');
    await t.tap('#import');
    await t.p.setFile(file);
    await t.p.wait('!!document.getElementById("backup-password")');
    await t.p.type('#backup-password', t.PW);
    await t.tap('#backup-go');
    await t.tap('#import-merge');
    await t.toastText('1 kept as a separate copy');
  }],

  ['R3.3 a stored time from a wrong clock never prints as Invalid Date', async (t) => {
    await t.fresh([{ ...login('a', 'Mail'), id: 'a' }]);
    await t.p.ev('IV.vault.save({ type: "login", title: "Far", fields: {}, createdAt: 1e20, updatedAt: 1e20 }).then(() => IV.ui.refresh())');
    await t.open('Far');
    t.assert.ok(!(await t.p.ev(DOM)).includes('Invalid Date'));
  }],

  ['R3 previous passwords: masked, reveal, copy, clear', async (t) => {
    await t.fresh([login('a', 'Mail', 'Old-Secret-111!')]);
    await t.open('Mail');
    await t.tap('#edit');
    await t.p.type('#f-password', 'New-Secret-222!');
    await t.tap('#save');
    await t.noSheet();
    await t.p.has('Previous passwords');
    t.assert.ok(!(await t.p.ev(DOM)).includes('Old-Secret'), 'old password shown unmasked');
    await t.tap('#history [aria-label^="Show"]');
    t.assert.equal(await t.p.ev('document.querySelector("#history .value").textContent'), 'Old-Secret-111!');
    await t.tap('#history [aria-label^="Copy"]');
    t.assert.equal(await t.p.ev('window.__clip'), 'Old-Secret-111!');
    await t.tap('#clear-history');
    await t.tap('#confirm-action');
    await t.p.wait('!document.getElementById("history")', 'history cleared');
  }],

  ['R4 replace asks with both counts; an empty backup cannot wipe', async (t) => {
    await t.fresh([login('a', 'One'), login('b', 'Two')]);
    const one = await t.file('one.ivault', [login('z', 'Zed')]);
    const none = await t.file('none.ivault', []);
    const start = async (file) => {
      await t.tab('settings');
      await t.tap('#import');
      await t.p.setFile(file);
      await t.p.wait('!!document.getElementById("backup-password")');
      await t.p.type('#backup-password', t.PW);
      await t.tap('#backup-go');
      await t.p.wait('!!document.getElementById("import-merge")');
    };
    await start(one);
    t.assert.ok(!(await t.p.ev('[...document.querySelectorAll(".sheet")].pop().textContent')).includes('null'), 'stray null in the sheet');
    await t.tap('#import-replace');
    await t.p.has('Your 2 items here will be deleted and replaced by 1 from the backup.');
    t.assert.equal(await t.p.ev('IV.vault.list().length'), 2);
    await t.p.key('Escape', 27);
    await t.p.key('Escape', 27);
    await t.noSheet();
    await start(none);
    t.assert.ok(!(await t.p.ev('[...document.querySelectorAll(".sheet")].pop().textContent')).includes('null'));
    t.assert.equal(await t.p.ev('!!document.getElementById("import-replace")'), false);
  }],

  ['R5 a merge with nothing new says so', async (t) => {
    await t.fresh([login('a', 'One')]);
    const same = path.join(t.work, 'same.ivault');
    const { writeFileSync } = await import('node:fs');
    writeFileSync(same, await t.p.ev('IV.vault.exportBackup()'));
    await t.tab('settings');
    await t.tap('#import');
    await t.p.setFile(same);
    await t.p.wait('!!document.getElementById("backup-password")');
    await t.p.type('#backup-password', t.PW);
    await t.tap('#backup-go');
    await t.tap('#import-merge');
    await t.toastText('Nothing new to import');
  }],

  ['R7 lock screen says that typing, a chosen file or a password change was cut off', async (t) => {
    const notice = () => t.p.ev('document.getElementById("lock-notice")?.textContent || ""');
    await t.fresh([login('a', 'Secret Title')]);
    await t.tap('#add');
    await t.tap('[data-type="note"]');
    await t.p.type('#f-title', 'half typed');
    await t.p.ev('window.__skew += 61000');
    await t.locked();
    t.assert.equal(await notice(), 'iVault locked. What you were typing wasn’t saved.');
    await t.fresh([login('a', 'Secret Title')]);
    await t.tab('settings');
    await t.tap('#import');
    await t.p.ev('window.__skew += 61000');
    await t.locked();
    t.assert.match(await notice(), /while a file was being chosen/);
    /* Locked before the change starts, then while it is running: each notice must be true. */
    const next = 'copper meadow silent lantern';
    for (const [delay, message, opensWith] of [[0, 'Your password was not changed. Unlock with the old one.', t.PW],
      [60, 'Your password was changed. Unlock with the new one.', next]]) {
      await t.fresh([login('a', 'Secret Title')]);
      await t.tab('settings');
      await t.tap('#change-password');
      await t.p.type('#cp-current', t.PW);
      await t.p.type('#cp-new', next);
      await t.p.type('#cp-again', next);
      await t.p.ev(`(() => { document.getElementById("cp-go").click(); ${delay ? `setTimeout(() => IV.ui.lock(), ${delay})` : 'IV.ui.lock()'}; })()`);
      await t.p.wait(`document.getElementById("lock-notice")?.textContent === ${JSON.stringify(message)}`, message);
      t.assert.ok(!(await t.p.ev(DOM)).includes('Secret Title'));
      await t.p.ev(`IV.vault.unlock(${JSON.stringify(opensWith)}).then(() => IV.vault.lock())`);
    }
  }],

  ['R8 Immediately: unlock, create and restore that finish while hidden end locked', async (t) => {
    await t.fresh([login('a', 'Mail')], { autoLock: 0 });
    await t.p.ev('IV.ui.lock()');
    await t.p.type('#lock-password', t.PW);
    await t.p.ev('document.getElementById("unlock").click()');
    await t.visibility('hidden');
    await t.sleep(1500);
    t.assert.equal(await t.unlocked(), false, 'unlock left it open');
    await t.locked();
    /* A new vault starts at 1 minute (preferences live in the vault), so restore is the other case. */
    await t.fresh([]);
    await t.p.ev('IV.vault.erase().then(() => IV.ui.showSetup())');
    await t.tap('#setup-restore');
    await t.p.setFile(await t.file('r.ivault', [login('a', 'Mail')], t.PW, { autoLock: 0 }));
    await t.p.wait('!!document.getElementById("backup-password")');
    await t.p.type('#backup-password', t.PW);
    await t.p.ev('document.getElementById("backup-go").click()');
    await t.visibility('hidden');
    await t.sleep(2500);
    t.assert.equal(await t.unlocked(), false, 'restore left it open');
    await t.locked();
  }],

  ['R9 a clock set backwards does not defeat the background lock', async (t) => {
    await t.fresh([login('a', 'Mail')]);
    await t.visibility('hidden');
    await t.p.ev('window.__skew -= 3600000');
    await t.visibility('visible');
    t.assert.equal(await t.unlocked(), false, 'clock backwards');
    await t.fresh([login('a', 'Mail')]);
    await t.visibility('hidden');
    await t.p.ev('window.__pskew += 120000');
    await t.visibility('visible');
    t.assert.equal(await t.unlocked(), false, 'monotonic clock ignored');
  }],

  ['R10 picker deferral ends on return, lasts at most 60s, and Settings says so', async (t) => {
    const pick = async () => {
      await t.fresh([login('a', 'Mail')], { autoLock: 0 });
      await t.tab('settings');
      await t.tap('#import');
      await t.visibility('hidden');
      t.assert.equal(await t.unlocked(), true, 'picker must not lock at once');
    };
    await pick();
    await t.p.ev('window.__skew += 45000');
    await t.visibility('visible');
    t.assert.equal(await t.unlocked(), true);
    await t.p.has('except while you choose or share a backup file');
    await t.visibility('hidden');
    t.assert.equal(await t.unlocked(), false, 'deferral did not end on return');
    await pick();
    await t.p.ev('window.__skew += 61000');
    await t.sleep(1500);
    t.assert.equal(await t.unlocked(), false, 'deferral did not expire');
  }],

  ['R11 an over-long note is refused with a clear message and kept in the form', async (t) => {
    await t.fresh([]);
    await t.tap('#add');
    await t.tap('[data-type="note"]');
    await t.p.type('#f-title', 'Long');
    await t.p.ev('const a = document.getElementById("f-body"); a.value = "z".repeat(20001)');
    await t.tap('#save');
    await t.p.has('Note is too long. Use 20000 characters or fewer.');
    t.assert.equal(await t.p.ev('document.getElementById("f-body").value.length'), 20001);
  }],

  ['R15 a toast never lies over a control (detail, generator, sheet)', async (t) => {
    await t.fresh(await t.demo());
    await t.tap('[aria-label="Copy password for Example Mail"]');
    await t.p.settle();
    t.assert.deepEqual(await t.p.ev(coveredByToast), [], 'vault list');
    await t.tab('generator');
    await t.tap('#gen-copy');
    await t.p.settle();
    t.assert.deepEqual(await t.p.ev(coveredByToast), [], 'generator');
    await t.tab('vault');
    await t.tap('#add');
    await t.tap('[data-type="login"]');
    await t.p.ev('IV.ui.toast("A toast while a sheet is open, long enough to take two whole lines here")');
    await t.p.ev('document.querySelector(".sheet-b").scrollTop = 9999');
    await t.p.settle();
    t.assert.deepEqual(await t.p.ev(coveredByToast), [], 'sheet');
  }],

  ['R16 focus lands on a useful control after save, favourite and delete', async (t) => {
    await t.fresh([login('a', 'Alpha'), login('b', 'Beta')]);
    const where = () => t.p.ev('document.activeElement === document.body ? "body" : document.activeElement.id || document.activeElement.textContent');
    await t.open('Alpha');
    await t.tap('#star');
    await t.p.wait('document.getElementById("star").getAttribute("aria-pressed") === "true"');
    t.assert.equal(await where(), 'star');
    await t.tap('#edit');
    await t.p.type('#f-title', 'Alpha 2');
    await t.tap('#save');
    await t.noSheet();
    await t.p.settle();
    t.assert.equal(await where(), 'edit');
    await t.tap('#delete');
    await t.tap('#confirm-action');
    await t.noSheet();
    await t.sleep(500);
    t.assert.match(await where(), /Beta/);
    await t.tap('#add');
    await t.tap('[data-type="note"]');
    await t.p.type('#f-title', 'Gamma');
    await t.tap('#save');
    await t.noSheet();
    await t.sleep(400);
    t.assert.match(await where(), /Gamma/);
  }],

  ['R18 Delete and Discard dialogs have one cancel action', async (t) => {
    await t.fresh([login('a', 'Alpha')]);
    const cancels = () => t.p.ev('[...[...document.querySelectorAll(".sheet")].pop().querySelectorAll("button")].filter((b) => /^(Cancel|Keep editing)$/.test(b.textContent)).length');
    await t.open('Alpha');
    await t.tap('#delete');
    t.assert.equal(await cancels(), 1);
    await t.p.key('Escape', 27);
    await t.noSheet();
    await t.tap('#edit');
    await t.p.type('#f-title', 'x');
    await t.p.key('Escape', 27);
    t.assert.equal(await cancels(), 1);
  }],

  ['R19 system back closes layers, asks for a dirty form, keeps item data out of history', async (t) => {
    await t.fresh([login('a', 'Alpha Private')]);
    const url = await t.p.ev('location.href');
    await t.open('Alpha Private');
    await t.tap('#edit');
    await t.p.type('#f-title', 'dirty');
    t.assert.deepEqual(await t.p.ev('[location.href, Object.keys(history.state), typeof history.state.iv]'), [url, ['iv'], 'number']);
    await t.p.ev('history.back()');
    await t.p.has('Discard changes?');
    await t.p.ev('history.back()');
    await t.p.wait('document.querySelectorAll(".layer").length === 1', 'confirm closed');
    t.assert.equal(await t.p.ev('document.getElementById("f-title").value'), 'dirty');
    await t.tap('[data-act="cancel"]');
    await t.tap('#confirm-action');
    await t.noSheet();
    await t.sleep(200);
    await t.p.ev('history.back()');
    await t.p.wait('!document.querySelector("#push .detail")', 'detail closed by back');
    t.assert.equal(await t.p.ev('location.href'), url);
    t.assert.equal(await t.p.ev('(history.state && history.state.iv) || 0'), 0);
    t.assert.equal(await t.unlocked(), true);
  }],

  ['R19 dragging a sheet down dismisses it; a dirty form still asks', async (t) => {
    await t.fresh([login('a', 'Alpha')]);
    const drag = async () => {
      await t.p.settle();
      const at = await t.p.ev('(() => { const r = [...document.querySelectorAll(".sheet-h h2")].pop().getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()');
      const mouse = (type, dy) => t.p.send('Input.dispatchMouseEvent', { type, x: at.x, y: at.y + dy, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 });
      await mouse('mousePressed', 0);
      for (const dy of [20, 60, 120, 180]) await mouse('mouseMoved', dy);
      await mouse('mouseReleased', 180);
    };
    await t.tap('#add');
    await drag();
    await t.noSheet();
    await t.tap('#add');
    await t.tap('[data-type="note"]');
    await t.p.type('#f-title', 'dirty');
    await drag();
    await t.p.has('Discard changes?');
  }],

  ['gap: a save that finishes after lock changes nothing on screen', async (t) => {
    await t.fresh([]);
    await t.tap('#add');
    await t.tap('[data-type="note"]');
    await t.p.type('#f-title', 'Stale');
    await t.p.ev('document.getElementById("save").click(); IV.ui.lock()');
    await t.sleep(600);
    t.assert.deepEqual(await t.p.ev('[!!document.querySelector(".toast, #toast > div"), document.querySelectorAll(".layer").length, !!document.getElementById("lock-password"), document.getElementById("app").outerHTML.includes("Stale")]'),
      [false, 0, true, false]);
  }],

  ['gap: a revealed value is masked again after 30 seconds', async (t) => {
    await t.fresh([login('a', 'Alpha', 'Visible-For-30s!')]);
    await t.open('Alpha');
    await t.tap('[aria-label="Show password"]');
    t.assert.ok((await t.p.ev(DOM)).includes('Visible-For-30s!'));
    await t.p.ev('(() => { const x = window.__long.pop(); clearTimeout(x.id); x.fn(); })()');
    t.assert.ok(!(await t.p.ev(DOM)).includes('Visible-For-30s!'));
  }],

  ['gap: lock clears search, toast and timers', async (t) => {
    await t.fresh([login('a', 'Alpha')]);
    await t.open('Alpha');
    await t.tap('[aria-label="Show password"]');
    await t.tap('[data-act="back"]');
    await t.p.type('#search', 'alph');
    await t.p.ev('IV.ui.toast("about to lock"); IV.ui.lock()');
    t.assert.deepEqual(await t.p.ev('[IV.ui.S.timers.size, IV.ui.S.state.query, !!document.querySelector(".toast, #toast > div")]'), [0, '', false]);
    await t.p.type('#lock-password', t.PW);
    await t.p.key('Enter', 13);
    await t.p.wait('!!document.getElementById("search")');
    t.assert.equal(await t.p.ev('document.getElementById("search").value'), '');
  }],

  ...layoutChecks({ login, note, collisions, smallTargets }),
];

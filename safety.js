'use strict';
/* v1.0.0 safety layer: unsaved-draft autosave, edit history, PIN lock.
   - Drafts are kept on this device only (IndexedDB "meta"), never in backups, and removed when the note is saved or discarded.
   - Edit history travels with the record, so it is in the encrypted backup.
   - The PIN hides the app from someone who picks up the device. By itself it does NOT encrypt the records on the device:
     turn on encryption (secure.js, Backup tab) for that. Backups are always encrypted. */
const SAFETY = (() => {
  /* ---------- drafts ---------- */
  const drafts = new Map();
  const LIVEF = ['encounter', 'preop', 'admission', 'round', 'discharge'];
  const formOf = () => document.querySelector('form[data-live=encounter],form[data-live=preop]');
  const keyOf = f => 'draft:' + f.dataset.submit + ':' + (f.dataset.id || 'new-' + f.dataset.pid);
  const read = f => f.dataset.live === 'preop' ? preopFromForm(f) : f.dataset.live !== 'encounter' ? getForm(f) : { ...getForm(f), fuOn: f.elements.fuOn.checked, fu: f.elements.fu.value };
  const sigOf = f => JSON.stringify(read(f));
  let cur = null, base = '', last = '';
  function watch(f) { cur = f; base = last = f ? sigOf(f) : ''; }
  function capture() {
    const f = cur; if (!f || !f.isConnected || f._saved) return Promise.resolve();
    const s = sigOf(f); if (s === last) return Promise.resolve();
    last = s; const k = keyOf(f), d = { at: Date.now(), base: S.rec.get(f.dataset.id)?.updatedAt || 0, type: f.dataset.submit, pid: f.dataset.pid, href: f.dataset.href || '', id: f.dataset.id || '', data: JSON.parse(s) };
    if (s === base && !drafts.has(k)) return Promise.resolve();
    drafts.set(k, d); return setMeta(k, d).catch(() => toast('The draft could not be saved on this device. Save the visit now.', 7000));
  }
  function drop(k) { drafts.delete(k); return idb.run('meta', 'readwrite', s => s.delete(k)).catch(() => { }); }
  const saved = f => { f._saved = true; return drop(keyOf(f)); };
  const forRec = (type, id, pid) => drafts.get('draft:' + type + ':' + (id || 'new-' + pid));
  const banner = (d, k, r) => `<div class="banner warn"><div><b>Unsaved text restored</b> from ${esc(fmtDT(d.at))}. Tap Save to keep it.${d.id && d.base !== (r.updatedAt || 0) ? ' <b>The saved visit was changed after this draft was started: compare them before saving.</b>' : ''}</div><button class="btn sm" type="button" data-act="draft-discard" data-k="${esc(k)}">Discard draft</button></div>`;
  const draftList = () => [...drafts.values()].sort((a, b) => b.at - a.at);
  const patientNote = pid => [...drafts.values()].filter(d => d.pid === pid).map(d => `<a class="banner warn" style="text-decoration:none" href="${d.href || `#/${d.type}/${d.id || 'new'}${d.id ? '' : '?p=' + pid}`}"><div><b>Unsaved ${{ preop: 'preop', admission: 'admission', round: 'ward round', discharge: 'discharge' }[d.type] || 'visit'} draft</b> from ${esc(fmtDT(d.at))}. Tap to continue it.</div></a>`).join('');
  setInterval(capture, 1500);
  addEventListener('pagehide', capture);
  document.addEventListener('visibilitychange', () => { if (document.hidden) capture(); });

  /* ---------- edit history ---------- */
  const TRACK = ['patient', 'encounter', 'preop', 'rx', 'cert', 'medlist', 'lab', 'admission', 'round', 'claim'], META = ['id', 'type', 'dev', 'createdAt', 'updatedAt', 'hist'];
  const changed = (a, b) => { const o = {}; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { if (META.includes(k)) continue; const x = a[k] ?? '', y = b[k] ?? ''; if (JSON.stringify(x) !== JSON.stringify(y)) o[k] = x; } return o; };
  const push = (hist, e) => [...(hist || []), e].slice(-40);
  function withHistory(prev, rec) {
    if (!prev || !TRACK.includes(rec.type)) return rec;
    const old = changed(prev, rec); rec.hist = Object.keys(old).length ? push(prev.hist, { v: prev.updatedAt, at: rec.updatedAt, dev: S.deviceId, old }) : prev.hist;
    return rec;
  }
  /* Two devices edited the same record: the newest wins, the other version is kept in the history instead of vanishing. */
  function mergeKeep(win, lose) {
    if (!TRACK.includes(win.type) || (win.hist || []).some(h => h.v === lose.updatedAt)) return win;
    const old = changed(lose, win); if (!Object.keys(old).length) return win;
    return { ...win, hist: push(win.hist, { v: lose.updatedAt, at: win.updatedAt, dev: lose.dev, old, merge: true }) };
  }
  const LABEL = { cc: 'CC', hpi: 'HPI', pmh: 'PMH', others: 'Others', pe: 'PE', results: 'Ancillary & Laboratory', dx: 'Dx', ddx: 'Differential', plans: 'Plans', fu: 'Follow-up date', fuOn: 'Follow-up', bp: 'BP', hr: 'HR', rr: 'RR', temp: 'Temp', spo2: 'SpO2', wt: 'Weight', ht: 'Height', dob: 'Date of birth', phone: 'Mobile', allergies: 'Allergies', comorbid: 'Comorbidities', meds: 'Medications', deleted: 'Deleted', hospital: 'Hospital', room: 'Room', admitDx: 'Admitting diagnosis', dcDx: 'Final diagnosis', course: 'Course', s: 'Subjective', o: 'Objective', a: 'Assessment', p: 'Plan / orders', status: 'Status' };
  const show = v => v === '' ? '(blank)' : typeof v === 'object' ? JSON.stringify(v) : String(v);
  const historyHTML = r => !(r && r.hist && r.hist.length) ? '' : `<details class="dict"><summary class="btn sm">Edit history (${r.hist.length})</summary>${[...r.hist].reverse().map(h => `<div class="card"><b class="sm">${h.merge ? 'Other device’s version, replaced when backups were merged' : 'Changed ' + esc(fmtDT(h.at))}</b>${Object.entries(h.old).map(([k, v]) => `<div class="sm" style="margin-top:6px"><span class="mut">${esc(LABEL[k] || k)}, previous text:</span><div class="pre">${esc(show(v))}</div></div>`).join('')}</div>`).join('')}</details>`;

  /* ---------- PIN lock ---------- */
  let locked = false, idleAt = Date.now(), pin = null;
  const IDLE = 5 * 60000;
  async function hash(p, salt) {
    const k = await crypto.subtle.importKey('raw', te.encode(p), 'PBKDF2', false, ['deriveBits']);
    return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: KDF_ITER }, k, 256));
  }
  async function load() {
    if (SEC.on && !SEC.open) { locked = true; return; }
    try { const ks = await idb.run('meta', 'readonly', s => s.getAllKeys()); for (const k of ks) if (String(k).startsWith('draft:')) drafts.set(k, await idb.get('meta', k)); } catch { }
    pin = await idb.get('meta', 'pin') || null; locked = !!pin && !SEC.on;
  }
  let lockAt = 0; const hasLock = () => !!pin || SEC.on;
  async function lock() { if (!hasLock() || locked) return; lockAt = Date.now(); await capture(); cur = null; locked = true; closeDialog(); $('#print-root').innerHTML = ''; $('#app').innerHTML = lockHTML(); }
  const lockHTML = () => `<div class="lock">${UI.SKY}<main><div class="lk">${UI.mark}<div><h1>Mercado Medical Clinic</h1><p>EMR is locked · v${VERSION}</p></div></div><form data-submit="pin-unlock" class="fgrid" autocomplete="off">
    <label class="f"><span>${SEC.on && !SEC.info.num ? 'Password' : 'PIN'}</span><input name="pin" type="password"${SEC.on && !SEC.info.num ? '' : ' inputmode="numeric"'} autocomplete="off" autofocus></label>
    <div class="err sm" id="pin-err"></div><button class="btn primary" type="submit">Unlock</button>
    <details><summary class="sm">Forgot the PIN?</summary><p class="sm mut">Enter your backup passphrase instead. ${SEC.on ? 'Then set a new PIN or password on the Backup tab.' : 'It also removes the PIN so you can set a new one.'}</p><label class="f"><span>Backup passphrase</span><input name="pass" type="password" autocomplete="off"></label></details></form></main></div>`;
  const touchIdle = () => { idleAt = Date.now(); };
  ['pointerdown', 'keydown', 'input'].forEach(e => document.addEventListener(e, touchIdle, true));
  const idleCheck = () => { if (hasLock() && !locked && Date.now() - idleAt > IDLE) lock(); if (SEC.on && locked && lockAt && Date.now() - lockAt > 15 * 60000 && SEC.open) location.reload(); };   // after 15 minutes locked, the decrypted records are also cleared from memory
  setInterval(idleCheck, 5000); document.addEventListener('visibilitychange', () => { if (!document.hidden) idleCheck(); });
  const MINP = 8, okSecret = s => s.length >= MINP;
  const encCard = () => SEC.on ? `<div class="card"><h2 style="margin-top:0">Encryption and lock</h2><div class="banner ok"><div><b>The records on this device are encrypted.</b> They open only with your ${SEC.info.num ? 'PIN' : 'password'} or your backup passphrase.</div></div>
      <p class="sm">Locks when the app is opened and after 5 minutes without use. If both the ${SEC.info.num ? 'PIN' : 'password'} and the passphrase are lost, nobody can open the records on this device or the backups.</p>
      <form data-submit="sec-pin" class="fgrid"><div class="grid"><label class="f"><span>Current PIN / password (or passphrase)</span><input name="p0" type="password" autocomplete="off" required></label><label class="f"><span>New (8 or more characters)</span><input name="p1" type="password" autocomplete="off" required></label><label class="f"><span>Repeat new</span><input name="p2" type="password" autocomplete="off" required></label></div>
      <div class="err sm" id="sec-err"></div><div class="row"><button class="btn primary" type="submit">Change</button><button class="btn" type="button" data-act="pin-lock">Lock now</button><button class="btn danger" type="button" data-act="sec-off">Turn off encryption</button></div></form></div>`
    : `<div class="card"><h2 style="margin-top:0">Encrypt the records on this device</h2><p class="sm" style="margin-top:0">Recommended, above all on the iPhone you carry. Without it, records are protected only by the device passcode. After this, the app asks for a PIN or password each time it is opened.</p>
      ${!S.vault ? '<p class="sm mut">Set a backup passphrase first.</p>' : dirtyCount() ? `<div class="banner warn"><div><b>Back up first.</b> ${dirtyCount()} change${dirtyCount() > 1 ? 's are' : ' is'} not backed up yet.</div><button class="btn sm primary" type="button" data-act="backup">Back up now</button></div>` : `<form data-submit="sec-on" class="fgrid"><label class="f"><span>Your backup passphrase (to make sure you still have it)</span><input name="pass" type="password" autocomplete="off" required></label><div class="grid"><label class="f"><span>New PIN or password (8 or more characters)</span><input name="p1" type="password" autocomplete="off" required></label><label class="f"><span>Repeat</span><input name="p2" type="password" autocomplete="off" required></label></div>
      <label class="chk"><input type="checkbox" name="ack" required><span>I have written both down somewhere safe. If I lose both, nobody can recover the records.</span></label><div class="err sm" id="sec-err"></div><div><button class="btn primary" type="submit" id="sec-go">Encrypt this device</button></div></form>`}</div>`;
  const card = () => encCard() + (SEC.on ? '' : pinCard());
  const pinCard = () => `<div class="card"><h2 style="margin-top:0">App lock (PIN)</h2><p class="sm" style="margin-top:0">Status: <b>${pin ? 'on' : 'off'}</b>. ${pin ? 'Locks when the app is opened and after 5 minutes without use.' : 'Asks for a PIN when the app is opened and after 5 minutes without use.'} It hides the app from someone who picks up the device. It does not encrypt the records stored here, so also keep a device passcode on.</p>
    ${!S.vault ? '<p class="sm mut">Set a backup passphrase first: it is the only way in if you forget the PIN.</p>' : `<form data-submit="pin-set" class="fgrid"><div class="grid"><label class="f"><span>${pin ? 'New PIN' : 'PIN'} (6 or more digits)</span><input name="p1" type="password" inputmode="numeric" autocomplete="off"></label><label class="f"><span>Repeat PIN</span><input name="p2" type="password" inputmode="numeric" autocomplete="off"></label></div>
    <div class="row"><button class="btn primary" type="submit">${pin ? 'Change PIN' : 'Turn on'}</button>${pin ? '<button class="btn" type="button" data-act="pin-lock">Lock now</button><button class="btn danger" type="button" data-act="pin-off">Turn off</button>' : ''}</div></form>`}</div>`;
  const forget = () => { pin = null; lockAt = 0; locked = false; drafts.clear(); cur = null; };

  function install() {
    Object.assign(ACTIONS, {
      'sec-off': () => confirmDlg('Turn off encryption? The records on this device will be stored unencrypted and the app will open without a PIN. Your backups stay encrypted.', 'Turn off', async () => { await capture(); await SEC.disable(); render(); toast('Encryption is off on this device.'); }),
      'draft-discard': el => confirmDlg('Discard the unsaved text? The last saved version, if any, stays.', 'Discard', async () => { if (cur) cur._saved = true; await drop(el.dataset.k); render(); toast('Draft discarded.'); }),
      'pin-lock': () => lock(),
      'pin-off': () => confirmDlg('Turn off the PIN lock on this device?', 'Turn off', async () => { pin = null; await idb.run('meta', 'readwrite', s => s.delete('pin')); render(); }),
    });
    Object.assign(SUBMITS, {
      async 'sec-on'(f) {
        const o = getForm(f), err = $('#sec-err'), go = $('#sec-go'); if (!okSecret(o.p1)) { err.textContent = 'Use 8 or more characters.'; return; } if (o.p1 !== o.p2) { err.textContent = 'The two do not match.'; return; } if (o.p1 === o.pass) { err.textContent = 'Use something different from the passphrase.'; return; } if (/^(\d)\1+$|^(?:01234567|12345678|87654321)/.test(o.p1)) { err.textContent = 'That PIN is too easy to guess.'; return; }
        go.disabled = true; err.textContent = 'Encrypting. Keep the app open…'; try { await SEC.enable(o.pass, o.p1); pin = null; render(); toast('The records on this device are now encrypted.', 7000); } catch (e) { err.textContent = e.message; go.disabled = false; }
      },
      async 'sec-pin'(f) {
        const o = getForm(f), err = $('#sec-err'); if (!okSecret(o.p1)) { err.textContent = 'Use 8 or more characters.'; return; } if (o.p1 !== o.p2) { err.textContent = 'The two do not match.'; return; } err.textContent = 'Working…';
        if (!(await SEC.changePin(o.p0, o.p1))) { err.textContent = 'The current PIN, password or passphrase is not correct.'; return; } render(); toast('Changed.');
      },
      async 'pin-set'(f) {
        const o = getForm(f); if (!/^\d{6,12}$/.test(o.p1)) { toast('Use 6 to 12 digits.'); return; } if (o.p1 !== o.p2) { toast('The two PINs do not match.'); return; }
        const salt = crypto.getRandomValues(new Uint8Array(16)); pin = { salt, h: await hash(o.p1, salt), fails: 0, until: 0 }; await setMeta('pin', pin); render(); toast('PIN lock is on.');
      },
      async 'pin-unlock'(f) {
        if (SEC.on) { const o = getForm(f), err = $('#pin-err'), n = SEC.info, wait = Math.ceil(((n.until || 0) - Date.now()) / 1000);
          if (wait > 0) { err.textContent = `Too many wrong tries. Wait ${wait} seconds.`; return; } err.textContent = 'Opening…'; const was = SEC.open;
          if (!(await SEC.unlock(o.pass || o.pin || '', !!o.pass))) { n.fails = (n.fails || 0) + 1; if (n.fails % 5 === 0) n.until = Date.now() + 60000 * (n.fails / 5); await SEC.saveInfo(); err.textContent = o.pass ? 'That passphrase is not correct.' : `Wrong ${n.num ? 'PIN' : 'password'}.`; return; }
          if (n.fails) { n.fails = 0; n.until = 0; await SEC.saveInfo(); } if (!was) { await loadData(); locked = false; await load(); } locked = false; lockAt = 0; touchIdle(); render(); schedulePrepare(); if (o.pass) toast('Opened with the passphrase. You can set a new PIN on the Backup tab.', 7000); return; }
        const o = getForm(f), err = $('#pin-err'), wait = Math.ceil(((pin.until || 0) - Date.now()) / 1000);
        if (wait > 0) { err.textContent = `Too many wrong tries. Wait ${wait} seconds.`; return; }
        err.textContent = 'Checking…'; let ok = false, reset = false;
        if (o.pass) ok = reset = !!S.vault && await unlockVault(o.pass); else ok = await hash(o.pin || '', pin.salt) === pin.h;
        if (!ok) { pin.fails = (pin.fails || 0) + 1; if (pin.fails % 5 === 0) pin.until = Date.now() + 60000 * (pin.fails / 5); await setMeta('pin', pin); err.textContent = o.pass ? 'That passphrase is not correct.' : 'Wrong PIN.'; return; }
        if (reset) { pin = null; await idb.run('meta', 'readwrite', s => s.delete('pin')); } else if (pin.fails) { pin.fails = 0; pin.until = 0; await setMeta('pin', pin); }
        locked = false; touchIdle(); render(); schedulePrepare(); if (reset) toast('PIN removed. Set a new one on the Backup tab.', 7000);
      },
    });
  }
  return { LIVEF, draftList, watch, capture, saved, drop, forRec, banner, patientNote, withHistory, mergeKeep, historyHTML, load, install, card, forget, lockHTML, isLocked: () => locked };
})();

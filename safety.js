'use strict';
/* v1.0.0 safety layer: unsaved-draft autosave, edit history, PIN lock.
   - Drafts are kept on this device only (IndexedDB "meta"), never in backups, and removed when the note is saved or discarded.
   - Edit history travels with the record, so it is in the encrypted backup.
   - The PIN hides the app from someone who picks up the device. It does NOT encrypt the records on the device:
     that still depends on the device passcode (iPad/iPhone) or FileVault/BitLocker (Mac/PC). Backups are always encrypted. */
const SAFETY = (() => {
  /* ---------- drafts ---------- */
  const drafts = new Map();
  const formOf = () => document.querySelector('form[data-live=encounter],form[data-live=preop]');
  const keyOf = f => 'draft:' + f.dataset.submit + ':' + (f.dataset.id || 'new-' + f.dataset.pid);
  const read = f => f.dataset.live === 'preop' ? preopFromForm(f) : { ...getForm(f), fuOn: f.elements.fuOn.checked, fu: f.elements.fu.value };
  const sigOf = f => JSON.stringify(read(f));
  let cur = null, base = '', last = '';
  function watch(f) { cur = f; base = last = f ? sigOf(f) : ''; }
  function capture() {
    const f = cur; if (!f || !f.isConnected || f._saved) return Promise.resolve();
    const s = sigOf(f); if (s === last) return Promise.resolve();
    last = s; const k = keyOf(f), d = { at: Date.now(), base: S.rec.get(f.dataset.id)?.updatedAt || 0, type: f.dataset.submit, pid: f.dataset.pid, id: f.dataset.id || '', data: JSON.parse(s) };
    if (s === base && !drafts.has(k)) return Promise.resolve();
    drafts.set(k, d); return setMeta(k, d).catch(() => toast('The draft could not be saved on this device. Save the visit now.', 7000));
  }
  function drop(k) { drafts.delete(k); return idb.run('meta', 'readwrite', s => s.delete(k)).catch(() => { }); }
  const saved = f => { f._saved = true; return drop(keyOf(f)); };
  const forRec = (type, id, pid) => drafts.get('draft:' + type + ':' + (id || 'new-' + pid));
  const banner = (d, k, r) => `<div class="banner warn"><div><b>Unsaved text restored</b> from ${esc(fmtDT(d.at))}. Tap Save to keep it.${d.id && d.base !== (r.updatedAt || 0) ? ' <b>The saved visit was changed after this draft was started: compare them before saving.</b>' : ''}</div><button class="btn sm" type="button" data-act="draft-discard" data-k="${esc(k)}">Discard draft</button></div>`;
  const draftList = () => [...drafts.values()].sort((a, b) => b.at - a.at);
  const patientNote = pid => [...drafts.values()].filter(d => d.pid === pid).map(d => `<a class="banner warn" style="text-decoration:none" href="#/${d.type}/${d.id || 'new'}${d.id ? '' : '?p=' + pid}"><div><b>Unsaved ${d.type === 'preop' ? 'preop' : 'visit'} draft</b> from ${esc(fmtDT(d.at))}. Tap to continue it.</div></a>`).join('');
  setInterval(capture, 1500);
  addEventListener('pagehide', capture);
  document.addEventListener('visibilitychange', () => { if (document.hidden) capture(); });

  /* ---------- edit history ---------- */
  const TRACK = ['patient', 'encounter', 'preop', 'rx', 'cert'], META = ['id', 'type', 'dev', 'createdAt', 'updatedAt', 'hist'];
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
  const LABEL = { cc: 'CC', hpi: 'HPI', pmh: 'PMH', others: 'Others', pe: 'PE', results: 'Ancillary & Laboratory', dx: 'Dx', ddx: 'Differential', plans: 'Plans', fu: 'Follow-up date', fuOn: 'Follow-up', bp: 'BP', hr: 'HR', rr: 'RR', temp: 'Temp', spo2: 'SpO2', wt: 'Weight', ht: 'Height', dob: 'Date of birth', phone: 'Mobile', allergies: 'Allergies', comorbid: 'Comorbidities', meds: 'Medications', deleted: 'Deleted' };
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
    try { const ks = await idb.run('meta', 'readonly', s => s.getAllKeys()); for (const k of ks) if (String(k).startsWith('draft:')) drafts.set(k, await idb.get('meta', k)); } catch { }
    pin = await idb.get('meta', 'pin') || null; locked = !!pin;
  }
  async function lock() { if (!pin || locked) return; await capture(); cur = null; locked = true; closeDialog(); $('#print-root').innerHTML = ''; $('#app').innerHTML = lockHTML(); }
  const lockHTML = () => `<div class="lock">${UI.SKY}<main><div class="lk">${UI.mark}<div><h1>Mercado Medical Clinic</h1><p>EMR is locked · v${VERSION}</p></div></div><form data-submit="pin-unlock" class="fgrid" autocomplete="off">
    <label class="f"><span>PIN</span><input name="pin" type="password" inputmode="numeric" autocomplete="off" autofocus></label>
    <div class="err sm" id="pin-err"></div><button class="btn primary" type="submit">Unlock</button>
    <details><summary class="sm">Forgot the PIN?</summary><p class="sm mut">Enter your backup passphrase instead. It also removes the PIN so you can set a new one.</p><label class="f"><span>Backup passphrase</span><input name="pass" type="password" autocomplete="off"></label></details></form></main></div>`;
  const touchIdle = () => { idleAt = Date.now(); };
  ['pointerdown', 'keydown', 'input'].forEach(e => document.addEventListener(e, touchIdle, true));
  const idleCheck = () => { if (pin && !locked && Date.now() - idleAt > IDLE) lock(); };
  setInterval(idleCheck, 5000); document.addEventListener('visibilitychange', () => { if (!document.hidden) idleCheck(); });
  const card = () => `<div class="card"><h2 style="margin-top:0">App lock (PIN)</h2><p class="sm" style="margin-top:0">Status: <b>${pin ? 'on' : 'off'}</b>. ${pin ? 'Locks when the app is opened and after 5 minutes without use.' : 'Asks for a PIN when the app is opened and after 5 minutes without use.'} It hides the app from someone who picks up the device. It does not encrypt the records stored here, so also keep a device passcode on.</p>
    ${!S.vault ? '<p class="sm mut">Set a backup passphrase first: it is the only way in if you forget the PIN.</p>' : `<form data-submit="pin-set" class="fgrid"><div class="grid"><label class="f"><span>${pin ? 'New PIN' : 'PIN'} (6 or more digits)</span><input name="p1" type="password" inputmode="numeric" autocomplete="off"></label><label class="f"><span>Repeat PIN</span><input name="p2" type="password" inputmode="numeric" autocomplete="off"></label></div>
    <div class="row"><button class="btn primary" type="submit">${pin ? 'Change PIN' : 'Turn on'}</button>${pin ? '<button class="btn" type="button" data-act="pin-lock">Lock now</button><button class="btn danger" type="button" data-act="pin-off">Turn off</button>' : ''}</div></form>`}</div>`;
  const forget = () => { pin = null; locked = false; drafts.clear(); cur = null; };

  function install() {
    Object.assign(ACTIONS, {
      'draft-discard': el => confirmDlg('Discard the unsaved text? The last saved version, if any, stays.', 'Discard', async () => { if (cur) cur._saved = true; await drop(el.dataset.k); render(); toast('Draft discarded.'); }),
      'pin-lock': () => lock(),
      'pin-off': () => confirmDlg('Turn off the PIN lock on this device?', 'Turn off', async () => { pin = null; await idb.run('meta', 'readwrite', s => s.delete('pin')); render(); }),
    });
    Object.assign(SUBMITS, {
      async 'pin-set'(f) {
        const o = getForm(f); if (!/^\d{6,12}$/.test(o.p1)) { toast('Use 6 to 12 digits.'); return; } if (o.p1 !== o.p2) { toast('The two PINs do not match.'); return; }
        const salt = crypto.getRandomValues(new Uint8Array(16)); pin = { salt, h: await hash(o.p1, salt), fails: 0, until: 0 }; await setMeta('pin', pin); render(); toast('PIN lock is on.');
      },
      async 'pin-unlock'(f) {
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
  return { draftList, watch, capture, saved, drop, forRec, banner, patientNote, withHistory, mergeKeep, historyHTML, load, install, card, forget, lockHTML, isLocked: () => locked };
})();

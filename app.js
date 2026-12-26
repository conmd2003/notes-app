'use strict';
/* Clinic EMR: single-user, offline-first PWA for a private practice.
   - All data lives in this browser's IndexedDB. The app makes no network calls (see CSP in index.html).
   - Backups are encrypted in the browser (AES-256-GCM, key from PBKDF2-SHA256 600k iterations) BEFORE
     they leave the app, then handed to the OS share sheet (Save to Files -> iCloud Drive) or downloaded.
   - Import merges per record (newest updatedAt wins) or replaces everything. */

const VERSION = '1.4.2', SCHEMA = 2, KDF_ITER = 600000, MAGIC = 'EMRBAK';
const TYPES = ['patient', 'encounter', 'preop', 'rx', 'cert', 'appt', 'medlist', 'lab', 'photo', 'req', 'admission', 'round', 'claim'];

/* ---------- helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : ([1e7] + -1e3 + -4e3 + -8e3 + -1e11).replace(/[018]/g, c => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16)));
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => ymd(new Date());
const fmtDate = s => s ? new Date(s + 'T00:00').toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' }) : '';
const fmtDT = ts => new Date(ts).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' });
const addDays = (s, n) => { const d = new Date(s + 'T00:00'); d.setDate(d.getDate() + n); return ymd(d); };
const age = (dob, on) => {
  if (!dob) return '';
  const b = new Date(dob + 'T00:00'), t = on ? new Date(on + 'T00:00') : new Date();
  let a = t.getFullYear() - b.getFullYear();
  if (t.getMonth() < b.getMonth() || (t.getMonth() === b.getMonth() && t.getDate() < b.getDate())) a--;
  return a >= 0 ? a + 'y' : '';
};
const ago = ts => {
  if (!ts) return 'never';
  const m = Math.round((Date.now() - ts) / 60000);
  if (m < 1) return 'just now'; if (m < 60) return m + ' min ago';
  if (m < 1440) return Math.round(m / 60) + ' h ago'; if (m < 10080) return Math.round(m / 1440) + ' d ago';
  return fmtDT(ts);
};
let toastT;
function toast(msg, ms = 3800) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms); }
function dialog(html) { const d = $('#dlg'); d.innerHTML = html; if (!d.open) d.showModal(); return d; }
function closeDialog() { const d = $('#dlg'); if (d.open) d.close(); d.innerHTML = ''; }
function confirmDlg(msg, okLabel, fn, danger = true) {
  dialog(`<p>${msg}</p><div class="row"><button class="btn ${danger ? 'danger' : 'primary'}" id="cfm-ok">${esc(okLabel)}</button><button class="btn" data-act="close-dlg">Cancel</button></div>`);
  $('#cfm-ok').onclick = async () => { closeDialog(); await fn(); };
}

/* ---------- IndexedDB ---------- */
const idb = {
  db: null,
  open() {
    return new Promise((res, rej) => {
      const r = indexedDB.open('clinic-emr', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('records', { keyPath: 'id' }); r.result.createObjectStore('meta'); };
      r.onsuccess = () => { this.db = r.result; res(); };
      r.onerror = () => rej(r.error);
    });
  },
  run(store, mode, fn) {
    return new Promise((res, rej) => {
      const t = this.db.transaction(store, mode); let out;
      try { out = fn(t.objectStore(store)); } catch (e) { rej(e); return; }
      t.oncomplete = () => res(out && 'result' in out ? out.result : undefined);
      t.onerror = t.onabort = () => rej(t.error);
    });
  },
  // When the records on the device are encrypted (secure.js), everything passes through SEC here and nowhere else.
  async all(store) { const a = await idb.run(store, 'readonly', s => s.getAll()); if (store !== 'records') return a; const out = []; for (let i = 0; i < a.length; i += 200) out.push(...await Promise.all(a.slice(i, i + 200).map(SEC.decRec))); return out; },
  async get(store, k) { const v = await idb.run(store, 'readonly', s => s.get(k)); return store === 'meta' ? SEC.decMeta(k, v) : SEC.decRec(v); },
  async put(store, v, k) { if (SEC.on) { if (!SEC.open) throw new Error('The records are locked.'); v = store === 'records' ? await SEC.encRec(v) : SEC.own(k) ? await SEC.encMeta(k, v) : v; } return idb.run(store, 'readwrite', s => s.put(v, k)); },
  clear: store => idb.run(store, 'readwrite', s => s.clear()),
  async putMany(store, arr, wipeFirst) { if (SEC.on) { if (!SEC.open) throw new Error('The records are locked.'); arr = await Promise.all(arr.map(SEC.encRec)); } return idb.run(store, 'readwrite', s => { if (wipeFirst) s.clear(); arr.forEach(v => s.put(v)); }); },
};
const setMeta = (k, v) => idb.put('meta', v, k);

/* ---------- state ---------- */
const DEFAULT_SETTINGS = { updatedAt: 0, name: 'Conrado M. Mercado, M.D., FPCP', spec: 'Internal Medicine', clinic: '', address: '', hours: '', phone: '', prc: '', ptr: '', s2: '' };
const S = { rec: new Map(), settings: { ...DEFAULT_SETTINGS }, vault: null, deviceId: null, lastBackupAt: 0, ver: 0, prepared: null, prepTimer: null, persisted: null };
const list = type => [...S.rec.values()].filter(r => r.type === type && !r.deleted);
const forPatient = pid => [...S.rec.values()].filter(r => !r.deleted && r.pid === pid && r.type !== 'patient');
const pname = p => p ? `${p.last}, ${p.first}${p.middle ? ' ' + p.middle[0] + '.' : ''}` : '(unknown patient)';
const pfull = p => p ? `${p.first}${p.middle ? ' ' + p.middle : ''} ${p.last}` : '';
const byDateDesc = (a, b) => (b.date || '').localeCompare(a.date || '') || b.updatedAt - a.updatedAt;

async function saveRec(type, data, id) {
  const prev = id ? S.rec.get(id) : null;
  const rec = { ...(prev || {}), ...data, id: id || uid(), type, dev: S.deviceId };
  rec.createdAt = prev?.createdAt || Date.now();
  rec.updatedAt = Math.max(Date.now(), (prev?.updatedAt || 0) + 1);
  SAFETY.withHistory(prev, rec);
  await idb.put('records', rec);
  S.rec.set(rec.id, rec);
  onChange();
  return rec;
}
async function saveSettings(data) {
  S.settings = { ...S.settings, ...data, updatedAt: Math.max(Date.now(), (S.settings.updatedAt || 0) + 1) };
  await setMeta('settings', S.settings);
  onChange();
}
function onChange() { S.ver++; refreshBanner(); schedulePrepare(); }
const dirtyCount = () => {
  let n = 0; for (const r of S.rec.values()) if (r.updatedAt > S.lastBackupAt) n++;
  if ((S.settings.updatedAt || 0) > S.lastBackupAt) n++;
  return n;
};

/* ---------- crypto ---------- */
const te = new TextEncoder(), td = new TextDecoder(), AAD = te.encode('EMRBAK1');
const b64 = buf => { const a = new Uint8Array(buf); let s = ''; for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function deriveRaw(pass, salt, iter) {
  const base = await crypto.subtle.importKey('raw', te.encode(pass.normalize('NFKC')), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, base, 256));
}
async function deriveKey(pass, salt, iter) { const raw = await deriveRaw(pass, salt, iter), k = await SEC.imp(raw); SEC.RAW.set(k, raw); return k; }   // non-extractable; the raw bytes stay in memory only
async function aesEnc(key, bytes) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: AAD }, key, bytes);
  return { iv: b64(iv), ct: b64(ct) };
}
const aesDec = (key, iv, ct) => crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv), additionalData: AAD }, key, unb64(ct));
async function makeVault(pass, salt, iter) {
  salt = salt || crypto.getRandomValues(new Uint8Array(16)); iter = iter || KDF_ITER;
  const key = await deriveKey(pass, salt, iter);
  const check = await aesEnc(key, te.encode('ok'));
  return { salt, iter, key, check, created: Date.now() };
}
async function saveVault(v) {
  S.vault = v;
  await SEC.rewrapPass(v);
  try { await setMeta('vault', v); }
  catch (e) { await setMeta('vault', { ...v, key: null }); } // key not storable here: salt kept, passphrase asked per session
}
async function unlockVault(pass) {
  const key = await deriveKey(pass, S.vault.salt, S.vault.iter);
  try { await aesDec(key, S.vault.check.iv, S.vault.check.ct); } catch { return false; }
  S.vault.key = key; return true;
}
async function encryptBackup(json, v) {
  const e = await aesEnc(v.key, te.encode(json));
  return JSON.stringify({ magic: MAGIC, v: 1, kdf: 'PBKDF2-SHA256', iter: v.iter, salt: b64(v.salt), iv: e.iv, ct: e.ct });
}
async function decryptBackup(text, pass) {
  let env; try { env = JSON.parse(text); } catch { throw new Error('This file is not an MMC EMR backup.'); }
  if (env.magic !== MAGIC || env.v !== 1 || !env.salt || !env.iv || !env.ct) throw new Error('This file is not an MMC EMR backup.');
  if (!Number.isInteger(env.iter) || env.iter < 100000 || env.iter > 5000000) throw new Error('Unsupported key-derivation settings in file.');
  const salt = unb64(env.salt), key = await deriveKey(pass, salt, env.iter);
  let plain; try { plain = await aesDec(key, env.iv, env.ct); } catch { throw new Error('Wrong passphrase, or the file is damaged.'); }
  const payload = JSON.parse(td.decode(plain));
  if (payload.app !== 'clinic-emr' || !Array.isArray(payload.records)) throw new Error('Backup content is not recognised.');
  if (payload.schema > SCHEMA) throw new Error('Backup was made by a newer app version. Update the app first.');
  return { payload, key, salt, iter: env.iter };
}

/* ---------- backup ---------- */
const backupName = ts => { const d = new Date(ts); return `ClinicEMR_${ymd(d)}_${pad(d.getHours())}${pad(d.getMinutes())}.emr.json`; };
function buildPayload(builtAt) {
  return JSON.stringify({ app: 'clinic-emr', schema: SCHEMA, appVersion: VERSION, exportedAt: builtAt, device: S.deviceId, settings: S.settings, records: [...S.rec.values()] });
}
async function prepare() {
  const v = S.ver, builtAt = Date.now();
  const text = await encryptBackup(buildPayload(builtAt), S.vault);
  S.prepared = { file: new File([text], backupName(builtAt), { type: 'application/json' }), builtAt, v };
  return S.prepared;
}
// Pre-building the encrypted file keeps navigator.share() inside the tap's user-activation window (required on iOS).
function schedulePrepare() {
  clearTimeout(S.prepTimer);
  if (!S.vault?.key) return;
  S.prepTimer = setTimeout(() => prepare().then(autoFolderBackup).catch(() => { }), 1000);
}
function downloadFile(file) {
  const url = URL.createObjectURL(file), a = document.createElement('a');
  a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
async function markBackedUp(builtAt) { S.lastBackupAt = builtAt; await setMeta('lastBackupAt', builtAt); refreshBanner(); if (location.hash.startsWith('#/settings')) render(); }
/* One-tap backup straight into a chosen folder (Chrome / Edge on Mac, Windows, Android). Safari and iOS do not allow this: they use the share sheet. */
const FSA = typeof window.showDirectoryPicker === 'function';
async function folderReady(prompt) {
  const h = S.bkDir; if (!h) return false;
  const o = { mode: 'readwrite' };
  if ((await h.queryPermission(o)) === 'granted') return true;
  return prompt && (await h.requestPermission(o)) === 'granted';
}
async function writeToFolder(file, builtAt) {
  const h = S.bkDir, put = async (name) => { const fh = await h.getFileHandle(name, { create: true }), w = await fh.createWritable(); await w.write(file); await w.close(); };
  await put('ClinicEMR_latest.emr.json');          // always the newest: import this one on another device
  await put(`ClinicEMR_${ymd(new Date(builtAt))}.emr.json`);   // one dated copy per day
}
async function autoFolderBackup() {
  if (!S.settings.autoFolder || !S.bkDir || !S.vault?.key || dirtyCount() === 0) return;
  try {
    if (!(await folderReady(false))) return;
    const pb = S.prepared && S.prepared.v === S.ver ? S.prepared : await prepare();
    await writeToFolder(pb.file, pb.builtAt); await markBackedUp(pb.builtAt);
  } catch { }
}
async function doBackup(forceDownload = false) {
  if (!S.vault) { setupVaultDlg(() => toast('Passphrase set. Tap Back up now again.')); return; }
  if (!S.vault.key) { unlockDlg(() => doBackup(forceDownload)); return; }
  let pb = S.prepared && S.prepared.v === S.ver ? S.prepared : null;
  if (!pb) { try { pb = await prepare(); } catch (e) { toast('Backup failed: ' + e.message); return; } }
  const file = pb.file;
  if (!forceDownload && S.bkDir) {
    try { if (await folderReady(true)) { await writeToFolder(file, pb.builtAt); await markBackedUp(pb.builtAt); toast('Backed up to your folder: ' + S.bkDir.name); return; } }
    catch (e) { if (e.name === 'AbortError') return; toast('Could not write to the folder (' + (e.message || e.name) + '). Using the normal backup instead.', 6000); }
  }
  const touch = navigator.maxTouchPoints > 0;
  if (!forceDownload && touch && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'MMC EMR backup' });
      await markBackedUp(pb.builtAt);
      toast('Backup shared. Make sure you chose Save to Files > iCloud Drive.');
      return;
    } catch (e) {
      if (e.name === 'AbortError') return; // user cancelled: not counted as backed up
    }
  }
  downloadFile(file);
  await markBackedUp(pb.builtAt);
  toast('Backup downloaded: ' + file.name);
}

function planMerge(payload) {
  const st = { new: 0, newer: 0, older: 0, same: 0, bad: 0 }, apply = [];
  for (const r of payload.records) {
    if (!r || typeof r.id !== 'string' || !TYPES.includes(r.type) || typeof r.updatedAt !== 'number') { st.bad++; continue; }
    const cur = S.rec.get(r.id);
    if (!cur) { st.new++; apply.push(r); }
    else if (r.updatedAt > cur.updatedAt) { st.newer++; apply.push(SAFETY.mergeKeep(r, cur)); }
    else if (r.updatedAt < cur.updatedAt) { st.older++; const k = SAFETY.mergeKeep(cur, r); if (k !== cur) apply.push(k); } else st.same++;
  }
  const settings = payload.settings && (payload.settings.updatedAt || 0) > (S.settings.updatedAt || 0) ? payload.settings : null;
  return { st, apply, settings };
}
const countTypes = recs => TYPES.map(t => [t, recs.filter(r => r && r.type === t && !r.deleted).length]);
const TYPE_LABEL = { patient: 'Patients', encounter: 'Encounters', preop: 'Preop evaluations', rx: 'Prescriptions', cert: 'Certificates', appt: 'Appointments', medlist: 'Medication lists', lab: 'Laboratory results', photo: 'Photos', req: 'Lab / imaging requests', admission: 'Admissions', round: 'Ward rounds', claim: 'PhilHealth claims' };

/* ---------- dialogs: vault, unlock, import ---------- */
function setupVaultDlg(done, changing) {
  dialog(`<h2 style="margin-top:0">${changing ? 'Change' : 'Create'} backup passphrase</h2>
  <form data-submit="vault" class="fgrid">
    <p class="sm mut">Backups are encrypted with this passphrase. <b>It cannot be recovered</b>: if you lose it, every backup is unreadable. Use 12+ characters; a short sentence works well. Store it somewhere other than this device (e.g. a password manager or written copy).</p>
    ${changing ? '<p class="warnbox">Older backup files still need the OLD passphrase. Other devices that already hold the old passphrase will start using the new one after they import a new backup.</p>' : ''}
    <label class="f"><span>Passphrase</span><input name="p1" type="password" autocomplete="new-password" minlength="12" required></label>
    <label class="f"><span>Repeat passphrase</span><input name="p2" type="password" autocomplete="new-password" minlength="12" required></label>
    <label class="chk"><input type="checkbox" name="ack" required><span>I understand it cannot be recovered.</span></label>
    <div id="vault-err" class="err sm"></div>
    <div class="row"><button class="btn primary" type="submit">Save passphrase</button><button class="btn" type="button" data-act="close-dlg">Cancel</button></div>
  </form>`);
  S._vaultDone = done;
}
function unlockDlg(done) {
  dialog(`<h2 style="margin-top:0">Unlock backups</h2>
  <form data-submit="unlock" class="fgrid"><p class="sm mut">This browser could not keep the backup key between sessions. Enter your backup passphrase.</p>
  <label class="f"><span>Passphrase</span><input name="p1" type="password" autocomplete="current-password" required></label>
  <div id="vault-err" class="err sm"></div>
  <div class="row"><button class="btn primary" type="submit">Unlock</button><button class="btn" type="button" data-act="close-dlg">Cancel</button></div></form>`);
  S._unlockDone = done;
}
let pendingImport = null;
function importDlg() {
  pendingImport = null;
  dialog(`<h2 style="margin-top:0">Import backup</h2>
  <form data-submit="import-open" class="fgrid">
    <p class="sm mut">Pick the <b>.emr.json</b> file from iCloud Drive / Files. Nothing is changed until you confirm on the next step, so this also works as a test that a backup can be restored.</p>
    <label class="f"><span>Backup file</span><input name="file" type="file" required></label>
    <label class="f"><span>Backup passphrase</span><input name="pass" type="password" autocomplete="current-password" required></label>
    <div id="imp-err" class="err sm"></div>
    <div class="row"><button class="btn primary" type="submit" id="imp-go">Decrypt &amp; preview</button><button class="btn" type="button" data-act="close-dlg">Cancel</button></div>
  </form>`);
}
function importPreview() {
  const { payload } = pendingImport, plan = planMerge(payload), st = plan.st;
  const rows = countTypes(payload.records).filter(x => x[1]).map(([t, n]) => `<tr><td>${TYPE_LABEL[t]}</td><td>${n}</td></tr>`).join('');
  dialog(`<h2 style="margin-top:0">Backup decrypted</h2>
  <p class="sm mut">Made ${fmtDT(payload.exportedAt)} on another or this device (app v${esc(payload.appVersion || '?')}).</p>
  <table class="t"><tr><th>In the file</th><th>Count</th></tr>${rows}</table>
  <p class="sm"><b>Merge</b> would add <b>${st.new}</b> new and update <b>${st.newer}</b> records; <b>${st.older}</b> records on this device are newer and stay as they are${plan.settings ? '; letterhead settings in the file are newer and will be applied' : ''}.</p>
  <form data-submit="import-apply" class="fgrid">
    <label class="chk"><input type="radio" name="mode" value="merge" checked><span><b>Merge</b> (recommended): keep the newest version of each record</span></label>
    <label class="chk"><input type="radio" name="mode" value="replace"><span><b>Replace everything</b> on this device with the file. Records that exist only here will be lost.</span></label>
    <div class="row"><button class="btn primary" type="submit">Apply</button><button class="btn" type="button" data-act="close-dlg">Cancel</button></div>
  </form>`);
}
async function applyImport(mode) {
  const { payload, key, salt, iter } = pendingImport, plan = planMerge(payload);
  if (mode === 'replace') {
    const valid = payload.records.filter(r => r && typeof r.id === 'string' && TYPES.includes(r.type) && typeof r.updatedAt === 'number');
    await idb.putMany('records', valid, true);
    S.rec = new Map(valid.map(r => [r.id, r]));
    if (payload.settings) { S.settings = { ...DEFAULT_SETTINGS, ...payload.settings }; await setMeta('settings', S.settings); }
    S.lastBackupAt = payload.exportedAt; await setMeta('lastBackupAt', S.lastBackupAt);
  } else {
    await idb.putMany('records', plan.apply); plan.apply.forEach(r => S.rec.set(r.id, r));
    const mine = S.settings.formAdd || '', theirs = payload.settings?.formAdd || '', list_ = plan.settings ? PADWB.joinLists(mine, theirs) : PADWB.joinLists(theirs, mine);   // medicines learned on either device are kept
    if (plan.settings) { S.settings = { ...DEFAULT_SETTINGS, ...plan.settings }; await setMeta('settings', S.settings); }
    if (list_ !== (S.settings.formAdd || '')) await saveSettings({ formAdd: list_ });
  }
  // Adopt the backup's passphrase/salt so every device encrypts with the same passphrase.
  const check = await aesEnc(key, te.encode('ok'));
  await saveVault({ salt, iter, key, check, created: S.vault?.created || Date.now() });
  pendingImport = null; closeDialog(); onChange(); render();
  toast(mode === 'replace' ? 'Restored from backup.' : `Merged: ${plan.st.new} new, ${plan.st.newer} updated.`);
}

/* ---------- form builders ---------- */
const fld = (label, name, val = '', o = {}) => `<label class="f ${o.cls || ''}"><span>${esc(label)}</span>${o.area
  ? `<textarea name="${name}" rows="${o.rows || 3}"${o.ph ? ` placeholder="${esc(o.ph)}"` : ''}>${esc(val)}</textarea>`
  : `<input name="${name}" type="${o.type || 'text'}" value="${esc(val)}"${o.ph ? ` placeholder="${esc(o.ph)}"` : ''}${o.req ? ' required' : ''}${o.attrs ? ' ' + o.attrs : ''}>`}</label>`;
const sel = (label, name, val, opts) => `<label class="f"><span>${esc(label)}</span><select name="${name}">${opts.map(x => { const [v, t] = Array.isArray(x) ? x : [x, x]; return `<option value="${esc(v)}"${v === val ? ' selected' : ''}>${esc(t)}</option>`; }).join('')}</select></label>`;
const chk = (label, name, on) => `<label class="chk"><input type="checkbox" name="${name}"${on ? ' checked' : ''}><span>${label}</span></label>`;
const ptBar = p => p ? `<div class="ptbar"><a href="#/patient/${p.id}"><b>${esc(pname(p))}</b></a> · ${esc(age(p.dob))} ${esc(p.sex || '')}${p.allergies ? ` · <span class="${/^\s*(none|nil|nka|nkda|no known.*|wala|n\/a)\.?\s*$/i.test(p.allergies) ? 'mut' : 'allergy'}">Allergies: ${esc(p.allergies)}</span>` : ''}</div>` : '';
const getForm = f => { const fd = new FormData(f), o = {}; for (const k of new Set(fd.keys())) { const all = fd.getAll(k); o[k] = all.length > 1 ? all : all[0]; } return o; };
const arr = v => v === undefined ? [] : Array.isArray(v) ? v : [v];

/* ---------- views ---------- */
function bannerHTML() {
  const n = dirtyCount();
  if (!S.vault) return `<div class="banner warn"><div><b>Backups not set up.</b> Create a backup passphrase first.</div><button class="btn sm primary" data-act="setup-vault">Set up</button></div>`;
  if (n > 0) return `<div class="banner ${S.lastBackupAt ? 'warn' : 'bad'}"><div><b>${n} change${n > 1 ? 's' : ''} not backed up.</b> ${S.lastBackupAt ? 'Last backup ' + ago(S.lastBackupAt) + '.' : 'No backup yet.'}</div><button class="btn sm primary" data-act="backup">Back up now</button></div>`;
  return S.lastBackupAt ? `<div class="banner ok"><div>✓ Backed up ${ago(S.lastBackupAt)}</div><button class="btn sm" data-act="backup">Back up again</button></div>` : '';
}
function refreshBanner() { const b = $('#banner'); if (b) b.innerHTML = bannerHTML(); }

const shell = (active, main) => UI.shell(active, main);


/* ---------- calendar (month grid with counts; tap a day for its list) ---------- */
const activeAppts = () => list('appt').filter(a => a.status !== 'cancelled');
function monthGrid(d) {
  const [y, m] = d.split('-').map(Number), first = new Date(y, m - 1, 1), days = new Date(y, m, 0).getDate(), pre = `${y}-${pad(m)}-`;
  const cnt = {}, fu = {}; let total = 0, totalFu = 0;
  activeAppts().filter(a => (a.date || '').startsWith(pre)).forEach(a => { cnt[a.date] = (cnt[a.date] || 0) + 1; total++; if (a.reason === 'Follow-up') { fu[a.date] = (fu[a.date] || 0) + 1; totalFu++; } });
  const mo = (k) => ymd(new Date(y, m - 1 + k, 1));
  let cells = ''.padStart(first.getDay() * 0, '');
  for (let i = 0; i < first.getDay(); i++) cells += '<span class="cal-x"></span>';
  for (let k = 1; k <= days; k++) {
    const ds = pre + pad(k), c = cnt[ds] || 0;
    cells += `<a href="#/?d=${ds}" class="cal-d${ds === d ? ' sel' : ''}${ds === today() ? ' now' : ''}${c ? ' has' : ''}" aria-label="${fmtDate(ds)}: ${c} appointment${c === 1 ? '' : 's'}"><b>${k}</b>${c ? `<i>${c}</i>` : ''}</a>`;
  }
  return `<div class="card cal"><div class="row sp"><a class="btn sm" href="#/?d=${mo(-1)}">‹</a><b>${first.toLocaleDateString('en-PH', { month: 'long', year: 'numeric' })}</b><a class="btn sm" href="#/?d=${mo(1)}">›</a></div>
  <div class="cal-g cal-h"><span>Sun</span><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span></div>
  <div class="cal-g">${cells}</div>
  <p class="sm mut" style="margin:8px 0 0"><b>${total}</b> appointment${total === 1 ? '' : 's'} this month (<b>${totalFu}</b> follow-up${totalFu === 1 ? '' : 's'}). The number in a day is how many are booked.</p></div>`;
}
/* ---------- appointment reminders (message is composed here; you tap send in your own Messages / Viber / WhatsApp) ---------- */
const phPhone = raw => { let d = String(raw || '').replace(/\D/g, ''); if (/^09\d{9}$/.test(d)) d = '63' + d.slice(1); else if (/^9\d{9}$/.test(d)) d = '63' + d; return /^639\d{9}$/.test(d) ? d : ''; };
const apptLabel = a => `${a.reason === 'Follow-up' ? 'follow-up' : 'appointment'}`;
function remindText(a) {
  const p = S.rec.get(a.pid), who = S.settings.clinic || S.settings.name || 'the clinic', dt = new Date(a.date + 'T00:00').toLocaleDateString('en-PH', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  let tm = ''; if (a.time) { const [h, m] = a.time.split(':').map(Number); tm = ` at ${((h + 11) % 12) + 1}:${pad(m)} ${h < 12 ? 'AM' : 'PM'}`; }
  return `Good day${p ? ' ' + p.first : ''}! This is a reminder from ${who}: you have a ${apptLabel(a)} on ${dt}${tm}.${S.settings.hours ? ' Clinic hours: ' + S.settings.hours + '.' : ''} To reschedule, please contact us${S.settings.phone ? ' at ' + S.settings.phone : ''}. Thank you.`;
}
function remindDlg(ids) {
  const rows = ids.map(id => S.rec.get(id)).filter(a => a && !a.deleted).map(a => {
    const p = S.rec.get(a.pid), num = phPhone(p && p.phone), nm = p ? pname(p) : (a.walkin || '(no name)');
    const txt = remindText(a);
    return `<div class="card" data-rid="${a.id}"><div class="row sp"><b>${esc(nm)}</b><span class="sm mut">${esc(fmtDate(a.date))}${a.time ? ' ' + esc(a.time) : ''}${a.remindedAt ? ' · reminded ' + esc(ago(a.remindedAt)) : ''}</span></div>
      ${num ? `<div class="sm mut">+${num}${p.messenger ? ' · Messenger: ' + esc(p.messenger) : ''}</div>` : `<div class="sm" style="color:var(--bad)">${p && p.messenger ? 'Messenger: ' + esc(p.messenger) : (p && p.phone ? 'This number is not a valid Philippine mobile number: ' + esc(p.phone) : 'No mobile number on file.') + ' Add it in the patient record.'}</div>`}
      <textarea rows="4" data-rtext>${esc(txt)}</textarea>
      <div class="row" style="margin-top:6px">${p && p.messenger ? `<button class="btn primary sm" data-act="remind-go" data-via="msgr" data-id="${a.id}" data-n="${esc(p.messenger)}">Messenger</button>` : ''}${num ? `<button class="btn ${p && p.messenger ? '' : 'primary '}sm" data-act="remind-go" data-via="sms" data-id="${a.id}" data-n="${num}">Text message</button><button class="btn sm" data-act="remind-go" data-via="wa" data-id="${a.id}" data-n="${num}">WhatsApp</button><button class="btn sm" data-act="remind-go" data-via="viber" data-id="${a.id}" data-n="${num}">Viber</button>` : ''}<button class="btn sm" data-act="remind-go" data-via="copy" data-id="${a.id}" data-n="${num}">Copy text</button></div></div>`;
  }).join('');
  dialog(`<h2 style="margin-top:0">Appointment reminders</h2><p class="sm mut">The message has the date and time only: no diagnosis, no clinical details. It opens in your own Messages, WhatsApp or Viber and you tap Send; nothing is sent from this app. Contact only patients who gave you their number for this purpose (RA 10173). Edit the text if you wish.</p>${rows || '<p>No appointments to remind.</p>'}<div class="row" style="margin-top:10px"><button class="btn" data-act="close-dlg">Close</button></div>`);
}
function fuPlan(a) {
  const e = a.id && a.id.startsWith('ap_') ? S.rec.get(a.id.slice(3)) : null; if (!e || e.deleted) return '';
  const n = normEnc(e), pl = stripAI(n.plans || '').replace(/\s+/g, ' ').trim(), dx = (n.dx || '').replace(/\s+/g, ' ').trim();
  if (!pl && !dx) return '';
  return `<div class="sm" style="margin-top:3px">${dx ? `<span class="mut">Dx</span> ${esc(dx.slice(0, 90))}` : ''}${dx && pl ? ' · ' : ''}${pl ? `<span class="mut">Plan</span> ${esc(pl.slice(0, 160))}${pl.length > 160 ? '…' : ''}` : ''}</div>`;
}
function todayView(d) {
  d = d || today();
  const appts = activeAppts().filter(a => a.date === d).sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
  const rows = appts.map(a => {
    const p = S.rec.get(a.pid), nm = p ? `<a href="#/patient/${p.id}">${esc(pname(p))}</a>` : esc(a.walkin || '(no name)');
    const cls = { done: 'ok', cancelled: 'bad' }[a.status] || '';
    return `<div class="item"><div><div class="t">${esc(a.time || '--:--')} · ${nm}</div><div class="sm mut">${esc(a.reason || '')}${a.remindedAt ? ' · <span class="chip ok">reminded ' + esc(ago(a.remindedAt)) + '</span>' : ''}</div>${fuPlan(a)}</div>
      <div class="row"><span class="chip ${cls}">${esc(a.status || 'scheduled')}</span>
      ${a.status !== 'done' ? `<button class="btn sm" data-act="appt-status" data-id="${a.id}" data-s="done">Done</button>` : ''}
      ${a.status !== 'done' && p && (p.phone || p.messenger) ? `<button class="btn sm" data-act="remind" data-id="${a.id}">✉ Remind</button>` : ''}<a class="btn sm" href="#/appt/${a.id}">Edit</a></div></div>`;
  }).join('');
  const stats = `${list('patient').length} patients · ${list('encounter').length} encounters`;
  return `<div class="row sp"><h1>${d === today() ? 'Today' : fmtDate(d)}</h1><a class="btn primary" href="#/appt/new?d=${d}">+ Appointment</a></div>
  <div class="row" style="margin-bottom:10px"><a class="btn sm" href="#/?d=${addDays(d, -1)}">‹ Day</a><a class="btn sm" href="#/?d=${today()}">Today</a><a class="btn sm" href="#/?d=${addDays(d, 1)}">Day ›</a><span class="mut sm">${fmtDate(d)}</span></div>
  ${monthGrid(d)}
  <h2>${appts.length} appointment${appts.length === 1 ? '' : 's'} on ${fmtDate(d)}${appts.filter(a => a.reason === 'Follow-up').length ? ` <span class="mut sm">(${appts.filter(a => a.reason === 'Follow-up').length} follow-up)</span>` : ''}</h2>
  ${appts.some(a => a.status !== 'done') ? `<div class="row" style="margin-bottom:8px"><button class="btn" data-act="remind-day" data-d="${d}">✉ Remind this day's patients (${appts.filter(a => a.status !== 'done').length})</button><button class="btn" data-act="remind-list" data-d="${d}">Send list to secretary</button></div>` : ''}
  <div class="card">${rows || '<p class="mut" style="margin:.3rem 0">No appointments for this day.</p>'}</div>
  <p class="mut sm">${stats}</p>`;
}

function patientRows(q) {
  q = q.trim().toLowerCase();
  const ps = list('patient').filter(p => !q || `${p.last} ${p.first} ${p.middle || ''} ${p.phone || ''}`.toLowerCase().includes(q)).sort((a, b) => pname(a).localeCompare(pname(b)));
  if (!ps.length) return '<p class="mut" style="margin:.3rem 0">No patients found.</p>';
  return ps.map(p => {
    const last = forPatient(p.id).filter(r => r.type === 'encounter').sort(byDateDesc)[0];
    return `<a class="item" href="#/patient/${p.id}"><div><div class="t">${esc(pname(p))}</div><div class="sm mut">${esc(age(p.dob))} ${esc(p.sex || '')}${p.phone ? ' · ' + esc(p.phone) : ''}</div></div><div class="sm mut">${last ? 'Seen ' + fmtDate(last.date) : ''}</div></a>`;
  }).join('');
}
function patientsView() {
  return `<div class="row sp"><h1>Patients</h1><a class="btn primary" href="#/patient/new">+ New patient</a></div>
  <label class="f"><span>Search name or phone</span><input type="search" id="psearch" data-live-search autocomplete="off"></label>
  <div class="card" id="plist" style="margin-top:12px">${patientRows('')}</div>`;
}

function patientForm(id) {
  const p = id ? S.rec.get(id) : {};
  if (id && !p) return '<p>Patient not found.</p>';
  return `<h1>${id ? 'Edit patient' : 'New patient'}</h1>
  <form data-submit="patient" data-id="${id || ''}" class="fgrid">
    <div class="grid w2">${fld('Last name', 'last', p.last, { req: 1 })}${fld('First name', 'first', p.first, { req: 1 })}${fld('Middle name', 'middle', p.middle)}</div>
    <div class="grid">${sel('Sex', 'sex', p.sex || 'F', [['F', 'Female'], ['M', 'Male']])}${fld('Date of birth', 'dob', p.dob, { type: 'date' })}${fld('Mobile', 'phone', p.phone, { type: 'tel' })}</div>
    <div class="grid">${fld('Messenger name or link (for reminders)', 'messenger', p.messenger)}</div>
    ${fld('Address', 'address', p.address)}
    ${fld('PhilHealth no. (optional)', 'philhealth', p.philhealth)}
    ${fld('Allergies / drug intolerances', 'allergies', p.allergies, { ph: 'e.g. Penicillin (rash). Leave blank if none known' })}
    ${fld('Comorbidities / past history', 'comorbid', p.comorbid, { area: 1, rows: 3 })}
    ${fld('Current medications', 'meds', p.meds, { area: 1, rows: 3 })}
    ${fld('Notes', 'notes', p.notes, { area: 1, rows: 2 })}
    <div class="stickybar"><button class="btn primary" type="submit">Save</button><a class="btn" href="#/${id ? 'patient/' + id : 'patients'}">Cancel</a>
    ${id ? `<button class="btn danger" type="button" data-act="delete-rec" data-id="${id}">Delete</button>` : ''}</div>
  </form>`;
}

const REC_META = { encounter: ['Visit', 'enc'], preop: ['Preop', 'pre'], rx: ['Rx', 'rx'], cert: ['Cert', 'cert'], appt: ['Appt', 'appt'], lab: ['Lab', 'lab'], req: ['Request', 'req'], admission: ['Admitted', 'adm'] };
function recSummary(r) {
  if (r.type === 'encounter') { const n = normEnc(r); return n.cc || n.dx || 'Clinic visit'; }
  if (r.type === 'preop') return `${r.procedure || 'Preop evaluation'}`;
  if (r.type === 'rx') return arr(r.rx_drug).filter(Boolean).join('; ') || 'Prescription';
  if (r.type === 'cert') return (r.ctype || 'Certificate') + (r.ctl ? ' ' + r.ctl : '');
  if (r.type === 'appt') return r.reason || 'Appointment';
  if (r.type === 'lab') return CLIN.LAB.filter(l => r[l[0]] !== '' && r[l[0]] != null).map(l => l[1] + ' ' + r[l[0]]).slice(0, 5).join(', ') || r.note || 'Results';
  if (r.type === 'req') return arr(r.tests).join(', ') || 'Request';
  if (r.type === 'admission') return `${r.hospital || 'Hospital'}: ${r.dcDx || r.admitDx || 'Admission'}`;
  return '';
}
function patientView(id) {
  const p = S.rec.get(id);
  if (!p || p.deleted) return '<p>Patient not found.</p>';
  const items = forPatient(id).filter(r => REC_META[r.type]).sort(byDateDesc);
  return UI.patient(p, items);
}

/* ----- encounter ----- */
// Visit-note boxes: CC, HPI, PMH, PE, Results, Dx, Tx, Plans, Follow-up (tick + date).
// Visits saved by v0.1 (SOAP fields s/o/a/plan) are mapped onto the new boxes when read.
function normEnc(r) {
  const legacy = ['hpi', 'pmh', 'pe', 'results', 'dx', 'tx', 'plans'].every(k => r[k] === undefined);
  const n = legacy ? { ...r, hpi: r.s || '', pe: r.o || '', dx: r.a || '', plans: r.plan || '' } : { ...r };
  n.fuOn = r.fuOn !== undefined ? !!r.fuOn : !!r.fu;
  // v0.4 boxes: CC, HPI, PMH, Others, PE, Ancillary & Laboratory (field name "results"), Dx. Older Tx / Plans text is folded into Others.
  n.others = r.others !== undefined ? r.others : [n.tx && 'Treatment: ' + n.tx, n.plans && 'Plans: ' + n.plans].filter(Boolean).join('\n');
  // v0.6: separate boxes "Differential diagnosis" (ddx) and "Plans" (therapeutics and diagnostics for the next follow-up). Older visits had Tx/Plans folded into Others above.
  n.plans = r.others !== undefined ? (r.plans || '') : '';
  n.ddx = r.ddx || '';
  return n;
}
/* ---------- summary of previous consultations (local, deterministic; no AI) ---------- */
const PREV_RE = /Previous visits \(auto-summary\):[\s\S]*?(\n\n|$)/;
const stripPrev = t => String(t || '').replace(PREV_RE, '').trim();
// AI-labelled text (differential, analysis, AI summary) is never carried into a later visit's summary: it is unverified suggestion, not history.
const stripAI = t => String(t || '').replace(/AI analysis \(verify before relying\):[\s\S]*?(\n\s*\n|$)/g, '').replace(/Summary \(AI, verify\):[^\n]*(\n|$)/g, '').replace(/Differential \(AI-suggested, verify\):[\s\S]*?(\n\s*\n|$)/g, '').replace(/AI-suggested (?:differential|workup) \(verify\):[\s\S]*?(\n\s*\n|$)/g, '').trim();
const prevBlock = t => `Previous visits (auto-summary):\n${t}\n\n`;
function prevSummary(pid, date, exceptId, max = 4, full = false) {
  const vis = forPatient(pid).filter(r => r.type === 'encounter' && r.id !== exceptId && (r.date || '') <= (date || today())).sort(byDateDesc);
  if (!vis.length) return '';
  const cut = (s, k) => stripAI(stripPrev(s)).replace(/\s+/g, ' ').slice(0, k);
  const one = (r, deep) => {
    const n = normEnc(r), v = [r.bp && 'BP ' + r.bp, r.hr && 'HR ' + r.hr, r.wt && 'Wt ' + r.wt + ' kg'].filter(Boolean).join(', ');
    return `${fmtDate(r.date)}: ` + [n.cc && 'CC ' + cut(n.cc, 120), deep && n.hpi && 'HPI ' + cut(n.hpi, 220), deep && v && 'Vitals ' + v, n.dx && 'Dx ' + cut(n.dx, 160), deep && n.results && 'Ancillary/Lab ' + cut(n.results, 200), deep && stripPrev(n.others) && 'Others ' + cut(stripPrev(n.others), 200), deep && n.plans && 'Plans ' + cut(stripAI(n.plans), 240), n.fuOn && n.fu && 'Follow-up ' + fmtDate(n.fu)].filter(Boolean).join('; ');
  };
  return vis.slice(0, max).map((r, i) => (i === 0 ? 'Last visit — ' : 'Earlier — ') + one(r, full || i === 0)).join('\n');
}
function encounterForm(r, p) {
  const n = normEnc(r), dt = r.date || today();
  if (!r.id && !r._draft) {
    if (!n.pmh && p.comorbid) n.pmh = p.comorbid; // prefilled from the patient record; edit freely
    if (S.settings.autoPrev !== false) { const ps = prevSummary(p.id, dt, ''); if (ps) n.others = prevBlock(ps) + (n.others || ''); }
  }
  const prev = prevSummary(p.id, dt, r.id || '');
  const box = (label, name, rows, ph) => fld(label, name, n[name], { area: 1, rows, ph });
  const chip = (d, t) => `<button type="button" class="btn sm" data-act="fu-chip" data-d="${d}">${t}</button>`;
  return `<h1>${r.id ? 'Visit' : 'New visit'}</h1>${ptBar(p)}
  <form data-submit="encounter" data-live="encounter" data-id="${r.id || ''}" data-pid="${p.id}" class="fgrid">
    <div class="grid">${fld('Date', 'date', dt, { type: 'date', req: 1 })}${sel('Type', 'etype', r.etype || 'Clinic visit', ['Clinic visit', 'Follow-up', 'Preop evaluation', 'Teleconsult'])}</div>
    <details class="dict"><summary class="btn">⮌ Previous visits</summary>
      ${prev ? `<pre class="pre sm" id="prev-text" style="margin:8px 0">${esc(prev)}</pre><div class="row"><button type="button" class="btn sm" data-act="prev-insert">Insert summary into Others</button></div>` : '<p class="sm mut">No earlier visits for this patient.</p>'}
      <label class="chk"><input type="checkbox" data-prevauto${S.settings.autoPrev !== false ? ' checked' : ''}><span>Add this summary to Others automatically on every new visit</span></label>
    </details>
    <details class="dict"><summary class="btn">🎤 Dictate / AI assist</summary>
      <p class="sm mut">Dictate or paste text that starts each part with its heading, e.g. “chief complaint … history of present illness … past medical history … others … physical exam … ancillary and laboratory … diagnosis …, follow up in 2 weeks”, then tap <b>Fill boxes</b>. Splitting happens on this device. Your keyboard’s mic key (Siri dictation on iPhone/iPad/Mac) works inside any box. <b>AI analysis…</b> prepares a de-identified prompt for Claude or Gemini (differential diagnosis, summary, structuring); nothing leaves this app until you copy or open it.</p>
      <textarea id="dict-text" rows="5" placeholder="Dictation or AI reply goes here"></textarea>
      <div class="row" style="margin-top:8px">
        <select id="dict-lang" style="width:auto"><option value="en-US">English (US)</option><option value="en-PH">English (PH)</option><option value="fil-PH">Filipino</option></select>
        <button type="button" class="btn sm" id="dict-mic" data-act="dict-mic">🎤 Start mic</button>
        <button type="button" class="btn sm primary" data-act="dict-fill">Fill boxes</button>
        <button type="button" class="btn sm" data-act="dict-ai">AI analysis…</button>
        <button type="button" class="btn sm" data-act="dict-clear">Clear</button>
      </div>
      <label class="chk"><input type="checkbox" id="dict-replace"><span>Replace existing text in the boxes it fills (otherwise it is added below)</span></label>
    </details>
    ${box('Chief complaint (CC)', 'cc', 2)}
    ${box('History of present illness (HPI)', 'hpi', 5)}
    ${box('Past medical history (PMH)', 'pmh', 3)}
    ${box('Others (medications, allergies, social/family history, review of systems, interval summary, plan notes)', 'others', 4)}
    <h3>Vitals</h3>
    <div class="grid">${fld('BP (mmHg)', 'bp', r.bp, { ph: '120/80' })}${fld('HR (/min)', 'hr', r.hr, { type: 'number', attrs: 'inputmode="numeric"' })}${fld('RR (/min)', 'rr', r.rr, { type: 'number', attrs: 'inputmode="numeric"' })}
    ${fld('Temp (°C)', 'temp', r.temp, { type: 'number', attrs: 'step="0.1" inputmode="decimal"' })}${fld('SpO₂ (%)', 'spo2', r.spo2, { type: 'number', attrs: 'inputmode="numeric"' })}
    ${fld('Weight (kg)', 'wt', r.wt, { type: 'number', attrs: 'step="0.1" inputmode="decimal"' })}${fld('Height (cm)', 'ht', r.ht, { type: 'number', attrs: 'step="0.1" inputmode="decimal"' })}</div>
    <div class="live sm" id="bmi-out"></div>
    ${box('Physical examination (PE)', 'pe', 5)}
    ${box('Ancillary & Laboratory (labs, imaging, ECG)', 'results', 3)}
    ${box('Diagnosis (Dx)', 'dx', 3)}
    ${box('Differential diagnosis (AI-suggested, verify; not used on certificates or referrals)', 'ddx', 4)}
    <div class="row" style="margin:-4px 0 8px"><button type="button" class="btn sm" data-act="ddx-suggest">Suggest differential</button><span class="sm mut" id="ddx-status"></span></div>
    <div id="ddx-extra"></div>
    ${box('Plans (therapeutics and diagnostics for the next follow-up)', 'plans', 5, 'Therapeutics:\n1. drug, dose, frequency, duration\nDiagnostics:\n1. test to repeat or request')}
    <div class="card fubox">
      <label class="chk"><input type="checkbox" name="fuOn"${n.fuOn ? ' checked' : ''}><span><b>Follow-up</b> (tick to schedule; it is added to Today’s appointments)</span></label>
      <div class="row">${fld('Follow-up date', 'fu', n.fu, { type: 'date', attrs: n.fuOn ? '' : 'disabled' })}</div>
      <div class="row" style="margin-top:8px">${chip(7, '1 wk')}${chip(14, '2 wk')}${chip(30, '1 mo')}${chip(90, '3 mo')}</div>
    </div>
    <div class="stickybar"><button class="btn primary" type="submit" value="save">Save</button><button class="btn" type="submit" value="pad">Save → Clinic Pad</button><button class="btn" type="submit" value="print">Save &amp; print</button><a class="btn" href="#/patient/${p.id}">Cancel</a>
    ${r.id ? `<button class="btn danger" type="button" data-act="delete-rec" data-id="${r.id}">Delete</button>` : ''}</div>
  </form>`;
}
const bmi = (wt, ht) => (wt > 0 && ht > 0) ? wt / Math.pow(ht / 100, 2) : null;

/* ----- preop ----- */
const RCRI = [
  ['r_hr', 'High-risk surgery (intraperitoneal, intrathoracic, or suprainguinal vascular)'],
  ['r_ihd', 'Ischemic heart disease (prior MI, positive stress test, angina/nitrate use, Q waves)'],
  ['r_chf', 'History of heart failure'],
  ['r_cva', 'History of stroke or TIA'],
  ['r_ins', 'Preoperative insulin treatment'],
  ['r_cr', 'Preoperative creatinine &gt; 2.0 mg/dL (&gt; 177 µmol/L)'],
];
const RCRI_RATES = { lee: ['0.4%', '0.9%', '6.6%', '11%'], ccs: ['3.9%', '6.0%', '10.1%', '15.0%'] };
const UNSTABLE = [['u_acs', 'Acute coronary syndrome / MI within 30 d'], ['u_hf', 'Decompensated heart failure'], ['u_arr', 'Significant uncontrolled arrhythmia'], ['u_vlv', 'Severe symptomatic valvular disease']];
const DASI = [
  ['Take care of yourself (eat, dress, bathe, toilet)', 2.75], ['Walk indoors around the house', 1.75], ['Walk 1–2 blocks on level ground', 2.75],
  ['Climb a flight of stairs or walk up a hill', 5.5], ['Run a short distance', 8], ['Light housework (dusting, dishes)', 2.7],
  ['Moderate housework (vacuuming, sweeping, groceries)', 3.5], ['Heavy housework (scrubbing floors, lifting furniture)', 8],
  ['Yard work (raking, weeding, pushing a power mower)', 4.5], ['Sexual relations', 5.25], ['Moderate recreation (golf, bowling, dancing, doubles tennis)', 6],
  ['Strenuous sports (swimming, singles tennis, basketball)', 7.5]];
const MED_DEFAULTS = {
  'ACE inhibitor / ARB': 'If prescribed for hypertension: omit 24 h before surgery (may reduce intra-op hypotension). If for HFrEF: continue; individualize.',
  'Beta-blocker': 'Continue, including the morning of surgery. Do not start de novo on the day of surgery.',
  'Calcium channel blocker': 'Continue, including the morning of surgery.',
  'Diuretic': 'Omit on the morning of surgery unless needed for congestion.',
  'Statin': 'Continue.',
  'Aspirin': 'Depends on indication (coronary stent or secondary prevention vs primary prevention) and surgical bleeding risk. Decide with surgeon; continue if stent/secondary prevention and bleeding risk acceptable.',
  'Clopidogrel / ticagrelor / prasugrel': 'Do not interrupt without cardiology input. Elective surgery ideally deferred until DES ≥6 mo (12 mo after ACS). If interruption is unavoidable: clopidogrel 5 d, ticagrelor 3–5 d, prasugrel 7 d; continue aspirin.',
  'Warfarin': 'Stop 5 days before; check INR the day before/day of surgery. Bridging not routine (BRIDGE trial); reserve for highest thrombotic risk.',
  'DOAC (apixaban / rivaroxaban / edoxaban / dabigatran)': 'PAUSE-type interruption: omit 1 day before low-bleeding-risk and 2 days before high-bleeding-risk surgery; no bridging. Dabigatran: longer if CrCl &lt;50 mL/min. Resume 1 d (low) / 2–3 d (high) after.',
  'Metformin': 'Omit on the day of surgery; hold longer if eGFR &lt;45 or contrast exposure.',
  'SGLT2 inhibitor': 'Hold 3 days before surgery (ertugliflozin 4 days): risk of euglycemic ketoacidosis.',
  'Sulfonylurea': 'Omit on the morning of surgery (fasting hypoglycemia).',
  'Basal insulin': 'Give about 75–80% of the usual basal dose the evening/morning before; omit prandial insulin while fasting.',
  'GLP-1 receptor agonist': 'Unsettled: current guidance favors individualized decisions on aspiration risk (GI symptoms, dose phase). Some centers hold weekly agents 1 week before. Coordinate with anesthesia.',
  'NSAID': 'Hold ≥3 days before (longer for long half-life agents) unless required.',
  'Chronic oral corticosteroid': 'Continue; consider stress-dose coverage according to surgical magnitude.',
  'Levothyroxine': 'Continue.',
  'Antidepressant / anxiolytic': 'Continue (avoid abrupt withdrawal).',
  'Herbal supplements': 'Stop 1–2 weeks before surgery (bleeding / interaction risk).',
};
const medKeys = Object.keys(MED_DEFAULTS).map(k => k.replace(/&amp;/g, '&'));
const decodeEnt = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

function preopLogic(p) {
  const rcri = RCRI.filter(([k]) => p[k]).length, band = Math.min(rcri, 3);
  const unstable = UNSTABLE.filter(([k]) => p[k]).map(x => x[1]);
  const auto = rcri >= 1 ? 'elevated' : 'low';
  const risk = p.riskOverride && p.riskOverride !== 'auto' ? p.riskOverride : auto;
  let dasi = null;
  if (p.dasi_n > 0 || (arr(p.dasi).length)) {
    const sum = arr(p.dasi).reduce((s, i) => s + (DASI[+i]?.[1] || 0), 0);
    dasi = { score: sum, mets: (0.43 * sum + 9.6) / 3.5 };
  }
  let path;
  if (p.urgency === 'Emergency') path = 'Emergency surgery: proceed without delaying for cardiac testing; postoperative surveillance and risk-factor management.';
  else if (unstable.length) path = 'Unstable cardiac condition present: defer non-emergency surgery pending evaluation and treatment (cardiology).';
  else if (risk === 'low') path = 'Low risk (&lt;1% MACE): no further cardiac testing; proceed with guideline-directed medical therapy.';
  else if (p.fc === 'adequate') path = 'Elevated risk, adequate functional capacity: proceed without further cardiac testing.';
  else path = 'Elevated risk with poor/unknown functional capacity: consider BNP/NT-proBNP and/or stress testing only if the result would change management (discuss with surgeon/anesthesia); otherwise proceed with optimization.';
  return { rcri, band, unstable, risk, auto, dasi, path };
}
function preopLiveHTML(p) {
  const L = preopLogic(p);
  return `RCRI <b>${L.rcri}</b>/6 · reference 30-day cardiac risk: <b>${RCRI_RATES.lee[L.band]}</b> (Lee 1999) / <b>${RCRI_RATES.ccs[L.band]}</b> (CCS 2017 recalibration)<br>
  Overall risk used: <b>${L.risk}</b>${L.risk !== L.auto ? ' (manual override)' : ' (auto: RCRI ≥1 = elevated)'}
  ${L.dasi ? `<br>DASI <b>${L.dasi.score.toFixed(1)}</b> · est. VO₂ = 0.43×DASI + 9.6 = ${(0.43 * L.dasi.score + 9.6).toFixed(1)} mL/kg/min ≈ <b>${L.dasi.mets.toFixed(1)} METs</b>` : ''}
  <br><b>Pathway hint (AHA/ACC 2024 stepwise, simplified):</b> ${L.path}
  <div class="sm mut" style="margin-top:4px">Decision support only, not a clearance determination. RCRI rates come from Western cohorts and are not validated in Filipino patients. Verify thresholds against the source guideline.</div>`;
}
function medRow(m = {}) {
  return `<div class="mrow med row-el"><label class="f"><span>Medication / class</span><input name="med_drug" list="medlist" value="${esc(m.drug || '')}"></label>
  <label class="f"><span>Instruction</span><textarea name="med_inst" rows="2">${esc(m.inst || '')}</textarea></label>
  <button type="button" class="btn xbtn" data-act="del-row" aria-label="Remove">✕</button></div>`;
}
function preopForm(r, p) {
  r = { urgency: 'Elective', fc: 'unknown', riskOverride: 'auto', clearance: 'Pending', ...r };
  const meds = arr(r.med_drug).map((d, i) => ({ drug: d, inst: arr(r.med_inst)[i] || '' }));
  const dasiSet = new Set(arr(r.dasi).map(String));
  return `<h1>${r.id ? 'Preop evaluation' : 'New preop evaluation'}</h1>${ptBar(p)}
  <form data-submit="preop" data-live="preop" data-id="${r.id || ''}" data-pid="${p.id}" class="fgrid">
    <div class="grid w2">${fld('Date', 'date', r.date || today(), { type: 'date', req: 1 })}${sel('Urgency', 'urgency', r.urgency, ['Elective', 'Time-sensitive', 'Emergency'])}</div>
    <div class="grid w2">${fld('Planned procedure', 'procedure', r.procedure, { req: 1 })}${fld('Surgeon / facility', 'surgeon', r.surgeon)}</div>
    <h3>Unstable cardiac conditions</h3>${UNSTABLE.map(([k, t]) => chk(t, k, r[k])).join('')}
    <h3>Revised Cardiac Risk Index (RCRI)</h3>${RCRI.map(([k, t]) => chk(t, k, r[k])).join('')}
    ${fld('Creatinine (mg/dL)  [µmol/L = mg/dL × 88.4]', 'creat', r.creat, { type: 'number', attrs: 'step="0.01" inputmode="decimal"' })}
    ${sel('Overall perioperative cardiac risk', 'riskOverride', r.riskOverride, [['auto', 'Auto from RCRI'], ['low', 'Low (&lt;1%)'.replace('&lt;', '<')], ['elevated', 'Elevated (≥1%)']])}
    ${fld('Other risk modifiers (age, frailty, OSA, pulmonary, anemia, etc.)', 'modifiers', r.modifiers, { area: 1, rows: 2 })}
    <h3>Functional capacity</h3>
    ${sel('Functional capacity', 'fc', r.fc, [['adequate', 'Adequate (≥4 METs / DASI >34)'.replace('>', '>')], ['poor', 'Poor (<4 METs / DASI ≤34)'], ['unknown', 'Unknown / not assessable']])}
    <details><summary class="btn sm">DASI questionnaire (optional)</summary><div style="margin-top:8px">${DASI.map(([t, w], i) => chk(`${esc(t)} <span class="mut sm">(${w})</span>`, 'dasi', dasiSet.has(String(i))).replace('name="dasi"', `name="dasi" value="${i}"`)).join('')}
    <p class="sm mut">DASI = sum of weights of activities you can do (0–58.2). VO₂peak = 0.43×DASI + 9.6; METs = VO₂ ÷ 3.5 (Hlatky 1989). A DASI ≤34 was associated with worse outcomes in the METS study (Wijeysundera, Lancet 2018); verify the cutoff in the 2024 AHA/ACC guideline. The 34 cutoff does not equal 4 METs by the formula.</p>
    <button type="button" class="btn sm" data-act="dasi-apply">Set functional capacity from DASI</button></div></details>
    <div class="live" id="preop-live"></div>
    <h3>Investigations</h3>
    ${fld('ECG', 'ecg', r.ecg, { area: 1, rows: 2 })}${fld('Labs / imaging / other tests', 'labs', r.labs, { area: 1, rows: 3 })}
    <h3>Assessment and recommendations</h3>
    ${fld('Assessment', 'assess', r.assess, { area: 1, rows: 4 })}
    <div><button type="button" class="btn sm" data-act="insert-summary">Insert auto-summary into assessment</button></div>
    ${sel('Clearance statement', 'clearance', r.clearance, ['Pending', 'Medically optimized; acceptable cardiopulmonary risk for the proposed procedure', 'Acceptable risk, with recommendations below', 'Optimization required before surgery (see recommendations)', 'Defer elective surgery pending further evaluation', 'High risk; proceed only if the benefit outweighs the risk after shared decision-making'])}
    ${fld('Recommendations (perioperative plan)', 'recs', r.recs, { area: 1, rows: 4 })}
    <h3>Medication instructions</h3>
    <p class="warnbox sm">Starting points only, from a mix of guideline statements and expert opinion. Verify against current labeling and individualize.</p>
    <datalist id="medlist">${medKeys.map(k => `<option value="${esc(k)}">`).join('')}</datalist>
    <div class="rows" id="med-rows">${meds.map(medRow).join('')}</div>
    <div><button type="button" class="btn sm" data-act="add-row" data-tpl="med">+ Add medication</button></div>
    <div class="stickybar"><button class="btn primary" type="submit" value="save">Save</button><button class="btn" type="submit" value="print">Save &amp; print</button><a class="btn" href="#/patient/${p.id}">Cancel</a>
    ${r.id ? `<button class="btn danger" type="button" data-act="delete-rec" data-id="${r.id}">Delete</button>` : ''}</div>
  </form>`;
}
function preopFromForm(f) {
  const o = getForm(f);
  RCRI.concat(UNSTABLE).forEach(([k]) => { o[k] = !!o[k]; });
  o.dasi = arr(o.dasi);
  return o;
}
function autoSummary(o, pt) {
  const L = preopLogic(o), items = RCRI.filter(([k]) => o[k]).map(x => decodeEnt(x[1]).replace(/ \(.*\)/, ''));
  return [`${pt ? age(pt.dob) + ' ' + (pt.sex === 'F' ? 'female' : 'male') : 'Patient'} for ${o.procedure || 'surgery'} (${(o.urgency || 'elective').toLowerCase()}).`,
  pt?.comorbid ? `Comorbidities: ${pt.comorbid.replace(/\n/g, '; ')}.` : '',
  `RCRI ${L.rcri}${items.length ? ' (' + items.join('; ') + ')' : ''}; perioperative cardiac risk ${L.risk}.`,
  L.dasi ? `DASI ${L.dasi.score.toFixed(1)} (~${L.dasi.mets.toFixed(1)} METs); functional capacity ${o.fc}.` : `Functional capacity ${o.fc}.`,
  L.unstable.length ? `Unstable cardiac condition(s): ${L.unstable.join(', ')}.` : 'No unstable cardiac condition identified.',
  ].filter(Boolean).join(' ');
}

/* ----- prescription ----- */
function rxRow(x = {}) {
  return `<div class="mrow rx row-el"><label class="f"><span>Generic name, strength, form (brand)</span><input name="rx_drug" value="${esc(x.drug || '')}"></label>
  <label class="f"><span>Sig</span><input name="rx_sig" value="${esc(x.sig || '')}" placeholder="1 tab PO BID x 7 days"></label>
  <label class="f"><span>Qty</span><input name="rx_qty" value="${esc(x.qty || '')}" placeholder="#14"></label>
  <button type="button" class="btn xbtn" data-act="del-row" aria-label="Remove">✕</button></div>`;
}
function rxForm(r, p) {
  const rows = arr(r.rx_drug).map((d, i) => ({ drug: d, sig: arr(r.rx_sig)[i], qty: arr(r.rx_qty)[i] }));
  if (!rows.length) rows.push({});
  return `<h1>${r.id ? 'Prescription' : 'New prescription'}</h1>${ptBar(p)}
  <form data-submit="rx" data-id="${r.id || ''}" data-pid="${p.id}" class="fgrid">
    ${fld('Date', 'date', r.date || today(), { type: 'date', req: 1 })}
    <div class="rows" id="rx-rows">${rows.map(rxRow).join('')}</div>
    <div><button type="button" class="btn sm" data-act="add-row" data-tpl="rx">+ Add item</button></div>
    ${fld('Notes / instructions to patient', 'rx_notes', r.rx_notes, { area: 1, rows: 2 })}
    <div class="stickybar"><button class="btn primary" type="submit" value="save">Save</button><button class="btn" type="submit" value="print">Save &amp; print</button><a class="btn" href="#/patient/${p.id}">Cancel</a>
    ${r.pad ? `<a class="btn" href="#/print?p=${p.id}&from=${r.id}">Copy to Print</a>` : ''}
    ${r.id ? `<button class="btn danger" type="button" data-act="delete-rec" data-id="${r.id}">Delete</button>` : ''}</div>
  </form>`;
}

/* ----- certificate ----- */
const CERT_TYPES = ['Medical certificate (rest advised)', 'Medical certificate (fit to work/school)', 'Custom'];
function certText(o, p) {
  const nm = pfull(p), a = age(p.dob, o.date).replace('y', '');
  const who = `${nm}${a ? ', ' + a + ' years old' : ''}`;
  if (o.ctype === CERT_TYPES[0]) {
    return `This is to certify that ${who}, was seen and examined on ${fmtDate(o.date)}${o.dx ? ' with the diagnosis of ' + o.dx : ''}.\n\n` +
      (o.from ? `Rest is advised ${o.to && o.to !== o.from ? 'from ' + fmtDate(o.from) + ' to ' + fmtDate(o.to) : 'on ' + fmtDate(o.from)}.\n\n` : '') +
      `This certificate is issued upon the request of the patient${o.purpose ? ' for ' + o.purpose : ''} for whatever legal purpose it may serve.`;
  }
  if (o.ctype === CERT_TYPES[1]) {
    return `This is to certify that ${who}, was examined on ${fmtDate(o.date)}. Based on the history and physical examination, the patient is physically fit to ${o.purpose || 'resume work/school'}${o.dx ? '. Remarks: ' + o.dx : ''}.\n\nThis certificate is issued upon the request of the patient for whatever legal purpose it may serve.`;
  }
  return o.body || '';
}
function certForm(r, p) {
  r = { ctype: CERT_TYPES[0], ...r };
  return `<h1>${r.id ? 'Certificate' : 'New certificate'}</h1>${ptBar(p)}
  <form data-submit="cert" data-id="${r.id || ''}" data-pid="${p.id}" class="fgrid">
    <div class="grid w2">${sel('Type', 'ctype', r.ctype, CERT_TYPES)}${fld('Date examined', 'date', r.date || today(), { type: 'date', req: 1 })}</div>
    ${fld('Diagnosis / remarks', 'dx', r.dx)}
    <div class="grid">${fld('Rest from', 'from', r.from, { type: 'date' })}${fld('Rest until', 'to', r.to, { type: 'date' })}${fld('Purpose', 'purpose', r.purpose, { ph: 'e.g. school / employer' })}</div>
    <div><button type="button" class="btn sm" data-act="fill-cert">Generate text from the fields above</button></div>
    ${fld('Certificate text (editable)', 'body', r.body, { area: 1, rows: 8 })}
    <div class="stickybar"><button class="btn primary" type="submit" value="save">Save</button><button class="btn" type="submit" value="print">Save &amp; print</button><a class="btn" href="#/patient/${p.id}">Cancel</a>
    ${r.padc ? `<a class="btn" href="#/print?p=${p.id}&from=${r.id}">Copy to Print</a>` : ''}
    ${r.id ? `<button class="btn danger" type="button" data-act="delete-rec" data-id="${r.id}">Delete</button>` : ''}</div>
  </form>`;
}

/* ----- appointment ----- */
function apptForm(r, p, d) {
  const ps = list('patient').sort((a, b) => pname(a).localeCompare(pname(b)));
  return `<h1>${r.id ? 'Appointment' : 'New appointment'}</h1>
  <form data-submit="appt" data-id="${r.id || ''}" class="fgrid">
    <div class="grid">${fld('Date', 'date', r.date || d || today(), { type: 'date', req: 1 })}${fld('Time', 'time', r.time, { type: 'time' })}${sel('Status', 'status', r.status || 'scheduled', ['scheduled', 'done', 'cancelled'])}</div>
    <label class="f"><span>Patient</span><select name="pid"><option value="">(walk-in / no record yet)</option>${ps.map(x => `<option value="${x.id}"${x.id === (r.pid || p?.id) ? ' selected' : ''}>${esc(pname(x))}</option>`).join('')}</select></label>
    ${fld('Name, if no record', 'walkin', r.walkin)}
    ${fld('Reason', 'reason', r.reason)}
    <div class="stickybar"><button class="btn primary" type="submit">Save</button><a class="btn" href="#/">Cancel</a>
    ${r.id ? `<button class="btn danger" type="button" data-act="delete-rec" data-id="${r.id}">Delete</button>` : ''}</div>
  </form>`;
}

/* ----- settings ----- */
function settingsView() {
  const s = S.settings, n = dirtyCount();
  return `<h1>Backup &amp; settings</h1>
  <div class="card">
    <h2 style="margin-top:0">Back up</h2>
    <p class="sm">${S.vault ? `Last backup: <b>${S.lastBackupAt ? fmtDT(S.lastBackupAt) + ' (' + ago(S.lastBackupAt) + ')' : 'never'}</b>. Changes since then: <b>${n}</b>.` : '<b>No passphrase set yet.</b>'}</p>
    <button class="btn primary big" data-act="backup">☁ Back up now</button>
    <p class="sm mut" style="margin-bottom:0">On iPad/iPhone this opens the share sheet: choose <b>Save to Files → iCloud Drive</b> (make a folder “EMR” once). On a Mac or PC it downloads the file; set Safari ▸ Settings ▸ General ▸ File download location to your iCloud Drive folder, or move the file there.</p>
    <div class="row" style="margin-top:10px"><button class="btn sm" data-act="backup-dl">Download file instead</button><button class="btn sm" data-act="setup-vault-change">${S.vault ? 'Change passphrase' : 'Set passphrase'}</button></div>
  </div>
  <div class="card">
    <h2 style="margin-top:0">Backup folder (one tap, no share sheet)</h2>
    ${FSA ? `<p class="sm" style="margin-top:0">${S.bkDir ? `Folder: <b>${esc(S.bkDir.name)}</b>. <b>Back up now</b> now saves straight into it as <code>ClinicEMR_latest.emr.json</code> (plus one dated copy a day). Choose your iCloud Drive “EMR” folder so it syncs to your other devices.` : 'Pick your iCloud Drive “EMR” folder once. After that, Back up now writes into it in one tap, with no dialog.'}</p>
      <div class="row"><button class="btn primary" data-act="bk-folder">${S.bkDir ? 'Change folder' : 'Choose backup folder'}</button>${S.bkDir ? '<button class="btn" data-act="bk-folder-clear">Stop using folder</button>' : ''}</div>
      ${S.bkDir ? `<label class="chk" style="margin-top:8px"><input type="checkbox" data-autofolder${S.settings.autoFolder ? ' checked' : ''}><span>Also back up automatically about a second after each change (while the app is open and the browser still has folder access)</span></label>` : ''}`
      : `<p class="sm" style="margin:0">This browser cannot write to a folder by itself (Safari, iPad and iPhone do not allow it for web apps). Here <b>Back up now</b> is one tap to the share sheet, then <b>Save to Files → iCloud Drive → EMR</b>; iOS remembers that folder for next time. For fully silent folder backups use <b>Chrome or Edge</b> on the Mac or PC.</p>`}
  </div>
  <div class="card">
    <h2 style="margin-top:0">Use on another device</h2>
    <ol class="sm" style="padding-left:20px;margin:0">
      <li>Install the app on the other device and open it once.</li>
      <li>Tap <b>Import backup</b> below, pick the newest file from iCloud Drive, enter the passphrase.</li>
      <li>Choose <b>Merge</b>. The newest version of each record wins, so you can edit on either device between syncs. If the same record was edited on both, the later edit overwrites the earlier one.</li>
    </ol>
    <div style="margin-top:10px"><button class="btn" data-act="import">Import backup…</button></div>
  </div>
  <div class="card"><h2 style="margin-top:0">Letterhead (printed on Rx, certificates, notes)</h2>
    <form data-submit="settings" class="fgrid">
      ${fld('Name and credentials', 'name', s.name)}${fld('Specialty line', 'spec', s.spec)}${fld('Clinic name', 'clinic', s.clinic)}
      ${fld('Clinic address', 'address', s.address)}${fld('Clinic hours', 'hours', s.hours)}${fld('Phone / email', 'phone', s.phone)}
      <div class="grid">${fld('PRC license no.', 'prc', s.prc)}${fld('PTR no.', 'ptr', s.ptr)}${fld('S2 license no.', 's2', s.s2)}</div>
      <p class="sm mut" style="margin:0">Left blank, a number is simply not printed. Nothing is filled in for you.</p>
      <div><button class="btn primary" type="submit">Save letterhead</button></div>
    </form></div>
  ${SAFETY.card()}
  ${CLIN.card()}
  ${WARD.card()}
  ${PADWB.settingsCard()}
  ${window.CLAUDEAI ? CLAUDEAI.card() : ''}
  <div class="card"><h2 style="margin-top:0">This device</h2>
    <div class="sm">Version ${VERSION} · ${SEC.on ? 'records encrypted' : 'records not encrypted'} on this device · storage ${S.persisted === true ? 'marked persistent' : 'not guaranteed persistent (back up regularly)'} · device ${esc((S.deviceId || '').slice(0, 8))}<br>
    ${S.rec.size} records stored in this browser. On iPad/iPhone, install via Share ▸ Add to Home Screen so Safari does not evict the data.</div>
    <div style="margin-top:10px"><button class="btn danger sm" data-act="wipe">Erase all data on this device…</button></div></div>`;
}

/* ---------- dictation: split headed text into the visit-note boxes (local, no network) ---------- */
// Long phrases ("chief complaint", "history of present illness", ...) count as headings anywhere.
// Short words (results, diagnosis, treatment, plan, follow-up, CC, PE, ...) count only when followed by ":" or at the start of a line/sentence,
// so "the plan was explained" inside a sentence does not split the note.
const DICT = (() => {
  const defs = {
    cc: [['chief complaints', 1], ['chief complaint', 1], ['cc', 0]],
    hpi: [['history of present illness', 1], ['hpi', 0]],
    pmh: [['past medical history', 1], ['pmh', 0]],
    pe: [['physical examination', 1], ['physical exam', 1], ['pe', 0]],
    others: [['others', 0], ['other', 0]],
    results: [['ancillary and laboratory', 1], ['ancillary & laboratory', 1], ['ancillary', 0], ['laboratory results', 0], ['laboratory', 0], ['results', 0], ['result', 0], ['labs', 0]],
    dx: [['diagnoses', 0], ['diagnosis', 0], ['impression', 0], ['assessment', 0], ['dx', 0]],
    ddx: [['differential diagnosis', 1], ['differentials', 0], ['differential', 0], ['ddx', 0]],
    ai: [['cannot-miss', 0], ['cannot miss', 0], ['work-up', 0], ['workup', 0], ['gaps', 0]],
    summary: [['summary', 0]],
    tx: [['therapeutics', 0], ['therapeutic', 0], ['treatment', 0], ['tx', 0]],
    plans: [['plans', 0], ['plan', 0]],
    fu: [['follow-up', 0], ['follow up', 0], ['followup', 0], ['f/u', 0]],
  };
  const list = [], map = {};
  for (const k in defs) for (const [ph, strong] of defs[k]) { list.push(ph); map[ph] = { k, strong: !!strong }; }
  list.sort((a, b) => b.length - a.length);
  const alt = list.map(x => x.replace(/[-/]/g, '\\$&').replace(/ /g, '\\s+')).join('|');
  return { map, re: new RegExp('\\b(' + alt + ')(?!\\w)', 'gi') };
})();
function parseDictation(text) {
  const re = new RegExp(DICT.re.source, 'gi'), marks = []; let m;
  while ((m = re.exec(text))) {
    const d = DICT.map[m[1].toLowerCase().replace(/\s+/g, ' ')]; if (!d) continue;
    const before = text.slice(0, m.index).replace(/[ \t]+$/, ''), colon = text.slice(m.index + m[0].length).match(/^\s*:/);
    if (d.strong || colon || before === '' || /[\n.;!?]$/.test(before)) marks.push({ k: d.k, label: m[1], start: m.index, end: m.index + m[0].length + (colon ? colon[0].length : 0) });
  }
  const fields = {}, lead = marks.length ? text.slice(0, marks[0].start).trim() : text.trim();
  marks.forEach((mk, i) => {
    let seg = text.slice(mk.end, i + 1 < marks.length ? marks[i + 1].start : text.length);
    seg = seg.replace(/^[\s:,\-–—]+/, '').replace(/[\s,;:\-–—]+$/, '').trim();
    if (!seg) return;
    seg = seg[0].toUpperCase() + seg.slice(1);
    if (mk.k === 'ai') { (fields.ai = fields.ai || []).push(mk.label[0].toUpperCase() + mk.label.slice(1).toLowerCase().replace(/\s+/g, ' ') + ': ' + seg); return; }
    fields[mk.k] = fields[mk.k] ? fields[mk.k] + '\n' + seg : seg;
  });
  return { fields, lead, found: marks.length };
}
const NUMW = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
function parseFollowUp(raw, base) {
  const t = raw.toLowerCase(); let m;
  if ((m = t.match(/\b(\d{4})-(\d{2})-(\d{2})\b/))) return m[0];
  if ((m = t.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/))) return `${m[3]}-${pad(+m[1])}-${pad(+m[2])}`; // mm/dd/yyyy
  if ((m = t.match(/\b(\d{1,3}|an?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s*(day|week|month)s?\b/))) {
    const n = NUMW[m[1]] ?? +m[1];
    if (m[2] === 'month') { const d = new Date(base + 'T00:00'); d.setMonth(d.getMonth() + n); return ymd(d); }
    return addDays(base, n * (m[2] === 'week' ? 7 : 1));
  }
  if (/\bnext week\b/.test(t)) return addDays(base, 7);
  if (/\bnext month\b/.test(t)) { const d = new Date(base + 'T00:00'); d.setMonth(d.getMonth() + 1); return ymd(d); }
  if (/\btomorrow\b/.test(t)) return addDays(base, 1);
  if ((m = t.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?/))) {
    let y = m[3] ? +m[3] : +base.slice(0, 4), d = `${y}-${pad(MONTHS.indexOf(m[1]) + 1)}-${pad(+m[2])}`;
    if (!m[3] && d < base) d = `${y + 1}-${d.slice(5)}`;
    return d;
  }
  return null;
}
function applyDictation(f) {
  const text = $('#dict-text').value;
  if (!text.trim()) { toast('Nothing to fill: dictate or paste text first.'); return; }
  const { fields, lead, found } = parseDictation(text);
  if (!found) { toast('No headings found. Start each part with: chief complaint, history of present illness, past medical history, others, physical exam, ancillary and laboratory, diagnosis, follow-up.', 8000); return; }
  if (lead) fields.hpi = fields.hpi ? lead + '\n' + fields.hpi : lead;
  const replace = $('#dict-replace').checked, filled = [];
  const put = (name, val) => {
    const el = f.elements[name]; if (!el) return;
    el.value = (replace || !el.value.trim()) ? val : el.value.replace(/\s+$/, '') + '\n' + val;
    if (!filled.includes(name)) filled.push(name);
  };
  // v0.6: treatment and plan go to the Plans box, the AI differential (and cannot-miss list) to its own box. AI workup / gaps / summary go to Others, labelled.
  const aiLines = fields.ai || [], cannot = aiLines.filter(x => /^cannot/i.test(x)), rest = aiLines.filter(x => !/^cannot/i.test(x));
  const oth = [fields.others, fields.summary && 'Summary (AI, verify): ' + fields.summary, rest.length && 'AI analysis (verify before relying):\n' + rest.join('\n')].filter(Boolean).join('\n');
  if (oth) fields.others = oth; else delete fields.others;
  const pl = [fields.tx && 'Therapeutics: ' + fields.tx, fields.plans && 'Plan: ' + fields.plans].filter(Boolean).join('\n');
  if (pl) fields.plans = pl; else delete fields.plans;
  if (fields.ddx || cannot.length) fields.ddx = 'AI-suggested differential (verify):\n' + [fields.ddx, ...cannot].filter(Boolean).join('\n'); else delete fields.ddx;
  for (const k of ['cc', 'hpi', 'pmh', 'others', 'pe', 'results', 'dx', 'ddx', 'plans']) if (fields[k]) put(k, fields[k]);
  let note = '';
  if (fields.fu) {
    const d = parseFollowUp(fields.fu, f.elements.date.value || today());
    f.elements.fuOn.checked = true;
    if (d) f.elements.fu.value = d;
    else { put('others', 'Follow-up: ' + fields.fu); note = ' Follow-up ticked, but no date could be read: set it.'; }
  }
  LIVE.encounter(f);
  toast(`Filled ${filled.length} box${filled.length === 1 ? '' : 'es'}${fields.fu ? ' + follow-up' : ''}.${lead ? ' Text before the first heading was added to HPI.' : ''}${note} Check each box before saving.`, 7000);
}
const aiPrompt = (who, text) => `Reorganize the clinic dictation below into the headings listed. Rules:
- Use only what the dictation states. Do not add, infer or correct findings, doses, drugs or diagnoses.
- If nothing was said for a heading, write the heading with nothing after it.
- Keep the physician's abbreviations and generic drug names. Plain text only, no bullets or markdown.
- Do not output any patient name, address or contact detail; write [name] if one appears.
- Write follow-up as an interval ("in 2 weeks") or a full date (YYYY-MM-DD).

Headings, in this order, each at the start of a line:
CC:
HPI:
PMH:
Others:
PE:
Ancillary and laboratory:
Dx:
Follow-up:

Patient context (de-identified): ${who || 'not given'}

Dictation:
${text}`;
const AI_MODES = { ddx: 'Differential diagnosis and analysis of this encounter', summary: 'Summary of past consultations', structure: 'Structure my dictation into the boxes' };
function aiBuild(mode, o, p) {
  const a = age(p?.dob, o.date).replace('y', ''), who = [a && a + '-year-old', p?.sex === 'F' ? 'female' : p?.sex === 'M' ? 'male' : ''].filter(Boolean).join(' ') || 'not given';
  if (mode === 'structure') return aiPrompt(who, o._dict || '');
  const v = [o.bp && 'BP ' + o.bp + ' mmHg', o.hr && 'HR ' + o.hr + '/min', o.rr && 'RR ' + o.rr + '/min', o.temp && 'T ' + o.temp + ' °C', o.spo2 && 'SpO2 ' + o.spo2 + '%', o.wt && 'Wt ' + o.wt + ' kg', o.ht && 'Ht ' + o.ht + ' cm'].filter(Boolean).join(', ');
  const rules = `Rules: use only the data stated; do not invent findings, doses or results; say what is missing. Write "unverified" for any guideline, statistic or citation you are not certain of, and name a guideline with its year only when sure. Use conventional units with SI in parentheses. Note when a test or drug is likely unavailable in a Philippine public hospital. Do not output any patient name or contact detail. Plain text, no markdown. This is decision support for the treating physician, who makes the final call.`;
  if (mode === 'summary') {
    const hist = prevSummary(p?.id, o.date, '', 8, true);
    return `You are assisting an Internal Medicine physician. Write a concise interval summary of this patient's past consultations for use at the next visit: active problem list, trend in vitals and results, treatments tried and response, unresolved issues, items due at follow-up. ${rules}\n\nOutput one heading at the start of a line:\nSummary:\n\nPatient context (de-identified): ${who}\n\nPast consultations (newest first):\n${hist || '(none recorded)'}`;
  }
  const blk = [['CC', o.cc], ['HPI', o.hpi], ['PMH', o.pmh], ['Others', stripPrev(o.others)], ['Vitals', v], ['PE', o.pe], ['Ancillary & Laboratory', o.results], ['Working Dx', o.dx]].filter(([, x]) => x && String(x).trim()).map(([k, x]) => `${k}: ${String(x).trim()}`).join('\n');
  const prior = prevSummary(p?.id, o.date, o.id || '', 4);
  return `You are assisting an Internal Medicine physician (Philippines; resource-limited public hospital and private clinic). Analyze the de-identified encounter below. ${rules}\n\nOutput these headings, each at the start of a line, in this order:\nDDx: ranked most to least likely; one line each giving the findings for and against\nCannot-miss: dangerous diagnoses to exclude, and why\nWorkup: next tests or steps in priority order\nGaps: history, exam or data that would discriminate between the leading diagnoses\n\nPatient context (de-identified): ${who}\n\nEncounter:\n${blk || '(nothing entered yet)'}${prior ? '\n\nPrevious visits:\n' + prior : ''}`;
}
let aiCtx = null;
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let speech = null, speechOK = false;

/* ---------- print documents ---------- */
function letterhead() {
  const s = S.settings, line = [s.clinic, s.address].filter(Boolean).join(' · '), l2 = [s.hours, s.phone].filter(Boolean).join(' · ');
  return `<div class="lh"><div class="lh-name">${esc(s.name)}</div>${s.spec ? `<div class="lh-sub">${esc(s.spec)}</div>` : ''}${line ? `<div class="lh-sub">${esc(line)}</div>` : ''}${l2 ? `<div class="lh-sub">${esc(l2)}</div>` : ''}</div>`;
}
function sigBlock(extra) {
  const s = S.settings, lic = [s.prc && 'PRC Lic. No. ' + s.prc, s.ptr && 'PTR No. ' + s.ptr, extra && s.s2 && 'S2 Lic. No. ' + s.s2].filter(Boolean).join(' · ');
  return `<div class="sig"><div class="line"><b>${esc(s.name)}</b>${lic ? `<br><span style="font-size:10pt">${esc(lic)}</span>` : ''}</div></div>`;
}
function ptBlock(p, date) {
  return `<div class="pt"><div><b>Name:</b> ${esc(pfull(p))}</div><div><b>Date:</b> ${esc(fmtDate(date))}</div>
  <div><b>Age/Sex:</b> ${esc(age(p.dob, date))} / ${esc(p.sex || '')}</div><div><b>Address:</b> ${esc(p.address || '')}</div></div>`;
}
function docHTML(r) {
  const p = S.rec.get(r.pid); if (!p) return '';
  const yn = v => v ? '☒' : '☐';
  if (r.type === 'rx') {
    const items = arr(r.rx_drug).map((d, i) => ({ d, sig: arr(r.rx_sig)[i], q: arr(r.rx_qty)[i] })).filter(x => x.d);
    return `<div class="sheet">${letterhead()}${ptBlock(p, r.date)}<div class="rxmark">℞</div>
    <ol>${items.map(x => `<li style="margin-bottom:8px"><b>${esc(x.d)}</b>${x.q ? ' &nbsp; ' + esc(x.q) : ''}<br>Sig: ${esc(x.sig || '')}</li>`).join('')}</ol>
    ${r.rx_notes ? `<p class="pre"><b>Notes:</b> ${esc(r.rx_notes)}</p>` : ''}${p.allergies ? `<p style="font-size:10pt">Allergies: ${esc(p.allergies)}</p>` : ''}${sigBlock(true)}</div>`;
  }
  if (r.type === 'cert') {
    return `<div class="sheet">${letterhead()}<h1>MEDICAL CERTIFICATE</h1><p style="text-align:right">${esc(fmtDate(r.date))}</p>
    <p><b>TO WHOM IT MAY CONCERN:</b></p><p class="pre" style="line-height:1.7;text-align:justify">${esc(r.body || certText(r, p))}</p>${sigBlock(false)}</div>`;
  }
  if (r.type === 'encounter') {
    const n = normEnc(r);
    const v = [r.bp && 'BP ' + r.bp + ' mmHg', r.hr && 'HR ' + r.hr + '/min', r.rr && 'RR ' + r.rr + '/min', r.temp && 'T ' + r.temp + ' °C', r.spo2 && 'SpO₂ ' + r.spo2 + '%', r.wt && 'Wt ' + r.wt + ' kg', r.ht && 'Ht ' + r.ht + ' cm', bmi(+r.wt, +r.ht) && 'BMI ' + bmi(+r.wt, +r.ht).toFixed(1)].filter(Boolean).join(' · ');
    const sec = (t, x) => x ? `<h2>${t}</h2><div class="pre">${esc(x)}</div>` : '';
    return `<div class="sheet">${letterhead()}<h1>CLINIC NOTE</h1>${ptBlock(p, r.date)}${p.allergies ? `<p><b>Allergies:</b> ${esc(p.allergies)}</p>` : ''}
    ${sec('Chief complaint (CC)', n.cc)}${sec('History of present illness (HPI)', n.hpi)}${sec('Past medical history (PMH)', n.pmh)}${sec('Others', n.others)}${v ? `<h2>Vitals</h2><div>${esc(v)}</div>` : ''}${sec('Physical examination (PE)', n.pe)}${sec('Ancillary &amp; Laboratory', n.results)}${sec('Diagnosis (Dx)', n.dx)}${sec('Plans (therapeutics and diagnostics)', stripAI(n.plans))}${n.fuOn && n.fu ? `<p><b>Follow-up:</b> ${esc(fmtDate(n.fu))}</p>` : ''}${sigBlock(false)}</div>`;
  }
  if (r.type === 'preop') {
    const L = preopLogic(r), meds = arr(r.med_drug).map((d, i) => ({ d, i: arr(r.med_inst)[i] })).filter(x => x.d);
    return `<div class="sheet">${letterhead()}<h1>PREOPERATIVE MEDICAL EVALUATION</h1>${ptBlock(p, r.date)}
    <p><b>Procedure:</b> ${esc(r.procedure || '')}${r.surgeon ? ' &nbsp;·&nbsp; <b>Surgeon/facility:</b> ' + esc(r.surgeon) : ''} &nbsp;·&nbsp; <b>Urgency:</b> ${esc(r.urgency || '')}</p>
    ${p.comorbid ? `<h2>Comorbidities</h2><div class="pre">${esc(p.comorbid)}</div>` : ''}${CLIN.medsText(p) ? `<h2>Current medications</h2><div class="pre">${esc(CLIN.medsText(p))}</div>` : ''}${p.allergies ? `<p><b>Allergies:</b> ${esc(p.allergies)}</p>` : ''}
    <h2>Cardiac risk</h2><table>${RCRI.map(([k, t]) => `<tr><td style="width:28px">${yn(r[k])}</td><td>${t}</td></tr>`).join('')}
    <tr><td colspan="2"><b>RCRI ${L.rcri}/6</b> (reference rates ${RCRI_RATES.lee[L.band]} Lee 1999; ${RCRI_RATES.ccs[L.band]} CCS 2017) · Overall risk: <b>${L.risk}</b>${L.unstable.length ? ' · <b>Unstable condition:</b> ' + esc(L.unstable.join(', ')) : ''}</td></tr></table>
    <p><b>Functional capacity:</b> ${esc({ adequate: 'Adequate (≥4 METs / DASI >34)', poor: 'Poor (<4 METs / DASI ≤34)', unknown: 'Unknown' }[r.fc] || '')}${L.dasi ? ` · DASI ${L.dasi.score.toFixed(1)} (~${L.dasi.mets.toFixed(1)} METs)` : ''}</p>
    ${r.modifiers ? `<p class="pre"><b>Other risk modifiers:</b> ${esc(r.modifiers)}</p>` : ''}
    ${r.ecg ? `<h2>ECG</h2><div class="pre">${esc(r.ecg)}</div>` : ''}${r.labs ? `<h2>Investigations</h2><div class="pre">${esc(r.labs)}</div>` : ''}
    ${r.assess ? `<h2>Assessment</h2><div class="pre">${esc(r.assess)}</div>` : ''}
    ${r.clearance && r.clearance !== 'Pending' ? `<p style="margin-top:10px;border:1.5px solid #000;padding:6px 8px"><b>${esc(r.clearance)}</b></p>` : ''}
    ${r.recs ? `<h2>Recommendations</h2><div class="pre">${esc(r.recs)}</div>` : ''}
    ${meds.length ? `<h2>Medication instructions</h2><table><tr><th style="width:34%">Medication</th><th>Instruction</th></tr>${meds.map(m => `<tr><td>${esc(m.d)}</td><td class="pre">${esc(m.i || '')}</td></tr>`).join('')}</table>` : ''}
    ${sigBlock(false)}<div class="fine">RCRI reference rates are drawn from non-Asian cohorts and have not been validated in Filipino patients. This evaluation is a clinical opinion and does not guarantee outcome.</div></div>`;
  }
  return '';
}
function doPrint(html) { if (!html) return; $('#print-root').innerHTML = html; setTimeout(() => window.print(), 80); }

/* ---------- routing ---------- */
function recordView(type, id, q) {
  const r = id === 'new' ? {} : S.rec.get(id);
  if (id !== 'new' && (!r || r.deleted)) return '<p>Record not found.</p>';
  const pid = r.pid || q.get('p'), p = S.rec.get(pid);
  if (type === 'appt') return apptForm(r, p, q.get('d'));
  if (!p) return '<p>Patient not found.</p>';
  const d = ['encounter', 'preop'].includes(type) ? SAFETY.forRec(type, r.id, pid) : null, rr = d ? { ...r, ...d.data, id: r.id, _draft: true } : r;
  return (type === 'encounter' ? '<div class="vcols"><div>' : '') + (d ? SAFETY.banner(d, 'draft:' + type + ':' + (r.id || 'new-' + pid), r) : '') + { encounter: encounterForm, preop: preopForm, rx: rxForm, cert: certForm }[type](rr, p) + SAFETY.historyHTML(r) + (type === 'encounter' ? `</div>${UI.visitAside(p, prevSummary(pid, r.date || today(), r.id, 3))}</div>` : '');
}
function route(parts, q) {
  const [a, b, c] = parts;
  if (!a) return q.get('d') ? ['today', todayView(q.get('d'))] : ['dash', UI.dashboard()];
  if (a === 'patients') return ['patients', patientsView()];
  if (a === 'patient') return ['patients', b === 'new' ? patientForm() : c === 'edit' ? patientForm(b) : patientView(b)];
  if (EXT[a]) return EXT[a](parts, q);
  if (REC_META[a]) return ['patients', recordView(a, b || 'new', q)];
  if (a === 'print') return ['print', PADWB.html()];
  if (a === 'settings') return ['settings', settingsView()];
  return ['today', '<p>Page not found.</p>'];
}
function render() {
  if (SAFETY.isLocked()) { $('#app').innerHTML = SAFETY.lockHTML(); return; }
  SAFETY.capture();
  const [path, qs] = location.hash.slice(1).split('?');
  let active = 'today', main;
  try { [active, main] = route(path.split('/').filter(Boolean), new URLSearchParams(qs || '')); }
  catch (e) { console.error(e); main = `<p class="err">Something went wrong: ${esc(e.message)}</p>`; }
  $('#app').innerHTML = shell(active, main);
  window.scrollTo(0, 0);
  const lf = $('form[data-live]'); if (lf) LIVE[lf.dataset.live]?.(lf);
  SAFETY.watch(lf && SAFETY.LIVEF.includes(lf.dataset.live) ? lf : null);
  if (active === 'print') PADWB.mount(new URLSearchParams(qs || '')).catch(e => { console.error(e); toast('Print page error: ' + e.message, 7000); });
}

/* ---------- event wiring ---------- */
const after = async (f, rec, e, backHash) => {
  const mode = e.submitter?.value;
  if (mode === 'pad') { location.hash = `#/print?p=${rec.pid}&enc=${rec.id}`; toast('Saved. The medicines and Dx of this visit are on the Clinic Pad page.'); }
  else if (mode === 'print') { location.hash = `#/${rec.type}/${rec.id}`; setTimeout(() => doPrint(docHTML(rec)), 120); toast('Saved'); }
  else { location.hash = backHash; toast('Saved'); }
};
const SUBMITS = {
  async patient(f) {
    const o = getForm(f), id = f.dataset.id || undefined;
    if (o.dob && (o.dob > today() || o.dob < '1900-01-01')) { toast('Check the date of birth: ' + fmtDate(o.dob) + (o.dob > today() ? ' is in the future.' : ' is too early.'), 7000); f.elements.dob.focus(); return; }
    if (o.dob === today() && !f._dobOK) { confirmDlg('The date of birth is today. Is this a newborn?', 'Yes, save', () => { f._dobOK = true; f.requestSubmit(); }, false); return; }
    const rec = await saveRec('patient', o, id);
    location.hash = '#/patient/' + rec.id; toast('Saved');
  },
  async encounter(f, e) {
    const o = getForm(f), id = f.dataset.id || undefined;
    const fuOn = !!o.fuOn && !!o.fu;
    if (fuOn && o.fu <= o.date) { toast('The follow-up date must be after the visit date.', 7000); f.elements.fu.focus(); return; }
    const rec = await saveRec('encounter', { ...o, fuOn, fu: fuOn ? o.fu : '', tx: '', pid: f.dataset.pid }, id);   // Tx lives in Plans (Therapeutics); Differential and Plans have their own boxes since v0.6
    const aid = 'ap_' + rec.id, ex = S.rec.get(aid);
    if (fuOn) await saveRec('appt', { pid: rec.pid, date: rec.fu, time: ex?.time || '', reason: 'Follow-up', status: ex?.status || 'scheduled', deleted: false }, aid);
    else if (ex && !ex.deleted) await saveRec('appt', { deleted: true }, aid);
    await SAFETY.saved(f);
    await after(f, rec, e, '#/patient/' + rec.pid);
  },
  async preop(f, e) {
    const o = preopFromForm(f), id = f.dataset.id || undefined;
    const rec = await saveRec('preop', { ...o, pid: f.dataset.pid }, id);
    await SAFETY.saved(f);
    await after(f, rec, e, '#/patient/' + rec.pid);
  },
  async rx(f, e) {
    const o = getForm(f), id = f.dataset.id || undefined;
    const keep = arr(o.rx_drug).map((d, i) => i).filter(i => (arr(o.rx_drug)[i] || '').trim());
    const pick = k => keep.map(i => arr(o[k])[i] || '');
    const rec = await saveRec('rx', { date: o.date, rx_notes: o.rx_notes, rx_drug: pick('rx_drug'), rx_sig: pick('rx_sig'), rx_qty: pick('rx_qty'), pid: f.dataset.pid }, id);
    await after(f, rec, e, '#/patient/' + rec.pid);
  },
  async cert(f, e) {
    const o = getForm(f), id = f.dataset.id || undefined, p = S.rec.get(f.dataset.pid);
    if (!o.body || !o.body.trim()) o.body = certText(o, p);
    const rec = await saveRec('cert', { ...o, pid: f.dataset.pid }, id);
    await after(f, rec, e, '#/patient/' + rec.pid);
  },
  async appt(f) {
    const o = getForm(f), id = f.dataset.id || undefined;
    await saveRec('appt', { ...o, pid: o.pid || '' }, id);
    location.hash = '#/?d=' + o.date; toast('Saved');
  },
  async settings(f) { await saveSettings(getForm(f)); toast('Letterhead saved'); },
  async vault(f) {
    const o = getForm(f), err = $('#vault-err');
    if (o.p1 !== o.p2) { err.textContent = 'Passphrases do not match.'; return; }
    if (o.p1.length < 12) { err.textContent = 'Use at least 12 characters.'; return; }
    err.textContent = 'Working…';
    try { await saveVault(await makeVault(o.p1)); } catch (e) { err.textContent = 'Failed: ' + e.message; return; }
    closeDialog(); onChange(); if (location.hash.startsWith('#/settings')) render();
    const cb = S._vaultDone; S._vaultDone = null; cb?.();
  },
  async unlock(f) {
    const o = getForm(f), err = $('#vault-err'); err.textContent = 'Working…';
    if (!(await unlockVault(o.p1))) { err.textContent = 'That passphrase does not match this vault.'; return; }
    closeDialog(); schedulePrepare(); const cb = S._unlockDone; S._unlockDone = null; cb?.();
  },
  async 'import-open'(f) {
    const o = getForm(f), err = $('#imp-err'); err.textContent = 'Decrypting…'; $('#imp-go').disabled = true;
    try {
      const file = f.elements.file.files[0];
      pendingImport = await decryptBackup(await file.text(), o.pass);
      importPreview();
    } catch (e) { err.textContent = e.message; $('#imp-go').disabled = false; }
  },
  async 'import-apply'(f) {
    const mode = getForm(f).mode;
    if (mode === 'replace') confirmDlg('Replace ALL data on this device with the backup? Records that exist only on this device will be lost.', 'Replace everything', () => applyImport('replace'));
    else await applyImport('merge');
  },
};

const ACTIONS = {
  backup: () => doBackup(),
  'backup-dl': () => doBackup(true),
  'bk-folder': async () => {
    try {
      const h = await window.showDirectoryPicker({ id: 'clinicemr', mode: 'readwrite', startIn: 'documents' });
      S.bkDir = h; await setMeta('bkDir', h); render(); toast('Folder set: ' + h.name + '. Tap Back up now.');
    } catch (e) { if (e.name !== 'AbortError') toast('Could not choose a folder: ' + (e.message || e.name), 6000); }
  },
  'bk-folder-clear': async () => { S.bkDir = null; await idb.run('meta', 'readwrite', s => s.delete('bkDir')); await saveSettings({ autoFolder: false }); render(); toast('Back to the normal backup.'); },
  'setup-vault': () => setupVaultDlg(),
  'setup-vault-change': () => setupVaultDlg(() => toast('Passphrase saved. Tap Back up now.'), !!S.vault),
  import: () => importDlg(),
  'close-dlg': () => closeDialog(),
  'add-row': el => {
    const tpl = el.dataset.tpl, c = $(tpl === 'rx' ? '#rx-rows' : '#med-rows');
    c.insertAdjacentHTML('beforeend', tpl === 'rx' ? rxRow() : medRow());
    c.lastElementChild.querySelector('input').focus();
  },
  'del-row': el => { const f = el.closest('form'); el.closest('.row-el').remove(); if (f?.dataset.live) LIVE[f.dataset.live](f); },
  'remind': el => remindDlg([el.dataset.id]),
  'remind-list': el => {
    const d = el.dataset.d, items = activeAppts().filter(a => a.date === d && a.status !== 'done').sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
    const head = `Appointment reminders for ${new Date(d + 'T00:00').toLocaleDateString('en-PH', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}`;
    const lines = items.map((a, i) => { const p = S.rec.get(a.pid), nm = p ? pname(p) : (a.walkin || '(no name)'); return `${i + 1}. ${nm}${p && p.messenger ? ' (Messenger: ' + p.messenger + ')' : ''}${p && phPhone(p.phone) ? ' (+' + phPhone(p.phone) + ')' : ''} — ${a.time || 'no time set'}, ${apptLabel(a)}`; });
    const sample = items[0] ? remindText({ ...items[0], pid: '' }).replace(/^Good day[^!]*!/, 'Good day [first name]!') : '';
    const txt = `${head}\n\n${lines.join('\n') || '(none)'}\n\nMessage to send (use each patient's time from the list above):\n${sample}`;
    dialog(`<h2 style="margin-top:0">Reminder list for your secretary</h2><p class="sm mut">Names, Messenger and time only: no diagnosis. Send it through your own secure channel and ask her to delete it after use (RA 10173).</p><textarea id="rl-text" rows="12" readonly>${esc(txt)}</textarea><div class="row" style="margin-top:10px"><button class="btn primary" data-act="rl-copy">Copy</button>${navigator.share ? '<button class="btn" data-act="rl-share">Share…</button>' : ''}<button class="btn" data-act="close-dlg">Close</button></div>`);
  },
  'rl-copy': async () => { const t = $('#rl-text').value; try { await navigator.clipboard.writeText(t); toast('List copied.'); } catch { $('#rl-text').select(); toast('Select all and copy.'); } },
  'rl-share': async () => { try { await navigator.share({ title: 'Appointment reminders', text: $('#rl-text').value }); } catch { } },
  'remind-day': el => remindDlg(activeAppts().filter(a => a.date === el.dataset.d && a.status !== 'done').sort((a, b) => (a.time || '99').localeCompare(b.time || '99')).map(a => a.id)),
  'remind-go': async el => {
    const card = el.closest('[data-rid]'), txt = card.querySelector('[data-rtext]').value, n = el.dataset.n, via = el.dataset.via, enc = encodeURIComponent(txt);
    if (via === 'msgr') {
      try { await navigator.clipboard.writeText(txt); } catch { card.querySelector('[data-rtext]').select(); }
      const m = n.trim(), isUrl = /^(https?:\/\/)?((www\.)?(m\.me|messenger\.com\/t|facebook\.com|fb\.com|fb\.me)\/)/i.test(m);
      toast(isUrl ? 'Text copied. Paste it in the chat that opens.' : 'Text copied. In Messenger, search “' + m + '” and paste.', 7000);
      const a = document.createElement('a'); a.href = isUrl ? (/^https?:/i.test(m) ? m : 'https://' + m) : 'https://www.messenger.com/'; a.target = '_blank'; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
    }
    else if (via === 'copy') { try { await navigator.clipboard.writeText(txt); toast('Text copied.'); } catch { card.querySelector('[data-rtext]').select(); toast('Select all and copy it.'); } }
    else {
      if (via === 'viber') { try { await navigator.clipboard.writeText(txt); } catch { } toast('Text copied. Paste it in the Viber chat that opens.', 6000); }
      const url = via === 'sms' ? `sms:+${n}?&body=${enc}` : via === 'wa' ? `https://wa.me/${n}?text=${enc}` : `viber://chat?number=%2B${n}`;
      const a = document.createElement('a'); a.href = url; if (via === 'wa') { a.target = '_blank'; a.rel = 'noopener'; } document.body.appendChild(a); a.click(); a.remove();
    }
    await saveRec('appt', { remindedAt: Date.now(), remindedVia: via }, el.dataset.id);
    const t = card.querySelector('.sm.mut'); if (t && !/reminded/.test(t.textContent)) t.textContent += ' · reminded just now';
  },
  'appt-status': async el => { await saveRec('appt', { status: el.dataset.s }, el.dataset.id); render(); },
  'delete-rec': el => {
    const r = S.rec.get(el.dataset.id);
    confirmDlg('Delete this record? It is removed from all lists and from the next backup.', 'Delete', async () => {
      await saveRec(r.type, { deleted: true }, r.id);
      const lf = $('form[data-live]'); if (lf && lf.dataset.id === r.id) await SAFETY.saved(lf);
      if (r.type === 'encounter') { const a = S.rec.get('ap_' + r.id); if (a && !a.deleted) await saveRec('appt', { deleted: true }, a.id); }
      location.hash = r.type === 'patient' ? '#/patients' : r.pid ? '#/patient/' + r.pid : '#/'; toast('Deleted');
    });
  },
  'insert-summary': el => {
    const f = el.closest('form'), o = preopFromForm(f), t = f.elements.assess;
    t.value = (t.value ? t.value + '\n\n' : '') + autoSummary(o, S.rec.get(f.dataset.pid));
  },
  'dasi-apply': el => {
    const f = el.closest('form'), L = preopLogic(preopFromForm(f));
    if (!L.dasi) { toast('Tick the DASI activities first.'); return; }
    f.elements.fc.value = L.dasi.score > 34 ? 'adequate' : 'poor'; LIVE.preop(f);
    toast(`DASI ${L.dasi.score.toFixed(1)} → ${L.dasi.score > 34 ? 'adequate' : 'poor'} (cutoff 34)`);
  },
  'fill-cert': el => {
    const f = el.closest('form'), o = getForm(f);
    f.elements.body.value = certText({ ...o, body: '' }, S.rec.get(f.dataset.pid));
  },
  'fu-chip': el => {
    const f = el.closest('form');
    f.elements.fuOn.checked = true; LIVE.encounter(f);
    f.elements.fu.value = addDays(f.elements.date.value || today(), +el.dataset.d);
  },
  'dict-fill': el => applyDictation(el.closest('form')),
  'dict-clear': () => { $('#dict-text').value = ''; },
  'dict-ai': el => {
    const f = el.closest('form'), o = { ...getForm(f), _dict: $('#dict-text').value.trim(), id: f.dataset.id };
    aiCtx = { o, p: S.rec.get(f.dataset.pid) };
    dialog(`<h2 style="margin-top:0">AI analysis</h2>
    <p class="warnbox sm">Nothing is sent unless you tap <b>Ask Claude</b>. The prompt carries age and sex only, but the text in your boxes may contain names or numbers: edit them out first (the prompt below is editable), and use only a service you are allowed to use for patient information (RA 10173). AI can be wrong: the differential, workup and summary are suggestions to verify.</p>
    <label class="f"><span>What do you want?</span><select id="ai-mode">${Object.entries(AI_MODES).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></label>
    <textarea id="ai-prompt" rows="9">${esc(aiBuild('ddx', aiCtx.o, aiCtx.p))}</textarea>
    <div class="row" style="margin-top:10px"><button class="btn primary" data-act="copy-prompt">Copy prompt</button><button class="btn" data-act="ai-open" data-svc="claude">Open Claude ↗</button><button class="btn" data-act="ai-open" data-svc="gemini">Open Gemini ↗</button><button class="btn" data-act="close-dlg">Close</button></div>
    ${window.CLAUDEAI ? CLAUDEAI.panel() : ''}
    <ol class="sm" style="padding-left:20px"><li>Or open Claude or Gemini (the prompt is copied first; paste it if it does not fill in by itself).</li><li>Copy the reply, paste it into the Dictation box and tap <b>Fill boxes</b>: DDx goes to Dx, the rest to Others, labelled as AI.</li><li>Read every box before saving.</li></ol>`);
  },
  'ai-open': el => {
    const t = $('#ai-prompt').value;
    navigator.clipboard?.writeText(t).catch(() => { });
    const url = el.dataset.svc === 'claude' && t.length < 6000 ? 'https://claude.ai/new?q=' + encodeURIComponent(t) : el.dataset.svc === 'claude' ? 'https://claude.ai/new' : 'https://gemini.google.com/app';
    window.open(url, '_blank', 'noopener');
    toast('Prompt copied. Paste it if the page opens empty.');
  },
  'prev-insert': el => {
    const f = el.closest('form'), t = f.elements.others;
    t.value = prevBlock($('#prev-text').textContent) + stripPrev(t.value);
  },
  'copy-prompt': async () => {
    const t = $('#ai-prompt');
    try { await navigator.clipboard.writeText(t.value); toast('Prompt copied.'); }
    catch { t.focus(); t.select(); toast('Select all and copy it manually.'); }
  },
  'dict-mic': () => {
    if (speech) { speech.stop(); return; }
    if (!SR) { toast('Speech recognition is not available in this browser. Use the mic key on your keyboard instead.', 7000); return; }
    if (!speechOK) {
      confirmDlg('The browser microphone sends audio to the browser vendor (Apple or Google) to be transcribed. It is not offline and is outside this app’s encryption. Do not say the patient’s name. Continue?', 'Use mic', () => { speechOK = true; ACTIONS['dict-mic'](); }, false);
      return;
    }
    const ta = $('#dict-text'), btn = $('#dict-mic'), r = new SR();
    r.lang = $('#dict-lang').value; r.continuous = true; r.interimResults = false;
    r.onresult = ev => {
      if (!ta.isConnected) { r.stop(); return; }
      for (let i = ev.resultIndex; i < ev.results.length; i++) if (ev.results[i].isFinal) ta.value += (ta.value && !/\s$/.test(ta.value) ? ' ' : '') + ev.results[i][0].transcript.trim();
    };
    r.onerror = ev => toast('Mic error: ' + ev.error + (ev.error === 'not-allowed' ? ' (allow microphone access for this site)' : ''), 7000);
    r.onend = () => { speech = null; const b = $('#dict-mic'); if (b) b.textContent = '🎤 Start mic'; };
    speech = r; btn.textContent = '■ Stop mic';
    try { r.start(); } catch (e) { speech = null; btn.textContent = '🎤 Start mic'; toast('Could not start the mic: ' + e.message, 6000); }
  },
  wipe: () => {
    dialog(`<h2 style="margin-top:0">Erase all data on this device</h2><p class="sm">This deletes every record, the letterhead and the backup passphrase from THIS device. Backup files you saved elsewhere are not touched. Type <b>ERASE</b> to confirm.</p>
    <form data-submit="wipe" class="fgrid"><input name="w" autocomplete="off"><div class="row"><button class="btn danger" type="submit">Erase</button><button class="btn" type="button" data-act="close-dlg">Cancel</button></div></form>`);
  },
};
SUBMITS.wipe = async f => {
  if (getForm(f).w !== 'ERASE') return;
  await idb.clear('records'); await idb.clear('meta');
  S.rec = new Map(); S.bkDir = null; S.settings = { ...DEFAULT_SETTINGS }; S.vault = null; S.lastBackupAt = 0; S.prepared = null; SAFETY.forget(); SEC.forget();
  S.deviceId = uid(); await setMeta('device', S.deviceId);
  closeDialog(); location.hash = '#/'; render(); toast('Device erased.');
};

const LIVE = {
  encounter(f) {
    const o = getForm(f), b = bmi(+o.wt, +o.ht);
    $('#bmi-out').textContent = b ? `BMI ${b.toFixed(1)} kg/m²` : 'BMI: enter weight and height';
    const on = f.elements.fuOn.checked; f.elements.fu.disabled = !on; f.elements.fu.required = on; // date is only active when ticked
  },
  preop(f, e) {
    if (e?.target?.name === 'creat' && f.elements.creat.value !== '') f.elements.r_cr.checked = +f.elements.creat.value > 2.0;
    if (e?.target?.name === 'med_drug') {
      const key = Object.keys(MED_DEFAULTS).find(k => decodeEnt(k) === e.target.value), ta = e.target.closest('.row-el').querySelector('textarea');
      if (key && !ta.value.trim()) ta.value = decodeEnt(MED_DEFAULTS[key]);
    }
    $('#preop-live').innerHTML = preopLiveHTML(preopFromForm(f));
  },
};

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  ACTIONS[el.dataset.act]?.(el, e);
});
document.addEventListener('submit', e => {
  const f = e.target.closest('form[data-submit]'); if (!f) return;
  e.preventDefault();
  Promise.resolve(SUBMITS[f.dataset.submit](f, e)).catch(err => { console.error(err); toast('Error: ' + err.message, 6000); });
});
['input', 'change'].forEach(ev => document.addEventListener(ev, e => {
  const f = e.target.closest('form[data-live]');
  if (f && !(ev === 'input' && e.target.type === 'checkbox')) LIVE[f.dataset.live]?.(f, e);
  else if (f && e.target.type === 'checkbox') LIVE[f.dataset.live]?.(f, e);
  if (ev === 'change' && e.target.matches('[data-autofolder]')) { saveSettings({ autoFolder: e.target.checked }).then(() => { if (e.target.checked) autoFolderBackup(); }); }
  if (ev === 'change' && e.target.matches('[data-prevauto]')) saveSettings({ autoPrev: e.target.checked });
  if (ev === 'change' && e.target.id === 'ai-mode' && aiCtx) $('#ai-prompt').value = aiBuild(e.target.value, { ...aiCtx.o, _dict: aiCtx.o._dict }, aiCtx.p);
  if (ev === 'input' && e.target.matches('[data-live-search]')) $('#plist').innerHTML = patientRows(e.target.value);
}));
$('#dlg').addEventListener('close', () => { $('#dlg').innerHTML = ''; });

/* ---------- init ---------- */
async function loadData() {
  S.rec = new Map(); (await idb.all('records')).forEach(r => S.rec.set(r.id, r));
  S.settings = { ...DEFAULT_SETTINGS, ...(await idb.get('meta', 'settings') || {}) };
  S.vault = await idb.get('meta', 'vault') || null;
}
(async function init() {
  // Wait until pad.js and claude.js have loaded too: the Backup and Print pages need them.
  if (document.readyState === 'loading') await new Promise(r => document.addEventListener('DOMContentLoaded', r, { once: true }));
  try {
    await idb.open();
    SEC.setInfo(await idb.run('meta', 'readonly', s => s.get('sec')));
    if (!SEC.on) await loadData();
    S.deviceId = await idb.get('meta', 'device');
    if (!S.deviceId) { S.deviceId = uid(); await setMeta('device', S.deviceId); }
    S.lastBackupAt = await idb.get('meta', 'lastBackupAt') || 0;
    try { S.bkDir = await idb.get('meta', 'bkDir') || null; } catch { S.bkDir = null; }
    try { if (navigator.storage?.persist) S.persisted = (await navigator.storage.persisted()) || (await navigator.storage.persist()); } catch { }
  } catch (e) {
    $('#app').innerHTML = `<main><h1>Storage unavailable</h1><p class="err">${esc(e.message)}</p><p>This browser blocked local storage (private browsing?). Open the app in a normal window.</p></main>`;
    return;
  }
  SAFETY.install(); UI.install(); CLIN.install(); WARD.install(); await SAFETY.load();
  addEventListener('hashchange', render);
  render(); schedulePrepare();
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => { });
})();

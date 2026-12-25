'use strict';
/* v1.4.0 encryption of the records stored on this device (optional, turned on in the Backup tab).
   - A random 256-bit data key encrypts every record, the settings, unsaved drafts, the backup key and the Claude API key (AES-256-GCM).
   - The data key is stored only in wrapped form: once under your PIN / password and once under your backup passphrase (PBKDF2-SHA256, 600,000 rounds).
   - Without one of the two, the records on the device cannot be read, not even by this app. Nobody can recover them.
   - Not covered: a device that is already unlocked with the EMR open. */
const SEC = (() => {
  let dk = null, info = null;            // data key (memory only) and its wrapped copies
  const RAW = new WeakMap();             // CryptoKey -> raw bytes, needed to keep the backup key encrypted
  const own = k => k === 'settings' || k === 'vault' || k === 'aiKey' || String(k).startsWith('draft:');
  const aad = s => te.encode('EMRREC1:' + s);
  const imp = raw => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  async function seal(key, id, obj) { const iv = crypto.getRandomValues(new Uint8Array(12)); return { iv, ct: new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad(id) }, key, te.encode(JSON.stringify(obj)))) }; }
  const unseal = async (key, id, o) => JSON.parse(td.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: o.iv, additionalData: aad(id) }, key, o.ct)));
  const packVault = v => ({ salt: b64(v.salt), iter: v.iter, check: v.check, created: v.created, raw: v.key && RAW.has(v.key) ? b64(RAW.get(v.key)) : '' });
  async function openVault(o) { const v = { salt: unb64(o.salt), iter: o.iter, check: o.check, created: o.created, key: null }; if (o.raw) { const raw = unb64(o.raw); v.key = await imp(raw); RAW.set(v.key, raw); } return v; }
  const encRec = async r => ({ id: r.id, e: 1, ...(await seal(dk, r.id, r)) });
  const encMeta = async (k, v) => ({ e: 1, ...(await seal(dk, 'meta:' + k, k === 'vault' ? packVault(v) : v)) });
  const isEnc = v => !!v && v.e === 1 && v.ct instanceof Uint8Array;
  const decRec = r => isEnc(r) ? unseal(dk, r.id, r) : r;
  async function decMeta(k, v) { if (!isEnc(v)) return v; const o = await unseal(dk, 'meta:' + k, v); return k === 'vault' ? openVault(o) : o; }
  const wrapNew = async (secret, dek) => { const salt = crypto.getRandomValues(new Uint8Array(16)), k = await deriveKey(secret, salt, KDF_ITER); return { salt: b64(salt), iter: KDF_ITER, ...(await aesEnc(k, dek)) }; };
  const unwrap = async (w, secret) => { const k = await deriveKey(secret, unb64(w.salt), w.iter); try { return new Uint8Array(await aesDec(k, w.iv, w.ct)); } catch { return null; } };
  const both = fn => new Promise((ok, no) => { const t = idb.db.transaction(['records', 'meta'], 'readwrite'); try { fn(t.objectStore('records'), t.objectStore('meta')); } catch (e) { t.abort(); no(e); return; } t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error || new Error('The change was cancelled by the browser.')); });
  const chan = 'BroadcastChannel' in window ? new BroadcastChannel('mmc-emr') : null;
  if (chan) chan.onmessage = e => { if (e.data === 'reload') location.reload(); };   // another window still holding the old state would write in the old form

  async function metaKeys() { return idb.run('meta', 'readonly', s => s.getAllKeys()); }
  async function enable(pass, secret) {
    const v = S.vault, raw = await deriveRaw(pass, v.salt, v.iter), vk = await imp(raw);
    try { await aesDec(vk, v.check.iv, v.check.ct); } catch { throw new Error('That is not your backup passphrase.'); }
    const dek = crypto.getRandomValues(new Uint8Array(32)), w = { v: 1, num: /^\d+$/.test(secret), pin: await wrapNew(secret, dek), pass: { salt: b64(v.salt), iter: v.iter, ...(await aesEnc(vk, dek)) }, fails: 0, until: 0 };
    await SAFETY.capture(); const plain = [...S.rec.values()], ver = S.ver, keys = (await metaKeys()).filter(own), metas = []; for (const k of keys) metas.push([k, await idb.get('meta', k)]);
    RAW.set(vk, raw); dk = await imp(dek);
    try {
      const recs = []; for (let i = 0; i < plain.length; i += 200) recs.push(...await Promise.all(plain.slice(i, i + 200).map(encRec)));
      const em = []; for (const [k, m] of metas) em.push([k, await encMeta(k, k === 'vault' ? { ...m, key: vk } : m)]);
      if (!em.some(x => x[0] === 'settings')) em.push(['settings', await encMeta('settings', S.settings)]);
      // read everything back before the plain copies are replaced
      for (let i = 0; i < recs.length; i += 200) (await Promise.all(recs.slice(i, i + 200).map(decRec))).forEach((r, j) => { if (JSON.stringify(r) !== JSON.stringify(plain[i + j])) throw new Error('Check failed. Nothing was changed.'); });
      const chk1 = await unwrap(w.pin, secret), chk2 = await unwrap(w.pass, pass); if (!chk1 || !chk2 || b64(chk1) !== b64(dek) || b64(chk2) !== b64(dek)) throw new Error('Key check failed. Nothing was changed.');
      if (S.ver !== ver || S.rec.size !== plain.length) throw new Error('A record changed at the same time. Nothing was changed: try again.');
      await both((rs, ms) => { recs.forEach(r => rs.put(r)); em.forEach(([k, m]) => ms.put(m, k)); ms.put(w, 'sec'); ms.delete('pin'); });   // one transaction: all or nothing
    } catch (e) { dk = null; throw e; }
    info = w; S.vault = { ...v, key: vk }; chan?.postMessage('reload');
  }
  async function disable() {
    const plain = [...S.rec.values()], keys = (await metaKeys()).filter(own), metas = []; for (const k of keys) metas.push([k, await idb.get('meta', k)]);
    await both((rs, ms) => { plain.forEach(r => rs.put(r)); metas.forEach(([k, m]) => ms.put(m, k)); ms.delete('sec'); });
    dk = null; info = null; chan?.postMessage('reload');
  }
  async function unlock(secret, byPass) { const d = await unwrap(byPass ? info.pass : info.pin, secret); if (!d) return false; dk = await imp(d); return true; }
  // new PIN / password: checks the old one (or the passphrase) and wraps the same data key again
  async function changePin(old, next) { const d = await unwrap(info.pin, old) || await unwrap(info.pass, old); if (!d) return false; info = { ...info, num: /^\d+$/.test(next), pin: await wrapNew(next, d), fails: 0, until: 0 }; await rawPut(info, 'sec'); return true; }
  // the backup passphrase changed (or another device's was adopted): wrap the data key under it too
  async function rewrapPass(v) { if (!info || !dk) return; const d = await unwrapDek(); info = { ...info, pass: { salt: b64(v.salt), iter: v.iter, ...(await aesEnc(v.key, d)) } }; await rawPut(info, 'sec'); }
  let dekMem = null; const unwrapDek = async () => dekMem;
  const rawPut = (v, k) => new Promise((ok, no) => { const t = idb.db.transaction('meta', 'readwrite'); t.objectStore('meta').put(v, k); t.oncomplete = ok; t.onerror = () => no(t.error); });
  const setInfo = i => { info = i || null; };
  const saveInfo = () => rawPut(info, 'sec');
  return {
    get on() { return !!info; }, get open() { return !!dk; }, get info() { return info; }, setInfo, saveInfo, RAW, imp, own, encRec, encMeta, decRec, decMeta, isEnc, changePin, rewrapPass, disable: async () => { await disable(); dekMem = null; },
    enable: async (a, b) => { await enable(a, b); dekMem = await unwrap(info.pin, b); }, unlock: async (s, p) => { const okk = await unlock(s, p); if (okk) dekMem = await unwrap(p ? info.pass : info.pin, s); return okk; }, forget: () => { dk = null; info = null; dekMem = null; },
  };
})();

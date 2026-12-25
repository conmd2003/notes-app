'use strict';
/* v1.4.0 PhilHealth Claim Form 4. Types the admission record over the official form (February 2020, 8.5 x 13 in, PhilHealth_ClaimForm4.pdf from philhealth.gov.ph).
   The form itself is never redrawn. Nothing is added that is not in the record; whatever is missing stays blank and is listed.
   Positions are in pixels at 110 dpi, measured from the official file. */
const CF4 = (() => {
  const K = 72 / 110, PW = 611.28, PH = 936;
  const SSC = [82, 255, 418, 584], SSY = [916, 939, 961, 984, 1007, 1029, 1052, 1075, 1098];
  const SS = [['Altered mental sensorium', 'Abdominal cramp/pain', 'Anorexia', 'Bleeding gums', 'Body weakness', 'Blurring of vision', 'Chest pain/discomfort', 'Constipation', 'Cough'], ['Diarrhea', 'Dizziness', 'Dysphagia', 'Dyspnea', 'Dysuria', 'Epistaxis', 'Fever', 'Frequency of urination', 'Headache'], ['Hematemesis', 'Hematuria', 'Hemoptysis', 'Irritability', 'Jaundice', 'Lower extremity edema', 'Myalgia', 'Orthopnea', 'Pain'], ['Palpitations', 'Seizures', 'Skin rashes', 'Stool, bloody/black tarry/mucoid', 'Sweating', 'Urgency', 'Vomiting', 'Weight loss', 'Others']];
  const X4 = [193, 345, 510, 662];
  // key, title, page, [rows of labels], [row y], y of "Others"
  const PE = [
    ['heent', 'HEENT', 0, [['Essentially normal', 'Abnormal pupillary reaction', 'Cervical lymphadenopathy', 'Dry mucous membrane'], ['Icteric sclerae', 'Pale conjunctivae', 'Sunken eyeballs', 'Sunken fontanelle']], [1307, 1328], 1357],
    ['chest', 'Chest / lungs', 1, [['Essentially normal', 'Asymmetrical chest expansion', 'Decreased breath sounds', 'Wheezes'], ['Lump/s over breast(s)', 'Rales/crackles/rhonchi', 'Intercostal rib/clavicular retraction']], [134, 156], 182],
    ['cvs', 'CVS', 1, [['Essentially normal', 'Displaced apex beat', 'Heaves and/or thrills', 'Pericardial bulge'], ['Irregular rhythm', 'Muffled heart sounds', 'Murmur']], [204, 227], 252],
    ['abd', 'Abdomen', 1, [['Essentially normal', 'Abdominal rigidity', 'Abdomen tenderness', 'Hyperactive bowel sounds'], ['Palpable mass(es)', 'Tympanitic/dull abdomen', 'Uterine contraction']], [275, 298], 324],
    ['gu', 'GU (IE)', 1, [['Essentially normal', 'Blood stained in exam finger', 'Cervical dilatation', 'Presence of abnormal discharge']], [348], 374],
    ['skin', 'Skin / extremities', 1, [['Essentially normal', 'Clubbing', 'Cold clammy skin', 'Cyanosis/mottled skin'], ['Edema/swelling', 'Decreased mobility', 'Pale nailbeds', 'Poor skin turgor'], ['Rashes/petechiae', 'Weak pulses']], [397, 420, 442], 466],
    ['neuro', 'Neuro-exam', 1, [['Essentially normal', 'Abnormal gait', 'Abnormal position sense', 'Abnormal/decreased sensation'], ['Abnormal reflex(es)', 'Poor/altered memory', 'Poor muscle tone/strength', 'Poor coordination']], [487, 510], 537]];
  const OUT = [['Improved', 80], ['Recovered', 158], ['HAMA/DAMA', 244], ['Expired', 331], ['Absconded', 401], ['Transferred', 489]];
  const ROWY = [609.4, 635.5, 659.2, 682.8, 706.5, 729.6, 753.2, 777.4, 801.9, 826.4, 850.8, 875.1, 899.5, 923.7, 947.9, 972.1], MEDY = [1049.1, 1071.7, 1094.2, 1116.8, 1139.6, 1162.4, 1185, 1208.1];
  const up = s => String(s ?? '').replace(/≥/g, '>=').replace(/≤/g, '<=').replace(/→/g, '->').replace(/[₂]/g, '2').replace(/⁹/g, '9').replace(/℃/g, 'C').toLocaleUpperCase('en-PH').replace(/Μ/g, 'µ');
  const mdy = d => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(d || ''); return m ? [m[2], m[3], m[1]] : null; };
  const wrap = (s, z, w) => String(s).split('\n').flatMap(l => { const o = PADWB.wrapTxt(l, 'r', z, w); return o.length ? o : []; });

  /* the lines of Part IV: admitting orders, one entry per ward round, then the discharge */
  function course(a) {
    const L = []; if ((a.orders || '').trim()) L.push([a.admitDate, a.orders]);
    WARD.rounds(a.id).forEach(r => { const t = (r.cf4 || '').trim() || [r.a, r.p].map(x => (x || '').trim()).filter(Boolean).join('. ') || (r.s || '').trim(); if (t) L.push([r.date, t]); });
    if (a.status === 'out' && (a.dcOrder || '').trim()) L.push([a.dcDate, a.dcOrder]);
    return L.map(([d, t]) => [d, t.replace(/\s*\n+\s*/g, '; ').replace(/([.;])\s*;/g, '$1')]);
  }
  function build(a) {
    const p = S.rec.get(a.pid), h = WARD.hosp(a.hospital) || {}, ops = [[], []], miss = [], cont = [];
    const T = (pg, x, y, s, o = {}) => { s = up(s).trim(); if (!s) return; const w = (o.w || 900) * K, z = PADWB.fitZ(s, w, o.z || 8, 'r', o.min || 5); const sw = PADWB.tw(s, 'r', z); ops[pg].push({ x: x * K + (o.c ? (w - sw) / 2 : o.r ? w - sw : 0), y: y * K, s, z }); };
    const box = (pg, x, y) => ops[pg].push({ tick: 1, x: x * K, y: y * K });
    const need = (v, t) => { if (!String(v ?? '').trim()) miss.push(t); return v; };
    const para = (pg, x, y0, y1, w, s, title, z0 = 8.5, z1 = 6) => { s = up(s).trim(); if (!s) return; let z = z0, ls; for (; ; z -= .25) { ls = wrap(s, z, w * K); if (ls.length * z * 1.18 <= (y1 - y0) * K || z <= z1) break; } const max = Math.floor((y1 - y0) * K / (z * 1.18)); if (ls.length > max) { ls = ls.slice(0, max); ls[max - 1] = 'SEE CONTINUATION SHEET.'; cont.push([title, s]); } ls.forEach((l, i) => ops[pg].push({ x: x * K, y: y0 * K + z * (1 + i * 1.18), s: l, z })); };
    const oneLine = t => { const l = String(t || '').split('\n').map(x => x.trim()).filter(Boolean); return l.length > 3 ? l.join('; ') : l.join('\n'); };
    const cells = (pg, xs, y, digits) => [...digits].forEach((d, i) => ops[pg].push({ x: xs[i] * K - PADWB.tw(d, 'r', 9) / 2, y: y * K, s: d, z: 9 }));
    // I
    T(0, 72, 270, need(a.hospital, 'Hospital name'), { w: 440, z: 9 }); T(0, 530, 270, need(h.acc, 'Hospital accreditation number'), { w: 285, z: 9 });
    [['bldg', 64, 113], ['street', 181, 104], ['city', 289, 196], ['prov', 489, 254], ['zip', 747, 78]].forEach(([k, x, w]) => T(0, x, 310, h[k], { w, c: 1, z: 8 })); need(h.city, 'Hospital address');
    // II
    T(0, 66, 378, p.last, { w: 164, c: 1, z: 9 }); T(0, 234, 378, p.first, { w: 169, c: 1, z: 9 }); T(0, 407, 378, need(p.middle, 'Middle name'), { w: 203, c: 1, z: 9 }); T(0, 652, 368, need(p.philhealth, 'PhilHealth PIN'), { w: 168, z: 9 });
    T(0, 655, 395, age(p.dob, a.admitDate).replace('y', '') ? age(p.dob, a.admitDate).replace('y', '') + ' years' : '', { z: 9 }); need(p.dob, 'Age (no date of birth)');
    if (p.sex === 'M') box(0, 699, 426); else if (p.sex === 'F') box(0, 748, 426);
    para(0, 68, 415, 444, 536, need(a.cc, 'Chief complaint'), 'Chief complaint'); para(0, 68, 462, 509, 262, oneLine(need(a.admitDx, 'Admitting diagnosis')), 'Admitting diagnosis', 8, 5.5); para(0, 340, 462, 509, 268, oneLine(need(a.dcDx, 'Discharge diagnosis')), 'Discharge diagnosis', 8, 5.5);
    T(0, 640, 474, need(a.cr1, 'First case rate code'), { z: 9 }); T(0, 640, 505, a.cr2, { z: 9 });
    [[a.admitDate, a.admitTime, 531, 526, 'Admission'], [a.dcDate, a.dcTime, 562, 557, 'Discharge']].forEach(([d, t, y, by, n]) => {
      const m = mdy(d); if (m) { cells(0, [192, 211], y, m[0]); cells(0, [241, 260], y, m[1]); cells(0, [289, 308, 327, 345], y, m[2]); } else miss.push(n + ' date');
      const q = /^(\d\d):(\d\d)/.exec(t || ''); if (q) { const hh = +q[1]; cells(0, [608, 627], y, pad((hh + 11) % 12 + 1)); cells(0, [656, 675], y, q[2]); box(0, hh < 12 ? 697 : 735, by); } else miss.push(n + ' time'); });
    // III
    para(0, 68, 607, 740, 752, need(a.hpi, 'History of present illness'), 'History of present illness'); para(0, 68, 757, 833, 752, need(a.pmh, 'Past medical history'), 'Past medical history');
    if (p.sex !== 'F' || a.obNA) box(0, 466, 856); else { [['obG', 80, 23], ['obP', 122, 24], ['obT', 165, 25], ['obPr', 203, 26], ['obA', 241, 25], ['obL', 281, 25]].forEach(([k, x, w]) => T(0, x, 863, a[k], { w, c: 1 })); const l = mdy(a.lmp); if (l) T(0, 347, 863, l.join('-'), { w: 96, c: 1 }); if (!a.obG) miss.push('OB history, or tick Not applicable'); }
    const ss = arr(a.ss); SS.forEach((c, i) => c.forEach((n, j) => { if (ss.includes(n) || (n === 'Pain' && a.ssPain) || (n === 'Others' && a.ssOth)) box(0, SSC[i], SSY[j]); })); if (!ss.length && !a.ssPain && !a.ssOth) miss.push('Signs and symptoms');
    T(0, 457, 1099, a.ssPain, { w: 71, c: 1, z: 7, min: 4.5 }); T(0, 640, 1104, a.ssOth, { w: 176, z: 7.5, min: 4.5 });
    if (a.ref === 'Yes') { box(0, 396, 1149); T(0, 504, 1154, a.refWhy, { w: 310 }); T(0, 524, 1179, a.refHci, { w: 290 }); if (!a.refWhy || !a.refHci) miss.push('Referral reason and hospital'); } else if (a.ref === 'No') box(0, 347, 1149); else miss.push('Referred from another hospital: Yes or No');
    T(0, 700, 1224, need(a.ht, 'Height'), { w: 60, c: 1 }); T(0, 704, 1243, need(a.wt, 'Weight'), { w: 60, c: 1 });
    const bp = /(\d{2,3})\s*\/\s*(\d{2,3})/.exec(a.bp || ''); if (bp) { T(0, 210, 1284, bp[1], { w: 38, r: 1, z: 9 }); T(0, 259, 1284, bp[2], { z: 9 }); } else miss.push('Blood pressure');
    [['hr', 360, 92, 'Heart rate'], ['rr', 485, 95, 'Respiratory rate'], ['temp', 633, 95, 'Temperature']].forEach(([k, x, w, n]) => T(0, x, 1284, need(a[k], n), { w, c: 1, z: 9 }));
    ops[0].push({ x: 736 * K, y: 1284 * K, s: 'O2 sat: ' + (a.spo2 ? String(a.spo2).replace(/%?$/, '%') : '______'), z: 7.4 });
    const PEs = {}; PE.forEach(([k]) => { PEs[k] = arr(a['pe_' + k]).filter(Boolean); }); const any = a.peDone || a.pe_gen_o || PE.some(([k]) => PEs[k].length || a['pe_' + k + '_o']); if (!any) miss.push('Physical examination');
    if (a.pe_gen_o) T(0, 455, 1239, a.pe_gen_o, { w: 176, z: 8, min: 4.8 }); else if (a.peDone) box(0, 193, 1236);
    PE.forEach(([k, , pg, rows, ys, oy]) => { const got = PEs[k], o = a['pe_' + k + '_o']; rows.forEach((r, i) => r.forEach((n, j) => { if (got.includes(n) || (n === 'Essentially normal' && a.peDone && k !== 'gu' && !got.length && !o)) box(pg, X4[j], ys[i]); })); T(pg, 230, oy + 1, o, { w: 588, z: 8 }); });
    // IV
    let row = 0; const over = []; course(a).forEach(([d, t]) => { const ls = wrap(up(t), 7, 612 * K); let first = true; while (ls.length) { if (row >= 15) { over.push([d, ls.join(' ')]); break; } const y0 = ROWY[row], two = ls.splice(0, 2), m = mdy(d); if (first && m) T(1, 62, y0 + 17, m.join('-'), { w: 137, c: 1, z: 8 }); two.forEach((l, i) => ops[1].push({ x: 206 * K, y: (y0 + (two.length === 1 ? 16.5 : 11.2 + i * 10.3)) * K, s: l, z: two.length === 1 ? 7 : 6.6 })); first = false; row++; } });
    if (!course(a).length) miss.push('Course in the ward'); if (over.length) { box(1, 551, 572); cont.push(['Course in the ward (continued)', over.map(([d, t]) => (mdy(d) || []).join('-') + '  ' + t).join('\n')]); }
    T(1, 380, 985, a.procs, { w: 438, z: 8 });
    // V
    const ms = arr(a.hm_g).map((g, i) => [g, arr(a.hm_q)[i] || '', arr(a.hm_c)[i] || '']).filter(m => m[0].trim()); if (!ms.length) { if (a.hmNone) T(1, 62, MEDY[0] + 16, 'Drugs and medicines not required', { w: 280 }); else miss.push('Medicines given in the hospital'); } else if (ms.some(m => !m[2])) miss.push('Total cost of medicines (usually from the hospital billing)');
    ms.slice(0, 14).forEach((m, i) => { const c = i < 7 ? [64, 107, 179, 167, 353, 73] : [435, 102, 544, 183, 733, 86], y = MEDY[i % 7] + 16; T(1, c[0], y, m[0], { w: c[1], z: 7, min: 4.2 }); T(1, c[2], y, m[1], { w: c[3], z: 7, min: 4.2 }); T(1, c[4], y, m[2], { w: c[5], z: 7, r: 1 }); }); if (ms.length > 14) { box(1, 408, 1014); cont.push(['Drugs / medicines (continued)', ms.slice(14).map(m => m.filter(Boolean).join('  |  ')).join('\n')]); }
    // VI, VII
    const o = OUT.find(x => x[0] === a.outcome); if (o) box(1, o[1], 1247); else miss.push('Outcome of treatment'); T(1, 660, 1251, a.outWhy, { w: 130, min: 4.5 }); if (a.outcome === 'Transferred' && !a.outWhy) miss.push('Reason for transfer');
    T(1, 167, 1338, need(a.att, 'Name of the attending physician'), { w: 284, c: 1, z: 9 }); const t = mdy(today()); cells(1, [651, 670], 1337, t[0]); cells(1, [699, 718], 1337, t[1]); cells(1, [746, 765, 784, 802], 1337, t[2]);
    if (cont.length) { const pages = []; let cur, y; const start = () => { cur = []; pages.push(cur); y = 60; cur.push({ x: 40, y, s: 'CLAIM FORM 4: CONTINUATION SHEET', z: 11, b: 1 }); y += 16; cur.push({ x: 40, y, s: up(`Patient: ${p.last}, ${p.first} ${p.middle || ''}    Admitted: ${(mdy(a.admitDate) || []).join('-')}    ${a.hospital || ''}`), z: 8.5 }); y += 22; }; start();
      cont.forEach(([ti, tx]) => { if (y > 860) start(); cur.push({ x: 40, y, s: up(ti), z: 9, b: 1 }); y += 14; wrap(up(tx), 8.5, PW - 80).forEach(l => { if (y > 890) start(); cur.push({ x: 40, y, s: l, z: 8.5 }); y += 11; }); y += 10; }); ops.push(...pages); }
    return { ops, miss, cont: cont.length };
  }
  const svg = (ops, i) => `<svg viewBox="0 0 ${PW} ${PH}" class="cf4p" xmlns="http://www.w3.org/2000/svg"><rect width="${PW}" height="${PH}" fill="#fff"/>${i < 2 ? `<image href="cf4-${i + 1}.jpg" width="${PW}" height="${PH}"/>` : ''}${ops.map(o => o.tick ? `<path d="M${o.x - 4} ${o.y}l3 4 6-9" fill="none" stroke="#0b2a6b" stroke-width="1.700"/>` : `<text x="${o.x}" y="${o.y}" font-size="${o.z}" fill="#0b2a6b" font-family="Helvetica,Arial,sans-serif"${o.b ? ' font-weight="bold"' : ''} xml:space="preserve">${esc(o.s)}</text>`).join('')}</svg>`;
  async function pdf(a) {
    const { ops } = build(a), n2 = PADWB.n2, bin = u => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return s; };
    const im = await Promise.all([1, 2].map(async i => { const r = await fetch(`cf4-${i}.jpg`); if (!r.ok) throw new Error('The CF4 form file is missing.'); return bin(new Uint8Array(await r.arrayBuffer())); }));
    const O = [null, null], add = s => { O.push(s); return O.length; }, f1 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'), f2 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'), kids = [];
    const ii = im.map(d => add(`<< /Type /XObject /Subtype /Image /Width 1699 /Height 2600 /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /DCTDecode /Length ${d.length} >>\nstream\n${d}\nendstream`));
    ops.forEach((pg, i) => { let c = i < 2 ? `q ${n2(PW)} 0 0 ${n2(PH)} 0 0 cm /I Do Q\n` : ''; c += '0 g 0 G\n'; for (const o of pg) { const y = PH - o.y; c += o.tick ? `1.6 w ${n2(o.x - 4)} ${n2(y)} m ${n2(o.x - 1)} ${n2(y - 4)} l ${n2(o.x + 5)} ${n2(y + 5)} l S\n` : `BT /${o.b ? 'F2' : 'F1'} ${n2(o.z)} Tf ${n2(o.x)} ${n2(y)} Td (${PADWB.ps(o.s)}) Tj ET\n`; }
      const id = add(`<< /Length ${c.length} >>\nstream\n${c}endstream`); kids.push(add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >>${i < 2 ? ` /XObject << /I ${ii[i]} 0 R >>` : ''} >> /Contents ${id} 0 R >>`)); });
    O[0] = '<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>'; O[1] = `<< /Type /Pages /Kids [${kids.map(k => k + ' 0 R').join(' ')}] /Count ${kids.length} >>`;
    let out = '%PDF-1.4\n'; const off = []; O.forEach((o, i) => { off.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; }); const x = out.length; out += `xref\n0 ${O.length + 1}\n0000000000 65535 f \n${off.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<< /Size ${O.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
    const b = new Uint8Array(out.length); for (let i = 0; i < out.length; i++) b[i] = out.charCodeAt(i) & 255; return b;
  }
  let ready = null;   // built when the page opens, so the share sheet can open inside the tap (needed on iPhone / iPad)
  function page(a) {
    const r = build(a), p = S.rec.get(a.pid); ready = null; pdf(a).then(b => { ready = { id: a.id, b }; }).catch(e => { ready = { id: a.id, err: e.message }; });
    return `<h1>PhilHealth CF4</h1>${ptBar(p)}<div class="row" style="margin-bottom:12px"><button class="btn primary" data-act="cf4-save" data-id="${a.id}">Save PDF</button><a class="btn" href="#/admission/${a.id}/edit">Edit admission</a><a class="btn" href="#/admission/${a.id}/discharge">Edit discharge</a><a class="btn" href="#/admission/${a.id}">Back</a></div>
      ${r.miss.length ? `<div class="banner warn"><div><b>Still blank on the form (${r.miss.length}):</b> ${esc(r.miss.join('; '))}. Fill them in the EMR or by hand.</div></div>` : '<div class="banner ok"><div>All the parts this app fills have an entry.</div></div>'}
      ${r.cont ? '<div class="banner ok"><div>Some text did not fit, so a continuation sheet was added.</div></div>' : ''}
      <p class="sm">Read every line before you sign: you certify that it is true, and it must match the hospital chart. The date signed is today’s date. Print on long bond (8.5 x 13 in) at Actual size.</p>${r.ops.map(svg).join('')}`;
  }
  const install = () => Object.assign(ACTIONS, { 'cf4-save': async el => {
    const go = b => { const f = new File([b], `CF4_${today()}.pdf`, { type: 'application/pdf' }); if (navigator.maxTouchPoints > 0 && navigator.canShare && navigator.canShare({ files: [f] })) navigator.share({ files: [f], title: 'CF4' }).catch(e => { if (e.name !== 'AbortError') downloadFile(f); }); else { downloadFile(f); toast('CF4 saved. The file name has no patient details, but the PDF does (RA 10173).', 6000); } };
    if (ready?.id === el.dataset.id && ready.b) go(ready.b); else { try { const a = S.rec.get(el.dataset.id); ready = { id: a.id, b: await pdf(a) }; go(ready.b); } catch (e) { toast('CF4 could not be made: ' + e.message, 7000); } } } });
  return { SS, PE, OUT, build, pdf, page, course, install };
})();

'use strict';
/* Built-in Clinic Pad (v0.3.0; the main pad since v1.4.0). One screen for the A5 Prescription pad, Medical Certificate, Referral and Laboratory / Imaging Request.
   - Tick what to print, type the patient once, tap Save PDF: one A5 PDF of the ticked pages (hand-built vector PDF, standard fonts).
   - Loaded after app.js and uses its globals (S, saveRec, saveSettings, list, pname, pfull, esc, toast, ACTIONS, SUBMITS ...).
   - Ported from the Mercado Clinic Pad: same layout, formulary, letterhead, Pre-printed stock mode and print shifts.
   - Certificate control numbers: year-0015 onward on the main device; other devices set a device code (Backup tab) -> year-B0001. */
(() => {
const PTMM = 72 / 25.4, W = 419.5276, H = 595.2756, L = 30, R = W - 30, FS = 8.5;
const mmx = v => v * PTMM, Yd = v => H - v * PTMM;               // mm -> pt; top-origin mm -> PDF y (up)
const INK = '#161A2E', GREY = '#666666', LINEC = '#333333', BLACK = '#000000';
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const slug = s => norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const disp = d => d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
function parseDisp(s) {
  const m = /^(\d{1,2})\s+([A-Za-z]{3,})\.?,?\s+(\d{4})$/.exec(String(s || '').trim()); if (!m) return '';
  const mi = MON.indexOf(m[2].slice(0, 3).toLowerCase()); if (mi < 0) return '';
  return `${m[3]}-${String(mi + 1).padStart(2, '0')}-${String(+m[1]).padStart(2, '0')}`;
}
const ageY = p => (typeof age === 'function' ? age(p.dob) : '').replace('y', '');

/* ================= starter formulary (brand + dose; from the Clinic Pad) =================
   brand|strength|form|(unused)|class|qty|pattern|days|timing|directions override|amount|flag
   Days >= 30 = maintenance drug: the Supply setting (default 3 months) is used. Defaults are suggestions; review before signing. */
const SEED = `
BESPRIN|100 mg|tab||Cardiovascular|1|B|30|after meals|||
CARDIPRES 12.5|12.5 mg|tab||Cardiovascular|1|BD|30|with meals|||
CARDIPRES 25|25 mg|tab||Cardiovascular|1|BD|30|with meals|||
CLOVIXA|75 mg|tab||Cardiovascular|1|B|30||||
ECOSPRIN PLUS|75/75 mg|tab||Cardiovascular|1|B|30||||
ITORVAZ 20|20 mg|tab||Cardiovascular|1|D|30|at bedtime|||
ITORVAZ 40|40 mg|tab||Cardiovascular|1|D|30|at bedtime|||
ITORVAZ 80|80 mg|tab||Cardiovascular|1|D|30|at bedtime|||
KENZAMIDE 40|40 mg|tab||Cardiovascular|1|B|30||||
KENZAR 50|50 mg|tab||Cardiovascular|1|B|30||||
KENZAR 100|100 mg|tab||Cardiovascular|1|B|30||||
KENZAR PLUS|50/12.5 mg|tab||Cardiovascular|1|B|30||||
LUSTATIN-10|10 mg|tab||Cardiovascular|1|D|30|at bedtime|||
LUSTATIN-20|20 mg|tab||Cardiovascular|1|D|30|at bedtime|||
LUSTATIN-40|40 mg|tab||Cardiovascular|1|D|30|at bedtime|||
PROVASC 5|5 mg|tab||Cardiovascular|1|B|30||||
PROVASC 10|10 mg|tab||Cardiovascular|1|B|30||||
SPIROFAR|25 mg|tab||Cardiovascular|1|B|30||||
TELDRA 40|40 mg|tab||Cardiovascular|1|B|30||||
TELDRA 80|80 mg|tab||Cardiovascular|1|B|30||||
THROMZOL|100 mg|tab||Cardiovascular|1|BD|30|30 minutes before meals|||
TMZ-MR|35 mg|tab||Cardiovascular|1|BD|30|with meals|||
VEZTENOR|5/50 mg|tab||Cardiovascular|1|B|30||||
VIRBEZ 150|150 mg|tab||Cardiovascular|1|B|30||||
VIRBEZ 300|300 mg|tab||Cardiovascular|1|B|30||||
ZINOF 200|200 mg|cap||Lipid|1|B|30|with a meal|||
AMANTIN|10 mg|tab||Neuro|1|B|30||||
CITIFAR 500|500 mg|tab||Neuro|1|BD|30||||
K-BARIN|75 mg|cap||Neuro|1|BD|14||||
KEPREPTOL|500 mg|tab||Neuro|1|BD|30||||
GLIMESYN 2|2 mg|tab||Diabetes|1|B|30|with breakfast|||
GLIMESYN 3|3 mg|tab||Diabetes|1|B|30|with breakfast|||
GLUCLAZZ MR|60 mg|tab||Diabetes|1|B|30|with breakfast|||
NORMAX ER|500 mg|tab||Diabetes|1|D|30|with dinner|||
PPAR|30 mg|tab||Diabetes|1|B|30||||
SUCRANORM|850 mg|tab||Diabetes|1|BD|30|after meals|||
VIGLIPTIC-50|50 mg|tab||Diabetes|1|BD|30||||
FENAL||cap||Nutraceutical|1|B|30||||
KETOCID|600 mg|tab||Nephro|2|BLD|30|with meals|||
EPIAO|4,000 IU/mL|unit||Nephro|1|WK|28||||
NEFRAL|800 mg|tab||Nephro|1|BLD|30|with meals|||
FIXBACT|200 mg|tab||Antibiotic|1|BD|7||||
OMNIVOX|500 mg|tab||Antibiotic|1|B|7||||
ZITHROMIN|500 mg|tab||Antibiotic|1|B|3||||
VIAMOX|625 mg|tab||Antibiotic|1|BD|7|at the start of meals|||
ANTAXID|40 mg|tab||Gastro|1|B|14|30 minutes before breakfast|||
PROSEC 20|20 mg|cap||Gastro|1|B|14|30 minutes before breakfast|||
ICOX|200 mg|cap||Pain|1|B|7|after meals|||
GOUTER|500 mcg|tab||Pain|1|BD|7|with food|||
FLEMISTEN|600 mg|sachet||Respiratory|1|B|7|dissolved in water|||
i-BREATH PLUS|100/20 mcg MDI|puff||Respiratory|2|-|1||every 6 hours as needed for wheezing or shortness of breath|1 inhaler|
PHILCET|5 mg|tab||Respiratory|1|D|7|at bedtime|||
PHILCET PLUS|10/5 mg|tab||Respiratory|1|D|14|at bedtime|||
REZPIRA|25/250 mcg MDI|puff||Respiratory|2|BD|30|rinse the mouth after use||INH:120|
BIOPRO||sachet||Nutraceutical|1|B|30||||
CIVAZ|500/10 mg|cap||Nutraceutical|1|B|30||||
OMEGA GOLD|1200 mg|cap||Nutraceutical|1|B|30|with meals|||
PRONERV|100 mg/200 mg/200 mcg|cap||Nutraceutical|1|B|30||||
ULTIMA||cap||Nutraceutical|1|B|30||||
ZILTRAN-E|200 mg|cap||Nutraceutical|1|BD|30||||
EPIBLOC|5 mg|tab||Cardiovascular|1|B|30||||
PIXAB 5|5 mg|tab||Cardiovascular|1|BD|30||||
PIXAB 2.5|2.5 mg|tab||Cardiovascular|1|BD|30||||
VAXOPRO|20 mg|tab||Cardiovascular|1|D|30|with dinner|||
VESOGEN|450/50 mg|tab||Cardiovascular|1|BD|30|with meals|||
DAPHIX|10 mg|tab||Diabetes|1|B|30||||
VILANTRA 50|50 mg|tab||Diabetes|1|B|30||||
VILANTRA 100|100 mg|tab||Diabetes|1|B|30||||
DOMETAB|10 mg|tab||Gastro|1|BLD|7|15 to 30 minutes before meals|||
HYSOLUSIN|400 mcg|cap||Nephro|1|D|30|30 minutes after dinner|||
PROSTAFLOW|0.5/0.4 mg|cap||Nephro|1|D|30|30 minutes after dinner|||
NUVERT|16 mg|tab||Neuro|1|BLD|14|with meals|||
BELCETRA|325/37.5 mg|tab||Pain|1|BLD|5|after meals|||CHK
UXENTA|40 mg|tab||Pain|1|B|30|after breakfast|||
ASTHLON|500 mcg/2 mL|nebule||Respiratory|1|BD|7||||
HALERPRO||device||Respiratory|1|-|1||with TOPIUM capsules|1 device|
PHILCORT-16|16 mg|tab||Respiratory|1|B|5|after breakfast|||
TOPIUM|18 mcg|incap||Respiratory|1|B|30|using the inhaler device|||
KALGAE PRIME||cap||Nutraceutical|1|B|30||||
ALAPRIME||cap||Nutraceutical|1|B|30||||
IMMUNE-G||cap||Nutraceutical|1|B|30||||
RENABIO||cap||Nutraceutical|1|B|30||||
PRODM 400g||scoop||Nutraceutical||BD|30|mixed in water as per label||1 tin|
PRODM 900g||scoop||Nutraceutical||BD|30|mixed in water as per label||1 tin|
EN PLUS GOLD 400g||scoop||Nutraceutical||BD|30|mixed in water as per label||1 can|
EN PLUS GOLD 900g||scoop||Nutraceutical||BD|30|mixed in water as per label||1 can|
`;
const GENERIC0 = { "BESPRIN": "Aspirin", "CARDIPRES 12.5": "Carvedilol", "CARDIPRES 25": "Carvedilol", "CLOVIXA": "Clopidogrel", "ECOSPRIN PLUS": "Clopidogrel + Aspirin", "ITORVAZ 20": "Atorvastatin", "ITORVAZ 40": "Atorvastatin", "ITORVAZ 80": "Atorvastatin", "KENZAMIDE 40": "Furosemide", "KENZAR 50": "Losartan potassium", "KENZAR 100": "Losartan potassium", "KENZAR PLUS": "Losartan + Hydrochlorothiazide", "LUSTATIN-10": "Rosuvastatin", "LUSTATIN-20": "Rosuvastatin", "LUSTATIN-40": "Rosuvastatin", "PROVASC 5": "Amlodipine", "PROVASC 10": "Amlodipine", "SPIROFAR": "Spironolactone", "TELDRA 40": "Telmisartan", "TELDRA 80": "Telmisartan", "THROMZOL": "Cilostazol", "TMZ-MR": "Trimetazidine", "VEZTENOR": "Amlodipine + Losartan", "VIRBEZ 150": "Irbesartan", "VIRBEZ 300": "Irbesartan", "ZINOF 200": "Fenofibrate", "AMANTIN": "Escitalopram", "CITIFAR 500": "Citicoline", "K-BARIN": "Pregabalin", "KEPREPTOL": "Levetiracetam", "GLIMESYN 2": "Glimepiride", "GLIMESYN 3": "Glimepiride", "GLUCLAZZ MR": "Gliclazide", "NORMAX ER": "Metformin", "PPAR": "Pioglitazone", "SUCRANORM": "Metformin", "VIGLIPTIC-50": "Vildagliptin", "FENAL": "Multivitamins + Iron", "KETOCID": "Ketoanalogues + Essential amino acids", "NEFRAL": "Sevelamer carbonate", "FIXBACT": "Cefixime", "OMNIVOX": "Levofloxacin", "ZITHROMIN": "Azithromycin", "VIAMOX": "Co-amoxiclav", "ANTAXID": "Pantoprazole", "PROSEC 20": "Omeprazole", "ICOX": "Celecoxib", "GOUTER": "Colchicine", "FLEMISTEN": "Acetylcysteine", "i-BREATH PLUS": "Salbutamol + Ipratropium", "PHILCET": "Levocetirizine", "PHILCET PLUS": "Montelukast + Levocetirizine", "REZPIRA": "Salmeterol + Fluticasone", "BIOPRO": "Probiotics (19 strains)", "CIVAZ": "Ascorbic acid + Zinc", "OMEGA GOLD": "Fish oil (EPA, DHA) + Vitamin E + Vitamin D3", "PRONERV": "Vitamins B1 + B6 + B12", "ULTIMA": "Multivitamins + Minerals with Ginseng", "ZILTRAN-E": "Silymarin + Vitamin E", "EPIBLOC": "Bisoprolol", "PIXAB 5": "Apixaban", "PIXAB 2.5": "Apixaban", "VAXOPRO": "Rivaroxaban", "VESOGEN": "Diosmin + Hesperidin", "DAPHIX": "Dapagliflozin", "VILANTRA 50": "Sitagliptin", "VILANTRA 100": "Sitagliptin", "DOMETAB": "Domperidone", "HYSOLUSIN": "Tamsulosin", "PROSTAFLOW": "Dutasteride + Tamsulosin", "NUVERT": "Betahistine", "BELCETRA": "Paracetamol + Tramadol", "UXENTA": "Febuxostat", "ASTHLON": "Budesonide", "HALERPRO": "Dry powder inhaler device", "PHILCORT-16": "Methylprednisolone", "TOPIUM": "Tiotropium", "KALGAE PRIME": "Calcium + Magnesium + Vitamin K2 + Vitamin D3", "ALAPRIME": "Alpha lipoic acid + GLA + Vitamin E + Selenium + B vitamins", "IMMUNE-G": "Colostrum", "RENABIO": "Probiotic blend", "PRODM 400g": "Nutritional powder for diabetes", "EPIAO": "Epoetin alfa", "PRODM 900g": "Nutritional powder for diabetes", "EN PLUS GOLD 400g": "Adult nutritional powder", "EN PLUS GOLD 900g": "Adult nutritional powder" };
/* Added in the standalone Clinic Pad (read Dec 25 2026). Generic names are filled only where the product leaves no doubt; for the rest the pad asks before printing. */
const PADADD = `
NAHCO3 650 MG||tab|Sodium bicarbonate|Added|1|BD|15
KREMEZIN SACHET||sachet||Added|0.5|BLD|20
LEVOTICS|90 mg|tab||Added|1|BD|7
FLUMIG|5 mg|tab||Added|1|BD|10
ENTRESTO|50 mg|tab|Sacubitril + Valsartan|Added|0.5|BD|30
ADEFLO 250 UG||tab||Added|1|BD|100
ISORMED|60 mg|tab||Added|0.5|D|100
CITRAPOS XR|1620 mg|tab||Added|1|BD|45`;
const GSUG = { kremezin: 'Spherical carbon adsorbent (AST-120)', levotics: 'Levodropropizine', flumig: 'Flunarizine', adeflo: 'Fluticasone + Salmeterol', isormed: 'Isosorbide mononitrate', citrapos: 'Potassium citrate' };   // unverified: shown as a suggestion to check against the box, never printed by itself
const GENERIC = {}; Object.keys(GENERIC0).forEach(k => { GENERIC[slug(k)] = GENERIC0[k]; });
const POP = { 'provasc-5': 5, 'kenzar-50': 5, sucranorm: 4, 'itorvaz-20': 4, besprin: 4, 'lustatin-10': 3, clovixa: 3, 'gluclazz-mr': 3, 'prosec-20': 3, antaxid: 3, philcet: 3, viamox: 3, 'normax-er': 3, 'teldra-40': 3, 'kenzamide-40': 3, spirofar: 2, icox: 2, fixbact: 2, omnivox: 2, zithromin: 2, pronerv: 2, civaz: 2, 'vigliptic-50': 2, 'cardipres-12-5': 2, 'glimesyn-2': 2, 'provasc-10': 3, 'kenzar-100': 2, 'itorvaz-40': 3 };
const FLAGS = { S2: 'DDB-regulated: needs an S2 licence and the official DDB prescription form. This pad is not valid for it.', CHK: 'Verify the current DDB and FDA classification before prescribing.' };

function parseLines(txt) {
  const items = [], seen = {};
  String(txt).split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#')).forEach(l => {
    const f = l.split('|').map(x => x.trim()), gen = f[0]; if (!gen) return;
    const strengths = (f[1] || '').split(';').map(x => x.trim()).map(x => { const p = x.split('@'); return p[1] ? { s: p[0].trim(), meals: p[1].trim().toUpperCase() } : { s: p[0].trim() }; });
    let id = slug(gen); if (seen[id]) { let n = 2; while (seen[id + '-' + n]) n++; id = id + '-' + n; } seen[id] = 1;
    items.push({ id, gen, strengths, form: f[2] || 'tab', cls: f[4] || '', qty: f[5] === '' || f[5] == null ? null : Number(f[5]), meals: (f[6] || 'B').toUpperCase(),
      days: f[7] === '' || f[7] == null ? 30 : Number(f[7]), timing: f[8] || '', freq: f[9] || '', amt: f[10] || '', flag: f[11] || '', pop: POP[slug(gen)] || 1, gname: GENERIC[slug(gen)] || f[3] || '' });
  });
  return items;
}
const sdisp = (it, st) => { const x = st.s || '', m = /(\d+(?:\.\d+)?)\s*$/.exec(it.gen), n = /^(\d+(?:\.\d+)?)\s*(.*)$/.exec(x); return m && n && m[1] === n[1] ? n[2] : x; };
const isMaint = it => it.cls !== 'Added' && it.days >= 30 && (!it.amt || /^INH:/.test(it.amt));
const effDays = it => isMaint(it) ? (Number(S.settings.supply) || 90) : it.days;
const usual = () => S.settings.rxUsual || {};

const lastWins = t => { const m = new Map(); String(t).split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#')).forEach(l => { const f = l.split('|'), k = slug(f[0]) + '|' + norm(f[1]).replace(/\s+/g, ''); m.delete(k); m.set(k, l); }); return [...m.values()].join('\n'); };
// added by an older version without a stated frequency or duration: the stored "once daily, 0 days" was a filler, not your dose
const noDose = it => it.cls === 'Added' && it.days === 0;
let idx = [], idxKey = null, byId = {};
function formulary() {
  const add = S.settings.formAdd || '';
  if (idxKey === add) return idx;
  idxKey = add;
  const items = parseLines(SEED + PADADD), extra = parseLines(lastWins(add));
  extra.forEach(x => { const k = items.findIndex(y => y.id === x.id); if (k >= 0) items[k] = x; else items.push(x); });
  byId = {}; items.forEach(it => { byId[it.id] = it; });
  idx = [];
  items.forEach(it => it.strengths.forEach((st, si) => {
    const hay = norm(`${it.gen} ${st.s} ${it.gname} ${it.cls}`);
    idx.push({ it, si, st, hay, words: hay.split(/[^a-z0-9.\/+-]+/).filter(Boolean), gw: norm(it.gen).split(/[^a-z0-9.]+/).filter(Boolean) });
  }));
  return idx;
}
const MEAL_WORDS = { od: 'B', qd: 'B', daily: 'B', am: 'B', bid: 'BD', bd: 'BD', tid: 'BLD', tds: 'BLD', hs: 'D', qhs: 'D', bedtime: 'D', lunch: 'L', q6: 'Q6', q6h: 'Q6', q8: 'Q8', q8h: 'Q8', q12: 'Q12', q12h: 'Q12', prn: '-', weekly: 'WK', wk: 'WK' };
function parseQuery(q) {
  const mods = {}, toks = [];
  norm(q).split(/[\s,;]+/).filter(Boolean).forEach(t => {
    let m;
    if (MEAL_WORDS[t]) mods.meals = MEAL_WORDS[t];
    else if ((m = /^(\d+)d$/.exec(t))) mods.days = +m[1];
    else if ((m = /^(\d+)w$/.exec(t))) mods.days = +m[1] * 7;
    else if ((m = /^(\d+)mo$/.exec(t))) mods.days = +m[1] * 30;
    else toks.push(t);
  });
  return { toks, mods };
}
function search(toks, limit = 8) {
  const out = [];
  formulary().forEach(e => {
    let sc = 0;
    for (const t of toks) {
      if (e.gw.some(w => w.startsWith(t))) sc += 14;
      else if (e.words.some(w => w.startsWith(t))) sc += 9;
      else if (t.length >= 3 && e.hay.includes(t)) sc += 4;
      else { sc = -1; break; }
    }
    if (sc < 0) return;
    const u = usual()[e.it.id];
    out.push({ e, sc: sc + e.it.pop * 2 + (u ? Math.min(6, u.n || 0) * 1.5 : 0) });
  });
  return out.sort((a, b) => b.sc - a.sc).slice(0, limit);
}

/* ================= text metrics, wrap ================= */
const cv = document.createElement('canvas').getContext('2d');
const FAM = { sans: 'Helvetica,Arial,"Liberation Sans",sans-serif', serif: '"Times New Roman",Times,"Liberation Serif",serif' };
const tw = (s, f, z) => { cv.font = (f === 'b' || f === 'tb' ? 'bold ' : f === 'i' ? 'italic ' : '') + '100px ' + (f === 'tb' ? FAM.serif : FAM.sans); return cv.measureText(String(s)).width / 100 * z; };
const fitZ = (s, w, z, f = 'r', min = 4.5) => { const x = tw(s, f, z); return x <= w || x === 0 ? z : Math.max(min, z * w / x); };
function wrapTxt(s, f, z, w) {
  const out = []; let cur = '';
  String(s).split(/\s+/).filter(Boolean).forEach(word => { const t = cur ? cur + ' ' + word : word; if (!cur || tw(t, f, z) <= w) cur = t; else { out.push(cur); cur = word; } });
  if (cur) out.push(cur); return out;
}

/* ================= letterhead (settings) ================= */
const LH0 = { d1: 'Conrado M. Mercado, M.D., FPCP', d1s: 'Diplomate in Internal Medicine', d2: 'Rouselle Quiambao-Mercado, M.D., FPPS', d2s: 'Diplomate in Pediatrics',
  left: 'Lingap General Hospital\nOPD Department\nMon & Fri 9:00 AM – 12:00 PM; Wed 12–2 PM\n0964-909-5503\nVL Makabali Room 131\nWednesday 8:00 AM – 10:00 AM\n0922-632-8482',
  right: 'Hospital Affiliations\nLingap General Hospital\nGreen City Medical Center\nVL Makabali Hospital\nMother Teresa of Calcutta Hospital\nMt. Carmel Medical Center\nJose B. Lingad Memorial General Hospital',
  sig: 'Conrado M. Mercado, M.D., FPCP', lic: '0089793', ptr: '0265960', lic2: '' };
const LH = () => ({ ...LH0, ...(S.settings.lh || {}) });
const lines = s => String(s || '').split('\n').map(x => x.trim()).filter(Boolean);
const signers = () => { const lh = LH(); return [
  { sigName: String(lh.sig || lh.d1 || '').toUpperCase(), sigSpec: 'Internal Medicine', sigPrc: 'PRC Lic. No. ' + (lh.lic || '') },
  { sigName: String(lh.d2 || '').toUpperCase(), sigSpec: 'Pediatrics', sigPrc: 'PRC Lic. No.: ' + (lh.lic2 || '____________________') }]; };

/* ================= page layouts =================
   Each returns { T: text ops, Ln: line ops, B: checkboxes, F: typed fields } in PDF points, y measured upward.
   Ops with lh:1 are "stock" items (letterhead / printed pad): skipped in Pre-printed stock mode. */
const G = { top: 78, hh: 6, rh: 10.2, cx: [10, 78, 92, 106, 120, 138] }, NROWS = 10, TROWS = 40;   // 10 lines a page, up to 4 pages
const rowTop = i => G.top + G.hh + G.rh * i;

function rxLayout(pg = st.page || 0) {
  const o = pg * NROWS, np = pagesUsed();
  const T = [], Ln = [], F = [], lh = LH();
  const t = (x, y, s, f, z, a, maxW) => { if (s === '' || s == null) return; z = maxW ? fitZ(s, mmx(maxW), z, f, 5) : z; T.push({ x: mmx(x), y: Yd(y), s, f, z, c: BLACK, a: a || 'l', lh: 1 }); };
  const l = (x1, y1, x2, y2, w) => Ln.push({ x1: mmx(x1), y1: Yd(y1), x2: mmx(x2), y2: Yd(y2), w: w * PTMM, c: '#111111', lh: 1 });
  t(74, 14, lh.d1, 'tb', 12.5, 'm', 128); t(74, 18.3, lh.d1s, 'b', 6.5, 'm', 128);
  if (lh.d2) { t(74, 26.6, lh.d2, 'tb', 12.5, 'm', 128); t(74, 30.9, lh.d2s, 'b', 6.5, 'm', 128); }
  lines(lh.left).slice(0, 8).forEach((s, i) => t(10, 38 + i * 2.9, s, 'b', 6.3, 'l', 66));
  lines(lh.right).slice(0, 8).forEach((s, i) => t(80, 38 + i * 2.9, s, 'b', 6.3, 'l', 58));
  t(10, 64, 'Name', 'b', 7); l(24, 64.8, 100, 64.8, .2); t(106, 64, 'Date', 'b', 7); l(115, 64.8, 138, 64.8, .2);
  t(10, 72.6, 'Address', 'b', 7); l(24, 73.4, 100, 73.4, .2); t(106, 72.6, 'Age', 'b', 7); l(114, 73.4, 124, 73.4, .2); t(126.5, 72.6, 'Sex', 'b', 7); l(133.5, 73.4, 138, 73.4, .2);
  const x0 = G.cx[0], x1 = G.cx[5], yb = rowTop(NROWS);
  l(x0, G.top, x1, G.top, .35); l(x0, yb, x1, yb, .35); l(x0, G.top, x0, yb, .35); l(x1, G.top, x1, yb, .35); l(x0, G.top + G.hh, x1, G.top + G.hh, .3);
  for (let i = 0; i < NROWS - 1; i++) l(x0, rowTop(i) + G.rh, x1, rowTop(i) + G.rh, .2);
  for (let c = 1; c <= 4; c++) l(G.cx[c], G.top, G.cx[c], yb, .25);
  ['Medications', 'Breakfast', 'Lunch', 'Dinner', 'Amount'].forEach((h, c) => t((G.cx[c] + G.cx[c + 1]) / 2, G.top + 4.1, h, 'b', 6.5, 'm'));
  for (let i = 0; i < NROWS; i++) t(o + i > 8 ? 10.3 : 10.6, rowTop(i) + 4.4, (o + i + 1) + '.', 'b', 7.2);
  if (np > 1) T.push({ x: mmx(138) - tw(`Page ${pg + 1} of ${np}`, 'b', 7), y: Yd(8), s: `Page ${pg + 1} of ${np}`, f: 'b', z: 7, c: BLACK, a: 'l' });
  t(10, 191.6, 'Follow-up on:', 'b', 7); l(31, 192.4, 80, 192.4, .2); l(88, 192.4, 138, 192.4, .25);
  t(113, 196.5, lh.sig, 'b', 7, 'm', 56); t(113, 200.6, 'Lic. No. ' + lh.lic, 'b', 7, 'm', 56); t(113, 204.7, 'PTR No. ' + lh.ptr, 'b', 7, 'm', 56);
  const f = (id, x, w, yb2, z, o = {}) => F.push({ id, x: mmx(x), y: Yd(yb2), w: mmx(w), z, ...o });
  f('name', 24.5, 75, 63.6, 9); f('date', 115.5, 22.5, 63.6, 9); f('address', 24.5, 75, 72.2, 9);
  f('age', 114.5, 9.5, 72.2, 9, { c: 1 }); f('sex', 133.8, 4.2, 72.2, 9, { c: 1 }); f('follow', 31.5, 48.5, 191.6, 9);
  for (let i = 0; i < NROWS; i++) {
    const tp = rowTop(i);
    f('r' + (o + i) + 'n', 15.8, 61.6, tp + 4.0, 8.5, { b: 1 });
    f('r' + (o + i) + 's', 15.8, 61.6, tp + 6.9, 6.3, { area: 1, lead: 2.4 * PTMM });
    ['B', 'L', 'D'].forEach((k, j) => f('r' + (o + i) + k, G.cx[j + 1] + .4, G.cx[j + 2] - G.cx[j + 1] - .8, tp + 6.3, 9, { b: 1, c: 1 }));
    f('r' + (o + i) + 'a', G.cx[4] + .4, G.cx[5] - G.cx[4] - .8, tp + 6.3, 9, { b: 1, c: 1 });
  }
  return { key: 'rx', T, Ln, B: [], F };
}

/* ---- certificate / referral (ported from the Clinic Pad; coordinates already in PDF points) ---- */
function ctx(prefix) {
  const T = [], Ln = [], B = [], F = []; let bn = 0;
  const text = (x, y, s, f, z, color, anchor, dyn) => T.push({ x, y, s, f, z, c: color, a: anchor === 'middle' ? 'm' : 'l', dyn });
  const line = (x1, y1, x2, y2, w, color) => Ln.push({ x1, y1, x2, y2, w, c: color });
  function row(y, items, x = L, end = R) {
    for (const it of items) {
      const k = it[0], v = it[1];
      if (k === 't') { text(x, y, v, 'r', FS, BLACK); x += tw(v, 'r', FS) + 3; }
      else if (k === 'b') { x += 2; B.push({ id: it[2] || prefix + (++bn), x, y: y - 1.5, s: 7.5, label: v }); text(x + 11, y, v, 'r', FS, BLACK); x += 11 + tw(v, 'r', FS) + 9; }
      else { const w = v == null ? end - x : v; line(x, y - 2.5, x + w, y - 2.5, .6, LINEC); F.push({ id: it[2], x, y, w, z: FS }); x += w + 4; }
    }
    return x;
  }
  return { T, Ln, B, F, text, line, row };
}
function letterhead(c, title) {
  const { text, line } = c, lh = LH(), t0 = c.T.length, l0 = c.Ln.length;
  text(W / 2, 574, lh.d1 || '', 'b', 13.5, INK, 'middle'); text(W / 2, 563, lh.d1s || '', 'b', 7.5, INK, 'middle');
  if (lh.d2) { text(W / 2, 546, lh.d2, 'b', 13.5, INK, 'middle'); text(W / 2, 535, lh.d2s || '', 'b', 7.5, INK, 'middle'); }
  const left = String(lh.left || '').split('\n'), right = String(lh.right || '').split('\n');
  const rx = R - Math.max(0, ...right.map(s => tw(s, 'b', 6.8)));
  for (let i = 0; i < Math.max(left.length, right.length); i++) { const yy = 516 - i * 9; text(L, yy, left[i] || '', 'b', 6.8, INK); text(rx, yy, right[i] || '', 'b', 6.8, INK); }
  line(L, 449, R, 449, 1.2, INK); line(L, 446.3, R, 446.3, .4, INK);
  for (let i = t0; i < c.T.length; i++) c.T[i].lh = 1;
  for (let i = l0; i < c.Ln.length; i++) c.Ln[i].lh = 1;
  text(W / 2, 428, title, 'b', 12.5, INK, 'middle');
}
function sigBlock(c, sy) {
  const { text, line } = c, bx = R - 215;
  line(bx, sy + 18, R, sy + 18, .7, BLACK);
  text((bx + R) / 2, sy + 7, '', 'b', 8, BLACK, 'middle', 'sigName'); text((bx + R) / 2, sy - 3, '', 'r', 7.5, BLACK, 'middle', 'sigSpec'); text((bx + R) / 2, sy - 13, '', 'r', 7.5, BLACK, 'middle', 'sigPrc');
}
function footer(c) {
  const { text, line } = c; line(L, 46, R, 46, .4, '#BBBBBB');
  text(W / 2, 37, 'CONFIDENTIAL — contains personal and sensitive personal information (RA 10173, Data Privacy Act of 2012).', 'i', 6, GREY, 'middle');
  text(W / 2, 29, 'Release only to the patient or his/her authorized representative.', 'i', 6, GREY, 'middle');
}
function certLayout() {
  const c = ctx('c'), { text, row } = c; letterhead(c, 'M E D I C A L   C E R T I F I C A T E'); let y = 410;
  row(y, [['t', 'Control No.:'], ['u', 72, 'control_no']]); row(y, [['t', 'Date:'], ['u', 94, 'date']], R - 126);
  y -= 19; text(L, y, 'TO WHOM IT MAY CONCERN:', 'b', FS, BLACK);
  y -= 17; row(y, [['t', 'This is to certify that'], ['u', null, 'name']]);
  y -= 17; row(y, [['u', 30, 'age'], ['t', 'years old,'], ['b', 'Male', 'male'], ['b', 'Female', 'female'], ['t', 'Civil status:'], ['b', 'Single'], ['b', 'Married']]);
  y -= 14; row(y, [['b', 'Widowed'], ['b', 'Separated']], L + 134);
  y -= 14; row(y, [['t', 'residing at'], ['u', null, 'address']]);
  y -= 14; row(y, [['t', 'was'], ['b', 'seen'], ['b', 'examined'], ['b', 'treated'], ['b', 'confined'], ['t', 'at'], ['u', null, 'place']]);
  y -= 14; row(y, [['t', 'on'], ['u', 85, 'date_seen'], ['t', '(date)  until'], ['u', 85, 'date_until'], ['t', '(if confined)']]);
  y -= 18; text(L, y, 'Diagnosis / Clinical impression:', 'b', FS, BLACK);
  y -= 14; row(y, [['u', null, 'diagnosis_1']]); y -= 14; row(y, [['u', null, 'diagnosis_2']]);
  y -= 18; text(L, y, 'Recommendation (check applicable):', 'b', FS, BLACK);
  y -= 15; row(y, [['b', 'Rest / medical leave for'], ['u', 24, 'leave_days'], ['t', 'day(s), from'], ['u', 52, 'leave_from'], ['t', 'to'], ['u', 52, 'leave_to']], L + 4);
  y -= 14; row(y, [['b', 'Fit to resume'], ['b', 'work'], ['b', 'school'], ['t', 'on'], ['u', 70, 'resume_date']], L + 4);
  y -= 14; row(y, [['t', 'Restrictions (if any):'], ['u', null, 'restrictions']], L + 15);
  y -= 14; row(y, [['b', 'Found physically fit for'], ['u', null, 'fit_for']], L + 4);
  y -= 14; row(y, [['b', 'Follow-up on'], ['u', 80, 'followup_date'], ['t', 'or earlier if symptoms persist or worsen.']], L + 4);
  y -= 14; row(y, [['b', 'Others:'], ['u', null, 'others']], L + 4);
  y -= 18; row(y, [['t', 'Issued upon request of the patient / representative for:']]);
  y -= 14; row(y, [['b', 'employment'], ['b', 'school'], ['b', 'sick leave'], ['b', 'insurance / HMO']], L + 4);
  y -= 14; row(y, [['b', 'travel'], ['b', 'others:'], ['u', null, 'purpose_others']], L + 4);
  y -= 14; text(L, y, "Issued for the purpose stated above only. Not valid for medico-legal purposes. Not valid without the physician's original signature.", 'i', 6.5, GREY);
  sigBlock(c, y - 26); footer(c); return { key: 'cert', T: c.T, Ln: c.Ln, B: c.B, F: c.F };
}
function refLayout() {
  const c = ctx('r'), { text, row } = c; letterhead(c, 'R E F E R R A L   F O R M'); let y = 404;
  row(y, [['t', 'Date:'], ['u', 88, 'date']]); row(y, [['t', 'Priority:'], ['b', 'Routine'], ['b', 'Urgent'], ['b', 'Emergency']], 165);
  y -= 26; row(y, [['t', 'To: Dr.'], ['u', null, 'to_dr']]);
  y -= 24; row(y, [['t', 'Specialty / Service:'], ['u', 100, 'specialty'], ['t', 'Hospital / Clinic:'], ['u', null, 'facility']]);
  y -= 32; row(y, [['t', 'Patient:'], ['u', null, 'name']]);
  y -= 24; row(y, [['t', 'Age:'], ['u', 28, 'age'], ['b', 'Male', 'male'], ['b', 'Female', 'female'], ['t', 'Contact no.:'], ['u', null, 'contact']]);
  y -= 24; row(y, [['t', 'Address:'], ['u', null, 'address']]);
  y -= 32; row(y, [['t', 'Working diagnosis:'], ['u', null, 'diagnosis_1']]); y -= 24; row(y, [['u', null, 'diagnosis_2']]);
  y -= 32; row(y, [['t', 'Request:'], ['b', 'Evaluation & recommendations'], ['b', 'Co-management']]);
  y -= 22; row(y, [['b', 'Transfer of care'], ['b', 'Procedure / clearance'], ['b', 'Others:'], ['u', null, 'request_others']], L + 38);
  y -= 32; text(L, y, 'Kindly evaluate and manage. Thank you for your kind attention.', 'r', FS, BLACK);
  sigBlock(c, y - 32); footer(c); return { key: 'ref', T: c.T, Ln: c.Ln, B: c.B, F: c.F };
}
/* Laboratory / imaging request (v1.4.0). The list is a starting set; anything else goes on the free lines. */
const REQ = [['Hematology', ['CBC with platelet', 'Blood typing', 'PT / INR', 'aPTT', 'ESR', 'CRP']], ['Diabetes / lipids', ['FBS', 'HbA1c', 'RBS', 'Lipid profile', 'Urine ACR']], ['Kidney / electrolytes', ['Creatinine', 'BUN', 'Sodium', 'Potassium', 'Calcium', 'Magnesium', 'Phosphorus', 'Uric acid']],
  ['Liver / thyroid', ['SGPT (ALT)', 'SGOT (AST)', 'Alkaline phosphatase', 'Bilirubin, total/direct', 'Albumin', 'TSH', 'Free T4']], ['Urine / stool / micro', ['Urinalysis', 'Urine culture & sens.', 'Fecalysis', 'Fecal occult blood', 'GeneXpert MTB/RIF', 'Blood culture x 2']], ['Cardiac / imaging', ['12-lead ECG', '2D echo with Doppler', 'Treadmill stress test', 'Chest X-ray PA', 'Whole abdomen UTZ', 'KUB UTZ']]];
const REQID = {}; REQ.forEach(([, a]) => a.forEach(x => { REQID[x] = 'q_' + slug(x); }));
const PANELS = { DM: ['FBS', 'HbA1c', 'Lipid profile', 'Creatinine', 'Urine ACR', 'Urinalysis'], Hypertension: ['Creatinine', 'Sodium', 'Potassium', 'FBS', 'Lipid profile', 'Urinalysis', '12-lead ECG'], Preop: ['CBC with platelet', 'Blood typing', 'PT / INR', 'aPTT', 'FBS', 'Creatinine', 'Sodium', 'Potassium', '12-lead ECG', 'Chest X-ray PA'], CKD: ['Creatinine', 'BUN', 'Sodium', 'Potassium', 'Calcium', 'Phosphorus', 'CBC with platelet', 'Urine ACR', 'Urinalysis'] };
function reqLayout() {
  const c = ctx('l'), { text, row } = c; letterhead(c, 'L A B O R A T O R Y  /  I M A G I N G   R E Q U E S T'); let y = 408;
  row(y, [['t', 'Patient:'], ['u', 215, 'name']]); row(y, [['t', 'Date:'], ['u', null, 'date']], R - 96);
  y -= 16; row(y, [['t', 'Age:'], ['u', 28, 'age'], ['b', 'Male', 'male'], ['b', 'Female', 'female'], ['t', 'Diagnosis:'], ['u', null, 'diagnosis_1']]);
  const cw = (R - L) / 3, yy = [y - 24, y - 24, y - 24];
  REQ.forEach(([h, a], k) => { const col = k % 3, x = L + col * cw; let q = yy[col]; text(x, q, h, 'b', FS, INK); a.forEach(v => { q -= 13; row(q, [['b', v, REQID[v]]], x); }); yy[col] = q - 20; });
  y = Math.min(...yy) - 2; row(y, [['t', 'Others:'], ['u', null, 'rq_o1']]); y -= 14; row(y, [['u', null, 'rq_o2']]);
  y -= 14; row(y, [['t', 'Instructions:'], ['u', null, 'rq_ins']]);
  sigBlock(c, Math.min(y - 32, 84)); footer(c); return { key: 'req', T: c.T, Ln: c.Ln, B: c.B, F: c.F };
}
const LAYOUT = { rx: rxLayout, cert: certLayout, ref: refLayout, req: reqLayout }, KINDS = ['rx', 'cert', 'ref', 'req'];
const LABEL = { rx: 'Prescription', cert: 'Medical Certificate', ref: 'Referral', req: 'Lab / Imaging Request' };

/* ================= state (memory only; patient details are never kept outside the saved records) ================= */
const st = { v: {}, k: {}, rows: Array.from({ length: TROWS }, () => ({ m: null })), page: 0, reqId: '', signer: 0, pid: '', sel: 0, rxId: '', certId: '', refId: '', auto: '', issued: '', mounted: false, sheets: {}, dev: null };
let pick = { rx: true, cert: false, ref: false, req: false };
const pagesUsed = () => { let k = -1; for (let i = 0; i < TROWS; i++) if ((st.v['r' + i + 'n'] || '').trim()) k = i; return Math.max(1, Math.ceil((k + 1) / NROWS)); };
try { Object.assign(pick, JSON.parse(localStorage.getItem('emr:pick') || '{}')); } catch { }
try { st.signer = localStorage.getItem('emr:signer') === '1' ? 1 : 0; } catch { }
const reserved = new Set();
const picked = () => KINDS.filter(k => pick[k]);

/* ---- control numbers ---- */
const CTL = /^(\d{4})-([A-Z]?)(\d{4,})$/;
const devCode = () => (st.dev || 'E').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 1) || 'E';   // default E: the Pad issues the plain numbers (2026-0015...), the built-in certificate issues 2026-E0001... so they cannot clash
function nextControl() {
  const y = new Date().getFullYear(), code = devCode();
  let m = 0;
  const see = c => { const x = CTL.exec(c || ''); if (x && +x[1] === y && x[2] === code) m = Math.max(m, +x[3]); };
  for (const r of S.rec.values()) if (r.type === 'cert') see(r.ctl);     // includes deleted records: numbers are never reused
  reserved.forEach(see);
  return `${y}-${code}${String(m + 1).padStart(4, '0')}`;
}
function refreshControl() { st.auto = nextControl(); st.issued = ''; setValue('control_no', st.auto); }
function claimControl() {
  const cur = st.v.control_no || ''; if (!cur || cur !== st.auto) return null;
  const n = nextControl(); reserved.add(n); setValue('control_no', n); st.auto = ''; st.issued = n; return n;
}
function releaseControl(n) { if (!n) return; reserved.delete(n); if (st.issued === n) refreshControl(); }

/* ================= values <-> DOM ================= */
const holders = {};      // id -> [{ el, f }]
const cbs = {};          // id -> [<g>]
function setValue(id, v, src) {
  st.v[id] = v;
  for (const { el, f } of holders[id] || []) {
    if (el !== src && el.value !== v) el.value = v;
    if (!f.area) el.style.fontSize = fitZ(v, f.w, f.z, f.b ? 'b' : 'r').toFixed(2) + 'px';
  }
  if (id === 'sex') { const s = String(v || '').trim().toUpperCase()[0]; setCheck('male', s === 'M', true); setCheck('female', s === 'F', true); }
  if (/^r\d+[nsBLDa]$/.test(id)) alerts();
}
function setCheck(id, on, quiet) {
  st.k[id] = on;
  if (!quiet && on && id === 'male') setCheck('female', false, true);
  if (!quiet && on && id === 'female') setCheck('male', false, true);
  if (!quiet && (id === 'male' || id === 'female')) { const s = st.k.male ? 'M' : st.k.female ? 'F' : ''; st.v.sex = s; (holders.sex || []).forEach(({ el }) => { el.value = s; }); }
  for (const g of cbs[id] || []) { g.querySelector('.tick').style.display = on ? '' : 'none'; g.setAttribute('aria-checked', on); }
}

/* ================= sheet rendering (SVG paper + typed fields) ================= */
const escx = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function renderSheet(kind) {
  const host = document.getElementById('sh-' + kind); if (!host) return;
  const lay = LAYOUT[kind](), SG = signers()[st.signer] || signers()[0];
  if (kind === 'rx') pageBar();
  for (const id in holders) holders[id] = holders[id].filter(h => !host.contains(h.el));   // drop the old fields before clearing
  for (const id in cbs) cbs[id] = cbs[id].filter(g => !host.contains(g));
  host.innerHTML = '';
  const holder = document.createElement('div'), sheet = document.createElement('div');
  holder.className = 'shold'; sheet.className = 'cfsheet';
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">`;
  for (const l of lay.Ln) svg += `<line x1="${l.x1}" y1="${H - l.y1}" x2="${l.x2}" y2="${H - l.y2}" stroke="${l.c}" stroke-width="${l.w}"/>`;
  for (const t of lay.T) {
    const s = t.dyn ? SG[t.dyn] : t.s, fam = t.f === 'tb' ? FAM.serif : FAM.sans;
    svg += `<text x="${t.x}" y="${H - t.y}" font-size="${t.z}" fill="${t.c}" text-anchor="${t.a === 'm' ? 'middle' : 'start'}" font-family='${fam}'${t.f === 'b' || t.f === 'tb' ? ' font-weight="bold"' : ''}${t.f === 'i' ? ' font-style="italic"' : ''} xml:space="preserve">${escx(s)}</text>`;
  }
  for (const b of lay.B) {
    const top = H - b.y - b.s;
    svg += `<g class="cb" data-id="${b.id}" role="checkbox" aria-checked="false" aria-label="${escx(b.label)}"><rect x="${b.x - 3}" y="${top - 3}" width="${b.s + 6}" height="${b.s + 6}" fill="transparent"/><rect x="${b.x}" y="${top}" width="${b.s}" height="${b.s}" fill="#fff" stroke="#000" stroke-width=".7"/><polyline class="tick" points="${b.x + 1.4},${top + b.s - 3.6} ${b.x + 3},${top + b.s - 1.8} ${b.x + 6.2},${top + b.s - 6}" fill="none" stroke="#000" stroke-width="1" style="display:none"/></g>`;
  }
  sheet.innerHTML = svg + '</svg>';
  const order = [];
  for (const f of lay.F) {
    const area = !!f.area, el = document.createElement(area ? 'textarea' : 'input');
    if (!area) { el.type = 'text'; el.maxLength = 200; } else { el.rows = 2; el.maxLength = 160; }
    el.autocomplete = 'off'; el.spellcheck = false; el.dataset.id = f.id; el.setAttribute('aria-label', fieldLabel(f.id));
    const h = area ? f.lead * 2.2 : f.z * 1.5, top = area ? H - f.y - f.z * 0.95 : H - f.y - f.z * 1.1;
    el.style.cssText = `left:${f.x}px;top:${top}px;width:${f.w}px;height:${h}px;font-size:${f.z}px;line-height:${area ? f.lead + 'px' : h + 'px'};${f.b ? 'font-weight:700;' : ''}${f.c ? 'text-align:center;' : ''}`;
    el.addEventListener('input', () => { setValue(f.id, el.value, el); if (/^r\d+[nsBLDa]$/.test(f.id)) onRowEdit(f.id, el); });
    el.addEventListener('focus', () => { const m = /^r(\d+)/.exec(f.id); if (m) selectRow(+m[1]); });
    if (/^r\d+n$/.test(f.id)) {
      const i = +/^r(\d+)/.exec(f.id)[1];
      el.addEventListener('focus', () => { if (!st.rows[i].name) openSuggest(i, el); });
      el.addEventListener('input', () => openSuggest(i, el));
      el.addEventListener('keydown', e => ddKey(e, i));
      el.addEventListener('blur', () => settleLine(i, el));
      el.addEventListener('blur', () => setTimeout(() => { const x = document.activeElement; if (x !== el && !/^r\d+n$/.test(x?.dataset?.id || '')) closeDD(); }, 160));
    } else if (!area) {
      el.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); const k = order.indexOf(el); (order[k + 1] || el).focus(); } });
    }
    sheet.appendChild(el); if (!area) order.push(el);
    (holders[f.id] = holders[f.id] || []).push({ el, f });
  }
  sheet.querySelectorAll('.cb').forEach(g => { g.addEventListener('click', () => setCheck(g.dataset.id, !st.k[g.dataset.id])); (cbs[g.dataset.id] = cbs[g.dataset.id] || []).push(g); });
  holder.appendChild(sheet); host.appendChild(holder); host._holder = holder; host._sheet = sheet;
  lay.F.forEach(f => { const v = st.v[f.id]; if (v) setValue(f.id, v); });
  lay.B.forEach(b => setCheck(b.id, !!st.k[b.id], true));
  scaleSheets();
}
const fieldLabel = id => { const m = /^r(\d+)([nsBLDa])$/.exec(id); if (m) return { n: 'Medication', s: 'Generic name', B: 'Breakfast', L: 'Lunch', D: 'Dinner', a: 'Amount' }[m[2]] + ' ' + (+m[1] + 1); return id.replace(/_/g, ' '); };
function scaleSheets() {
  $$('.shwrap').forEach(w => {
    const host = w.querySelector('[id^=sh-]'); if (!host || !host._sheet) return;
    const av = w.clientWidth || W, s = Math.min(av / W, 1.6);
    host._sheet.style.transform = `scale(${s})`; host._holder.style.width = (W * s) + 'px'; host._holder.style.height = (H * s) + 'px';
  });
}
addEventListener('resize', () => scaleSheets());

/* ================= Rx rows ================= */
const MEAL_OPTS = [['B', 'Breakfast'], ['L', 'Lunch'], ['D', 'Dinner'], ['BD', 'Breakfast + dinner'], ['BL', 'Breakfast + lunch'], ['LD', 'Lunch + dinner'], ['BLD', 'All three meals'], ['Q6', 'Every 6 hours'], ['Q8', 'Every 8 hours'], ['Q12', 'Every 12 hours'], ['-', 'As needed'], ['WK', 'Once a week']];
const MEAL_TXT = { B: 'once daily (breakfast)', L: 'once daily (lunch)', D: 'once daily (dinner)', BD: 'twice daily', BL: 'breakfast and lunch', LD: 'lunch and dinner', BLD: 'three times daily', Q6: 'every 6 hours', Q8: 'every 8 hours', Q12: 'every 12 hours', '-': 'as needed', WK: 'once weekly' };
const cellsFor = m => /^[BLD]+$/.test(m) ? m.split('') : [];
const dpd = m => /^[BLD]+$/.test(m) ? m.length : m === 'Q6' ? 4 : m === 'Q8' ? 3 : m === 'Q12' ? 2 : m === 'WK' ? 1 / 7 : 0;
const fmtQty = q => { if (q == null || q === '') return ''; const w = Math.floor(q), f = q - w; const fr = Math.abs(f - .5) < 1e-6 ? '½' : Math.abs(f - .25) < 1e-6 ? '¼' : ''; return fr ? (w ? w : '') + fr : String(q); };
const fixedOff = (it, m) => it.cls === 'Added' && (m.own || m.days !== it.days);   // a remembered amount holds only for the remembered directions
const UNITF = /^(?:tab|cap|sachet|nebule|puff|mL)$/;
function genRow(i) {
  const r = st.rows[i], m = r.m; if (!m) return;
  const it = byId[m.id]; if (!it) return;
  const s = it.strengths[m.si] || it.strengths[0], cells = cellsFor(m.meals), q = fmtQty(m.qty);
  st.rows[i].gen = (it.gen + ' ' + sdisp(it, s)).trim();
  setValue('r' + i + 'n', st.rows[i].gen);
  ['B', 'L', 'D'].forEach(k => setValue('r' + i + k, cells.includes(k) ? q : ''));
  const d = dpd(m.meals); let amt = '';
  if (/^INH:/.test(it.amt)) { const n = Math.max(1, Math.ceil((m.qty || 1) * d * m.days / (+it.amt.slice(4) || 120) - 1e-9)); amt = n + (n > 1 ? ' inhalers' : ' inhaler'); }
  else if (it.amt && !fixedOff(it, m)) amt = it.amt;
  else if (d && m.qty && m.days) amt = '#' + (m.meals === 'WK' ? Math.ceil(m.days / 7) * m.qty : Math.ceil(m.qty * d * m.days - 1e-9));
  setValue('r' + i + 'a', amt);
  const how = (m.own || !it.freq ? '' : it.freq + (it.cls === 'Added' && m.days > 1 ? ` x ${m.days} days` : '')) || (cells.length ? '' : [q && UNITF.test(it.form) && MEAL_TXT[m.meals] ? q + ' ' + it.form + (m.qty > 1 && it.form !== 'mL' ? 's' : '') : '', MEAL_TXT[m.meals] || ''].filter(Boolean).join(' '));
  setValue('r' + i + 's', [[it.gname, s.s].filter(Boolean).join(' '), how, m.timing].filter(Boolean).join(' · '));
  st.rows[i].name = st.v['r' + i + 'n'];
  if (st.sel === i) syncTools();
}
/* The saved dose of a listed medicine (your usual, else the list), with whatever was said or typed taking its place. */
function rxFor(e, mods = {}) {
  const it = e.it, u = usual()[it.id] || {}, base = e.st.meals || u.meals || (noDose(it) ? '' : it.meals), meals = mods.meals || base;
  const qty = mods.qty != null ? mods.qty : it.qty == null ? null : (u.qty != null ? u.qty : it.qty), d = dpd(meals);
  let days = mods.days != null ? mods.days : mods.amt && d && qty ? Math.ceil(mods.amt / (d * qty) - 1e-9) : (u.days && !isMaint(it) ? u.days : effDays(it));
  const own = !!mods.meals && mods.meals !== it.meals;   // a stated frequency replaces timing or directions written for the saved one
  const timing = mods.timing || (own && /bedtime|morning|breakfast|lunch|dinner/.test(it.timing) ? '' : it.timing);
  return { id: it.id, si: e.si, meals, qty, days, timing, ...(mods.meals && it.freq ? { own: true } : {}) };
}
function fillRow(i, e, mods = {}) {
  const raw = st.rows[i].raw; st.rows[i] = { m: rxFor(e, mods), raw, saved: !(mods.meals && (mods.days != null || mods.amt)) };
  genRow(i); if (mods.amt) setValue('r' + i + 'a', '#' + mods.amt);
  selectRow(i);
  const el = (holders['r' + i + 'n'] || [])[0]?.el; if (el) el.value = st.v['r' + i + 'n'];
}
function onRowEdit(id, el) {
  const i = +/^r(\d+)/.exec(id)[1]; st.rows[i].name = st.v['r' + i + 'n'] || '';
  // retyping the name of a formulary line turns it into a free-text line, so tool changes cannot overwrite it with the old drug
  if (id === 'r' + i + 'n' && st.rows[i].m && st.v[id] !== st.rows[i].gen) {
    const first = x => norm(x).split(/[^a-z0-9]+/).filter(Boolean)[0] || '', other = first(st.v[id]) !== first(st.rows[i].gen);
    st.rows[i].m = null;
    if (other) ['s', 'B', 'L', 'D', 'a'].forEach(k => setValue('r' + i + k, ''));   // a different drug: do not leave the old drug's generic name and dose behind
    if (st.sel === i) syncTools();
  }
}
function pageBar() {
  const b = document.getElementById('pw-pages'); if (!b) return; const n = Math.max(pagesUsed(), (st.page || 0) + 1);
  b.innerHTML = Array.from({ length: n }, (_, k) => `<button type="button" class="segb" data-act="pw-page" data-n="${k}" aria-pressed="${k === (st.page || 0)}">Page ${k + 1}</button>`).join('') + (n < TROWS / NROWS ? `<button type="button" class="segb" data-act="pw-page" data-n="${n}">+ Page</button>` : '');
}
function goPage(k) { if (k === (st.page || 0)) return; st.page = k; renderSheet('rx'); }
function clearRow(i) { st.rows[i] = { m: null }; ['n', 's', 'B', 'L', 'D', 'a'].forEach(k => setValue('r' + i + k, '')); syncTools(); alerts(); }
function firstEmpty() { const i = st.rows.findIndex((r, k) => !(st.v['r' + k + 'n'] || '').trim()); return i < 0 ? st.sel : i; }
const freeRow = () => { const i = firstEmpty(); return (st.v['r' + i + 'n'] || '').trim() ? -1 : i; };
function selectRow(i) { st.sel = i; goPage(Math.floor(i / NROWS)); syncTools(); }
function syncTools() {
  const box = document.getElementById('pw-tools'); if (!box) return;
  const i = st.sel, m = st.rows[i]?.m, it = m && byId[m.id];
  box.querySelector('#pw-linelabel').textContent = `Line ${i + 1}` + (st.v['r' + i + 'n'] ? ': ' + st.v['r' + i + 'n'] : '');
  box.querySelector('#pw-tbody').hidden = !m;
  box.querySelector('#pw-empty').hidden = !!m;
  if (m) { box.querySelector('#pw-meals').value = m.meals; box.querySelector('#pw-qty').value = m.qty == null ? '' : m.qty; box.querySelector('#pw-days').value = m.days; box.querySelector('#pw-timing').value = m.timing || ''; }
  const fl = box.querySelector('#pw-flag'); fl.textContent = it && it.flag && FLAGS[it.flag] ? FLAGS[it.flag] : ''; fl.hidden = !(it && it.flag && FLAGS[it.flag]);
}
function toolChange() {
  const m = st.rows[st.sel]?.m; if (!m) return;
  const g = id => document.getElementById(id), q = g('pw-qty').value.trim();
  if (g('pw-meals').value !== m.meals && byId[m.id]?.freq) m.own = true;
  m.meals = g('pw-meals').value; m.qty = q === '' ? null : (parseFloat(q.replace('½', '.5')) || m.qty); m.days = Math.max(0, parseInt(g('pw-days').value, 10) || 0); m.timing = g('pw-timing').value.trim();
  genRow(st.sel);
}

/* ---- suggestions ---- */
let dd = null, ddRow = -1, ddHit = [], ddSel = 0;
function closeDD() { if (dd) dd.hidden = true; ddRow = -1; }
function openSuggest(i, el) {
  const r = resolve(el.value), q = parseQuery(el.value), plain = r.e ? [r.e] : r.c;
  ddHit = plain && plain.length ? plain.slice(0, 8).map(e => ({ e })) : search(q.toks, 8); ddRow = i; ddSel = 0; ddMods = plain && plain.length ? r.mods : q.mods;
  if (!dd) { dd = document.createElement('div'); dd.id = 'pdd'; dd.className = 'pdd'; dd.setAttribute('role', 'listbox'); document.body.appendChild(dd); }
  if (!ddHit.length) { closeDD(); return; }
  ddEl = el; placeDD(); paintDD(); dd.hidden = false;
}
let ddEl = null;
function placeDD() {
  const r = ddEl.getBoundingClientRect();
  dd.style.left = Math.max(6, Math.min(r.left, innerWidth - 320)) + 'px'; dd.style.top = (r.bottom + 2) + 'px'; dd.style.width = Math.min(320, innerWidth - 12) + 'px';
}
let ddMods = {};
function paintDD() {
  dd.innerHTML = ddHit.map((h, k) => { const it = h.e.it, u = usual()[it.id];
    return `<div class="opt" role="option" aria-selected="${k === ddSel}" data-k="${k}"><b>${escx(it.gen)}</b> <span class="mut">${escx(sdisp(it, h.e.st))} ${escx(it.form)}</span>${u && u.n ? ' <span class="badge">used</span>' : ''}${it.flag ? ' <span class="badge red">check</span>' : ''}<div class="mut sm">${escx(it.gname)}${it.gname ? ' · ' : ''}${escx(doseTxt(h.e, ddMods))}</div></div>`; }).join('');
  dd.querySelectorAll('.opt').forEach(o => o.addEventListener('pointerdown', e => { e.preventDefault(); chooseHit(+o.dataset.k); }));
}
function chooseHit(k) { const h = ddHit[k]; if (!h) return; const i = ddRow; closeDD(); fillRow(i, h.e, ddMods); (holders['r' + i + 'B'] || [])[0]?.el.focus(); }
function ddKey(e, i) {
  if (!dd || dd.hidden || ddRow !== i) { if (e.key === 'Enter') { e.preventDefault(); const nx = (holders['r' + i + 'B'] || [])[0]; nx?.el.focus(); } return; }
  if (e.key === 'ArrowDown') { e.preventDefault(); ddSel = Math.min(ddHit.length - 1, ddSel + 1); paintDD(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); ddSel = Math.max(0, ddSel - 1); paintDD(); }
  else if (e.key === 'Enter' || e.key === 'Tab') { if (e.key === 'Enter') e.preventDefault(); chooseHit(ddSel); }
  else if (e.key === 'Escape') closeDD();
}
addEventListener('scroll', e => {   // follow the field: the iPad keyboard scrolls the page while you type
  if (!dd || dd.hidden || e.target === dd) return;
  const r = ddEl && ddEl.isConnected && ddEl.getBoundingClientRect(); if (!r || (document.activeElement !== ddEl && (r.bottom < 0 || r.top > innerHeight))) closeDD(); else placeDD();   // never closes under the finger while you type
}, true);

/* ---- tiles, quick fill, allergy check ---- */
function tiles() {
  const top = formulary().filter(e => e.si === 0).map(e => ({ e, sc: e.it.pop * 2 + (usual()[e.it.id]?.n || 0) * 3 })).sort((a, b) => b.sc - a.sc).slice(0, 8);
  return top.map(({ e }) => `<button class="tile" type="button" data-act="pw-tile" data-id="${e.it.id}"><b>${escx(e.it.gen)}</b><span>${escx(e.it.gname || e.it.cls)}</span></button>`).join('');
}
/* ---- v1.4.1: reading a typed or dictated medicine ----
   A drug name alone takes your saved dose, frequency and amount; anything stated replaces the saved value.
   - more than one preparation, a generic name only, or a name that only sounds alike: you choose, nothing is picked for you;
   - a stated strength is never changed: if it is not in your list the line stays as typed;
   - directions this cannot read (every other day, tapering, different doses per meal) also keep the line as typed. */
const NUMW = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fourteen: 14, fifteen: 15, sixteen: 16, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const NW = Object.keys(NUMW).sort((a, b) => b.length - a.length).join('|');
function numWords(t) {
  const small = '(?:' + NW + ')(?:[\\s-]+(?:one|two|three|four|five|six|seven|eight|nine)\\b)?', val = x => x.split(/[\s-]+/).reduce((a, w) => a + (NUMW[w] || 0), 0);
  return t.replace(new RegExp('\\b(?:(' + NW + '|a|\\d)\\s+hundred(?:\\s+(?:and\\s+)?(' + small + '))?|(' + small + '))\\b', 'g'), (m, h, r, s) => h ? String((h === 'a' ? 1 : NUMW[h] || +h) * 100 + (r ? val(r) : 0)) : /^\w+[\s-]+\w+$/.test(s) && NUMW[s.split(/[\s-]+/)[0]] < 20 ? s.split(/[\s-]+/).map(w => NUMW[w]).join(' ') : String(val(s)));
}
const FILL = new Set('take give start add prescribe rx tx po sig please then next also and for a an the of at to in per by mouth orally tablet tablets tab tabs capsule capsules cap caps sachet sachets nebule nebules puff puffs unit units dose doses mdi'.split(' '));
const WEAK = new Set('sodium potassium calcium magnesium vitamin vitamins multivitamins minerals iron zinc acid acids fish oil extra strains blend probiotic probiotics powder adult nutritional diabetes for device inhaler dry essential amino alpha with'.split(' '));
const MASS = { mcg: 1, ug: 1, mg: 1000, g: 1e6 };
/* strengths as comparable numbers; "/2 mL" or "/mL" after a dose is the volume, not a strength */
function strengths(t) {
  const x = norm(t).replace(/(\d),(?=\d{3}\b)/g, '$1').replace(/\/\s*\d*(?:\.\d+)?\s*ml\b/g, ''), out = [...x.matchAll(/(\d+(?:\.\d+)?)\s*(mcg|ug|mg|g|iu|ml|meq|%)?(?![a-z0-9])/g)].map(m => ({ v: +m[1], u: m[2] || '' }));
  for (let i = out.length - 2; i >= 0; i--) if (!out[i].u) out[i].u = out[i + 1].u;
  return out;
}
function sameStrength(a, b) {
  if (a.length !== b.length) return false;
  const u = a.every(x => x.u) && b.every(x => x.u), k = l => l.map(x => u ? (MASS[x.u] ? x.v * MASS[x.u] : x.v + x.u) : x.v).map(String).sort().join();
  return k(a) === k(b);
}
function readRx(raw) {
  const mods = {}, freq = []; let bad = false, m;
  let s = ' ' + norm(raw).replace(/µ/g, 'u').replace(/½/g, ' 1/2 ').replace(/¼/g, ' 1/4 ').replace(/(\d),(?=\d{3}\b)/g, '$1') + ' ';
  s = s.replace(/\b(o|b|t|q|h|p)\.\s?(i\.\s?d|d|s|r\.\s?n|o)\b\.?/g, x => x.replace(/[^a-z]/g, ''));
  s = numWords(s).replace(/(\d)\s+point\s+(\d)/g, '$1.$2').replace(/\bmilligrams?\b/g, 'mg').replace(/\bmicrograms?\b/g, 'mcg').replace(/\bgrams?\b/g, 'g').replace(/\bmillilit(?:er|re)s?\b/g, 'ml')
    .replace(/\b1\s+and\s+(?:a\s+|1\s+)?(?:half|1\/2)\b/g, '1.5').replace(/\bhalf\s+(?:a\s+|of\s+a\s+)?(?=tab|cap|sachet)/g, '1/2 ').replace(/[.,;:](?=\s|$)/g, ' ').replace(/[()]/g, ' ');
  const eat = (re, f) => { let hit = false; s = s.replace(re, (...x) => { hit = true; if (f) f(x); return ' '; }); return hit; };
  if (eat(/#\s*(\d+)\b/, x => { mods.amt = +x[1]; })) { /* stated number of tablets */ }
  // doses written per meal: "1 breakfast, 1 dinner"
  const per = [...s.matchAll(/(\d+(?:\.\d+)?(?:\/\d)?)\s+(?:tabs?\s+|caps?\s+|tablets?\s+|capsules?\s+)?(?:at\s+|in\s+the\s+)?(breakfast|lunch|dinner)\b/g)];
  const qn = x => x === '1/2' ? .5 : x === '1/4' ? .25 : parseFloat(x);
  if (per.length && per.every(x => qn(x[1]) <= 6)) { const q = per.map(x => qn(x[1])); if (q.some(x => x !== q[0])) bad = true; mods.qty = q[0]; freq.push(['B', 'L', 'D'].filter(k => per.some(x => x[2][0].toUpperCase() === k)).join('')); per.forEach(x => { s = s.replace(x[0], ' '); }); }
  eat(/\b(before|after|with)\s+(?:a\s+|the\s+)?(meals?|food|eating|breakfast|lunch|dinner|supper)\b/, x => { mods.timing = x[1] + ' ' + (/^(meal|eating)/.test(x[2]) ? 'meals' : x[2]); mods._at = { b: 'B', l: 'L', d: 'D', s: 'D' }[/^(break|lunch|dinner|supper)/.test(x[2]) ? x[2][0] : '']; });
  eat(/\b(?:on\s+an?\s+)?empty\s+stomach\b/, () => { mods.timing = 'on an empty stomach'; });
  eat(/\b(\d+(?:\.\d+)?(?:\/\d)?)\s*(?:tabs?|tablets?|caps?|capsules?|puffs?|sachets?|nebules?)\b/, x => { mods.qty = qn(x[1]); });
  const F = (re, v, t) => eat(re, () => { freq.push(v); if (t && !mods.timing) mods.timing = t; });
  F(/\b(?:every\s+|q\s*)6\s*(?:h(?:ours?|rs?)?)?\b|\bqid\b|\b4\s*(?:x|times)\s+(?:(?:a|per)\s+day|daily)\b/, 'Q6'); F(/\b(?:every\s+|q\s*)8\s*(?:h(?:ours?|rs?)?)?\b/, 'Q8'); F(/\b(?:every\s+|q\s*)12\s*(?:h(?:ours?|rs?)?)?\b/, 'Q12');
  F(/\b(?:once\s+(?:a\s+|per\s+)?week(?:ly)?|weekly|every\s+week)\b/, 'WK');
  F(/\b(?:tid|tds|thrice(?:\s+(?:(?:a|per)\s+day|daily))?|3\s*(?:x|times)\s+(?:(?:a|per)\s+day|daily))\b/, 'BLD');
  F(/\b(?:bid|bd|twice(?:\s+(?:(?:a|per)\s+day|daily))?|2\s*(?:x|times)\s+(?:(?:a|per)\s+day|daily))\b/, 'BD');
  F(/\b(?:hs|qhs)\b/, 'D', 'at bedtime'); F(/\b(?:at\s+)?(?:bed\s?time|night)\b|\bnightly\b|\bbefore\s+sleep(?:ing)?\b/, 'D', 'at bedtime');
  F(/\b(?:in\s+the\s+|every\s+)morning\b|\bam\b/, 'B'); F(/\b(?:prn|(?:as|when)\s+needed)\b/, '-');
  F(/\b(?:od|qd|once(?:\s+(?:(?:a|per)\s+day|daily))?|daily|every\s+day|1\s*x\s+a\s+day)\b/, 'od');
  F(/\b(?:at\s+|every\s+)?lunch\b/, 'L'); F(/\b(?:at\s+|every\s+)?breakfast\b/, 'B'); F(/\b(?:at\s+|every\s+)?(?:dinner|supper)\b/, 'D');
  eat(/(?:\bx\s*|×\s*|\bfor\s+)?\b(\d+)\s*(d(?:ays?)?|w(?:eeks?|ks?)?|mos?|months?)\b/, x => { mods.days = +x[1] * (/^w/.test(x[2]) ? 7 : /^m/.test(x[2]) ? 30 : 1); });
  eat(/\bfor\s+a\s+(week|month)\b/, x => { mods.days = x[1] === 'week' ? 7 : 30; });
  let fs = [...new Set(freq)]; if (fs.length > 1) fs = fs.filter(x => x !== 'od');   // "OD HS" is once daily at bedtime
  if (fs.length > 1 && fs.every(x => /^[BLD]$/.test(x))) fs = [['B', 'L', 'D'].filter(k => fs.includes(k)).join('')];
  if (fs.length > 1) bad = true; else if (fs.length) mods.meals = fs[0] === 'od' ? mods._at || 'B' : fs[0]; else if (mods._at) mods.meals = mods._at;
  delete mods._at;
  // what is left: strengths and the drug name
  const nm_ = s.replace(/(\d+(?:\.\d+)?)\s*(mcg|ug|mg|g|iu|ml|meq|%)(?![a-z0-9])/g, '$1$2 '), bare = nm_.trim().split(/\s+/);
  let last = bare.filter(x => /^\d+(?:\.\d+)?$/.test(x)); if (bare.filter(x => /^\d/.test(x)).length > 1 && last.length && +last[last.length - 1] <= 3 && mods.qty == null) { const k = bare.lastIndexOf(last[last.length - 1]); mods.qty = +bare[k]; bare.splice(k, 1); }
  const rest = bare.join(' '), num = strengths(rest.replace(/[a-z]+\d+[a-z]*/g, ' ').replace(/([a-z])-(\d)/g, '$1 $2'));
  const words = rest.replace(/(\d),(?=\d{3})/g, '$1').split(/[^a-z0-9.]+/).filter(w => w && !/^\d+(?:\.\d+)?(?:mcg|ug|mg|g|iu|ml|meq)?$/.test(w) && !/^(?:ml|mg|mcg|ug|g|iu)$/.test(w) && !FILL.has(w));
  return { mods, words, num, bad };
}
const lev = (a, b) => { let p = Array.from({ length: b.length + 1 }, (_, j) => j); for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; } return p[b.length]; };
const phon = x => x.replace(/[^a-z0-9]/g, '').replace(/ph/g, 'f').replace(/c?z/g, 's').replace(/[ckq]+/g, 'k').replace(/[vb]/g, 'b').replace(/y/g, 'i').replace(/(.)\1+/g, '$1');
let nmKey = null;
function named() {   // brand and generic words of each entry, made once per list
  const F_ = formulary(); if (nmKey === F_) return F_; nmKey = F_;
  F_.forEach(e => { e.bw = norm(e.it.gen).split(/[^a-z0-9.]+/).filter(w => w && !/^\d+(?:\.\d+)?(?:mcg|ug|mg|g)?$/.test(w) && !/^(?:mg|mcg|ug|g)$/.test(w)); e.bj = e.bw.join(''); e.gn = norm(e.it.gname).split(/[^a-z0-9]+/).filter(Boolean); e.sn = strengths(e.st.s || e.it.gen.replace(/[A-Za-z]+\d+[A-Za-z]*/g, ' ')); });
  return F_;
}
/* { e } one preparation · { c } choose among these · { typed } leave as written. mods = what was stated. */
function resolve(raw) {
  const { mods, words, num, bad } = readRx(raw), F_ = named(), j = words.join('');
  if (!words.length || bad) return { typed: true, mods, known: false };
  let brand = F_.filter(e => e.bj === j || (e.bw[0] === words[0] && words.every(w => e.bw.includes(w) || e.gn.includes(w))) || (e.gn.includes(words[0]) && words.includes(e.bw[0]) && words.every(w => e.bw.includes(w) || e.gn.includes(w))));
  let c = brand, generic = false, fuzzy = false;
  if (!c.length && words.some(w => w.length >= 5 && !WEAK.has(w))) { c = F_.filter(e => words.every(w => e.gn.includes(w))).sort((a, b) => a.gn.length - b.gn.length); generic = c.length > 0; }
  if (!c.length && j.length >= 4 && !words.some(w => CLIN.GEN.includes(w))) {   // sounds like one in your list: offered, never written by itself
    const p = phon(j), sc = e => Math.min(...[e.bj, e.bw[0]].map(b => { const q = phon(b); return q.length < 4 ? 9 : lev(p, q); })), lim = p.length >= 7 ? 2 : 1;
    c = F_.map(e => ({ e, d: sc(e) })).filter(x => x.d <= lim).sort((a, b) => a.d - b.d).map(x => x.e); fuzzy = c.length > 0;
  }
  if (!c.length) return { typed: true, mods };
  if (num.length) { c = c.filter(e => sameStrength(num, e.sn)); if (!c.length) return { typed: true, mods, strength: true }; }
  return c.length === 1 && !generic && !fuzzy ? { e: c[0], mods } : { c: c.slice(0, 10), mods, generic, fuzzy };
}
/* Several medicines said in one go: split at commas, "then", and wherever another drug name begins. Directions stay with their drug. */
function splitPlan(text) {
  const F_ = named(), bh = new Set(F_.flatMap(e => [e.bw[0], e.bj]).filter(w => w && w.length >= 4)), gh = new Set(F_.map(e => e.gn[0]).filter(w => w && w.length >= 5 && !WEAK.has(w)));
  const key = w => norm(w).replace(/[^a-z0-9]/g, ''), first = w => norm(w).split(/[^a-z0-9]+/).filter(Boolean)[0] || '';
  const kind = w => bh.has(key(w)) || bh.has(first(w)) ? 'b' : gh.has(first(w)) ? 'g' : CLIN.GEN.includes(first(w)) ? 'x' : '';
  const kin = (a, b) => { const A = first(a), B = first(b); return A === B || F_.some(e => (e.bw.includes(A) || e.gn.includes(A)) && (e.bw.includes(B) || e.gn.includes(B))); }, out = [];
  String(text).split('\n').forEach(line => {
    const own = out.length;
    line.replace(/\b([obthqp])\.\s?(i\.\s?d|d|s|r\.\s?n|o)\b\.?/gi, x => x.replace(/[^a-z]/gi, '')).split(/[;]|,(?!\d{3}\b)|\.(?=\s|$)|\b(?:then|next|also)\b/i).map(x => x.trim()).filter(Boolean).forEach(ch => {
      const parts = []; let cur = [], head = '';
      ch.split(/\s+/).forEach(w => {
        const k = kind(w), pv = cur[cur.length - 1] || '';
        if (k && head && (!kin(head, w) || (k !== 'b' && kind(head) !== 'b' && /\d/.test(cur.join(' ')))) && !/^(?:\+|\/|with|plus)$/i.test(pv) && !/[+/]$/.test(pv) && (k === 'b' || (!/^and$/i.test(pv) && (k === 'g' || /\d/.test(cur.join(' ')))))) { if (/^and$/i.test(pv)) cur.pop(); parts.push(cur.join(' ')); cur = []; head = ''; }
        if (k && !head) head = w; cur.push(w);
      });
      if (cur.length) parts.push(cur.join(' '));
      const w0 = parts[0].split(/\s+/).filter(w => !FILL.has(norm(w))), starts = w0.length && (kind(w0[0]) || /^[a-z][a-z-]{2,}.*\d\s*(?:mg|mcg|ug|g|iu|ml|milligrams?|micrograms?)\b/i.test(w0.join(' ')) || resolve(parts[0]).c);
      if (out.length > own && !starts) out[out.length - 1] += ', ' + parts.shift();   // "1 tab, twice a day" belongs to the drug before it
      out.push(...parts);
    });
  });
  return out.map(x => x.trim()).filter(Boolean);
}
const doseTxt = (e, mods) => { const m = rxFor(e, mods), d = dpd(m.meals), q = fmtQty(m.qty); return [e.it.cls === 'Added' && e.it.freq && !m.own ? '' : q && q + ' ' + e.it.form, (m.own ? '' : e.it.freq) || MEAL_TXT[m.meals] || 'no saved frequency', m.timing, mods && mods.amt ? '#' + mods.amt : e.it.amt && !/^INH/.test(e.it.amt) && !fixedOff(e.it, m) ? e.it.amt : d && m.days ? m.days + ' days' : ''].filter(Boolean).join(' · '); };

function writeTyped(i, raw) {
  const p = CLIN.medParse(raw), g = CLIN.genericOf(p.name);   // a brand in your list at another strength: the generic name is still known
  st.rows[i] = { m: null, name: p.head, raw: norm(raw) };
  setValue('r' + i + 'n', p.head); setValue('r' + i + 's', [g && !norm(p.head).includes(norm(g).split(' ')[0]) ? g : '', p.rest].filter(Boolean).join(' · '));
  if (p.qty != null) cellsFor(p.meals).forEach(k => setValue('r' + i + k, fmtQty(p.qty)));
  const n_ = /#\s*(\d+)\b/.exec(p.rest); if (n_) { setValue('r' + i + 'a', '#' + n_[1]); setValue('r' + i + 's', st.v['r' + i + 's'].replace(n_[0], '').replace(/\s+/g, ' ').trim()); return; }
  const d = dpd(p.meals); if (d && p.qty && p.days) setValue('r' + i + 'a', '#' + Math.ceil(p.qty * d * p.days - 1e-9));
}
function fillLines(ls) {
  let n = 0, full = 0, typed = 0; const q = [];
  ls.forEach(raw => {
    const i = freeRow(); if (i < 0) { full++; return; } const r = resolve(raw); n++;
    if (r.e) { st.rows[i] = { m: null, raw: norm(raw) }; fillRow(i, r.e, r.mods); st.rows[i].raw = norm(raw); return; }
    writeTyped(i, raw); if (r.c) q.push({ i, raw, ...r }); else typed++;
  });
  renderSheet('rx'); pageBar(); syncTools(); alerts();
  toast(`${n} medicine${n === 1 ? '' : 's'} written on the pad.` + (typed ? ` ${typed} kept as typed.` : '') + (full ? ` ${full} did not fit (40 is the limit).` : '') + ' Check every line before signing.', 8000);
  askPrep(q);
}
const quickFill = text => fillLines(splitPlan(text));

/* ---- choose the preparation ---- */
let asks = [];
function askPrep(q) {
  asks = q; if (!q.length) return;
  dialog(`<h2 style="margin-top:0">Which preparation?</h2><p class="sm mut">Your saved dose is shown beside each. Close this to keep the line as you wrote it.</p><div id="pw-asks"></div><div class="row" style="margin-top:10px"><button class="btn" type="button" data-act="close-dlg">Close</button></div>`);
  paintAsks();
}
function paintAsks() {
  const b = document.getElementById('pw-asks'); if (!b) return;
  b.innerHTML = asks.map((a, q) => a.done ? '' : `<div class="card" style="margin:0 0 10px"><b>Line ${a.i + 1}: “${escx(a.raw)}”</b>${a.fuzzy ? ' <span class="mut sm">not in your list. Did you mean:</span>' : ''}
    <div style="display:grid;gap:8px;margin-top:8px">${a.c.map((e, k) => `<button class="tile" type="button" data-act="pw-pick" data-q="${q}" data-k="${k}"><b>${escx((e.it.gen + ' ' + sdisp(e.it, e.st)).trim())}</b><span style="white-space:normal">${escx([e.it.gname, doseTxt(e, a.mods)].filter(Boolean).join(' · '))}</span></button>`).join('')}
    <button class="btn sm" type="button" data-act="pw-pick" data-q="${q}" data-k="x">Keep as typed</button></div></div>`).join('');
}
function pickPrep(q, k) {
  const a = asks[q]; if (!a || a.done) return; a.done = true;
  if (k !== 'x') { ['s', 'B', 'L', 'D', 'a'].forEach(c => setValue('r' + a.i + c, '')); st.rows[a.i].raw = norm(a.raw); fillRow(a.i, a.c[+k], a.mods); }
  if (asks.every(x => x.done)) closeDialog(); else paintAsks();
  alerts();
}
/* Leaving a pad line that was typed or dictated without tapping a suggestion. */
function settleLine(i, el) {
  const raw = el.value.trim(), r0 = st.rows[i]; if (!el.isConnected || !raw || r0.m || r0.asked === raw || r0.raw === norm(raw) || document.getElementById('dlg').open) return;
  r0.asked = raw; const r = resolve(raw), v = k => (st.v['r' + i + k] || '').trim(), has = ['B', 'L', 'D', 'a'].some(k => v(k));
  if (has) {   // same drug retyped, e.g. another strength: keep the dose already on the line
    const on = ['B', 'L', 'D'].filter(k => v(k)), q = on.map(k => ({ '½': .5, '1/2': .5, '¼': .25, '1/4': .25 }[v(k)] ?? parseFloat(v(k)))), am = /^#(\d+)$/.exec(v('a'));
    if (q.some(x => !(x > 0) || x !== q[0]) || !on.length) { alerts(); return; }
    r.mods = { meals: on.join(''), qty: q[0], ...(am ? { amt: +am[1] } : {}), ...r.mods };
  }
  if (r.e) { closeDD(); fillRow(i, r.e, r.mods); }
  else if (r.c) { closeDD(); askPrep([{ i, raw, ...r }]); }
  else if (r.strength) setValue('r' + i + 's', CLIN.genericOf(CLIN.medParse(raw).name) || '');   // do not leave the old strength beside the generic name
  alerts();
}
function alerts() {
  const box = document.getElementById('pw-alerts'); if (!box) return;
  const p = S.rec.get(st.pid), out = [];
  const al = (p && p.allergies || '').trim();
  const lines_ = []; for (let i = 0; i < TROWS; i++) { const m = st.rows[i].m, n = (st.v['r' + i + 'n'] || '').trim(); if (n) lines_.push({ i, t: n + ' ' + (m ? byId[m.id]?.gname || '' : '') + ' ' + (st.v['r' + i + 's'] || '') }); }
  if (al) for (let i = 0; i < TROWS; i++) {
    const m = st.rows[i].m, line = (st.v['r' + i + 'n'] || '') + ' ' + (m ? byId[m.id]?.gname || '' : '') + ' ' + (st.v['r' + i + 's'] || '');
    allergyHits(line, al).forEach(t => out.push(`Line ${i + 1}: allergy on file (${escx(al)}): ${escx(t)}. Name and common classes only.`));
  }
  const sv = lines_.filter(l => st.rows[l.i].saved && st.rows[l.i].m).map(l => l.i + 1), bl = lines_.filter(l => !['B', 'L', 'D', 'a'].some(k => (st.v['r' + l.i + k] || '').trim())).map(l => l.i + 1);
  box.innerHTML = out.map(t => `<div class="banner bad"><div>${t}</div></div>`).join('') + CLIN.alertHTML(lines_, p);
  const notes = (sv.length ? `<div class="banner ok"><div>Your saved dose filled in what you did not say on line${sv.length > 1 ? 's' : ''} ${sv.join(', ')}. Check for this patient.</div></div>` : '')
    + (bl.length ? `<div class="banner warn"><div>No dose or amount yet on line${bl.length > 1 ? 's' : ''} ${bl.join(', ')}.</div></div>` : '');
  const hint = document.getElementById('pw-ahint'); if (hint) hint.innerHTML = lines_.length ? notes + CLIN.alertHint(p) : '';   // below the sheet, so typing does not push the pad down
  pageBar();
}

/* ================= PDF ================= */
const SP = { '–': '\\226', '—': '\\227', '‘': '\\221', '’': '\\222', '“': '\\223', '”': '\\224', '…': '\\205', '½': '\\275', '¼': '\\274' };
const ps = s => { let o = ''; for (const ch of String(s)) { const c = ch.codePointAt(0); if (SP[ch]) o += SP[ch]; else if (c === 40 || c === 41 || c === 92) o += '\\' + ch; else if (c >= 32 && c <= 126) o += ch; else if (c >= 160 && c <= 255) o += '\\' + c.toString(8); else o += '?'; } return o; };
const n2 = v => (+v).toFixed(2);
const rgb = h => { h = h.replace('#', ''); return [0, 2, 4].map(i => (parseInt(h.substr(i, 2), 16) / 255).toFixed(3)).join(' '); };
const FK = { r: 'F1', b: 'F2', i: 'F5', tb: 'F3' };
function pageContent(kind, pg) {
  const lay = kind === 'rx' ? rxLayout(pg) : LAYOUT[kind](), stock = S.settings.mode === 'stock';
  const dx = stock ? (Number(S.settings.ox) || 0) * PTMM : 0, dy = stock ? (Number(S.settings.oy) || 0) * PTMM : 0;
  const SG = signers()[st.signer] || signers()[0]; let c = '0 g 0 G\n';
  const put = (x, y, s, f, z, color, a) => { const w = tw(s, f, z), px = a === 'm' ? x - w / 2 : x; c += `BT /${FK[f]} ${n2(z)} Tf ${rgb(color)} rg ${n2(px + dx)} ${n2(y - dy)} Td (${ps(s)}) Tj ET\n`; };
  for (const t of lay.T) { if (stock && t.lh) continue; const s = t.dyn ? SG[t.dyn] : t.s; if (s) put(t.x, t.y, s, t.f, t.z, t.c, t.a); }
  for (const l of lay.Ln) { if (stock && l.lh) continue; c += `${n2(l.w)} w ${rgb(l.c)} RG ${n2(l.x1 + dx)} ${n2(l.y1 - dy)} m ${n2(l.x2 + dx)} ${n2(l.y2 - dy)} l S\n`; }
  for (const b of lay.B) {
    c += `0.7 w 0 0 0 RG ${n2(b.x + dx)} ${n2(b.y - dy)} ${b.s} ${b.s} re S\n`;
    if (st.k[b.id]) c += `1 w 0 0 0 RG ${n2(b.x + 1.4 + dx)} ${n2(b.y + 3.6 - dy)} m ${n2(b.x + 3 + dx)} ${n2(b.y + 1.8 - dy)} l ${n2(b.x + 6.2 + dx)} ${n2(b.y + 6 - dy)} l S\n`;
  }
  for (const f of lay.F) {
    const v = String(st.v[f.id] || '').replace(/[ \t]+/g, ' ').trim(); if (!v) continue;
    if (f.area) {
      let z = f.z, ls = wrapTxt(v, 'r', z, f.w); if (ls.length > 2) { z = 5.4; ls = wrapTxt(v, 'r', z, f.w); }
      ls.slice(0, 2).forEach((s, k) => put(f.x, f.y - k * f.lead, s, 'r', z, BLACK, 'l'));
    } else {
      const fnt = f.b ? 'b' : 'r', z = fitZ(v, f.w, f.z, fnt), w = tw(v, fnt, z);
      put(f.c ? f.x + (f.w - w) / 2 : f.x, f.y, v, fnt, z, BLACK, 'l');
    }
  }
  return c;
}
function buildPdf(contents) {
  const objs = [null, null], add = s => { objs.push(s); return objs.length; };
  const fonts = { F1: 'Helvetica', F2: 'Helvetica-Bold', F5: 'Helvetica-Oblique', F3: 'Times-Bold' }, ids = {};
  for (const k in fonts) ids[k] = add(`<< /Type /Font /Subtype /Type1 /BaseFont /${fonts[k]} /Encoding /WinAnsiEncoding >>`);
  const res = `<< /Font << ${Object.entries(ids).map(([k, id]) => `/${k} ${id} 0 R`).join(' ')} >> >>`, kids = [];
  contents.forEach(c => { const cid = add(`<< /Length ${c.length} >>\nstream\n${c}endstream`); kids.push(add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources ${res} /Contents ${cid} 0 R >>`)); });
  objs[0] = '<< /Type /Catalog /Pages 2 0 R >>'; objs[1] = `<< /Type /Pages /Kids [${kids.map(k => k + ' 0 R').join(' ')}] /Count ${kids.length} >>`;
  const info = add('<< /Producer (MMC EMR) /Title (Clinic print) >>');
  let out = '%PDF-1.4\n'; const offs = [];
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info ${info} 0 R >>\nstartxref\n${x}\n%%EOF`;
  const b = new Uint8Array(out.length); for (let i = 0; i < out.length; i++) b[i] = out.charCodeAt(i) & 255; return b;
}
const pdfName = () => { const d = new Date(), p2 = n => String(n).padStart(2, '0'); return `Clinic-print-${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}.pdf`; };  // no patient details in the file name (RA 10173)

/* ================= save ================= */
/* RA 6675 asks for the generic name on every prescription. A free-text line is accepted when its first word is a generic name in the list or the generic line is filled. */
const genericWords = () => new Set(formulary().flatMap(e => norm(e.it.gname).split(/[^a-z]+/)).filter(w => w.length > 3).concat(CLIN.GEN));
function noGeneric() {
  const G_ = genericWords(), out = [];
  for (let i = 0; i < TROWS; i++) {
    const n = (st.v['r' + i + 'n'] || '').trim(); if (!n) continue; const m = st.rows[i].m, it = m && byId[m.id], s = (st.v['r' + i + 's'] || '').trim();
    if (it ? it.gname : norm(n + ' ' + s).split(/[^a-z]+/).some(w => G_.has(w)) || st.rows[i].gok) continue;
    out.push({ i, n, sug: GSUG[(norm(n).match(/[a-z]+/) || [''])[0]] || '' });
  }
  return out;
}
function genericDlg(miss) {
  dialog(`<h2 style="margin-top:0">Generic name needed</h2><p class="sm mut">RA 6675 requires the generic name on a prescription. Copy it from the box or label. It is remembered for next time.</p>
  <form data-submit="padgen" class="fgrid">${miss.map(x => `<label class="f"><span>Line ${x.i + 1}: <b>${escx(x.n)}</b>${x.sug ? ` <span class="mut">(possibly ${escx(x.sug)}: check the box)</span>` : ''}</span><input name="g${x.i}" autocomplete="off" placeholder="Generic name"></label>`).join('')}
  <p class="sm mut" style="margin:0">Leave a line blank if what you typed is already the generic name.</p>
  <div class="row"><button class="btn primary" type="submit">Continue</button><button class="btn" type="button" data-act="close-dlg">Cancel</button></div></form>`);
}
function savePdf(skipGen) {
  const kinds = picked();
  if (!kinds.length) { toast('Tick at least one page to print.'); return; }
  if (kinds.includes('rx') && !st.rows.some((r, i) => (st.v['r' + i + 'n'] || '').trim())) { toast('The prescription has no medication lines. Untick it or add a line.'); return; }
  if (kinds.includes('rx') && !skipGen) { const miss = noGeneric(); if (miss.length) { genericDlg(miss); return; } }
  if (kinds.includes('req') && !Object.keys(st.k).some(k => k.startsWith('q_') && st.k[k]) && !(st.v.rq_o1 || '').trim()) { toast('The request has no test ticked. Untick it or choose a test.'); return; }
  const claim = kinds.includes('cert') ? claimControl() : null;
  let bytes;
  let np = 0;
  try { const pages = kinds.flatMap(k => k === 'rx' ? Array.from({ length: pagesUsed() }, (_, i) => pageContent('rx', i)) : [pageContent(k)]); np = pages.length; bytes = buildPdf(pages); } catch (e) { releaseControl(claim); toast('Could not build the PDF: ' + e.message, 7000); return; }
  const file = new File([bytes], pdfName(), { type: 'application/pdf' });
  const done = () => persist(kinds).then(() => toast(`PDF ready (${np} page${np > 1 ? 's' : ''}).` + (st.pid ? ' Saved to the patient’s file.' : '') + (newInList.length ? ` New in your medicine list: ${newInList.join(', ')}.` : ''), newInList.length ? 8000 : 5000)).catch(e => toast('PDF made, but saving to the record failed: ' + e.message, 7000));
  if (navigator.maxTouchPoints > 0 && navigator.canShare && navigator.canShare({ files: [file] })) {
    navigator.share({ files: [file], title: 'Clinic print' }).then(done, e => {
      if (e && e.name === 'AbortError') { releaseControl(claim); return; }
      downloadFile(file); done();
    });
  } else { downloadFile(file); done(); }
}
async function persist(kinds) {
  newInList = [];
  const iso = parseDisp(st.v.date) || today(), pid = st.pid;
  if (kinds.includes('rx')) {
    const rows = st.rows.map((r, i) => ({ n: st.v['r' + i + 'n'] || '', s: st.v['r' + i + 's'] || '', B: st.v['r' + i + 'B'] || '', L: st.v['r' + i + 'L'] || '', D: st.v['r' + i + 'D'] || '', a: st.v['r' + i + 'a'] || '', m: r.m })).filter(r => r.n.trim());
    if (pid) {
      const rec = await saveRec('rx', { pid, date: iso, rx_drug: rows.map(r => r.n + (r.s ? ' (' + r.s.split(' · ')[0] + ')' : '')), rx_sig: rows.map(r => [r.B && 'B ' + r.B, r.L && 'L ' + r.L, r.D && 'D ' + r.D].filter(Boolean).join(' · ') || (r.s.split(' · ')[1] || '')), rx_qty: rows.map(r => r.a), rx_notes: '', pad: { rows, follow: st.v.follow || '' } }, st.rxId || undefined);
      st.rxId = rec.id;
    }
    if (pid) await CLIN.fromRx(pid, iso, rows.map(r => ({ name: r.n, generic: r.m ? byId[r.m.id]?.gname || '' : '', sig: !r.m && CLIN.medParse('x 1 mg ' + r.s).meals ? r.s : [[r.B && r.B + ' breakfast', r.L && r.L + ' lunch', r.D && r.D + ' dinner'].filter(Boolean).join(', '), ...r.s.split(' · ').slice(1)].filter(Boolean).join(' · ') || r.s, days: r.m ? r.m.days : CLIN.medParse(r.n + ' ' + r.s).days })));
    await learn(rows); await learnTyped();
  }
  if (kinds.includes('req') && pid) await persistReq();
  for (const kind of ['cert', 'ref']) {
    if (!kinds.includes(kind)) continue;
    const ref = kind === 'ref', v = {}, k = {};
    Object.keys(st.v).forEach(id => { if (!/^r\d+[nsBLDa]$/.test(id) && !/^rq_/.test(id) && st.v[id]) v[id] = st.v[id]; });
    Object.keys(st.k).forEach(id => { if (st.k[id] && !id.startsWith('q_')) k[id] = true; });
    const ctl = ref ? '' : (st.v.control_no || '');
    const body = ref ? `Referral to Dr. ${v.to_dr || ''}${v.specialty ? ' (' + v.specialty + ')' : ''}: ${v.diagnosis_1 || ''}` : `Medical certificate ${ctl}: ${[v.diagnosis_1, v.diagnosis_2].filter(Boolean).join('; ')}`;
    if (pid) {
      const rec = await saveRec('cert', { pid, date: iso, ctype: ref ? 'Referral' : 'Medical certificate', ctl, body, padc: { kind, v, k, signer: st.signer } }, ref ? st.refId || undefined : st.certId || undefined);
      if (ref) st.refId = rec.id; else st.certId = rec.id;
    } else if (!ref && ctl && CTL.test(ctl)) {        // walk-in: keep only the control number, no patient details
      if (!st.certId) { const rec = await saveRec('cert', { pid: '', date: iso, ctype: 'Certificate (walk-in)', ctl, ledger: true }); st.certId = rec.id; }
    }
  }
}
async function persistReq() {
  const tests = Object.entries(REQID).filter(([, id]) => st.k[id]).map(([t]) => t).concat([st.v.rq_o1, st.v.rq_o2].map(x => (x || '').trim()).filter(Boolean));
  const rec = await saveRec('req', { pid: st.pid, date: parseDisp(st.v.date) || today(), tests, dx: st.v.diagnosis_1 || '', ins: st.v.rq_ins || '' }, st.reqId || undefined); st.reqId = rec.id;
}
async function learn(rows) {
  const u = { ...usual() }; let ch = false;
  rows.forEach(r => { if (!r.m) return; const o = u[r.m.id] || { n: 0 }; u[r.m.id] = { n: (o.n || 0) + 1, meals: r.m.meals, qty: r.m.qty, days: byId[r.m.id] && isMaint(byId[r.m.id]) ? o.days : r.m.days }; ch = true; });
  if (ch) await saveSettings({ rxUsual: u });
}

/* A medicine that is not in your list yet: kept with the dose you wrote (any pattern). Directions that do not fit a pattern
   (every other day, 2 then 1, mL) are kept word for word, with the amount you wrote. */
const DIRW = /\d|½|¼|\b(?:every|other|alternate|day|daily|once|twice|thrice|tabs?|caps?|take|needed|prn|od|bid|tid|qid|hs|qhs|weekly|week|month|before|after|with|bedtime|morning|night|ml|as|then|for)\b/i;
const lineParts = i => { const seg = (st.v['r' + i + 's'] || '').split(' · ').map(x => x.trim()).filter(Boolean), g = seg.length && !DIRW.test(seg[0]) ? seg.shift() : ''; return { g, dir: seg.join(' · ') }; };
function rowEntry(i, g) {
  const v = k => (st.v['r' + i + k] || '').trim(), n = v('n'), m = st.rows[i].m, p = CLIN.medParse(n), { dir } = lineParts(i), num = x => ({ '½': .5, '1/2': .5, '¼': .25, '1/4': .25 }[x] ?? (/^\d+(\.\d+)?$/.test(x) ? +x : NaN));
  if (!n || !readRx(n).words.length) return '';
  const on = ['B', 'L', 'D'].filter(k => v(k)), qs = on.map(k => num(v(k))), even = on.length && qs.every(x => x > 0 && x === qs[0]), am = +(/^#?\s*(\d+)$/.exec(v('a')) || [])[1] || 0, d = readRx(dir);
  const text = dir.replace(/#\s*\d+/g, ' ').replace(/(?:\bx\s*|\bfor\s+)\d+\s*(?:d(?:ays?)?|w(?:eeks?|ks?)?|mo(?:nths?|s)?)\b/gi, ' ').replace(/\s+/g, ' ').replace(/^[\s·,]+|[\s·,]+$/g, '');
  let meals = '', qty = 1, days = d.mods.days || 0, freq = '', amt = '', timing = d.mods.timing || (m && m.timing) || '';
  if (on.length && !even) { freq = on.map((k, j) => v(k) + ' ' + { B: 'breakfast', L: 'lunch', D: 'dinner' }[k]).join(', '); meals = '-'; }
  else if (even && !(d.bad || d.words.length)) { meals = on.join(''); qty = qs[0]; if (am) days = Math.max(1, Math.round(am / (qty * on.length))); }
  else if (m && m.meals) { meals = m.meals; qty = m.qty ?? 1; days = m.days || days; }
  else if (text && (d.bad || d.words.length || d.num.length || !d.mods.meals)) { freq = text; meals = '-'; timing = ''; }
  else if (d.mods.meals) { meals = d.mods.meals; qty = d.mods.qty ?? 1; const k = dpd(meals); if (am && k && !days) days = Math.max(1, Math.round(am / (qty * k))); }
  if (!meals || (!days && meals !== '-')) return '';
  if (meals === '-') { days = days || 1; if (am) amt = '#' + am; }
  const form = /\d\s*ml\b/i.test(dir) ? 'mL' : (/\b(tab|cap|sachet|nebule|puff)/i.exec(n + ' ' + dir) || ['', 'tab'])[1].toLowerCase(), name = (p.dose ? p.name : p.head).trim().toUpperCase(), c = x => String(x).replace(/[|\n]/g, ' ');
  return name ? [c(name), c(p.dose || ''), form, c(g || ''), 'Added', qty, meals, days, c(timing), c(freq), amt].join('|') : '';
}
let newInList = [], askedNew = [];
async function learnTyped() {
  const add = [], T = x => x.charAt(0).toUpperCase() + x.slice(1).toLowerCase(); newInList = askedNew; askedNew = [];
  st.rows.forEach((r, i) => {
    const n = (st.v['r' + i + 'n'] || '').trim(), it = r.m && byId[r.m.id]; if (!n || (it && !noDose(it))) return;
    if (!it) { const x = resolve(n); if (x.e ? !noDose(x.e.it) : x.c && !x.fuzzy) return; }
    const p = CLIN.medParse(n), own = (p.dose ? p.name : p.head).trim(), g = it ? it.gname : lineParts(i).g || (norm(own).split(/[^a-z]+/).some(w => genericWords().has(w)) || r.gok ? T(own) : '');
    let l = rowEntry(i, g); if (!l && !it && !resolve(n).e) l = [own.toUpperCase().replace(/[|]/g, ' '), p.dose || '', '', g, 'Added', 1, 'B', 0].join('|');   // name only: the dose is asked, never guessed
    if (!l || !l.split('|')[0]) return;
    if (it) { const f = l.split('|'); f[0] = it.gen; f[1] = it.strengths[0].s; f[2] = it.form; l = f.join('|'); }
    add.push(l); newInList.push((l.split('|')[0] + ' ' + l.split('|')[1]).trim());
  });
  if (add.length) await saveSettings({ formAdd: [String(S.settings.formAdd || '').trim(), ...add].filter(Boolean).join('\n') });
}

/* ================= view ================= */
function html() {
  const pk = (k, t) => `<label class="pk"><input type="checkbox" data-pk="${k}"> ${t}</label>`;
  const seg = (m, t) => `<button type="button" class="segb" data-act="pw-mode" data-mode="${m}" aria-pressed="${(S.settings.mode || 'full') === m}">${t}</button>`;
  return `<div id="pw-root">
  <div class="row sp"><h1>Clinic Pad</h1><span class="mut sm">A5 · works offline · <a href="https://claude.ai/artifact/KCZ6GVMRrdtcv3jzPD3CRD" target="_blank" rel="noopener">Standalone Clinic Pad ↗</a></span></div>
  <div class="card pstrip">
    <div class="row"><b>Print:</b>${pk('rx', 'Prescription')}${pk('cert', 'Medical Certificate')}${pk('ref', 'Referral')}${pk('req', 'Lab / Imaging Request')}</div>
    <div class="row" style="margin-top:10px">
      <input id="pw-pt" list="pw-ptlist" placeholder="Patient (blank = walk-in)" autocomplete="off" style="flex:1;min-width:220px">
      <datalist id="pw-ptlist"></datalist>
      <button class="btn sm" type="button" data-act="pw-new">New / clear</button>
    </div>
    <div class="row" style="margin-top:10px"><span class="seg">${seg('full', 'Full pad')}${seg('stock', 'Pre-printed stock')}</span>
      <label class="sm mut">Physician for certificate / referral <select id="pw-signer"><option value="0">Dr. Conrado M. Mercado (IM)</option><option value="1">Dr. Rouselle Q. Mercado (Peds)</option></select></label>
      <button class="btn primary" type="button" data-act="pw-save" style="margin-left:auto">Save PDF</button></div>
  </div>
  <div id="pw-alerts"></div>
  <div class="card" id="pw-src"><b>Medicines from the visit</b> <span class="mut sm">one per line; edit freely</span>
    <label class="f" style="margin:8px 0 10px"><span class="sr">Medicines, one per line</span><textarea id="pw-meds" rows="4" placeholder="e.g. Amlodipine 10 mg 1 tab OD x 30 days"></textarea></label>
    <div id="pw-medcheck"></div>
    <div class="row"><button class="btn primary" type="button" data-act="pw-fillmeds">Write on the pad ↓</button><button class="btn" type="button" data-act="pw-repeat">Repeat last Rx…</button></div>
    <p class="sm mut" style="margin:8px 0 0">The drug name is enough: your saved dose, frequency and amount are filled in. Anything you write takes their place. If there is more than one preparation, you choose. A strength you wrote is never changed.</p></div>
  <section id="pw-rx"><div class="row sp"><h2>Prescription</h2><span class="seg" id="pw-pages"></span></div>
    <div class="card" id="pw-tools">
      <div class="row sp"><b id="pw-linelabel">Line 1</b><button class="btn sm" type="button" data-act="pw-clearrow">Clear line</button></div>
      <p class="mut sm" id="pw-empty">Tap a numbered line on the pad and type a brand or generic name. Or dictate it. Your saved dose, frequency and amount fill in when you leave the line. Add <b>bid</b>, <b>tid</b>, <b>hs</b> or <b>14d</b> to change them. Check them for this patient.</p>
      <div id="pw-flag" class="banner warn" hidden></div>
      <div id="pw-tbody" class="grid" hidden>
        <label class="f"><span>Pattern</span><select id="pw-meals">${MEAL_OPTS.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></label>
        <label class="f"><span>Qty per dose</span><input id="pw-qty" inputmode="decimal" autocomplete="off"></label>
        <label class="f"><span>Days</span><input id="pw-days" type="number" min="0" inputmode="numeric"></label>
        <label class="f"><span>Timing</span><input id="pw-timing" autocomplete="off" placeholder="after meals…"></label>
      </div>
      <div class="row" style="margin-top:8px">${[7, 14, 30, 60, 90].map(d => `<button class="pchip" type="button" data-act="pw-days" data-d="${d}">${d} d</button>`).join('')}</div>
    </div>
    <div class="shwrap"><div id="sh-rx"></div></div><div id="pw-ahint"></div>
    <div class="row" style="justify-content:center;margin:10px 0"><span class="mut sm">Follow-up</span>
      ${[['d', 7, '1 wk'], ['d', 14, '2 wks'], ['m', 1, '1 mo'], ['m', 2, '2 mo'], ['m', 3, '3 mo']].map(([u, n, t]) => `<button class="pchip" type="button" data-act="pw-fu" data-u="${u}" data-n="${n}">${t}</button>`).join('')}
      <input type="date" id="pw-fudate" aria-label="Follow-up date"><button class="pchip" type="button" data-act="pw-fu" data-u="x">Clear</button></div>
    <div class="card"><b>Your usual medications</b> <span class="mut sm">tap to add</span><div class="tiles" id="pw-tiles" style="margin-top:8px"></div></div>
    <div class="card"><b>Type the whole plan</b><p class="mut sm" style="margin:4px 0 8px">One drug per line or separated by commas, e.g. <i>provasc 10 od, itorvaz 40 hs, sucranorm bid 30d</i>. Device dictation works in this box: the drug names alone are enough.</p>
      <textarea id="pw-qf" rows="3" style="width:100%" placeholder="provasc 10 od, itorvaz 40 hs"></textarea><div style="margin-top:8px"><button class="btn sm" type="button" data-act="pw-qf">Fill the lines</button></div></div>
  </section>
  <section id="pw-cert"><h2>Medical Certificate</h2><div class="row" style="margin-bottom:8px"><button class="btn sm" type="button" data-act="pw-today">Today</button><span class="mut sm">Control number is assigned when you Save PDF and is never reused.</span></div><div class="shwrap"><div id="sh-cert"></div></div></section>
  <section id="pw-ref"><h2>Referral</h2><div class="shwrap"><div id="sh-ref"></div></div></section>
  <section id="pw-req"><h2>Lab / Imaging Request</h2><div class="row" style="margin-bottom:8px"><span class="mut sm">Common sets</span>${Object.keys(PANELS).map(k => `<button class="pchip" type="button" data-act="pw-panel" data-k="${k}">${k}</button>`).join('')}<button class="pchip" type="button" data-act="pw-panel" data-k="">Clear</button></div><div class="shwrap"><div id="sh-req"></div></div></section>
  <div class="card"><b>Standalone Mercado Clinic Pad</b><p class="sm mut" style="margin:6px 0 10px">Kept as your backup and for walk-ins. The button copies the patient details and the medicines above; in the Pad tap <b>From EMR</b> and paste. Its certificates keep the plain numbers (2026-0015…); certificates made here use 2026-E0001…, so they never clash.</p>
    <button class="btn" type="button" data-act="mcp-open">Open in the standalone Pad ↗</button></div>
  <p class="mut sm">Name, age, sex, address and date are typed once and shared by every page. Saved PDFs contain patient identifiers (RA 10173): keep them on your own device. The PDF file name carries no patient details. Generic names and doses come from your formulary list and are suggestions only; the physician verifies every line.</p>
  </div>`;
}
/* ================= hand-off to the Mercado Clinic Pad (real Pad: your formulary, learned usage, numbering) ================= */
const MCP_URL = 'https://claude.ai/artifact/KCZ6GVMRrdtcv3jzPD3CRD';
/* Medication lines found in the visit's Others/Treatment text. Heuristic, always shown for editing before sending.
   A line counts when it sits under a Rx/Tx/Treatment/Medications/Plan heading, or carries a drug dose (mg, mcg, g, IU, mL, units; not mg/dL).
   AI-labelled text and the previous-visit auto-summary are excluded: suggestions are never turned into a prescription by themselves. */
/* v1.0: returns { meds, held }. Nothing with a dose disappears silently: a line that is not carried over is listed with the reason. */
function medScan(enc) {
  const meds = [], held = []; if (!enc) return { meds, held };
  const n = normEnc(enc), clean = t => stripAI(stripPrev(t || ''));
  const HEAD = /^(rx|tx|treatment|therapeutics?|therapy|prescription|discharge meds|meds to prescribe)\b\s*:?\s*(.*)$/i;
  const HOMEH = /^(home|current|present|maintenance|previous|past|regular|usual|baseline)\s+(meds?|medications?|medicines?|drugs?)\b|^(maintenance|allerg(y|ies)|drug allergies)\s*:/i;
  const DOSE = /\b\d+(?:[.,]\d+)?\s?(?:mg|mcg|µg|g|iu|ml|meq|units?|puffs?|tabs?|caps?|drops?|sachets?|nebules?)\b(?!\s*\/\s*(?:dl|l)\b)/i, LAB = /\d\s*(?:mg\s*\/\s*dl|g\s*\/\s*l|mmol\s*\/\s*l|meq\s*\/\s*l|µmol\s*\/\s*l|ml\s*\/\s*min|iu\s*\/\s*l)\b/i;
  const STOP = /^(stop|stopped|hold|withhold|discontinue[d]?|d\/c|avoid|no more|not taking|off)\b/i, ADVICE = /^(advis|monitor|repeat|refer|follow|diet|explain|counsel|continue monitoring|request|for (?:cbc|ecg|cxr|2d)|low salt|exercise|return|watch)/i;
  const scan = (text, open) => {   // open: the Plans box, where an unlabelled line with a dose is a new prescription
    let mode = open ? 'open' : '', gap = false;
    for (const raw of clean(text).split('\n')) {
      let l = raw.trim(); if (!l) { gap = true; continue; }
      if (HOMEH.test(l)) { mode = 'home'; if (DOSE.test(l)) held.push({ t: l, why: 'home / current medication' }); gap = false; continue; }
      const h = HEAD.exec(l);
      if (h) { mode = 'med'; gap = false; l = h[2].trim(); if (!l) continue; }
      else if (/^[A-Za-z][A-Za-z &/-]{1,30}:/.test(l)) { mode = ''; const rest = l.replace(/^[^:]+:/, '').trim(); if (DOSE.test(rest) && !LAB.test(rest)) held.push({ t: l, why: 'under another heading' }); continue; }
      l = l.replace(/^(?:[-*•]\s*|\d{1,2}[.)]\s+)+/, '').trim(); if (!l) continue;
      for (const x of l.split(/\s*;\s*/).filter(Boolean)) {
        const dose = DOSE.test(x) && !LAB.test(x);
        if (STOP.test(x)) held.push({ t: x, why: 'stop / hold instruction' });
        else if (ADVICE.test(x)) { if (dose) held.push({ t: x, why: 'reads as advice' }); }
        else if (LAB.test(x) && !DOSE.test(x)) continue;
        else if (mode === 'home') held.push({ t: x, why: 'home / current medication' });
        else if (mode === 'med') { if (dose || !gap) (x.length > 160 ? held.push({ t: x, why: 'line is too long' }) : meds.push(x)); else held.push({ t: x, why: 'no dose, after a blank line' }); }
        else if (mode === 'open') { const ps_ = dose ? null : splitPlan(x); if (dose) meds.push(x); else if (ps_.length && ps_.every(y => { const r = resolve(y); return r.e || (r.c && !r.fuzzy); })) meds.push(...ps_); else held.push({ t: x, why: 'no dose written' }); }
        else if (dose) held.push({ t: x, why: 'in Others with no Tx: or Rx: heading' });
        else if (held.length && held[held.length - 1].why.startsWith('in Others') && !gap && x.split(/\s+/).length <= 5) held.push({ t: x, why: 'in Others with no Tx: or Rx: heading' });   // e.g. "TMZ MR" right under "Epibloc 5 mg OD"
      }
      gap = false;
    }
  };
  scan(n.others, false); if (n.tx) scan('Tx:\n' + n.tx, false); scan(n.plans, true);
  const u = [...new Set(meds)];
  return { meds: u, held: held.filter((x, i) => !u.includes(x.t) && held.findIndex(y => y.t === x.t) === i) };
}
const medLines = enc => medScan(enc).meds;
/* Allergy check: same word, or same drug class. Not a complete interaction or cross-reactivity database. */
const AL_CLASS=[
 ['penicillin',/penicillin|amoxi|ampicillin|co-?amox|augmentin|oxacillin|cloxacillin|dicloxacillin|nafcillin|piperacillin|tazobactam|sultamicillin|sulbactam|ticarcillin|viamox/],
 ['cephalosporin',/cephalosporin|\bcef|\bceph|fixbact/],
 ['sulfonamide antibiotic',/\bsulfa\b|\bsulpha\b|sulfonamide|sulfameth|sulfadiaz|sulfasalaz|co-?trimox|bactrim/],
 ['NSAID / aspirin',/nsaid|aspirin|acetylsalicylic|\basa\b|ibuprofen|mefenamic|naproxen|diclofenac|ketorolac|ketoprofen|celecoxib|etoricoxib|meloxicam|piroxicam|indomethacin|besprin|ecosprin|\bicox/],
 ['macrolide',/macrolide|thromycin|zithromin/],
 ['fluoroquinolone',/quinolone|floxacin|omnivox/],
 ['tetracycline',/cycline/],
 ['ACE inhibitor',/ace ?inhibitor|\bacei\b|(?:capto|enala|lisino|perindo|rami|quina|benaze|fosino|imida|trandola)pril/],
 ['statin',/statins?\b|itorvaz|lustatin/],
 ['opioid',/opioid|opiate|morphine|codeine|tramadol|oxycodone|fentanyl|belcetra/]];
function allergyHits(line,al){
  const n=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,''),a=n(al),l=n(line),out=[];
  if(!l.trim()||!a.trim()||/^\s*(none|nil|nka|nkda|no known.*|wala|n\/a|-)\s*\.?\s*$/.test(a))return out;
  const skip=new Set(['none','known','allergy','allergies','allergic','drug','drugs','rash','reaction','severe','mild','with','from','hives','swelling','anaphylaxis','angioedema','cough','acid','sodium','potassium','tablet','history','food','seafood','intolerance']);
  const w=a.split(/[^a-z0-9]+/).filter(x=>x.length>=4&&!skip.has(x)).find(x=>l.includes(x.slice(0,Math.max(5,x.length-2))));
  if(w)out.push('matches the allergy on file');
  const hit=k=>AL_CLASS.find(c=>c[0]===k)[1];
  if(!w)AL_CLASS.forEach(([k,re])=>{if(re.test(a)&&re.test(l))out.push('same class ('+k+') as the allergy on file')});
  if(!out.length&&((hit('penicillin').test(a)&&hit('cephalosporin').test(l))||(hit('cephalosporin').test(a)&&hit('penicillin').test(l))))out.push('beta-lactam: possible cross-reactivity with the allergy on file');
  return out;
}

function medCheck() {
  const box = document.getElementById('pw-medcheck'); if (!box) return;
  const p = S.rec.get(st.pid), ls = medLinesNow(), al = (p && p.allergies || '').trim(), left = (st.held || []).filter(h => !ls.includes(h.t));
  const gn = l => { const w = (norm(l).match(/[a-z0-9]+/) || [''])[0]; const e = w.length >= 3 && formulary().find(x => (norm(x.it.gen).match(/[a-z0-9]+/) || [''])[0] === w); return e ? ' ' + e.it.gname : ''; };
  const hits = ls.flatMap(l => allergyHits(l + gn(l), al).map(t => `<b>ALLERGY: ${escx(l)}</b> ${escx(t)} (${escx(al)}).`));
  box.innerHTML = (hits.length ? `<div class="banner bad"><div>${hits.join('<br>')}</div></div>` : '')
    + (p && !al ? '<div class="banner warn"><div>No allergy information is recorded for this patient. Ask, then record it (write “None” if none).</div></div>' : '')
    + (ls.length > 40 ? '<div class="banner bad"><div><b>More than 40 medicines.</b> The Pad takes 40 (4 pages). Shorten the list.</div></div>' : ls.length > NROWS ? `<div class="banner ok"><div><b>${ls.length} medicines:</b> the Pad will make ${Math.ceil(ls.length / NROWS)} prescription pages in one PDF. Sign each page.</div></div>` : '')
    + (left.length ? `<div class="banner warn"><div><b>Not carried over (${left.length}). Tap Add for any you want on the prescription:</b>${left.map(h => `<div class="row" style="margin-top:6px"><button class="btn sm" type="button" data-act="med-add" data-t="${esc(h.t)}">Add</button><span class="sm"><b>${escx(h.t)}</b> <span class="mut">(${escx(h.why)})</span></span></div>`).join('')}</div></div>` : '');
}
const medLinesNow = () => { const t = document.getElementById('pw-meds'); return (t ? t.value : st.meds || '').split('\n').map(x => x.trim()).filter(Boolean); };
function mcpText() {
  const p = S.rec.get(st.pid), v = st.v;
  return 'MCPEMR1\n' + JSON.stringify({ n: v.name || '', a: v.age || '', s: v.sex || '', ad: v.address || '', fu: v.follow || '', rx: medLinesNow(), dx: [v.diagnosis_1, v.diagnosis_2].filter(Boolean), al: p && p.allergies ? p.allergies : '' });
}
function showSections() {
  KINDS.forEach(k => { const s = document.getElementById('pw-' + k); if (s) s.hidden = !pick[k]; });
  const src = document.getElementById('pw-src'); if (src) src.hidden = !pick.rx;
  $$('#pw-root [data-pk]').forEach(i => { i.checked = !!pick[i.dataset.pk]; });
  try { localStorage.setItem('emr:pick', JSON.stringify(pick)); } catch { }
  if (!picked().length && document.getElementById('pw-alerts')) document.getElementById('pw-alerts').insertAdjacentHTML('afterbegin', '');
  scaleSheets();
}
function resetState() {
  st.v = {}; st.k = {}; st.rows = Array.from({ length: TROWS }, () => ({ m: null })); st.sel = 0; st.page = 0; st.reqId = ''; st.meds = ''; st.held = []; st.pid = ''; st.rxId = ''; st.certId = ''; st.refId = '';
  st.v.date = disp(new Date());
}
function initPatient(pid, encId) {
  resetState(); const p = S.rec.get(pid); if (!p) return; st.pid = pid;
  st.v.name = pfull(p); st.v.address = p.address || ''; st.v.age = ageY(p); st.v.sex = p.sex || '';
  st.k.male = p.sex === 'M'; st.k.female = p.sex === 'F';
  const enc = (encId && S.rec.get(encId)) || forPatient(pid).filter(r => r.type === 'encounter').sort(byDateDesc)[0];
  if (enc) {
    const n = normEnc(enc), dx = lines(n.dx).filter((x, i, a) => !a.slice(0, i + 1).some(y => /^differential/i.test(y)));   // working Dx only, not the AI differential
    if (dx[0]) st.v.diagnosis_1 = dx[0].slice(0, 120); if (dx[1]) st.v.diagnosis_2 = dx[1].slice(0, 120);
    if (enc.date) st.v.date_seen = disp(new Date(enc.date + 'T00:00'));
    const sc = medScan(enc); st.meds = sc.meds.join('\n'); st.held = sc.held;
    if (n.fuOn && n.fu && n.fu >= today()) st.v.follow = disp(new Date(n.fu + 'T00:00'));
  }
}
function loadFrom(id) {
  const r = S.rec.get(id); if (!r || r.deleted) return;
  if (r.pad) { r.pad.rows.slice(0, TROWS).forEach((x, i) => { st.rows[i] = { m: x.m || null }; st.v['r' + i + 'n'] = x.n; st.v['r' + i + 's'] = x.s; st.v['r' + i + 'B'] = x.B; st.v['r' + i + 'L'] = x.L; st.v['r' + i + 'D'] = x.D; st.v['r' + i + 'a'] = x.a; st.rows[i].name = x.n; }); pick.rx = true; }
  if (r.padc) { const skip = ['control_no', 'date', 'name', 'age', 'address', 'sex']; Object.entries(r.padc.v || {}).forEach(([k, v]) => { if (!skip.includes(k)) st.v[k] = v; }); Object.entries(r.padc.k || {}).forEach(([k, v]) => { if (k !== 'male' && k !== 'female') st.k[k] = v; }); pick[r.padc.kind] = true; }
}
function fillPatientList() {
  const dl = document.getElementById('pw-ptlist'); if (!dl) return;
  dl.innerHTML = list('patient').sort((a, b) => pname(a).localeCompare(pname(b))).map(p => `<option value="${esc(pname(p))}${p.dob ? ' · ' + esc(age(p.dob)) : ''}">`).join('');
}
function findPatient(val) { return list('patient').find(p => `${pname(p)}${p.dob ? ' · ' + age(p.dob) : ''}` === val); }

async function mount(q) {
  if (st.dev === null) { try { st.dev = (await idb.get('meta', 'devCode')) || ''; } catch { st.dev = ''; } }
  formulary();
  const p = q.get('p'), from = q.get('from'), enc = q.get('enc');
  if (p && (p !== st.pid || (enc && enc !== st.enc))) { initPatient(p, enc); st.enc = enc || ''; }
  else if (!st.mounted) resetState();
  const dc = q.get('dc'); if (dc || enc) pick.rx = true;
  if (dc) { const x = S.rec.get(dc); if (x) { st.meds = arr(x.homeMeds).join('\n'); st.held = []; if (x.dcfu) st.v.follow = disp(new Date(x.dcfu + 'T00:00')); if (x.dcDx) { const d = lines(x.dcDx); st.v.diagnosis_1 = (d[0] || '').slice(0, 120); st.v.diagnosis_2 = (d[1] || '').slice(0, 120); } } }
  if (from || enc || dc) { if (from) loadFrom(from); history.replaceState(null, '', '#/print' + (p ? '?p=' + p : '')); }
  st.mounted = true;
  const root = document.getElementById('pw-root'); if (!root) return;
  KINDS.forEach(renderSheet);
  if (!st.v.control_no || !st.auto) refreshControl(); else setValue('control_no', st.v.control_no);
  fillPatientList();
  const mt = document.getElementById('pw-meds'); if (mt) { mt.value = st.meds || ''; mt.addEventListener('input', () => { st.meds = mt.value; medCheck(); }); }
  const pt = document.getElementById('pw-pt'); if (st.pid) pt.value = pname(S.rec.get(st.pid)) + (S.rec.get(st.pid).dob ? ' · ' + age(S.rec.get(st.pid).dob) : '');
  pt.addEventListener('change', () => { const x = findPatient(pt.value); if (x) { initPatient(x.id); remountSheets(); const m = document.getElementById('pw-meds'); if (m) m.value = st.meds || ''; medCheck(); } else if (!pt.value.trim() && st.pid) { initPatient(''); remountSheets(); } });
  document.getElementById('pw-signer').value = String(st.signer);
  document.getElementById('pw-signer').addEventListener('change', e => { st.signer = +e.target.value; try { localStorage.setItem('emr:signer', String(st.signer)); } catch { } ['cert', 'ref', 'req'].forEach(renderSheet); });
  $$('#pw-root [data-pk]').forEach(i => i.addEventListener('change', () => { pick[i.dataset.pk] = i.checked; showSections(); }));
  ['pw-meals', 'pw-qty', 'pw-days', 'pw-timing'].forEach(id => document.getElementById(id).addEventListener(id === 'pw-meals' ? 'change' : 'input', toolChange));
  document.getElementById('pw-fudate').addEventListener('change', e => { if (e.target.value) setValue('follow', disp(new Date(e.target.value + 'T00:00'))); });
  document.getElementById('pw-tiles').innerHTML = tiles();
  showSections(); syncTools(); alerts(); medCheck();
}
function remountSheets() {
  KINDS.forEach(renderSheet); refreshControl();
  const pt = document.getElementById('pw-pt'), p = S.rec.get(st.pid); if (pt && p) pt.value = pname(p) + (p.dob ? ' · ' + age(p.dob) : '');
  syncTools(); alerts();
}

/* ================= actions ================= */
Object.assign(ACTIONS, {
  'pw-save': () => savePdf(),
  'pw-page': el => { goPage(+el.dataset.n); st.sel = st.page * NROWS; syncTools(); },
  'pw-fillmeds': () => { const ls = medLinesNow(); if (!ls.length) { toast('No medicines in the box above.'); return; } const have = new Set(); for (let i = 0; i < TROWS; i++) have.add(norm(st.v['r' + i + 'n'] || '')); st.rows.forEach((r, i) => { if (r.raw && (st.v['r' + i + 'n'] || '').trim()) have.add(r.raw); }); const nw = ls.flatMap(splitPlan).filter(l => !have.has(norm(CLIN.medParse(l).head)) && !have.has(norm(l))); if (!nw.length) { toast('Those medicines are already on the pad.'); return; } fillLines(nw); },
  'pw-pick': el => pickPrep(+el.dataset.q, el.dataset.k),
  'pw-panel': el => { Object.values(REQID).forEach(id => { if (!el.dataset.k) setCheck(id, false); }); (PANELS[el.dataset.k] || []).forEach(t => setCheck(REQID[t], true)); },
  'pw-repeat': () => {
    const p = S.rec.get(st.pid); if (!p) { toast('Choose the patient first.'); return; }
    const last = forPatient(st.pid).filter(r => r.type === 'rx').sort(byDateDesc)[0]; if (!last) { toast('No earlier prescription for this patient.'); return; }
    const n = last.pad ? last.pad.rows.map(x => [x.n, [x.B && 'B ' + x.B, x.L && 'L ' + x.L, x.D && 'D ' + x.D].filter(Boolean).join(' · ') || x.s, x.a]) : arr(last.rx_drug).map((d, i) => [d, arr(last.rx_sig)[i] || '', arr(last.rx_qty)[i] || '']);
    dialog(`<h2 style="margin-top:0">Repeat the prescription of ${escx(fmtDate(last.date))}</h2><form data-submit="padrep" data-id="${last.id}" class="fgrid">
      ${n.map((x, i) => `<div class="mrow" style="grid-template-columns:minmax(0,1fr) 150px;align-items:center"><div><b>${escx(x[0])}</b><div class="sm mut">${escx([x[1], x[2]].filter(Boolean).join(' · '))}</div></div><label class="f"><span class="sr">Action</span><select name="a${i}"><option value="c">Continue</option><option value="s">Stop</option><option value="k">Leave out</option></select></label></div>`).join('')}
      <p class="sm mut" style="margin:0">Continue writes the line on the pad, where you can still change it. Stop also marks it stopped in the medication list. Leave out does neither.</p>
      <div class="row"><button class="btn primary" type="submit">Apply</button><button class="btn" type="button" data-act="close-dlg">Cancel</button></div></form>`);
  },
  'med-add': el => { const t = document.getElementById('pw-meds'); t.value = (t.value.trim() ? t.value.trim() + '\n' : '') + el.dataset.t; st.meds = t.value; medCheck(); },
  'mcp-open': () => {
    if (medLinesNow().length > 40) { toast('The Pad takes up to 40 medicines. Shorten the list first.', 7000); return; }
    const t = mcpText();
    window.open(MCP_URL, '_blank', 'noopener');
    (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast('Patient block copied. In the Pad tap “From EMR” and paste.', 8000),
      () => dialog(`<h2 style="margin-top:0">Copy this into the Pad</h2><p class="sm">Your browser blocked automatic copying. Select all, copy, then in the Pad tap <b>From EMR</b> and paste.</p><textarea id="mcp-manual" rows="6" readonly>${esc(t)}</textarea><div class="row" style="margin-top:10px"><button class="btn" data-act="close-dlg">Close</button></div>`));
  },
  'pw-new': () => { resetState(); const pt = document.getElementById('pw-pt'); if (pt) pt.value = ''; const mm = document.getElementById('pw-meds'); if (mm) mm.value = ''; remountSheets(); medCheck(); toast('Cleared. Nothing was saved.'); },
  'pw-mode': async el => { await saveSettings({ mode: el.dataset.mode }); $$('#pw-root [data-act=pw-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === el.dataset.mode))); toast(el.dataset.mode === 'stock' ? 'Pre-printed stock: only typed text is printed' : 'Full pad: letterhead and lines are printed'); },
  'pw-today': () => setValue('date', disp(new Date())),
  'pw-clearrow': () => clearRow(st.sel),
  'pw-days': el => { const m = st.rows[st.sel]?.m; if (!m) return; m.days = +el.dataset.d; genRow(st.sel); },
  'pw-tile': el => { const e = formulary().find(x => x.it.id === el.dataset.id && x.si === 0); if (!e) return; fillRow(firstEmpty(), e, {}); alerts(); },
  'pw-qf': () => { const t = document.getElementById('pw-qf'); quickFill(t.value); t.value = ''; },
  'pw-fu': el => {
    if (el.dataset.u === 'x') { setValue('follow', ''); document.getElementById('pw-fudate').value = ''; return; }
    const d = new Date(); if (el.dataset.u === 'd') d.setDate(d.getDate() + +el.dataset.n); else d.setMonth(d.getMonth() + +el.dataset.n);
    setValue('follow', disp(d)); document.getElementById('pw-fudate').value = ymd(d);
  },
});

/* settings card: letterhead for the pad, supply, print shifts, formulary additions, device code */
function settingsCard() {
  const s = S.settings, lh = LH();
  return `<div class="card"><h2 style="margin-top:0">Print pad: letterhead, formulary, numbering</h2>
  <form data-submit="padset" class="fgrid">
    <div class="grid w2">${fld('First physician', 'd1', lh.d1)}${fld('Credential line', 'd1s', lh.d1s)}${fld('Second physician (blank = none)', 'd2', lh.d2)}${fld('Credential line', 'd2s', lh.d2s)}</div>
    ${fld('Clinic block (one line per row, max 8)', 'left', lh.left, { area: 1, rows: 6 })}
    ${fld('Affiliations block (one line per row, max 8)', 'right', lh.right, { area: 1, rows: 6 })}
    <div class="grid">${fld('Name above licence', 'sig', lh.sig)}${fld('PRC Lic. No.', 'lic', lh.lic)}${fld('PTR No.', 'ptr', lh.ptr)}${fld('Second physician PRC No.', 'lic2', lh.lic2)}</div>
    <div class="grid">${sel('Supply for maintenance drugs', 'supply', String(s.supply || 90), [['30', '1 month (30 days)'], ['60', '2 months (60 days)'], ['90', '3 months (90 days)']])}${fld('Print shift X (mm)', 'ox', s.ox ?? 0, { type: 'number' })}${fld('Print shift Y (mm)', 'oy', s.oy ?? 0, { type: 'number' })}</div>
    <p class="sm mut" style="margin:0">Print shifts apply only in Pre-printed stock mode (positive = right / down).</p>
    ${fld('My formulary additions or overrides (one per line: brand|dose|form||class|qty|pattern|days|timing|directions|amount|flag)', 'formAdd', s.formAdd || '', { area: 1, rows: 5 })}
    <div><button class="btn primary" type="submit">Save</button></div>
  </form>
  <hr style="border:0;border-top:1px solid var(--line);margin:14px 0">
  <form data-submit="devcode" class="fgrid"><b>Certificate numbering on this device</b>
    <p class="sm mut" style="margin:0">Only for certificates made with the built-in print. The Mercado Clinic Pad issues the plain numbers (2026-0015…), so the built-in print defaults to letter E (2026-E0001…). If you use the built-in print on more than one device, give each its own letter so numbers never clash after a merge. Next number here: <b>${esc(nextControl())}</b></p>
    <div class="grid">${fld('Device code (one letter, default E)', 'code', st.dev || '')}</div><div><button class="btn" type="submit">Save device code</button></div></form></div>`;
}
Object.assign(SUBMITS, {
  async padgen(f) {
    const o = getForm(f), add = [];
    for (const k in o) { const i = +k.slice(1), g = o[k].trim(), n = st.v['r' + i + 'n'], m = st.rows[i].m, it = m && byId[m.id]; if (!g) { st.rows[i].gok = true; if (it) it.gname = it.gen; continue; }
      if (it) { const s0 = it.strengths.map(s => s.s + (s.meals ? '@' + s.meals : '')).join(';'); add.push([it.gen, s0, it.form, g, it.cls, it.qty ?? '', it.meals, it.days, it.timing, it.freq, it.amt, it.flag].join('|')); it.gname = g; genRow(i); }
      else { setValue('r' + i + 's', (g + (st.v['r' + i + 's'] ? ' · ' + st.v['r' + i + 's'] : '')).slice(0, 160)); add.push(rowEntry(i, g) || [CLIN.medParse(n).name.toUpperCase(), CLIN.medParse(n).dose || '', '', g, 'Added', 1, 'B', 0].join('|')); } }
    if (add.length) await saveSettings({ formAdd: [String(S.settings.formAdd || '').trim(), ...add].filter(Boolean).join('\n') });
    askedNew = add.map(l => l.split('|').slice(0, 2).join(' ').trim()).filter((x, i) => !st.rows.some(q => q.m && byId[q.m.id] && add[i].startsWith(byId[q.m.id].gen + '|')));
    closeDialog(); savePdf(true);
  },
  async padrep(f) {
    const o = getForm(f), r = S.rec.get(f.dataset.id), stop = []; let n = 0, full = 0;
    const src = r.pad ? r.pad.rows : arr(r.rx_drug).map((d, i) => ({ n: d, s: arr(r.rx_sig)[i] || '', a: arr(r.rx_qty)[i] || '', B: '', L: '', D: '' }));
    src.forEach((x, k) => {
      if (o['a' + k] === 's') { stop.push(x.n); return; } if (o['a' + k] !== 'c') return;
      const i = freeRow(); if (i < 0) { full++; return; }
      st.rows[i] = { m: x.m ? { ...x.m } : null, name: x.n, gen: x.n }; ['n', 's', 'B', 'L', 'D', 'a'].forEach(c => setValue('r' + i + c, x[c] || '')); n++;
    });
    if (stop.length) await CLIN.stop(st.pid, stop);
    closeDialog(); renderSheet('rx'); syncTools(); alerts(); toast(`${n} line${n === 1 ? '' : 's'} written${stop.length ? ', ' + stop.length + ' marked stopped' : ''}${full ? ', ' + full + ' did not fit' : ''}. Check doses and amounts.`, 7000);
  },
  async padset(f) {
    const o = getForm(f);
    await saveSettings({ lh: { d1: o.d1, d1s: o.d1s, d2: o.d2, d2s: o.d2s, left: o.left, right: o.right, sig: o.sig, lic: o.lic, ptr: o.ptr, lic2: o.lic2 }, supply: +o.supply || 90, ox: +o.ox || 0, oy: +o.oy || 0, formAdd: o.formAdd || '' });
    toast('Saved');
  },
  async devcode(f) {
    st.dev = (getForm(f).code || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 1);
    await setMeta('devCode', st.dev); toast(st.dev ? 'Device code ' + st.dev + ' saved' : 'Device code cleared'); render();
  },
});

window.PADWB = { joinLists: (older, newer) => !older.trim() ? newer : lastWins(older + '\n' + newer), html, mount, settingsCard, nextControl, formulary, allergyHits, ps, n2, tw, fitZ, wrapTxt, LH, _t: { medScan, allergyHits, parseQuery, search, formulary, nextControl, pageContent, buildPdf, st, LAYOUT, parseDisp, quickFill, resolve, readRx, splitPlan, rxFor, settleLine, learnTyped, fillLines, pagesUsed, noGeneric, fillRow, genRow, savePdf, persist } };
})();

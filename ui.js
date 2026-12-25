'use strict';
/* v1.1.0 look and layout: side menu, top bar with patient search, dashboard, patient header, visit side panel.
   Display only: reads records, never changes them. The light/dark choice is kept per device. */
const UI = (() => {
  const P = {
    bed: 'M3 19V6M3 16h18v3M21 16v-3a3 3 0 0 0-3-3h-8v6M6.500 12.500a1.750 1.750 0 1 0 0-3.500 1.750 1.750 0 0 0 0 3.500',
    home: 'M3 10.5 12 3l9 7.5M5.5 9v11h13V9M10 20v-6h4v6', cal: 'M4 5.5h16v15H4zM4 10h16M8 3v4M16 3v4M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01',
    users: 'M9 11.5a3.7 3.7 0 1 0 0-7.4 3.7 3.7 0 0 0 0 7.4M2.5 20c0-3.6 2.9-5.8 6.5-5.8s6.5 2.2 6.5 5.8M16 4.6a3.5 3.5 0 0 1 0 6.6M18 14.6c2.2.7 3.5 2.6 3.5 5.4', print: 'M7 9V3h10v6M7 17H4V9h16v8h-3M7 14h10v7H7z',
    cloud: 'M7 18.5a4.5 4.5 0 0 1-.4-9A6 6 0 0 1 18 11a3.8 3.8 0 0 1-.5 7.5M12 20v-8M9 14.5l3-3 3 3', search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13M20 20l-4.8-4.8',
    addp: 'M10 11.5a3.7 3.7 0 1 0 0-7.4 3.7 3.7 0 0 0 0 7.4M3.5 20c0-3.6 2.9-5.8 6.5-5.8 1.2 0 2.3.3 3.3.7M18 14v6M15 17h6', note: 'M6 3h9l4 4v14H6zM14.5 3v5H19M9 12h7M9 16h7', check: 'M4.5 12.5 10 18 19.5 7',
    heart: 'M12 20S4 15.2 4 9.300A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 8 2.300C20 15.2 12 20 12 20M4.5 12H9l1.5-2.500L13 14l1.2-2H19.5', rx: 'M5 20V4h6a4 4 0 0 1 0 8H5M10 12l8 8M18 12.500l-6.5 7.5', cert: 'M5 3h14v12H5zM8.5 7h7M8.5 10.500h4M12 15v6l2.5-1.600L17 21v-6',
    clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7v5l3.5 2', alert: 'M12 3.5 21.5 20h-19zM12 10v4.500M12 17.300h.01', sun: 'M12 16.500a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9M12 2v2.500M12 19.500V22M2 12h2.500M19.5 12H22M5 5l1.7 1.700M17.3 17.3 19 19M19 5l-1.7 1.700M6.7 17.3 5 19', moon: 'M20 14.500A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5',
  };
  const ic = (n, s = 22) => `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[n]}"/></svg>`;
const mark = '<svg class="mark" viewBox="0 0 40 40" aria-hidden="true"><rect x=".6" y=".6" width="38.800" height="38.800" rx="10.500" fill="#10254a" stroke="#3b6b93"/><path d="M16 8.500h8V16h7.500v8H24v7.500h-8V24H8.500v-8H16z" fill="#fff"/><path d="M8.500 20.500h6l1.600-3.500 3 8.500 2.700-10 2 5h7.700" fill="none" stroke="#0b8fa0" stroke-width="2" stroke-linejoin="round"/><path d="M33 4.500l.9 2.600 2.600.9-2.600.9L33 11.500l-.9-2.600-2.600-.9 2.600-.9z" fill="#5fe0e6"/></svg>';

  /* ---------- light / dark ---------- */
  const theme = () => { try { return localStorage.getItem('emr:theme') || (matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light'); } catch { return 'light'; } };
  const setTheme = t => { try { localStorage.setItem('emr:theme', t); } catch { } document.documentElement.dataset.theme = t; };
  document.documentElement.dataset.theme = theme();   // follows the device until you choose

  const initials = p => ((p.first || '')[0] || '') + ((p.last || '')[0] || '');
  const hue = s => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 6; return h; };
  const avatar = (p, big) => `<span class="av av${hue(p.id || p.last || '')}${big ? ' big' : ''}" aria-hidden="true">${esc(initials(p).toUpperCase() || '?')}</span>`;
  const doctor = () => { const n = String(S.settings.name || S.settings.lh?.d1 || '').split(',')[0].trim().replace(/^dr\.?\s+/i, ''); return n ? 'Dr. ' + n.split(/\s+/).pop() : ''; };

  function shell(active, main) {
    const L = (h, k, i, t) => `<a href="#/${h}" class="${active === k ? 'on' : ''}"${active === k ? ' aria-current="page"' : ''}>${ic(i)}<span>${t}</span></a>`;
    return `<div class="app"><nav class="nav" aria-label="Main"><div class="brand">${mark}<div>Mercado Medical Clinic<span class="ver">EMR v${VERSION}</span></div></div>
      ${L('', 'dash', 'home', 'Dashboard')}${L('?d=' + today(), 'today', 'cal', 'Calendar')}${L('patients', 'patients', 'users', 'Patients')}${L('admissions', 'admissions', 'bed', 'Admitted')}${L('print', 'print', 'rx', 'Clinic Pad')}${L('settings', 'settings', 'cloud', 'Backup')}
      <button type="button" class="themeb" data-act="theme" aria-label="Switch between light and dark">${ic(theme() === 'dark' ? 'sun' : 'moon', 20)}<span>${theme() === 'dark' ? 'Light mode' : 'Dark mode'}</span></button></nav>
    <main><div class="topbar"><div class="gs"><label class="sr" for="gsearch">Find a patient</label>${ic('search', 19)}<input type="search" id="gsearch" placeholder="Find a patient by name or phone" autocomplete="off"><div id="gres" hidden></div></div>
      <a class="btn sm ghost" href="#/patient/new" title="New patient">${ic('addp', 20)}<span>Patient</span></a><a class="btn sm ghost" href="#/appt/new?d=${today()}" title="New appointment">${ic('cal', 20)}<span>Appointment</span></a><button type="button" class="btn sm ghost themet" data-act="theme" aria-label="Switch between light and dark">${ic(theme() === 'dark' ? 'sun' : 'moon', 20)}</button><span class="vertop">MMC EMR v${VERSION}</span></div>
      <div id="banner">${bannerHTML()}</div>${main}</main></div>`;
  }

  /* ---------- dashboard ---------- */
  /* Original night-sky art: Hippocrates with the staff of Asclepius (one serpent); a heartbeat crosses the sky to the staff. */
  const SKY = `<svg class="sky" viewBox="0 0 900 230" preserveAspectRatio="xMaxYMax slice" aria-hidden="true"><defs>
    <linearGradient id="sg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#070d1f"/><stop offset=".6" stop-color="#10254a"/><stop offset="1" stop-color="#1c4a6b"/></linearGradient>
    <radialGradient id="gl"><stop offset="0" stop-color="#9ff6f2" stop-opacity=".95"/><stop offset=".25" stop-color="#5fe0e6" stop-opacity=".5"/><stop offset="1" stop-color="#5fe0e6" stop-opacity="0"/></radialGradient>
    <linearGradient id="hi" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2f9aa9"/><stop offset="1" stop-color="#17566f"/></linearGradient><linearGradient id="bt" gradientUnits="userSpaceOnUse" x1="470" y1="0" x2="590" y2="0"><stop offset="0" stop-color="#5fe0e6" stop-opacity="0"/><stop offset="1" stop-color="#5fe0e6"/></linearGradient></defs>
    <rect width="900" height="230" fill="url(#sg)"/><g fill="#fff"><circle cx="335" cy="42" r="1.5" opacity="0.35"/><circle cx="78" cy="141" r="0.7" opacity="0.7"/><circle cx="600" cy="18" r="0.9" opacity="0.35"/><circle cx="92" cy="115" r="1.5" opacity="0.35"/><circle cx="250" cy="27" r="1.5" opacity="0.35"/><circle cx="850" cy="148" r="0.7" opacity="0.5"/><circle cx="649" cy="19" r="1.5" opacity="0.35"/><circle cx="230" cy="15" r="0.9" opacity="0.7"/><circle cx="433" cy="40" r="0.7" opacity="0.7"/><circle cx="577" cy="50" r="0.7" opacity="0.5"/><circle cx="385" cy="28" r="0.7" opacity="0.35"/><circle cx="637" cy="56" r="1.5" opacity="0.95"/><circle cx="799" cy="84" r="1.5" opacity="0.95"/><circle cx="374" cy="80" r="0.9" opacity="0.5"/><circle cx="719" cy="66" r="0.7" opacity="0.7"/><circle cx="541" cy="130" r="1.1" opacity="0.95"/><circle cx="298" cy="22" r="0.7" opacity="0.95"/><circle cx="172" cy="91" r="0.9" opacity="0.95"/><circle cx="435" cy="14" r="0.7" opacity="0.7"/><circle cx="352" cy="93" r="1.5" opacity="0.95"/><circle cx="74" cy="27" r="1.1" opacity="0.95"/><circle cx="717" cy="20" r="0.7" opacity="0.7"/><circle cx="666" cy="118" r="1.1" opacity="0.95"/><circle cx="688" cy="92" r="0.7" opacity="0.95"/><circle cx="367" cy="47" r="0.7" opacity="0.95"/><circle cx="64" cy="59" r="1.1" opacity="0.5"/><circle cx="760" cy="67" r="1.5" opacity="0.95"/><circle cx="896" cy="131" r="0.7" opacity="0.5"/><circle cx="463" cy="106" r="1.1" opacity="0.5"/><circle cx="842" cy="114" r="1.1" opacity="0.95"/><circle cx="371" cy="101" r="0.9" opacity="0.5"/><circle cx="88" cy="49" r="0.9" opacity="0.5"/><circle cx="678" cy="63" r="0.7" opacity="0.95"/><circle cx="855" cy="50" r="1.1" opacity="0.7"/><circle cx="8" cy="41" r="1.5" opacity="0.7"/><circle cx="628" cy="148" r="1.1" opacity="0.5"/><circle cx="711" cy="135" r="0.7" opacity="0.95"/><circle cx="895" cy="147" r="1.5" opacity="0.95"/><circle cx="412" cy="104" r="0.7" opacity="0.95"/><circle cx="653" cy="106" r="0.7" opacity="0.5"/><circle cx="72" cy="57" r="1.5" opacity="0.5"/><circle cx="116" cy="91" r="0.7" opacity="0.35"/><circle cx="4" cy="149" r="0.9" opacity="0.35"/><circle cx="376" cy="10" r="0.7" opacity="0.5"/><circle cx="632" cy="100" r="0.9" opacity="0.7"/><circle cx="359" cy="97" r="1.5" opacity="0.35"/><circle cx="122" cy="128" r="1.5" opacity="0.95"/><circle cx="499" cy="83" r="0.7" opacity="0.5"/><circle cx="108" cy="91" r="1.1" opacity="0.95"/><circle cx="852" cy="45" r="0.7" opacity="0.5"/><circle cx="544" cy="96" r="0.9" opacity="0.35"/><circle cx="780" cy="139" r="1.1" opacity="0.35"/><circle cx="716" cy="70" r="1.1" opacity="0.5"/><circle cx="368" cy="61" r="1.1" opacity="0.5"/><circle cx="631" cy="53" r="0.9" opacity="0.95"/><circle cx="761" cy="62" r="0.9" opacity="0.95"/><circle cx="368" cy="11" r="0.7" opacity="0.7"/><circle cx="487" cy="70" r="0.9" opacity="0.7"/><circle cx="461" cy="93" r="1.1" opacity="0.35"/><circle cx="229" cy="30" r="0.9" opacity="0.95"/><circle cx="205" cy="90" r="0.9" opacity="0.95"/><circle cx="643" cy="4" r="1.5" opacity="0.7"/><circle cx="822" cy="25" r="0.7" opacity="0.95"/><circle cx="805" cy="55" r="1.5" opacity="0.5"/><circle cx="448" cy="89" r="0.7" opacity="0.95"/><circle cx="478" cy="106" r="0.7" opacity="0.5"/><circle cx="178" cy="36" r="0.7" opacity="0.5"/><circle cx="608" cy="123" r="0.9" opacity="0.95"/><circle cx="677" cy="93" r="0.9" opacity="0.5"/><circle cx="25" cy="7" r="0.7" opacity="0.5"/><circle cx="448" cy="53" r="0.9" opacity="0.35"/><circle cx="261" cy="58" r="1.1" opacity="0.5"/><circle cx="786" cy="87" r="1.1" opacity="0.95"/><circle cx="858" cy="37" r="0.7" opacity="0.7"/><circle cx="473" cy="136" r="1.5" opacity="0.5"/><circle cx="548" cy="42" r="0.7" opacity="0.95"/><circle cx="799" cy="50" r="0.7" opacity="0.5"/><circle cx="180" cy="40" r="1.5" opacity="0.35"/><circle cx="573" cy="19" r="1.1" opacity="0.95"/><circle cx="807" cy="31" r="0.7" opacity="0.5"/><circle cx="199" cy="74" r="0.7" opacity="0.35"/><circle cx="523" cy="119" r="0.7" opacity="0.35"/><circle cx="457" cy="87" r="0.9" opacity="0.7"/><circle cx="467" cy="134" r="1.5" opacity="0.5"/><circle cx="719" cy="137" r="1.1" opacity="0.5"/><circle cx="864" cy="118" r="0.9" opacity="0.95"/><circle cx="128" cy="104" r="1.5" opacity="0.7"/><circle cx="78" cy="65" r="1.5" opacity="0.35"/><circle cx="221" cy="81" r="0.7" opacity="0.5"/><circle cx="737" cy="97" r="0.9" opacity="0.7"/><circle cx="144" cy="123" r="0.9" opacity="0.35"/><circle cx="411" cy="128" r="0.9" opacity="0.5"/><circle cx="169" cy="114" r="1.5" opacity="0.7"/><circle cx="435" cy="54" r="1.1" opacity="0.7"/><circle cx="98" cy="97" r="0.7" opacity="0.7"/></g>
    <circle cx="872" cy="84" r="13" fill="#dbe9f5" opacity=".9"/><circle cx="868" cy="81" r="2.500" fill="#b4c8dc"/><circle cx="876" cy="88" r="3" fill="#b4c8dc"/>
    <path d="M0 196Q150 168 300 190T620 184T900 178V230H0z" fill="#0c1c3a"/><path d="M0 214Q200 190 430 210T900 200V230H0z" fill="#081329"/>
    <path class="beat" d="M470 150h70l9-8 9 8h12l5 6 8-40 9 56 7-22h18q11-14 22 0H722" fill="none" stroke="url(#bt)" stroke-width="2.200" stroke-linejoin="round"/>
    <circle cx="728" cy="112" r="50" fill="url(#gl)" opacity=".5"/>
    <path d="M790 122C764 124 748 136 742 156C735 182 733 206 731 230H862C859 200 853 172 842 152C834 134 816 124 790 122z" fill="#e6edf5"/>
    <path d="M806 124C826 128 838 140 845 158C855 182 860 206 862 230H770C772 204 784 172 806 124z" fill="url(#hi)"/>
    <path d="M806 126Q784 172 772 230M822 132Q802 178 794 230M836 146Q822 188 818 230M848 172Q842 204 841 230" fill="none" stroke="#0f5866" stroke-width="1.300" opacity=".65"/>
    <path d="M764 134Q754 168 750 230M780 128Q766 160 762 196" fill="none" stroke="#a9b9cc" stroke-width="1.300"/>
    <path d="M779 116h23v13q-11 9-23 0z" fill="#d9a67e"/>
    <path d="M790 66C774 66 768 78 768 95C768 113 778 126 790 126C803 126 813 113 813 95C813 78 807 66 790 66z" fill="#e6b78f"/>
    <circle cx="766" cy="84" r="6" fill="#d3dbe6"/><circle cx="764" cy="93" r="6.5" fill="#d3dbe6"/><circle cx="765" cy="103" r="6" fill="#d3dbe6"/><circle cx="814" cy="84" r="6" fill="#d3dbe6"/><circle cx="816" cy="93" r="6.5" fill="#d3dbe6"/><circle cx="815" cy="103" r="6" fill="#d3dbe6"/><circle cx="769" cy="111" r="6.5" fill="#dfe6ef"/><circle cx="775" cy="119" r="7" fill="#dfe6ef"/><circle cx="783" cy="126" r="7.5" fill="#dfe6ef"/><circle cx="791" cy="129" r="7.5" fill="#dfe6ef"/><circle cx="799" cy="126" r="7.5" fill="#dfe6ef"/><circle cx="806" cy="119" r="7" fill="#dfe6ef"/><circle cx="811" cy="111" r="6.5" fill="#dfe6ef"/>
    <path d="M775 108Q783 101 790.500 105Q798 101 806 108Q799 113 790.500 110Q782 113 775 108z" fill="#eef2f7"/><path d="M785 115.500Q790.500 119.500 796 115.500" fill="none" stroke="#9b5a43" stroke-width="1.800" stroke-linecap="round"/>
    <path d="M774 88Q780 84 786 87.500M795 87.500Q801 84 807 88" fill="none" stroke="#c3ccd8" stroke-width="2.800" stroke-linecap="round"/><circle cx="780.500" cy="94" r="2" fill="#20202a"/><circle cx="800.500" cy="94" r="2" fill="#20202a"/><path d="M790.500 92Q787 101 792 102" fill="none" stroke="#b98058" stroke-width="1.500" stroke-linecap="round"/><path d="M780 77.500Q790 74.500 801 77.500" fill="none" stroke="#c99871" stroke-width="1.200" stroke-linecap="round"/>
    <path d="M728 62V230" stroke="#8a6440" stroke-width="5.500" stroke-linecap="round"/><path d="M726.500 64V230" stroke="#b98d5f" stroke-width="1.500"/>
    <path d="M728 214C742 208 742 196 728 190C714 184 714 172 728 166M728 142C742 136 742 122 728 116C716 111 715 100 724 94" fill="none" stroke="#5fe0e6" stroke-width="5" stroke-linecap="round"/><path d="M728 166C742 160 742 148 728 142" fill="none" stroke="#5fe0e6" stroke-width="5" stroke-linecap="round"/>
    <path d="M722 97C722 88 730 82 738 85C743 87 743 92 738 94C733 96 728 95 726 99z" fill="#9ff6f2"/><circle cx="735" cy="88.500" r="1.300" fill="#08303a"/>
    <path d="M764 142C752 146 744 152 736 154" fill="none" stroke="#e6edf5" stroke-width="17" stroke-linecap="round"/><path d="M742 153Q732 150 724 151" fill="none" stroke="#e6b78f" stroke-width="10" stroke-linecap="round"/><path d="M723 147.500h9M722.500 151h9M723 154.500h9" stroke="#c18f68" stroke-width="1"/></svg>`;
  // Original one-liners, one a day
  const CALM = ['Calm mind, steady hands.', 'Listen first. The history is the map.', 'Patience is also a treatment.', 'Clear notes light the way back.', 'Trust your training, then check the dose.', 'Quiet focus, one patient at a time.', 'Balance in all things, electrolytes included.'];
  const calm = () => CALM[Math.floor(Date.now() / 864e5) % CALM.length];
  const nameOf = a => { const p = S.rec.get(a.pid); return p && !p.deleted ? { p, html: `<a href="#/patient/${p.id}">${esc(pname(p))}</a>` } : { p: null, html: esc(a.walkin || '(no name)') }; };
  const seenIds = () => new Set(list('encounter').filter(e => e.date === today()).map(e => e.pid));
  const apptRow = (a, withDate) => {
    const { p, html } = nameOf(a), done = a.status === 'done' || (!withDate && seenIds().has(a.pid));
    return `<div class="ap${done ? ' done' : ''}">${avatar(p || { last: a.walkin || '?' })}<div class="ap-m"><div class="t">${html}</div><div class="sm mut">${withDate ? esc(fmtDate(a.date)) + ' · ' : ''}${esc(a.time || 'No time set')}${a.reason ? ' · ' + esc(a.reason) : ''}</div></div>
      ${done ? '<span class="chip ok">Seen</span>' : `${p ? `<a class="btn sm" href="#/encounter/new?p=${p.id}">Start visit</a>` : ''}${withDate ? '' : `<button class="btn sm" data-act="appt-status" data-id="${a.id}" data-s="done">Done</button>`}`}</div>`;
  };
  function dashboard() {
    const t = today(), h = new Date().getHours(), ap = activeAppts(), byTime = (a, b) => (a.date + (a.time || '99')).localeCompare(b.date + (b.time || '99'));
    const now = ap.filter(a => a.date === t).sort(byTime), vis = seenIds(), isSeen = a => a.status === 'done' || vis.has(a.pid), left = now.filter(a => !isSeen(a)).length, seen = new Set([...vis, ...now.filter(isSeen).map(a => a.pid || a.id)]).size;
    const mFu = ap.filter(a => a.reason === 'Follow-up' && (a.date || '').startsWith(t.slice(0, 7))).length;
    const enc = list('encounter');
    const from = addDays(t, -60), due = ap.filter(a => a.pid && a.date < t && a.date >= from && a.status !== 'done' && !enc.some(e => e.pid === a.pid && e.date >= a.date) && nameOf(a).p).sort(byTime).reverse();
    const last = {}; for (const e of enc) if (!last[e.pid] || e.date > last[e.pid]) last[e.pid] = e.date;
    const recent = Object.keys(last).map(id => S.rec.get(id)).filter(p => p && !p.deleted).sort((a, b) => last[b.id].localeCompare(last[a.id])).slice(0, 5);
    const week = [1, 2, 3, 4, 5, 6, 7].map(n => { const d = addDays(t, n); return { d, n: ap.filter(a => a.date === d).length }; }), mx = Math.max(1, ...week.map(w => w.n));
    const drafts = SAFETY.draftList();
    const who = doctor();
    const stat = (i, n, l, c, href) => `<a class="stat ${c}" href="${href}"><span class="si">${ic(i, 24)}</span><b>${n}</b><span>${l}</span></a>`;
    const quick = (i, l, href, act) => act ? `<button type="button" class="qa" data-act="${act}">${ic(i, 24)}<span>${l}</span></button>` : `<a class="qa" href="${href}">${ic(i, 24)}<span>${l}</span></a>`;
    return `<section class="hero">${SKY}<div><p>${new Date().toLocaleDateString('en-PH', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</p><h1>Good ${h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening'}${who ? ', ' + esc(who) : ''}</h1><p class="calm">${calm()}</p></div></section>
    <div class="stats">${stat('users', now.length, 'Booked today', 's1', '#/?d=' + t)}${stat('clock', left, 'Still to see', 's2', '#/?d=' + t)}${stat('check', seen, 'Seen today', 's3', '#/?d=' + t)}${stat('cal', mFu, 'Follow-ups this month', 's4', '#/?d=' + t)}</div>
    <div class="qas">${quick('addp', 'New patient', '#/patient/new')}${quick('note', 'New visit', '', 'pick-visit')}${quick('cal', 'Appointment', '#/appt/new?d=' + t)}${quick('rx', 'Rx and forms', '#/print')}</div>
    ${drafts.length ? `<div class="card"><h2 class="ch">${ic('alert', 20)} Unsaved notes</h2>${drafts.map(d => { const p = S.rec.get(d.pid); return p ? `<a class="item" href="${d.href || `#/${d.type}/${d.id || 'new?p=' + d.pid}`}"><div class="t">${esc(pname(p))}</div><span class="sm mut">${esc(fmtDT(d.at))}</span></a>` : ''; }).join('')}</div>` : ''}
    <div class="dcols"><div>${WARD.dashCard()}<div class="card"><h2 class="ch">${ic('clock', 20)} Today’s schedule</h2>${now.map(a => apptRow(a)).join('') || `<div class="empty">${ic('cal', 34)}<p>No patients booked today.</p></div>`}</div>
      ${due.length ? `<div class="card"><h2 class="ch">${ic('alert', 20)} Past their follow-up date <span class="chip warn">${due.length}</span></h2><p class="sm mut" style="margin:0 0 4px">Booked in the last 60 days with no visit recorded since.</p>${due.slice(0, 6).map(a => apptRow(a, true)).join('')}</div>` : ''}</div>
      <div><div class="card"><h2 class="ch">${ic('cal', 20)} Next 7 days</h2>${week.map(w => `<a class="wk" href="#/?d=${w.d}"><span>${new Date(w.d + 'T00:00').toLocaleDateString('en-PH', { weekday: 'short', day: 'numeric' })}</span><i><em style="width:${w.n / mx * 100}%"></em></i><b>${w.n}</b></a>`).join('')}</div>
      <div class="card"><h2 class="ch">${ic('users', 20)} Recently seen</h2>${recent.map(p => `<a class="ap" href="#/patient/${p.id}">${avatar(p)}<div class="ap-m"><div class="t">${esc(pname(p))}</div><div class="sm mut">${esc(age(p.dob))} ${esc(p.sex || '')} · ${fmtDate(last[p.id])}</div></div></a>`).join('') || '<p class="mut sm" style="margin:0">Patients appear here after their first visit.</p>'}</div></div></div>
    <p class="mut sm">${list('patient').length} patients · ${enc.length} visits on this device</p>`;
  }

  /* ---------- patient page ---------- */
  const RI = { encounter: 'note', preop: 'heart', rx: 'rx', cert: 'cert', appt: 'cal', lab: 'heart', req: 'check', admission: 'bed' };
  const recRow = r => `<a class="item rec-${r.type}" href="#/${r.type}/${r.id}"><span class="ri">${ic(RI[r.type], 20)}</span><div class="ap-m"><div class="t">${esc(recSummary(r))}</div><div class="sm mut">${fmtDate(r.date)}</div></div><span class="chip">${REC_META[r.type][0]}</span></a>`;
  const alg = p => { const a = (p.allergies || '').trim(), none = /^(none|nil|nka|nkda|no known.*|wala|n\/a)\.?$/i.test(a); return `<div class="alg ${!a ? 'unk' : none ? 'none' : ''}">${ic('alert', 20)}<span>${!a ? 'No allergies recorded' : none ? 'Allergies: ' + esc(a) : '<b>Allergies: ' + esc(a) + '</b>'}</span></div>`; };
  const block = (t, v) => `<div class="pb"><h3>${t}</h3>${v ? `<div class="pre">${esc(v)}</div>` : '<div class="mut sm">Not recorded</div>'}</div>`;
  function patient(p, items) {
    const id = p.id;
    return `<section class="phead">${avatar(p, true)}<div class="ap-m"><h1>${esc(pname(p))}</h1><div class="sm">${esc(age(p.dob))} ${esc(p.sex || '')} · DOB ${fmtDate(p.dob) || '—'}${p.phone ? ' · ' + esc(p.phone) : ''}${p.address ? `<br>${esc(p.address)}` : ''}</div></div><a class="btn sm" href="#/patient/${id}/edit">Edit</a></section>
    ${alg(p)}
    <div class="row pacts"><a class="btn primary" href="#/encounter/new?p=${id}">+ Visit</a><a class="btn" href="#/preop/new?p=${id}">+ Preop</a><a class="btn" href="#/appt/new?p=${id}">+ Appt</a><a class="btn" href="#/admission/new?p=${id}">+ Admit</a><a class="btn" href="#/lab/new?p=${id}">+ Labs</a><a class="btn" href="#/print?p=${id}">⎙ Clinic Pad</a></div>
    ${WARD.ptLine(p)}${SAFETY.patientNote(id)}
    <div class="dcols"><div><h2>Timeline</h2><div class="card">${items.map(recRow).join('') || `<div class="empty">${ic('note', 34)}<p>No records yet.</p></div>`}</div></div>
    <div>${CLIN.medCard(p)}${CLIN.labCard(p)}<div class="card">${block('Comorbidities', p.comorbid)}${p.notes ? block('Notes', p.notes) : ''}</div></div></div>${SAFETY.historyHTML(p)}`;
  }

  /* ---------- visit side panel (wide screens) ---------- */
  function visitAside(p, prev) {
    return `<aside class="vside"><div class="card"><div class="ap">${avatar(p)}<div class="ap-m"><div class="t">${esc(pname(p))}</div><div class="sm mut">${esc(age(p.dob))} ${esc(p.sex || '')}</div></div></div>${alg(p)}${block('Comorbidities', p.comorbid)}${block('Current medications', CLIN.medsText(p))}${prev ? `<div class="pb"><h3>Previous visits</h3><div class="pre sm">${esc(prev)}</div></div>` : ''}</div></aside>`;
  }

  /* ---------- patient search in the top bar ---------- */
  document.addEventListener('input', e => {
    if (e.target.id !== 'gsearch') return;
    const q = e.target.value.trim().toLowerCase(), box = document.getElementById('gres'), visit = e.target.dataset.pick === 'visit';
    if (!q) { box.hidden = true; return; }
    const r = list('patient').filter(p => `${p.last} ${p.first} ${p.middle || ''} ${p.last} ${p.phone || ''}`.toLowerCase().includes(q)).sort((a, b) => pname(a).localeCompare(pname(b))).slice(0, 8);
    box.innerHTML = r.map(p => `<a class="ap" href="#/${visit ? 'encounter/new?p=' : 'patient/'}${p.id}">${avatar(p)}<div class="ap-m"><div class="t">${esc(pname(p))}</div><div class="sm mut">${esc(age(p.dob))} ${esc(p.sex || '')}${visit ? ' · start visit' : ''}</div></div></a>`).join('') || '<p class="mut sm" style="padding:10px 12px;margin:0">No patient found. <a href="#/patient/new">Add a new patient</a></p>';
    box.hidden = false;
  });
  document.addEventListener('click', e => { if (!e.target.closest('.gs')) { const b = document.getElementById('gres'); if (b) b.hidden = true; } });
  document.addEventListener('keydown', e => {
    if (e.target.id !== 'gsearch') return;
    if (e.key === 'Escape') document.getElementById('gres').hidden = true;
    if (e.key === 'Enter') { e.preventDefault(); const a = document.querySelectorAll('#gres a.ap'); if (a.length === 1) a[0].click(); }
  });
  function install() {
    Object.assign(ACTIONS, {
      theme: () => { setTheme(theme() === 'dark' ? 'light' : 'dark'); document.querySelectorAll('[data-act=theme]').forEach(b => { b.innerHTML = ic(theme() === 'dark' ? 'sun' : 'moon', 20) + (b.classList.contains('themeb') ? `<span>${theme() === 'dark' ? 'Light mode' : 'Dark mode'}</span>` : ''); }); },
      'pick-visit': () => { const g = document.getElementById('gsearch'); g.dataset.pick = 'visit'; g.placeholder = 'Who is the visit for? Type a name'; g.focus(); window.scrollTo(0, 0); },
    });
  }
  return { SKY, calm, shell, dashboard, patient, visitAside, avatar, alg, ic, mark, install };
})();

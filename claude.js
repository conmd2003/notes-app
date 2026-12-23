'use strict';
/* Direct Claude connection (v0.5.0), optional.
   - You paste your own Anthropic API key (console.anthropic.com). It is kept in this device's IndexedDB only: never in backups, never synced.
   - The only network call the app can make is to https://api.anthropic.com (CSP connect-src), and only when you tap "Ask Claude" with the
     "I removed names and identifiers" box ticked. You see and can edit the exact text first.
   - API use is billed to your Anthropic API account (separate from a claude.ai subscription). Check Anthropic's commercial terms for data retention
     before sending anything identifiable; this app sends age and sex only by default. */
(() => {
const MODELS = ['claude-sonnet-5-6', 'claude-opus-5-6', 'claude-haiku-5-5'];
const hasKey = () => { try { return localStorage.getItem('emr:ai') === '1'; } catch { return false; } };
const SYSTEM = 'You support a licensed physician (Internal Medicine, Philippines). Follow the requested output format exactly, in plain text. Use only the data given; say what is missing; mark anything you are not certain of as unverified. Never output a patient name or contact detail. You provide decision support; the physician decides.';

async function ask(prompt, maxTokens = 2000) {
  const key = await idb.get('meta', 'aiKey');
  if (!key) throw new Error('No API key saved on this device (Backup tab → Claude connection).');
  const model = S.settings.aiModel || MODELS[0], ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 90000);
  let res;
  try {
    res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST', signal: ctl.signal,
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      body: JSON.stringify({ model, max_tokens: maxTokens, system: SYSTEM, messages: [{ role: 'user', content: prompt }] }),
    });
  } catch (e) {
    throw new Error(e.name === 'AbortError' ? 'Claude did not answer within 90 seconds.' : 'Could not reach api.anthropic.com (offline or blocked).');
  } finally { clearTimeout(timer); }
  let j = null; try { j = await res.json(); } catch { }
  if (!res.ok) {
    const m = j && j.error && j.error.message ? j.error.message : '';
    throw new Error(res.status === 401 ? 'Claude rejected the API key. Check it in the Backup tab.' : res.status === 429 ? 'Rate limit or no credit on the API account. ' + m : res.status === 404 ? 'Model not found: ' + model + '. Change it in the Backup tab.' : `Claude error ${res.status}. ${m}`);
  }
  let text = (j.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n').trim();
  if (!text) throw new Error('Claude returned no text.' + (j.stop_reason === 'max_tokens' ? ' The answer was too long.' : ''));
  if (j.stop_reason === 'max_tokens') text += '\n[INCOMPLETE: this answer was cut off]';
  return { text, model: j.model || model, usage: j.usage || {} };
}

function card() {
  const m = S.settings.aiModel || MODELS[0];
  return `<div class="card"><h2 style="margin-top:0">Claude connection (optional)</h2>
  <p class="sm mut" style="margin-top:0">Lets <b>AI analysis…</b> in a visit send its prompt to Claude and read the reply back into the boxes. Status on this device: <b>${hasKey() ? 'API key saved' : 'no key'}</b>.
  Needs an API key from console.anthropic.com (billed to that account, separate from a claude.ai subscription). The key stays on this device only (not in backups, not synced). Nothing is sent unless you tap <b>Ask Claude</b> and tick that you removed identifiers.</p>
  ${hasKey() ? `<label class="chk"><input type="checkbox" data-autoddx${S.settings.autoDdx ? ' checked' : ''}><span><b>Suggest the differential automatically</b> when I finish the Dx box in a visit. This sends the visit text to Anthropic without a confirmation tick each time; the patient's name, address and phone/ID numbers are removed first.</span></label>` : ''}
  <form data-submit="aikey" class="fgrid">
    <label class="f"><span>API key ${hasKey() ? '(leave blank to keep the saved key)' : ''}</span><input name="key" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="sk-ant-…"></label>
    <label class="f"><span>Model</span><input name="model" list="ai-models" value="${esc(m)}"><datalist id="ai-models">${MODELS.map(x => `<option value="${x}">`).join('')}</datalist></label>
    <div class="row"><button class="btn primary" type="submit">Save</button><button class="btn" type="button" data-act="ai-test">Test connection</button>${hasKey() ? '<button class="btn danger" type="button" data-act="ai-clear">Remove key from this device</button>' : ''}</div>
  </form></div>`;
}
function panel() {
  if (!hasKey()) return `<p class="sm mut">To ask Claude from inside the app, save an API key in the Backup tab (Claude connection). Until then use Copy prompt / Open Claude.</p>`;
  return `<div class="card" style="margin-top:12px"><b>Ask Claude directly</b>
    <p class="sm mut" style="margin:4px 0 8px">The text above (editable) is sent to Anthropic’s API. Remove any names or identifiers from it first.</p>
    <label class="chk"><input type="checkbox" id="ai-ok"><span>I removed names and identifiers and I am allowed to send this.</span></label>
    <div class="row" style="margin:8px 0"><button class="btn primary" type="button" id="ai-askbtn" data-act="ai-ask" disabled>Ask Claude</button><span class="sm mut" id="ai-status"></span></div>
    <textarea id="ai-reply" rows="8" placeholder="Claude’s reply appears here (you can edit it)"></textarea>
    <div class="row" style="margin-top:8px"><button class="btn primary" type="button" id="ai-use" data-act="ai-use" hidden>Use reply: Fill boxes</button></div></div>`;
}

/* ---------- differential diagnosis box: manual button, or automatic after the Dx box ---------- */
const reEsc = w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Removes the patient's own name parts, address parts and long digit runs (phone, PhilHealth, IDs) from the text before it leaves the device.
function scrub(text, p) {
  let n = 0; const sub = (re, tag) => { text = text.replace(re, () => { n++; return tag; }); };
  const words = [p?.last, p?.first, p?.middle].filter(Boolean).flatMap(x => String(x).split(/[\s,.-]+/)).filter(w => w.length >= 3);
  for (const w of new Set(words)) sub(new RegExp('\\b' + reEsc(w) + '\\b', 'gi'), '[name]');
  for (const w of String(p?.address || '').split(/[,;]+/).map(x => x.trim()).filter(x => x.length >= 4)) sub(new RegExp('\\b' + reEsc(w) + '\\b', 'gi'), '[place]');
  sub(/\b\d[\d\s-]{7,}\d\b/g, '[number]');
  return { text, n };
}
async function suggest(f, auto) {
  const st = $('#ddx-status'), ta = f.elements.ddx; if (!st || !ta) return;
  const o = { ...getForm(f), id: f.dataset.id }, p = S.rec.get(f.dataset.pid);
  if (!String(o.dx || '').trim()) { if (!auto) st.textContent = 'Enter the working diagnosis first.'; return; }
  if (!hasKey()) { ACTIONS['dict-ai']($('[data-act=ddx-suggest]')); return; }
  const sig = [o.cc, o.hpi, o.pmh, o.pe, o.results, o.dx, o.bp, o.hr, o.rr, o.temp, o.spo2].join('|');
  if (auto && f.dataset.ddxSig === sig) return;
  const cur = ta.value.trim();
  if (auto && cur && cur !== ta.dataset.ai) { st.textContent = 'The differential box has your own text, so it was not changed. Tap Suggest differential to add a new suggestion below it.'; return; }
  f.dataset.ddxSig = sig; const seq = f._seq = (f._seq || 0) + 1;
  const sc = scrub(aiBuild('ddx', o, p), p);
  st.textContent = 'Claude is working on the differential…';
  try {
    const r = await ask(sc.text, 1500);
    if (!document.contains(f) || f._seq !== seq) return;
    const { fields } = parseDictation(r.text), aiL = fields.ai || [];
    const cannot = aiL.filter(x => /^cannot/i.test(x)), rest = aiL.filter(x => !/^cannot/i.test(x));
    const body = [fields.ddx, ...cannot].filter(Boolean).join('\n') || r.text;
    const block = 'AI-suggested differential (verify):\n' + body;
    const cur2 = ta.value.trim();
    if (!cur2 || cur2 === ta.dataset.ai) { ta.value = block; ta.dataset.ai = block; } else { ta.value = cur2 + '\n\n' + block; ta.dataset.ai = ''; }
    const ex = $('#ddx-extra'); ex.innerHTML = '';
    if (rest.length) { ex._txt = rest.join('\n'); ex.innerHTML = `<div class="card"><b class="sm">Claude also suggested (not added to your Plans)</b><pre class="pre sm" style="margin:6px 0">${esc(ex._txt)}</pre><button type="button" class="btn sm" data-act="ddx-addplan">Add to Plans, labelled AI</button></div>`; }
    st.textContent = `Done (${r.model}). Removed ${sc.n} name/number mention${sc.n === 1 ? '' : 's'} before sending. Read and edit it: it is a suggestion.`;
  } catch (e) { f.dataset.ddxSig = ''; st.textContent = e.message; }
}
document.addEventListener('change', e => {
  const f = e.target.closest?.('form[data-live=encounter]');
  if (f && e.target.name === 'dx' && S.settings.autoDdx && hasKey()) suggest(f, true);
  if (e.target.matches?.('[data-autoddx]')) {
    if (e.target.checked) { e.target.checked = false; confirmDlg('Automatic differential sends the visit text (CC, HPI, PMH, PE, labs, Dx and a short summary of earlier visits) to Anthropic every time you finish the Dx box, without asking again. The patient’s name, address and phone/ID numbers are removed automatically, but names typed in other forms (a relative, a doctor) are not. Use it only if you are allowed to send patient information to this service (RA 10173). Turn it on?', 'Turn on', async () => { await saveSettings({ autoDdx: true }); render(); }, false); }
    else saveSettings({ autoDdx: false });
  }
});
document.addEventListener('change', e => { if (e.target.id === 'ai-ok') { const b = $('#ai-askbtn'); if (b) b.disabled = !e.target.checked; } });
Object.assign(ACTIONS, {
  'ddx-suggest': el => suggest(el.closest('form'), false),
  'ddx-addplan': el => {
    const f = el.closest('form'), ex = $('#ddx-extra'), t = f.elements.plans;
    t.value = (t.value.trim() ? t.value.trim() + '\n\n' : '') + 'AI-suggested workup (verify):\n' + ex._txt + '\n\n';
    ex.innerHTML = ''; toast('Added to Plans, labelled as AI. Delete what you do not want.');
  },
  'ai-ask': async () => {
    const btn = $('#ai-askbtn'), st = $('#ai-status'), prompt = $('#ai-prompt').value.trim();
    if (!$('#ai-ok').checked || !prompt) return;
    btn.disabled = true; st.textContent = 'Asking Claude…';
    try {
      const r = await ask(prompt);
      $('#ai-reply').value = r.text; $('#ai-use').hidden = false;
      st.textContent = `Done (${r.model}; ${r.usage.input_tokens ?? '?'} in / ${r.usage.output_tokens ?? '?'} out tokens). Read it before using it.`;
    } catch (e) { st.textContent = e.message; }
    $('#ai-ok').checked = false;   // must be ticked again for every send
  },
  'ai-use': () => {
    const f = $('form[data-live=encounter]'), t = $('#ai-reply').value;
    if (!f || !t.trim()) return;
    $('#dict-text').value = t; closeDialog(); applyDictation(f);
  },
  'ai-test': async () => {
    toast('Testing…');
    try { const r = await ask('Reply with the single word OK.', 20); toast('Connected: ' + r.model + ' replied “' + r.text.slice(0, 20) + '”.'); } catch (e) { toast(e.message, 7000); }
  },
  'ai-clear': async () => { await idb.run('meta', 'readwrite', s => s.delete('aiKey')); try { localStorage.removeItem('emr:ai'); } catch { } toast('API key removed from this device.'); render(); },
});
SUBMITS.aikey = async f => {
  const o = getForm(f), key = (o.key || '').trim();
  if (key) {
    if (!/^sk-ant-/.test(key)) { toast('That does not look like an Anthropic API key (it starts with sk-ant-).', 6000); return; }
    await setMeta('aiKey', key); try { localStorage.setItem('emr:ai', '1'); } catch { }
  }
  await saveSettings({ aiModel: (o.model || '').trim() || MODELS[0] });
  toast(key ? 'Key saved on this device.' : 'Saved.'); render();
};
window.CLAUDEAI = { card, panel, ask, hasKey, scrub };
})();

// Import: paste/drop a partial list → resolve each row with Hunter → save to a list.
import { api, stream } from '../api.js';
import { $, $$, esc, toast, avatar, confidence, verifyChip, linkedin } from '../ui.js';
import { saveToList, bindCopyEmails } from '../actions.js';
import { refreshAccount } from '../shell.js';

const STRATEGY = { 'email-finder': 'Find by name + company', 'linkedin-finder': 'Find from LinkedIn', 'title-at-company': 'Find who holds this title', 'verify-email': 'Verify email', 'needs-input': 'Skip' };
let results = [];

export async function render(view) {
  view.innerHTML = `
    <header class="page-head"><div><h1>Import a list</h1><p class="muted">Already have names? Paste or drop a CSV with any mix of name, title, company, domain, LinkedIn URL or email. We fill in the rest.</p></div></header>
    <div class="card">
      <textarea data-input rows="8" spellcheck="false" placeholder="name,title,company,linkedin,email
Jane Doe,VP Sales,Acme,,
,,,https://www.linkedin.com/in/john-smith,
Priya Patel - Head of Marketing at globex.io
Hooli, CTO">${esc(localStorage.getItem('3deg.import') ?? '')}</textarea>
      <div class="row-between">
        <label class="btn ghost"><input type="file" accept=".csv,.tsv,.txt" hidden data-file>Upload CSV</label>
        <div class="row-gap"><label class="check"><input type="checkbox" data-verify checked> Verify emails</label><button class="btn" data-preview>Preview</button></div>
      </div>
    </div>
    <div class="card" data-preview-card hidden></div>
    <div class="card" data-results hidden></div>`;
  const input = $('[data-input]', view);
  input.addEventListener('input', () => localStorage.setItem('3deg.import', input.value));
  $('[data-file]', view).addEventListener('change', async (e) => { input.value = await e.target.files[0].text(); input.dispatchEvent(new Event('input')); preview(view); });
  $('[data-preview]', view).addEventListener('click', () => preview(view));
  if (results.length) paintResults(view);
}

async function preview(view) {
  const text = $('[data-input]', view).value.trim();
  if (!text) return toast('Paste some people first');
  const p = await api('/api/preview', { body: { text, verify: $('[data-verify]', view).checked } });
  const card = $('[data-preview-card]', view);
  const runnable = p.rows.filter((r) => r.plan.strategy !== 'needs-input').length;
  card.hidden = false;
  card.innerHTML = `<div class="row-between"><div><h3>${p.rows.length} rows read</h3><p class="muted small">Nothing looked up yet.</p></div>
    <div class="row-gap"><span class="muted">${runnable} to look up · up to ~${p.estimatedCredits} credits</span><button class="btn primary" data-run ${!runnable ? 'disabled' : ''}>Find &amp; verify</button></div></div>
    <div class="table-wrap"><table class="grid compact"><thead><tr><th>#</th><th>Name</th><th>Title</th><th>Company / domain</th><th>LinkedIn</th><th>Email</th><th>Will do</th></tr></thead><tbody>
    ${p.rows.map(({ index, input: i, plan }) => `<tr class="${plan.strategy === 'needs-input' ? 'skip' : ''}"><td class="muted">${index + 1}</td><td>${esc(i.fullName) || '—'}</td><td>${esc(i.title) || '—'}</td>
      <td>${esc([...new Set([i.company, i.domain].filter(Boolean))].join(' · ')) || '—'}</td><td>${i.linkedinHandle ? `<span class="tag">${esc(i.linkedinHandle)}</span>` : '—'}</td><td>${esc(i.email) || '—'}</td>
      <td>${plan.strategy === 'needs-input' ? `<span class="muted small">Skip: ${esc(plan.reason)}</span>` : `<span class="chip neutral">${STRATEGY[plan.strategy]}</span>`}</td></tr>`).join('')}
    </tbody></table></div>`;
  $('[data-run]', card).addEventListener('click', async (e) => {
    e.target.disabled = true; e.target.textContent = 'Working…';
    results = [];
    const res = $('[data-results]', view);
    res.hidden = false;
    try {
      await stream('/api/resolve', { text, verify: $('[data-verify]', view).checked }, (ev) => {
        if (ev.type === 'lead') { results[ev.lead.index] = ev.lead; paintResults(view); }
        if (ev.type === 'done') toast(`Done · ~${ev.creditsSpent} credits used${ev.cacheHits ? ` · ${ev.cacheHits} from cache` : ''}`, 'ok');
      });
    } catch (err) { toast(err.message, 'bad'); }
    e.target.disabled = false; e.target.textContent = 'Find & verify';
    refreshAccount();
  });
}

function paintResults(view) {
  const el = $('[data-results]', view);
  el.hidden = false;
  const rs = results.filter(Boolean);
  const found = rs.filter((l) => l.email && l.status !== 'invalid');
  el.innerHTML = `<div class="row-between"><h3>${found.length} of ${rs.length} found</h3><button class="btn primary" data-save ${!found.length ? 'disabled' : ''}>Save ${found.length} to list</button></div>
    <div class="table-wrap"><table class="grid leads"><thead><tr><th>Person</th><th>Company</th><th>Email</th><th class="num">Confidence</th><th>Email status</th><th>Notes</th></tr></thead><tbody>
    ${rs.map((l) => `<tr><td><div class="person">${avatar(l.fullName, l.email)}<div><div class="name">${esc(l.fullName || '—')} ${linkedin(l.linkedinUrl)}</div><div class="sub">${esc(l.title || '')}</div></div></div></td>
      <td>${esc(l.company)}<div class="sub">${esc(l.domain)}</div></td><td>${l.email ? `<button class="email" data-copy="${esc(l.email)}">${esc(l.email)}</button>` : '<span class="muted">—</span>'}</td>
      <td class="num">${confidence({ ...l, why: l.notes })}</td><td>${l.email ? verifyChip(l.verification?.status) : `<span class="chip muted">${esc(l.status.replace('_', ' '))}</span>`}</td>
      <td class="small muted">${(l.notes ?? []).map(esc).join('<br>')}</td></tr>`).join('')}
    </tbody></table></div>`;
  bindCopyEmails(el);
  $('[data-save]', el).addEventListener('click', () => saveToList({ leads: found, suggestedName: `Import ${new Date().toLocaleDateString()}` }));
}

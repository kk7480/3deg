// 3 Degrees UI — vanilla JS, no build step.
const $ = (sel, el = document) => el.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const SAMPLE = `name,title,company,linkedin,email
Jane Doe,VP Sales,Acme,,
,,,"https://www.linkedin.com/in/john-smith-4b2a1",
Priya Patel,Head of Marketing,globex.io,,
,,,,jane@initech.com
,CTO,Hooli,,
Sam,,Initech,,`;

const STATUS = {
  verified: ['Verified', 'ok'],
  unverified: ['Found, unverified', 'neutral'],
  risky: ['Risky', 'warn'],
  invalid: ['Invalid', 'bad'],
  not_found: ['Not found', 'muted'],
  needs_input: ['Needs more info', 'muted'],
  error: ['Error', 'bad'],
};
const STRATEGY = {
  'email-finder': 'Find email by name + company',
  'linkedin-finder': 'Find email from LinkedIn',
  'title-at-company': 'Find who holds this title',
  'verify-email': 'Verify this email',
  'needs-input': 'Skip: not enough info',
};

function toast(msg, kind = '') {
  const t = $('#toast');
  t.textContent = msg;
  t.className = `toast ${kind}`;
  t.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { t.hidden = true; }, 3500);
}

async function api(path, body) {
  const res = await fetch(path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {});
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Request failed (${res.status})`);
  }
  return res;
}

// ───────────── Account ─────────────
async function refreshAccount() {
  try {
    const a = await (await api('/api/account')).json();
    $('#mock-badge').hidden = !a.mock;
    const c = a.credits;
    const el = $('#credits');
    if (c) {
      el.textContent = `${fmt(c.remaining)} / ${fmt(c.available)} credits`;
      el.classList.toggle('low', c.remaining < 10);
      el.title = `Hunter.io ${a.plan ?? ''} plan. Resets ${a.resetDate ?? ''}`;
    } else el.textContent = a.plan ?? 'Hunter connected';
  } catch (e) {
    $('#credits').textContent = 'Hunter unavailable';
    $('#credits').classList.add('low');
    $('#credits').title = e.message;
  }
}
const fmt = (n) => (Number.isInteger(n) ? n : Number(n).toFixed(1));

// ───────────── Tabs ─────────────
document.querySelectorAll('.tab').forEach((btn) => btn.addEventListener('click', () => {
  document.querySelectorAll('.tab').forEach((b) => { b.classList.toggle('active', b === btn); b.setAttribute('aria-selected', b === btn); });
  $('#tab-list').hidden = btn.dataset.tab !== 'list';
  $('#tab-company').hidden = btn.dataset.tab !== 'company';
}));

// ───────────── Leads table (shared) ─────────────
class LeadTable {
  constructor({ toolbar, table, body, storageKey, showInput = true }) {
    Object.assign(this, { toolbar, table, body, storageKey, showInput });
    this.leads = [];
    this.filter = { q: '', min: 0, status: '' };
    this.renderToolbar();
    $('thead', table).innerHTML = `<tr><th>Person</th><th>Company</th><th>Email</th><th class="num">Confidence</th><th>Status</th><th>Notes</th></tr>`;
    if (storageKey) {
      try { this.leads = JSON.parse(localStorage.getItem(storageKey) || '[]'); } catch { this.leads = []; }
    }
  }

  renderToolbar() {
    this.toolbar.innerHTML = `
      <input type="search" class="search" placeholder="Filter name, title, company, email…">
      <select class="min">
        <option value="0">Any confidence</option>
        <option value="50">Medium + high (≥50)</option>
        <option value="80">High only (≥80)</option>
      </select>
      <select class="status">
        <option value="">All statuses</option>
        <option value="verified">Verified</option>
        <option value="risky">Risky</option>
        <option value="unverified">Unverified</option>
        <option value="not_found">Not found</option>
        <option value="needs_input">Needs more info</option>
        <option value="invalid">Invalid</option>
      </select>
      <span class="spacer"></span>
      <span class="shown muted"></span>
      <button class="btn ghost copy" type="button">Copy emails</button>
      <button class="btn export" type="button">Export CSV</button>`;
    $('.search', this.toolbar).addEventListener('input', (e) => { this.filter.q = e.target.value.toLowerCase(); this.render(); });
    $('.min', this.toolbar).addEventListener('change', (e) => { this.filter.min = Number(e.target.value); this.render(); });
    $('.status', this.toolbar).addEventListener('change', (e) => { this.filter.status = e.target.value; this.render(); });
    $('.copy', this.toolbar).addEventListener('click', () => this.copyEmails());
    $('.export', this.toolbar).addEventListener('click', () => this.exportCsv());
  }

  set(leads) { this.leads = leads; this.save(); this.render(); }
  add(lead) {
    this.leads[lead.index] = lead;
    this.save();
    this.render();
  }
  save() { if (this.storageKey) try { localStorage.setItem(this.storageKey, JSON.stringify(this.leads.filter(Boolean))); } catch {} }

  visible() {
    const { q, min, status } = this.filter;
    return this.leads.filter(Boolean).filter((l) =>
      (l.confidence ?? 0) >= min
      && (!status || l.status === status)
      && (!q || [l.fullName, l.title, l.company, l.domain, l.email].join(' ').toLowerCase().includes(q)));
  }

  render() {
    const rows = this.visible();
    const all = this.leads.filter(Boolean);
    $('.shown', this.toolbar).textContent = rows.length === all.length ? `${all.length} leads` : `${rows.length} of ${all.length}`;
    this.body.innerHTML = rows.map((l) => this.row(l)).join('') || `<tr><td colspan="6" class="empty">No leads match these filters.</td></tr>`;
  }

  row(l) {
    const [label, kind] = STATUS[l.status] ?? [l.status, 'neutral'];
    const inputLabel = this.showInput ? describeInput(l.input) : '';
    const li = l.linkedinUrl ? `<a class="li" href="${esc(l.linkedinUrl)}" target="_blank" rel="noopener" title="LinkedIn profile">in</a>` : '';
    const name = l.fullName ? esc(l.fullName) : '<span class="muted">Unknown</span>';
    const title = l.title ? `<div class="sub">${esc(l.title)}${l.seniority ? ` <span class="tag">${esc(l.seniority)}</span>` : ''}</div>` : '';
    const was = l.titleOnFile ? `<div class="sub was">was: ${esc(l.titleOnFile)}</div>` : '';
    const email = l.email
      ? `<button class="email" data-email="${esc(l.email)}" title="Copy">${esc(l.email)}</button>`
      : '<span class="muted">—</span>';
    const conf = l.email
      ? `<div class="conf ${l.band}" title="${confTitle(l)}"><div class="meter"><i style="width:${l.confidence}%"></i></div><b>${l.confidence}</b></div>`
      : '<span class="muted">—</span>';
    const notes = (l.notes ?? []).map((n) => `<div>${esc(n)}</div>`).join('');
    const co = l.companyInfo ? `<div class="sub">${esc([l.companyInfo.industry, l.companyInfo.employees && `${l.companyInfo.employees} employees`].filter(Boolean).join(' · '))}</div>` : '';
    return `<tr class="st-${l.status}">
      <td><div class="name">${name} ${li}</div>${title}${was}${inputLabel ? `<div class="sub input" title="What you gave us">from: ${esc(inputLabel)}</div>` : ''}</td>
      <td>${esc(l.company) || '<span class="muted">—</span>'}${l.domain ? `<div class="sub">${esc(l.domain)}</div>` : ''}${co}</td>
      <td>${email}</td>
      <td class="num">${conf}</td>
      <td><span class="chip ${kind}">${label}</span></td>
      <td class="notes">${notes}</td>
    </tr>`;
  }

  async copyEmails() {
    const emails = this.visible().filter((l) => l.email && l.status !== 'invalid').map((l) => l.email);
    if (!emails.length) return toast('No emails to copy');
    await navigator.clipboard.writeText(emails.join('\n'));
    toast(`Copied ${emails.length} emails`, 'ok');
  }

  async exportCsv() {
    const leads = this.visible();
    if (!leads.length) return toast('Nothing to export');
    const res = await api('/api/export', { leads });
    const url = URL.createObjectURL(await res.blob());
    const a = Object.assign(document.createElement('a'), { href: url, download: `3deg-leads-${new Date().toISOString().slice(0, 10)}.csv` });
    a.click();
    URL.revokeObjectURL(url);
  }
}

function confTitle(l) {
  const parts = [];
  if (l.emailScore != null) parts.push(`Hunter email score ${l.emailScore}`);
  if (l.verification?.status) parts.push(`verifier: ${l.verification.status}${l.verification.fromFinder ? ' (from Hunter’s records)' : ''}`);
  return esc(parts.join(' · '));
}

function describeInput(raw) {
  if (!raw) return '';
  if (raw.line) return raw.line;
  return Object.values(raw).filter(Boolean).join(', ');
}

document.addEventListener('click', async (e) => {
  const btn = e.target.closest('button.email');
  if (!btn) return;
  await navigator.clipboard.writeText(btn.dataset.email).catch(() => {});
  toast(`Copied ${btn.dataset.email}`, 'ok');
});

// ───────────── Resolve a list ─────────────
const listTable = new LeadTable({
  toolbar: $('.toolbar[data-for="list"]'),
  table: $('#results table'),
  body: $('#results-body'),
  storageKey: '3deg.list.results',
});
if (listTable.leads.length) { $('#results').hidden = false; listTable.render(); renderSummary(); }

const listInput = $('#list-input');
listInput.value = localStorage.getItem('3deg.list.input') ?? '';
listInput.addEventListener('input', () => { localStorage.setItem('3deg.list.input', listInput.value); $('#preview').hidden = true; });

$('#sample-btn').addEventListener('click', () => { listInput.value = SAMPLE; listInput.dispatchEvent(new Event('input')); preview(); });

$('#file-input').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  listInput.value = await f.text();
  listInput.dispatchEvent(new Event('input'));
  e.target.value = '';
  preview();
});
['dragover', 'drop'].forEach((ev) => listInput.addEventListener(ev, async (e) => {
  e.preventDefault();
  if (ev === 'drop' && e.dataTransfer.files[0]) {
    listInput.value = await e.dataTransfer.files[0].text();
    listInput.dispatchEvent(new Event('input'));
    preview();
  }
}));

const opts = () => ({ verify: $('#opt-verify').checked, enrich: $('#opt-enrich').checked });
['#opt-verify', '#opt-enrich'].forEach((s) => $(s).addEventListener('change', () => { if (!$('#preview').hidden) preview(); }));

let previewData = null;
$('#preview-btn').addEventListener('click', preview);

async function preview() {
  const text = listInput.value.trim();
  if (!text) return toast('Paste some people first');
  try {
    previewData = await (await api('/api/preview', { text, ...opts() })).json();
  } catch (e) { return toast(e.message, 'bad'); }
  const { rows, estimatedCredits } = previewData;
  $('#preview-count').textContent = `· ${rows.length} ${rows.length === 1 ? 'person' : 'people'}`;
  const runnable = rows.filter((r) => r.plan.strategy !== 'needs-input').length;
  $('#estimate').innerHTML = `${runnable} to look up · up to <b>~${fmt(estimatedCredits)}</b> credits`;
  $('#run-btn').disabled = runnable === 0;
  $('#preview-body').innerHTML = rows.map(({ index, input: i, plan }) => `
    <tr class="${plan.strategy === 'needs-input' ? 'skip' : ''}">
      <td class="muted">${index + 1}</td>
      <td>${esc(i.fullName) || '<span class="muted">—</span>'}</td>
      <td>${esc(i.title) || '<span class="muted">—</span>'}</td>
      <td>${esc([...new Set([i.company, i.domain].filter(Boolean))].join(' · ')) || '<span class="muted">—</span>'}</td>
      <td>${i.linkedinHandle ? `<span class="tag">${esc(i.linkedinHandle)}</span>` : '<span class="muted">—</span>'}</td>
      <td>${esc(i.email) || '<span class="muted">—</span>'}</td>
      <td>${plan.strategy === 'needs-input' ? `<span class="chip muted">Skip</span> <span class="muted small">${esc(plan.reason)}</span>` : `<span class="chip neutral">${STRATEGY[plan.strategy]}</span>`}</td>
    </tr>`).join('');
  $('#preview').hidden = false;
  $('#preview').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

$('#run-btn').addEventListener('click', async () => {
  if (!previewData) return;
  const btn = $('#run-btn');
  btn.disabled = true;
  btn.textContent = 'Working…';
  const total = previewData.rows.length;
  listTable.set([]);
  $('#results').hidden = false;
  const prog = $('#progress');
  prog.hidden = false;
  let done = 0;
  const tick = () => { $('.bar', prog).style.setProperty('--p', `${(done / total) * 100}%`); $('span', prog).textContent = `${done} / ${total}`; };
  tick();
  try {
    const res = await api('/api/resolve', { text: listInput.value, ...opts() });
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    for (;;) {
      const { value, done: end } = await reader.read();
      if (end) break;
      buf += dec.decode(value, { stream: true });
      let nl;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl); buf = buf.slice(nl + 1);
        if (!line.trim()) continue;
        const msg = JSON.parse(line);
        if (msg.type === 'lead') { listTable.add(msg.lead); done++; tick(); renderSummary(); }
        if (msg.type === 'done') toast(`Done · ~${fmt(msg.creditsSpent)} credits used${msg.cacheHits ? ` · ${msg.cacheHits} answered from cache (free)` : ''}`, 'ok');
      }
    }
  } catch (e) {
    toast(e.message, 'bad');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Find & verify';
    prog.hidden = true;
    refreshAccount();
    $('#results').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
});

function renderSummary() {
  const leads = listTable.leads.filter(Boolean);
  const count = (s) => leads.filter((l) => l.status === s).length;
  const high = leads.filter((l) => l.band === 'high').length;
  const items = [
    ['Verified', count('verified'), 'ok'], ['High confidence', high, 'ok'], ['Risky', count('risky'), 'warn'],
    ['Unverified', count('unverified'), 'neutral'], ['Not found', count('not_found'), 'muted'],
    ['Needs info', count('needs_input'), 'muted'], ['Invalid', count('invalid') + count('error'), 'bad'],
  ].filter(([, n]) => n > 0);
  $('#summary').innerHTML = items.map(([l, n, k]) => `<span class="stat ${k}"><b>${n}</b> ${l}</span>`).join('');
}

// ───────────── Company search ─────────────
const coTable = new LeadTable({
  toolbar: $('.toolbar[data-for="company"]'),
  table: $('#co-results table'),
  body: $('#co-body'),
  showInput: false,
});
let coQuery = null;

$('#company-form').addEventListener('submit', (e) => { e.preventDefault(); companySearch(false); });
$('#co-more').addEventListener('click', () => companySearch(true));

function updateCoEstimate() {
  const n = Number($('#co-limit').value) || 10;
  let est = Math.ceil(n / 10);
  if ($('#co-verify').checked) est += n * 0.5;
  if ($('#co-enrich').checked) est += 1;
  $('#co-estimate').textContent = `up to ~${fmt(est)} credits`;
}
['#co-limit', '#co-verify', '#co-enrich'].forEach((s) => $(s).addEventListener('input', updateCoEstimate));
updateCoEstimate();

async function companySearch(more) {
  const btn = more ? $('#co-more') : $('#co-btn');
  const label = btn.textContent;
  btn.disabled = true; btn.textContent = 'Searching…';
  if (!more) {
    coQuery = {
      query: $('#co-query').value.trim(), title: $('#co-title').value.trim(),
      department: $('#co-department').value, seniority: $('#co-seniority').value,
      limit: Number($('#co-limit').value) || 10, verify: $('#co-verify').checked, enrich: $('#co-enrich').checked, offset: 0,
    };
  } else {
    coQuery = { ...coQuery, offset: coQuery.offset + coQuery.limit, enrich: false };
  }
  try {
    const r = await (await api('/api/company', coQuery)).json();
    const base = more ? coTable.leads : [];
    coTable.set([...base, ...r.leads.map((l, i) => ({ ...l, index: base.length + i }))]);
    if (!more) {
      $('#co-header').innerHTML = `<h2>${esc(r.organization || coQuery.query)} <span class="muted">${esc(r.domain)}</span></h2>
        <div class="summary">
          <span class="stat neutral"><b>${r.total}</b> people Hunter knows</span>
          ${r.pattern ? `<span class="stat neutral">Email pattern <code>${esc(r.pattern)}</code></span>` : ''}
          ${r.acceptAll ? '<span class="stat warn">Catch-all domain: emails can’t be fully verified</span>' : ''}
          ${coQuery.title ? `<span class="stat neutral">Filtered by “${esc(coQuery.title)}”</span>` : ''}
        </div>`;
      const c = r.company;
      $('#co-company').hidden = !c;
      if (c) {
        $('#co-company').innerHTML = `<div><b>${esc(c.name)}</b> ${c.industry ? `· ${esc(c.industry)}` : ''} ${c.employees ? `· ${esc(c.employees)} employees` : ''} ${c.location ? `· ${esc(c.location)}` : ''} ${c.foundedYear ? `· founded ${esc(c.foundedYear)}` : ''}</div>${c.description ? `<p class="muted">${esc(c.description)}</p>` : ''}`;
      }
    }
    $('#co-more').hidden = coQuery.offset + coQuery.limit >= r.total;
    $('#co-results').hidden = false;
    if (!r.leads.length && !more) toast(coQuery.title ? `No one matching “${coQuery.title}” in this batch. Try Load more or a broader keyword.` : 'Hunter has no people for this company', 'warn');
  } catch (e) {
    toast(e.message, 'bad');
  } finally {
    btn.disabled = false; btn.textContent = label;
    refreshAccount();
  }
}

refreshAccount();

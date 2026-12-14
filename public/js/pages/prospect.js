// Prospect: one search box, plain English in, people with emails out.
import { api, stream } from '../api.js';
import { $, $$, esc, toast, avatar, confidence, verifyChip, linkedin, timeAgo, fmtNum, emptyState } from '../ui.js';
import { saveToList, startSequence, bindCopyEmails } from '../actions.js';
import { refreshAccount } from '../shell.js';

const EXAMPLES = [
  'Senior leadership in technology, infra and ops at Monzo',
  '15 product design agencies in London',
  'Heads of programs at aid and development agencies working with youth in Kenya',
  'CTOs at fintech startups in Berlin',
  'Marketing directors at hotel chains in Dubai',
  'Jane Doe, VP Sales at stripe.com',
];

// Kept across navigation so results survive switching tabs.
let current = null; // { id, query, intent, chips, hunterFilters, totalCompanies, leads[], companies Map, selected Set, running, done, notes[] }

function fresh(query) {
  return { id: null, query, intent: null, chips: [], hunterFilters: null, totalCompanies: null, leads: [], companies: new Map(), selected: new Set(), running: true, done: null, notes: [], credits: 0 };
}

export async function render(view, params) {
  if (params.id && (!current || current.id !== params.id)) {
    try {
      const s = await api(`/api/searches/${params.id}`);
      current = { ...fresh(s.query), id: s.id, intent: s.intent, chips: s.chips, hunterFilters: s.hunterFilters, leads: s.leads ?? [], running: false, done: { hasMore: s.hasMore, total: s.leads?.length ?? 0 }, credits: s.creditsSpent };
      for (const l of current.leads) if (l.companyInfo) current.companies.set(l.domain, { ...l.companyInfo, status: 'done', shown: (current.companies.get(l.domain)?.shown ?? 0) + 1 });
    } catch (e) { toast(e.message, 'bad'); location.hash = '#/'; return; }
  }
  if (!params.id) current = current?.running ? current : null;
  const searching = Boolean(current);

  view.innerHTML = `
    <section class="prospect ${searching ? 'has-results' : 'hero'}">
      ${searching ? '' : `<div class="hero-head">
        <div class="hero-logo">3°</div>
        <h1>Who do you want to reach?</h1>
        <p>Describe the people or companies in plain English. 3 Degrees finds them and their email addresses.</p>
      </div>`}
      <form class="searchbar" autocomplete="off">
        <svg viewBox="0 0 24 24" class="search-icon" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
        <input name="q" value="${esc(current?.query ?? '')}" placeholder="e.g. senior leaders in technology and ops at fintech startups in Berlin" aria-label="Search">
        <select name="count" title="How many people">
          <option value="">Auto</option><option value="10">10 people</option><option value="25">25 people</option><option value="50">50 people</option>
        </select>
        <button class="btn primary" type="submit">Search</button>
      </form>
      ${searching ? resultsShell() : await heroExtras()}
    </section>`;

  const form = $('.searchbar', view);
  form.addEventListener('submit', (e) => { e.preventDefault(); run(view, form.q.value.trim(), form.count.value); });
  $$('[data-example]', view).forEach((b) => b.addEventListener('click', () => { form.q.value = b.dataset.example; run(view, b.dataset.example, ''); }));
  if (!searching) form.q.focus();
  if (searching) paint(view);
}

async function heroExtras() {
  let recent = [];
  try { recent = await api('/api/searches'); } catch {}
  return `
    <div class="examples">${EXAMPLES.map((x) => `<button type="button" class="example" data-example="${esc(x)}">${esc(x)}</button>`).join('')}</div>
    <div class="how">
      <div><b>1 · Describe</b><span>A person (“Jane Doe at Acme”), roles at one company, or a kind of organisation and place.</span></div>
      <div><b>2 · Get people</b><span>Names, titles and email addresses, each with a confidence score and the reason behind it.</span></div>
      <div><b>3 · Reach out</b><span>Save them to a list and start a drip sequence. Opens, clicks and replies are tracked.</span></div>
    </div>
    ${recent.length ? `<div class="recent"><h4>Recent searches</h4>${recent.slice(0, 8).map((s) => `
      <a href="#/search/${esc(s.id)}" class="recent-row"><span>${esc(s.query)}</span><span class="muted small">${s.count} people · ${timeAgo(s.updatedAt)}</span></a>`).join('')}</div>` : ''}`;
}

function resultsShell() {
  return `
    <div class="interpretation" id="interp"></div>
    <div class="companies" id="companies"></div>
    <div class="results-card card">
      <div class="results-toolbar" id="toolbar"></div>
      <div class="table-wrap"><table class="grid leads">
        <thead><tr>
          <th class="cb"><input type="checkbox" id="select-all" aria-label="Select all"></th>
          <th>Person</th><th>Company</th><th>Email</th><th class="num">Confidence</th><th>Email status</th><th>Saved in</th>
        </tr></thead>
        <tbody id="rows"></tbody>
      </table></div>
      <div class="more-bar" id="more"></div>
    </div>`;
}

async function run(view, query, count, { more = false } = {}) {
  if (!query) return toast('Type who you want to reach');
  const isMore = /^(?:(?:give|show|find|get)\s+(?:me\s+)?)?(\d+|[a-z]+)?\s*more\b/i.test(query) && current?.id;
  if (current?.running) return toast('Still searching…');

  let body;
  let path;
  if (more || isMore) {
    const n = Number(count) || Number(query.match(/\d+/)?.[0]) || 10;
    path = `/api/search/${current.id}/more`;
    body = { count: n };
    current.running = true;
    current.done = null;
    current.notes = [];
  } else {
    current = fresh(query);
    path = '/api/search';
    body = { query, count: Number(count) || undefined };
    // Switch layout to results immediately.
    if ($('.prospect.hero', view)) {
      await render(view, {});
      $('.searchbar input', view).value = query;
    }
  }
  paint(view);
  try {
    await stream(path, body, (ev) => onEvent(view, ev));
  } catch (e) {
    toast(e.message, 'bad');
  }
  current.running = false;
  if (current.id && location.hash !== `#/search/${current.id}`) history.replaceState(null, '', `#/search/${current.id}`);
  paint(view);
  refreshAccount();
}

function onEvent(view, ev) {
  const s = current;
  switch (ev.type) {
    case 'intent': s.id = ev.searchId; s.intent = ev.intent; s.chips = ev.chips; if (ev.hunterFilters) s.hunterFilters = ev.hunterFilters; paintInterp(view); break;
    case 'filters': s.hunterFilters = ev.hunterFilters; s.totalCompanies = ev.totalCompanies; paintInterp(view); break;
    case 'company': s.companies.set(ev.company.domain || ev.company.organization, { ...(s.companies.get(ev.company.domain) ?? {}), ...ev.company }); paintCompanies(view); break;
    case 'lead': s.leads.push(ev.lead); paintRows(view); paintToolbar(view); break;
    case 'note': s.notes.push(ev.text); break;
    case 'error': toast(ev.error, 'bad'); break;
    case 'done': s.done = ev; s.credits += ev.creditsSpent ?? 0; break;
    default:
  }
}

function paint(view) { paintInterp(view); paintCompanies(view); paintRows(view); paintToolbar(view); paintMore(view); }

function paintInterp(view) {
  const el = $('#interp', view);
  if (!el || !current) return;
  const hf = current.hunterFilters;
  const hunterBits = [];
  if (hf?.headquarters_location?.include?.length) hunterBits.push(`HQ in ${hf.headquarters_location.include.map((l) => [l.city, l.state, l.country, l.continent].filter(Boolean).join(', ')).join(' / ')}`);
  if (hf?.industry?.include?.length) hunterBits.push(`industry: ${hf.industry.include.join(', ')}`);
  if (hf?.keywords?.include?.length) hunterBits.push(`keywords: ${hf.keywords.include.join(', ')}`);
  if (hf?.headcount?.length) hunterBits.push(`size: ${hf.headcount.join(', ')}`);
  el.innerHTML = current.chips.length ? `
    <span class="interp-label">Searching for</span>
    ${current.chips.map((c) => `<span class="ichip"><i>${esc(c.label)}</i>${esc(c.value)}</span>`).join('')}
    ${hunterBits.length ? `<span class="interp-hunter" title="How Hunter Discover read the company part of your request">Companies matched by ${esc(hunterBits.join(' · '))}${current.totalCompanies ? ` · ${fmtNum(current.totalCompanies)} companies` : ''}</span>` : ''}` : '<span class="interp-label">Reading your request…</span>';
}

function paintCompanies(view) {
  const el = $('#companies', view);
  if (!el || !current) return;
  const cs = [...current.companies.values()];
  if (!cs.length || current.intent?.kind === 'person') { el.innerHTML = ''; return; }
  const icon = { queued: '○', searching: '<span class="spin"></span>', done: '✓', empty: '–' };
  const searched = cs.filter((c) => c.status === 'done' || c.status === 'empty');
  const visible = cs.filter((c) => c.status !== 'queued').slice(-14);
  el.innerHTML = `<span class="muted small">${searched.length} ${searched.length === 1 ? 'company' : 'companies'} searched</span>
    ${visible.map((c) => `<span class="co-pill ${esc(c.status)}" title="${esc(c.domain ?? '')}${c.status === 'empty' ? ': nobody matching' : ''}">${icon[c.status] ?? ''} ${esc(c.organization || c.domain)}${c.status === 'done' && c.shown ? ` <b>${c.shown}</b>` : ''}</span>`).join('')}`;
}

function paintRows(view) {
  const tbody = $('#rows', view);
  if (!tbody || !current) return;
  const { leads, selected } = current;
  if (!leads.length) {
    tbody.innerHTML = current.running
      ? `<tr><td colspan="7" class="loading-row"><span class="spin"></span> Finding people…</td></tr>`
      : `<tr><td colspan="7">${emptyState('🔎', 'No one found yet', current.notes[0] || 'Try a broader role (e.g. “leadership”) or a different kind of company.')}</td></tr>`;
    return;
  }
  tbody.innerHTML = leads.map((l, i) => `
    <tr data-i="${i}" class="${selected.has(i) ? 'selected' : ''}">
      <td class="cb"><input type="checkbox" data-sel="${i}" ${selected.has(i) ? 'checked' : ''} aria-label="Select ${esc(l.fullName)}"></td>
      <td><div class="person">${avatar(l.fullName, l.email)}<div>
        <div class="name">${esc(l.fullName || l.email)} ${linkedin(l.linkedinUrl)}</div>
        <div class="sub">${esc(l.title || '—')}${l.seniority ? ` <span class="tag">${esc(l.seniority)}</span>` : ''}${l.broaderMatch ? ' <span class="tag amber" title="Nobody at this company is listed in the teams you asked for; this person matches the seniority only">Broader match</span>' : ''}</div></div></div></td>
      <td><div>${esc(l.company)}</div><div class="sub">${esc(l.domain)}</div></td>
      <td><button class="email" data-copy="${esc(l.email)}" title="Copy">${esc(l.email)}</button></td>
      <td class="num">${confidence(l)}</td>
      <td>${verifyChip(l.verification?.status)}</td>
      <td>${(l.inLists ?? []).map((n) => `<span class="tag">${esc(n)}</span>`).join(' ') || '<span class="muted">—</span>'}</td>
    </tr>`).join('') + (current.running ? `<tr><td colspan="7" class="loading-row"><span class="spin"></span> Finding more…</td></tr>` : '');
  $$('[data-sel]', tbody).forEach((cb) => cb.addEventListener('change', () => {
    const i = Number(cb.dataset.sel);
    if (cb.checked) selected.add(i); else selected.delete(i);
    cb.closest('tr').classList.toggle('selected', cb.checked);
    paintToolbar(view);
  }));
  bindCopyEmails(tbody);
}

function paintToolbar(view) {
  const el = $('#toolbar', view);
  if (!el || !current) return;
  const { leads, selected } = current;
  const n = selected.size;
  const all = $('#select-all', view);
  if (all) {
    all.checked = n > 0 && n === leads.length;
    all.indeterminate = n > 0 && n < leads.length;
    all.onchange = () => { if (all.checked) leads.forEach((_, i) => selected.add(i)); else selected.clear(); paintRows(view); paintToolbar(view); };
  }
  const target = n ? [...selected].map((i) => leads[i]) : leads;
  const unverified = target.filter((l) => !l.verification?.status || l.verification.status === 'unknown');
  const verified = leads.filter((l) => l.verification?.status === 'valid').length;
  const high = leads.filter((l) => l.band === 'high').length;
  el.innerHTML = `
    <div class="tb-left">
      <b>${leads.length}</b> ${leads.length === 1 ? 'person' : 'people'}
      ${leads.length ? `<span class="muted">· ${high} high confidence · ${verified} verified</span>` : ''}
      ${n ? `<span class="sel-count">${n} selected</span>` : ''}
    </div>
    <div class="tb-right">
      <button class="btn ghost" data-act="verify" ${!unverified.length ? 'disabled' : ''} title="Check that these mailboxes exist (0.5 credit each)">Verify ${unverified.length ? `${unverified.length} (~${unverified.length * 0.5} cr)` : ''}</button>
      <button class="btn ghost" data-act="export" ${!leads.length ? 'disabled' : ''}>Export</button>
      <button class="btn" data-act="save" ${!leads.length ? 'disabled' : ''}>Save ${n ? n : 'all'} to list</button>
      <button class="btn primary" data-act="sequence" ${!leads.length ? 'disabled' : ''}>Save &amp; start sequence</button>
    </div>`;
  const listName = () => {
    const q = current.query.replace(/^(i want to (talk to|find|reach)|find( me)?|give me|show me)\s+/i, '');
    if (q.length <= 60) return q;
    return `${q.slice(0, 60).replace(/\s+\S*$/, '')}…`;
  };
  $('[data-act=verify]', el).onclick = () => verify(view, unverified);
  $('[data-act=export]', el).onclick = () => exportCsv(target);
  $('[data-act=save]', el).onclick = async () => {
    const list = await saveToList({ leads: target, suggestedName: listName(), searchId: current.id, query: current.query });
    if (list) markSaved(view, target, list.name);
  };
  $('[data-act=sequence]', el).onclick = async () => {
    const list = await saveToList({ leads: target, suggestedName: listName(), searchId: current.id, query: current.query });
    if (!list) return;
    markSaved(view, target, list.name);
    const full = await api(`/api/lists/${list.id}`);
    const emails = new Set(target.map((l) => l.email));
    const contacts = full.contacts.filter((c) => emails.has(c.email));
    await startSequence({ contactIds: contacts.map((c) => c.id), count: contacts.length, unverified: contacts.filter((c) => !c.verification || c.verification === 'unknown') });
  };
}

function markSaved(view, leads, listName) {
  for (const l of leads) l.inLists = [...new Set([...(l.inLists ?? []), listName])];
  current.selected.clear();
  paintRows(view);
  paintToolbar(view);
}

async function verify(view, leads) {
  if (!leads.length) return;
  toast(`Verifying ${leads.length} emails…`);
  try {
    const r = await api('/api/verify', { body: { emails: leads.map((l) => l.email), scores: Object.fromEntries(leads.map((l) => [l.email, l.emailScore])) } });
    let invalid = 0;
    for (const l of leads) {
      const v = r.results[l.email];
      if (!v || v.error) continue;
      l.verification = v.verification; l.confidence = v.confidence; l.band = v.band;
      l.why = [...(l.why ?? []).filter((w) => !/^(Not verified|Mailbox verified|Verifier|Catch-all)/.test(w)),
        v.verification?.status === 'valid' ? 'Mailbox verified just now' : v.verification?.status === 'accept_all' ? 'Catch-all domain: mailbox can’t be confirmed' : `Verifier: ${v.verification?.status}`];
      if (v.verification?.status === 'invalid') invalid++;
    }
    toast(`Verified ${leads.length}${invalid ? ` · ${invalid} invalid` : ''}`, invalid ? 'warn' : 'ok');
    paintRows(view);
    paintToolbar(view);
    refreshAccount();
  } catch (e) { toast(e.message, 'bad'); }
}

async function exportCsv(leads) {
  const res = await api('/api/export', { body: { leads } });
  const url = URL.createObjectURL(await res.blob());
  Object.assign(document.createElement('a'), { href: url, download: `3deg-${new Date().toISOString().slice(0, 10)}.csv` }).click();
  URL.revokeObjectURL(url);
}

function paintMore(view) {
  const el = $('#more', view);
  if (!el || !current) return;
  const d = current.done;
  if (current.running || !d) { el.innerHTML = ''; return; }
  const notes = current.notes.length ? `<div class="notes">${current.notes.slice(-3).map((n) => `<span>${esc(n)}</span>`).join('')}</div>` : '';
  el.innerHTML = `${notes}<div class="more-row">
    <span class="muted">${current.leads.length} people${current.companies.size > 1 ? ` from ${[...current.companies.values()].filter((c) => c.shown).length} companies` : ''} · ${fmtNum(current.credits)} credits used${d.reserve ? ` · ${d.reserve} more ready at no cost` : ''}</span>
    ${d.hasMore && current.intent?.kind !== 'person' ? `<span class="more-btns">Get more: ${[10, 25, 50].map((n) => `<button class="btn" data-more="${n}">+${n}</button>`).join('')}</span>` : current.intent?.kind === 'person' ? '' : '<span class="muted">That’s everyone we could find for this search.</span>'}
  </div>`;
  $$('[data-more]', el).forEach((b) => b.addEventListener('click', () => run(view, current.query, b.dataset.more, { more: true })));
}

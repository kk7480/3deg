// Lists: groups of people you intend to reach, with outreach progress.
import { api } from '../api.js';
import { $, $$, esc, toast, modal, avatar, confidence, stageChip, verifyChip, enrollChip, linkedin, timeAgo, emptyState } from '../ui.js';
import { startSequence, openContact, bindCopyEmails } from '../actions.js';

const pct = (n, d) => (d ? Math.round((n / d) * 100) : 0);

function funnel(l) {
  const steps = [['Saved', l.size], ['Contacted', l.contacted], ['Opened', l.opened], ['Replied', l.replied]];
  return `<div class="funnel">${steps.map(([label, n], i) => `
    <div class="f-step"><div class="f-bar"><i style="width:${i === 0 ? 100 : pct(n, l.size)}%"></i></div>
    <span><b>${n}</b> ${label}${i ? ` <em>${pct(n, l.size)}%</em>` : ''}</span></div>`).join('')}</div>`;
}

export async function renderIndex(view) {
  const lists = await api('/api/lists');
  view.innerHTML = `
    <header class="page-head"><div><h1>Lists</h1><p class="muted">People you’ve saved from searches and imports, grouped by who you want to reach.</p></div>
      <div class="actions"><a class="btn ghost" href="#/import">Import a CSV</a><button class="btn primary" data-new>New list</button></div></header>
    ${lists.length ? `<div class="card-grid">${lists.map((l) => `
      <a class="list-card card" href="#/lists/${esc(l.id)}">
        <div class="lc-head"><h3>${esc(l.name)}</h3><span class="muted small">${timeAgo(l.updatedAt)}</span></div>
        ${l.query ? `<p class="muted small lc-query">“${esc(l.query)}”</p>` : l.description ? `<p class="muted small">${esc(l.description)}</p>` : ''}
        ${funnel(l)}
      </a>`).join('')}</div>`
    : emptyState('📇', 'No lists yet', 'Search for people on the Prospect page and save them to a list, or import a CSV.', '<a class="btn primary" href="#/">Find people</a>')}`;
  $('[data-new]', view).addEventListener('click', async () => {
    const d = await modal({ title: 'New list', submit: 'Create', content: '<label class="field">Name<input name="name" required autofocus placeholder="e.g. London product agencies"></label><label class="field">Description<input name="description" placeholder="Optional"></label>' });
    if (!d?.name) return;
    const l = await api('/api/lists', { body: d });
    location.hash = `#/lists/${l.id}`;
  });
}

export async function renderList(view, { id }) {
  const l = await api(`/api/lists/${id}`);
  const state = { selected: new Set(), q: '', stage: '' };

  view.innerHTML = `
    <header class="page-head">
      <div><a href="#/lists" class="crumb">← Lists</a><h1 class="editable" contenteditable="true" spellcheck="false" data-name>${esc(l.name)}</h1>
        ${l.query ? `<p class="muted">From search: <a href="#/search/${esc(l.contacts.find((c) => c.origin?.searchId)?.origin.searchId ?? '')}">“${esc(l.query)}”</a></p>` : ''}</div>
      <div class="actions">
        <a class="btn ghost" href="/api/lists/${esc(id)}/export">Export CSV</a>
        <button class="btn ghost danger" data-delete>Delete</button>
        <button class="btn primary" data-seq ${!l.size ? 'disabled' : ''}>Start sequence</button>
      </div>
    </header>
    <div class="card">${funnel(l)}</div>
    <div class="card">
      <div class="results-toolbar">
        <div class="tb-left">
          <input type="search" placeholder="Filter people…" data-q>
          <select data-stage><option value="">All stages</option>${['new', 'contacted', 'opened', 'clicked', 'replied', 'interested', 'meeting', 'not_interested', 'bounced', 'unsubscribed'].map((s) => `<option value="${s}">${s.replace('_', ' ')}</option>`).join('')}</select>
          <span class="sel-count" data-selcount hidden></span>
        </div>
        <div class="tb-right">
          <button class="btn ghost" data-remove hidden>Remove from list</button>
          <button class="btn" data-seq-sel hidden>Sequence selected</button>
        </div>
      </div>
      <div class="table-wrap"><table class="grid leads clickable">
        <thead><tr><th class="cb"><input type="checkbox" data-all aria-label="Select all"></th><th>Person</th><th>Company</th><th>Email</th><th class="num">Confidence</th><th>Stage</th><th>Sequence</th><th>Last activity</th></tr></thead>
        <tbody data-rows></tbody>
      </table></div>
    </div>`;

  const rows = () => l.contacts.filter((c) => (!state.stage || c.stage === state.stage)
    && (!state.q || [c.fullName, c.title, c.company, c.email].join(' ').toLowerCase().includes(state.q)));

  const paint = () => {
    const tbody = $('[data-rows]', view);
    const rs = rows();
    tbody.innerHTML = rs.map((c) => {
      const en = c.enrollments.at(-1);
      return `<tr data-id="${esc(c.id)}" class="${state.selected.has(c.id) ? 'selected' : ''}">
        <td class="cb"><input type="checkbox" data-sel="${esc(c.id)}" ${state.selected.has(c.id) ? 'checked' : ''}></td>
        <td><div class="person">${avatar(c.fullName, c.email)}<div><div class="name">${esc(c.fullName || c.email)} ${linkedin(c.linkedinUrl)}</div><div class="sub">${esc(c.title || '—')}</div></div></div></td>
        <td>${esc(c.company)}<div class="sub">${esc(c.domain)}</div></td>
        <td><button class="email" data-copy="${esc(c.email)}">${esc(c.email)}</button><div>${verifyChip(c.verification)}</div></td>
        <td class="num">${confidence(c)}</td>
        <td>${stageChip(c.stage)}</td>
        <td>${en ? `${esc(en.sequenceName ?? '')}<div>${enrollChip(en.status)} <span class="muted small">step ${Math.min(en.currentStep + (en.status === 'active' ? 1 : 0), 99)}</span></div>` : '<span class="muted">—</span>'}</td>
        <td class="muted small">${timeAgo(c.lastActivityAt || c.addedAt)}</td>
      </tr>`;
    }).join('') || `<tr><td colspan="8">${emptyState('🫥', l.size ? 'No one matches' : 'This list is empty', l.size ? 'Try another filter.' : 'Find people on the Prospect page and save them here.', l.size ? '' : '<a class="btn primary" href="#/">Find people</a>')}</td></tr>`;
    bindCopyEmails(tbody);
    $$('[data-sel]', tbody).forEach((cb) => {
      cb.addEventListener('click', (e) => e.stopPropagation());
      cb.addEventListener('change', () => { if (cb.checked) state.selected.add(cb.dataset.sel); else state.selected.delete(cb.dataset.sel); paint(); });
    });
    $$('tr[data-id]', tbody).forEach((tr) => tr.addEventListener('click', (e) => {
      if (e.target.closest('a,button,input')) return;
      openContact(tr.dataset.id, () => renderList(view, { id }));
    }));
    const n = state.selected.size;
    const all = $('[data-all]', view);
    all.checked = n > 0 && n === rs.length;
    all.indeterminate = n > 0 && n < rs.length;
    $('[data-selcount]', view).hidden = !n;
    $('[data-selcount]', view).textContent = `${n} selected`;
    $('[data-remove]', view).hidden = !n;
    $('[data-seq-sel]', view).hidden = !n;
  };
  paint();

  $('[data-q]', view).addEventListener('input', (e) => { state.q = e.target.value.toLowerCase(); paint(); });
  $('[data-stage]', view).addEventListener('change', (e) => { state.stage = e.target.value; paint(); });
  $('[data-all]', view).addEventListener('change', (e) => { rows().forEach((c) => (e.target.checked ? state.selected.add(c.id) : state.selected.delete(c.id))); paint(); });

  const nameEl = $('[data-name]', view);
  nameEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); nameEl.blur(); } });
  nameEl.addEventListener('blur', async () => {
    const name = nameEl.textContent.trim();
    if (name && name !== l.name) { await api(`/api/lists/${id}`, { method: 'PATCH', body: { name } }); l.name = name; toast('Renamed', 'ok'); }
  });

  const unverifiedOf = (cs) => cs.filter((c) => !c.verification || c.verification === 'unknown');
  $('[data-seq]', view).addEventListener('click', async () => {
    if (await startSequence({ listId: id, count: l.size, unverified: unverifiedOf(l.contacts) })) renderList(view, { id });
  });
  $('[data-seq-sel]', view).addEventListener('click', async () => {
    const cs = l.contacts.filter((c) => state.selected.has(c.id));
    if (await startSequence({ contactIds: cs.map((c) => c.id), count: cs.length, unverified: unverifiedOf(cs) })) renderList(view, { id });
  });
  $('[data-remove]', view).addEventListener('click', async () => {
    await api(`/api/lists/${id}/remove`, { body: { contactIds: [...state.selected] } });
    toast(`Removed ${state.selected.size}`, 'ok');
    renderList(view, { id });
  });
  $('[data-delete]', view).addEventListener('click', async () => {
    const ok = await modal({ title: `Delete “${l.name}”?`, submit: 'Delete list', content: '<p>The list is removed. The people stay in 3 Degrees (and in any sequences they’re in).</p>' });
    if (!ok) return;
    await api(`/api/lists/${id}`, { method: 'DELETE' });
    location.hash = '#/lists';
  });
}

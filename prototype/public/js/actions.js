// Cross-page actions: save people to a list, put people into a sequence, open a contact.
import { api } from './api.js';
import { $, $$, esc, toast, modal, avatar, confidence, stageChip, verifyChip, enrollChip, linkedin, fmtDate, timeAgo, STAGE_META } from './ui.js';

/** Save leads (search results) or existing contacts to a list. Returns the list summary or null. */
export async function saveToList({ leads = [], contactIds = [], suggestedName = '', searchId = null, query = null }) {
  const lists = await api('/api/lists');
  const n = leads.length + contactIds.length;
  const data = await modal({
    title: `Save ${n} ${n === 1 ? 'person' : 'people'} to a list`,
    submit: 'Save',
    content: `
      ${lists.length ? `<label class="field">List
        <select name="listId">
          <option value="new">+ New list…</option>
          ${lists.map((l) => `<option value="${esc(l.id)}">${esc(l.name)} (${l.size})</option>`).join('')}
        </select></label>` : '<input type="hidden" name="listId" value="new">'}
      <label class="field" data-new-name>New list name
        <input name="name" value="${esc(suggestedName)}" placeholder="e.g. Berlin fintech CTOs" autofocus></label>
      <p class="muted small">People already on the list are skipped. Everyone is saved once, by email address.</p>`,
    onOpen: (form) => {
      const sel = form.listId;
      const sync = () => { $('[data-new-name]', form).hidden = sel.value !== 'new'; };
      sel.addEventListener?.('change', sync);
      sync();
    },
  });
  if (!data) return null;
  if (data.listId === 'new' && !data.name.trim()) { toast('Give the list a name', 'bad'); return null; }
  const r = await api(`/api/lists/${data.listId}/contacts`, { body: { name: data.name, leads, contactIds, searchId, query } });
  toast(`Saved ${r.added} to “${r.list.name}”${r.already ? ` · ${r.already} already there` : ''}`, 'ok', { href: `#/lists/${r.list.id}`, label: 'Open list' });
  return r.list;
}

/** Enroll contacts (or a whole list) into a sequence. */
export async function startSequence({ contactIds = [], listId = null, count = 0, unverified = [] }) {
  const sequences = await api('/api/sequences');
  const settings = await api('/api/settings');
  const data = await modal({
    title: `Start a sequence for ${count} ${count === 1 ? 'person' : 'people'}`,
    submit: 'Start sequence',
    content: `
      <label class="field">Sequence
        <select name="sequenceId">
          ${sequences.map((s) => `<option value="${esc(s.id)}">${esc(s.name)} · ${s.steps.length} emails</option>`).join('')}
          <option value="new">+ New sequence from the 4-email template</option>
        </select></label>
      <label class="field" data-new-name ${sequences.length ? 'hidden' : ''}>Sequence name
        <input name="name" placeholder="e.g. Agency intro — Q1"></label>
      ${unverified.length ? `<label class="check"><input type="checkbox" name="verify" checked> Verify ${unverified.length} unverified ${unverified.length === 1 ? 'email' : 'emails'} first (~${unverified.length * 0.5} credits) and skip any invalid ones</label>` : ''}
      ${!settings.fromName || !settings.fromEmail ? `<p class="callout amber">Add your name and sending address in <a href="#/settings">Settings</a>; they fill <code>{{sender_name}}</code>.</p>` : ''}
      ${settings.simulatedSending ? '<p class="callout">Sending is <b>simulated</b>: emails go to the Activity outbox, nothing is delivered yet.</p>' : ''}
      <p class="muted small">Step 1 goes out right away (staggered by a few seconds); later steps follow their delays. Anyone who replies, bounces or unsubscribes is stopped automatically.</p>`,
    onOpen: (form) => {
      const sync = () => { $('[data-new-name]', form).hidden = form.sequenceId.value !== 'new'; };
      form.sequenceId.addEventListener('change', sync);
      sync();
    },
  });
  if (!data) return null;
  let sequenceId = data.sequenceId;
  if (sequenceId === 'new') sequenceId = (await api('/api/sequences', { body: { name: data.name || 'New sequence' } })).id;

  let skippedInvalid = 0;
  let ids = contactIds;
  if (data.verify && unverified.length) {
    toast(`Verifying ${unverified.length} emails…`);
    const r = await api('/api/verify', { body: { emails: unverified.map((u) => u.email) } });
    const bad = new Set(Object.entries(r.results).filter(([, v]) => v.verification?.status === 'invalid').map(([e]) => e));
    skippedInvalid = bad.size;
    // The server also refuses invalid emails; listing ids keeps a list-wide enroll explicit.
    if (listId && bad.size) {
      const l = await api(`/api/lists/${listId}`);
      ids = l.contacts.filter((c) => !bad.has(c.email)).map((c) => c.id);
    }
  }
  const r = await api(`/api/sequences/${sequenceId}/enroll`, { body: ids.length ? { contactIds: ids } : { listId } });
  const skipped = r.skipped.length;
  toast(`${r.enrolled} started${skipped ? ` · ${skipped} skipped (${[...new Set(r.skipped.map((s) => s.reason))].join(', ')})` : ''}${skippedInvalid ? ` · ${skippedInvalid} invalid` : ''}`, r.enrolled ? 'ok' : 'warn', { href: `#/sequences/${sequenceId}`, label: 'Open sequence' });
  return sequenceId;
}

const EVENT_LABEL = {
  sent: 'Email sent', opened: 'Opened', clicked: 'Clicked a link', replied: 'Replied', bounced: 'Bounced',
  unsubscribed: 'Unsubscribed', enrolled: 'Added to sequence', stage_changed: 'Stage changed', failed: 'Send failed',
};
export const eventLabel = (e) => (e.type === 'stage_changed' ? `Stage → ${STAGE_META[e.meta?.stage]?.[0] ?? e.meta?.stage}` : EVENT_LABEL[e.type] ?? e.type);

/** Slide-over with everything about one person. */
export async function openContact(id, onChange) {
  const root = $('#drawer-root');
  const render = (c) => {
    root.innerHTML = `<div class="drawer-backdrop"></div><aside class="drawer">
      <header>
        <div class="who">${avatar(c.fullName, c.email)}<div><h3>${esc(c.fullName || c.email)} ${linkedin(c.linkedinUrl)}</h3>
          <div class="muted">${esc([c.title, c.company].filter(Boolean).join(' · '))}</div></div></div>
        <button class="icon-btn" data-close aria-label="Close">✕</button>
      </header>
      <div class="drawer-body">
        <div class="kv">
          <span>Email</span><span><button class="email" data-copy="${esc(c.email)}">${esc(c.email)}</button> ${verifyChip(c.verification)}</span>
          <span>Confidence</span><span>${confidence(c)}</span>
          <span>Stage</span><span><select data-stage>${Object.entries(STAGE_META).map(([k, [l]]) => `<option value="${k}" ${k === c.stage ? 'selected' : ''}>${l}</option>`).join('')}</select></span>
          <span>Lists</span><span>${c.lists.map((l) => `<a class="tag" href="#/lists/${esc(l.id)}">${esc(l.name)}</a>`).join(' ') || '<span class="muted">—</span>'}</span>
          <span>Sequences</span><span>${c.enrollments.map((e) => `<a href="#/sequences/${esc(e.sequenceId)}">${esc(e.sequenceName ?? 'Deleted')}</a> ${enrollChip(e.status)}`).join('<br>') || '<span class="muted">—</span>'}</span>
          ${c.domain ? `<span>Domain</span><span>${esc(c.domain)}</span>` : ''}
          ${c.origin?.query ? `<span>Found by</span><span class="muted">“${esc(c.origin.query)}”</span>` : ''}
        </div>
        <label class="field">Notes<textarea data-notes rows="3" placeholder="Anything worth remembering…">${esc(c.notes ?? '')}</textarea></label>
        <h4>Timeline</h4>
        <ol class="timeline">${c.events.map((e) => `<li class="ev-${esc(e.type)}"><span class="dot"></span><div><b>${esc(eventLabel(e))}</b>${e.meta?.subject ? ` · ${esc(e.meta.subject)}` : ''}<div class="muted small">${fmtDate(e.at)}</div></div></li>`).join('') || '<li class="muted">Nothing yet.</li>'}</ol>
        ${c.messages.length ? `<h4>Emails</h4>${c.messages.map((m) => `<details class="msg"><summary><b>${esc(m.subject)}</b><span class="muted small">${m.sentAt ? timeAgo(m.sentAt) : m.status}${m.opens ? ` · opened ${m.opens}×` : ''}${m.repliedAt ? ' · replied' : ''}</span></summary><pre>${esc(m.text)}</pre></details>`).join('')}` : ''}
      </div></aside>`;
    const close = () => { root.innerHTML = ''; };
    $('.drawer-backdrop', root).addEventListener('click', close);
    $('[data-close]', root).addEventListener('click', close);
    $('[data-copy]', root).addEventListener('click', (e) => navigator.clipboard.writeText(e.currentTarget.dataset.copy).then(() => toast('Copied', 'ok')));
    $('[data-stage]', root).addEventListener('change', async (e) => {
      render(await api(`/api/contacts/${id}`, { method: 'PATCH', body: { stage: e.target.value } }));
      toast('Stage updated', 'ok');
      onChange?.();
    });
    let t;
    $('[data-notes]', root).addEventListener('input', (e) => {
      clearTimeout(t);
      t = setTimeout(() => api(`/api/contacts/${id}`, { method: 'PATCH', body: { notes: e.target.value } }), 500);
    });
  };
  render(await api(`/api/contacts/${id}`));
}

export function bindCopyEmails(root) {
  $$('button.email[data-copy]', root).forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    navigator.clipboard.writeText(b.dataset.copy).then(() => toast(`Copied ${b.dataset.copy}`, 'ok'));
  }));
}

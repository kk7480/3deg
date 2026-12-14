// Sequences: drip campaigns — email 1, follow-ups, and the polite last email.
import { api } from '../api.js';
import { $, $$, esc, toast, modal, avatar, enrollChip, stageChip, timeAgo, fmtDate, emptyState } from '../ui.js';
import { openContact } from '../actions.js';

const VARS = ['first_name', 'last_name', 'full_name', 'title', 'company', 'sender_name'];
const SAMPLE = { firstName: 'Jane', lastName: 'Doe', fullName: 'Jane Doe', title: 'VP Engineering', company: 'Acme', domain: 'acme.com', email: 'jane@acme.com' };

function render(text, c, s) {
  const vars = { first_name: c.firstName, last_name: c.lastName, full_name: c.fullName, title: c.title, company: c.company, domain: c.domain, email: c.email, sender_name: s.fromName, sender_email: s.fromEmail, sender_company: s.company };
  return String(text ?? '').replace(/\{\{\s*([a-z_]+)\s*(?:\|([^}]*))?\}\}/gi, (_, k, fb) => {
    const v = vars[k.toLowerCase()];
    return v ? v : (fb ?? `[${k}]`);
  });
}

const rate = (n) => `${n}%`;
function stats(s) {
  const st = s.stats;
  return `<div class="stat-strip">
    <div><b>${st.enrolled}</b><span>Enrolled</span></div>
    <div><b>${st.active}</b><span>Active</span></div>
    <div><b>${st.sent}</b><span>Emails sent</span></div>
    <div><b>${rate(st.openRate)}</b><span>Opened (${st.opened})</span></div>
    <div><b>${rate(st.clickRate)}</b><span>Clicked (${st.clicked})</span></div>
    <div class="hl"><b>${rate(st.replyRate)}</b><span>Replied (${st.replied})</span></div>
    <div><b>${st.bounced}</b><span>Bounced</span></div>
  </div>`;
}

export async function renderIndex(view) {
  const seqs = await api('/api/sequences');
  view.innerHTML = `
    <header class="page-head"><div><h1>Sequences</h1><p class="muted">Drip campaigns: a first email, follow-ups, and a polite last one. Replies stop the sequence for that person.</p></div>
      <div class="actions"><button class="btn primary" data-new>New sequence</button></div></header>
    ${seqs.length ? `<div class="card-grid">${seqs.map((s) => `
      <a class="list-card card" href="#/sequences/${esc(s.id)}">
        <div class="lc-head"><h3>${esc(s.name)}</h3>${s.status === 'paused' ? '<span class="chip amber">Paused</span>' : '<span class="chip blue">Active</span>'}</div>
        <p class="muted small">${s.steps.length} emails over ${s.steps.reduce((a, x) => a + x.delayDays, 0)} days</p>
        <div class="mini-stats"><span><b>${s.stats.enrolled}</b> people</span><span><b>${s.stats.openRate}%</b> opened</span><span><b>${s.stats.replyRate}%</b> replied</span></div>
      </a>`).join('')}</div>`
    : emptyState('✉️', 'No sequences yet', 'Start from the 4-email template: intro, nudge, value, and “this is my last email”.', '<button class="btn primary" data-new>Create from template</button>')}`;
  $$('[data-new]', view).forEach((b) => b.addEventListener('click', async () => {
    const d = await modal({ title: 'New sequence', submit: 'Create', content: '<label class="field">Name<input name="name" required autofocus placeholder="e.g. Agency intro — Q1"></label><p class="muted small">Starts with a 4-email template you can edit.</p>' });
    if (!d) return;
    const s = await api('/api/sequences', { body: { name: d.name || 'New sequence' } });
    location.hash = `#/sequences/${s.id}`;
  }));
}

export async function renderSequence(view, { id }) {
  const [s, settings] = await Promise.all([api(`/api/sequences/${id}`), api('/api/settings')]);
  const state = { steps: structuredClone(s.steps), dirty: false, tab: sessionStorage.getItem(`seq-tab-${id}`) || (s.enrollments.length ? 'people' : 'steps'), previewIdx: 0, lastField: null };
  const sample = s.enrollments.find((e) => e.contact)?.contact;
  const previewContact = sample ? { ...SAMPLE, ...sample, firstName: sample.fullName?.split(' ')[0], lastName: sample.fullName?.split(' ').slice(1).join(' ') } : SAMPLE;

  view.innerHTML = `
    <header class="page-head">
      <div><a href="#/sequences" class="crumb">← Sequences</a><h1 class="editable" contenteditable="true" spellcheck="false" data-name>${esc(s.name)}</h1></div>
      <div class="actions">
        <button class="btn ghost danger" data-delete>Delete</button>
        <button class="btn ghost" data-toggle>${s.status === 'paused' ? 'Resume sending' : 'Pause sending'}</button>
        <button class="btn primary" data-save disabled>Saved</button>
      </div>
    </header>
    ${settings.simulatedSending ? '<p class="callout">Sending is <b>simulated</b>: emails land in the Activity outbox and nothing is delivered. Connect a mailbox to send for real.</p>' : ''}
    ${stats(s)}
    <nav class="subtabs"><button data-tab="steps">Emails (${s.steps.length})</button><button data-tab="people">People (${s.enrollments.length})</button></nav>
    <div data-pane="steps" class="seq-editor"></div>
    <div data-pane="people"></div>`;

  const saveBtn = $('[data-save]', view);
  const markDirty = () => { state.dirty = true; saveBtn.disabled = false; saveBtn.textContent = 'Save changes'; };

  function paintTabs() {
    $$('[data-tab]', view).forEach((b) => b.classList.toggle('active', b.dataset.tab === state.tab));
    $('[data-pane=steps]', view).hidden = state.tab !== 'steps';
    $('[data-pane=people]', view).hidden = state.tab !== 'people';
  }
  $$('[data-tab]', view).forEach((b) => b.addEventListener('click', () => { state.tab = b.dataset.tab; sessionStorage.setItem(`seq-tab-${id}`, state.tab); paintTabs(); }));

  function paintSteps() {
    const pane = $('[data-pane=steps]', view);
    let day = 0;
    pane.innerHTML = `
      <div class="steps">
        ${state.steps.map((st, i) => {
          day += st.delayDays;
          const last = i === state.steps.length - 1 && i > 0;
          return `${i > 0 ? `<div class="wait">Wait <input type="number" min="0" max="60" value="${st.delayDays}" data-delay="${i}"> days, then if no reply…</div>` : ''}
          <div class="step ${state.previewIdx === i ? 'focused' : ''}" data-step="${i}">
            <div class="step-head"><span class="step-no">${i + 1}</span><b>${i === 0 ? 'First email' : last ? 'Last email (break-up)' : `Follow-up ${i}`}</b><span class="muted small">Day ${day}</span>
              <span class="spacer"></span>
              ${i > 0 ? `<button class="icon-btn" data-up="${i}" title="Move up">↑</button>` : ''}
              ${state.steps.length > 1 ? `<button class="icon-btn" data-remove="${i}" title="Remove">✕</button>` : ''}</div>
            <input class="subject" data-subject="${i}" value="${esc(st.subject)}" placeholder="Subject">
            <textarea data-body="${i}" rows="8" placeholder="Write your email…">${esc(st.body)}</textarea>
          </div>`;
        }).join('')}
        <button class="btn ghost add-step" data-add>+ Add an email</button>
        <p class="muted small">Tip: reuse the first subject with “Re:” so follow-ups land in the same thread.</p>
      </div>
      <aside class="preview-pane">
        <div class="vars"><span class="muted small">Insert</span>${VARS.map((v) => `<button class="tag" data-var="${v}">{{${v}}}</button>`).join('')}</div>
        <div class="preview card">
          <div class="muted small">Preview · email ${state.previewIdx + 1} to ${esc(previewContact.fullName)}</div>
          <div class="pv-from"><b>From:</b> ${esc(settings.fromName || '[your name]')} &lt;${esc(settings.fromEmail || 'you@company.com')}&gt;</div>
          <div class="pv-to"><b>To:</b> ${esc(previewContact.email)}</div>
          <div class="pv-subject">${esc(render(state.steps[state.previewIdx]?.subject, previewContact, settings))}</div>
          <div class="pv-body">${esc(render(state.steps[state.previewIdx]?.body, previewContact, settings)).replace(/\n/g, '<br>')}</div>
          <div class="pv-foot">Not relevant? Unsubscribe</div>
        </div>
      </aside>`;

    const repaintPreview = () => {
      const st = state.steps[state.previewIdx];
      $('.pv-subject', pane).textContent = render(st?.subject, previewContact, settings);
      $('.pv-body', pane).innerHTML = esc(render(st?.body, previewContact, settings)).replace(/\n/g, '<br>');
      $('.preview .muted', pane).textContent = `Preview · email ${state.previewIdx + 1} to ${previewContact.fullName}`;
      $$('.step', pane).forEach((el) => el.classList.toggle('focused', Number(el.dataset.step) === state.previewIdx));
    };
    $$('[data-subject],[data-body]', pane).forEach((el) => {
      const i = Number(el.dataset.subject ?? el.dataset.body);
      el.addEventListener('focus', () => { state.previewIdx = i; state.lastField = el; repaintPreview(); });
      el.addEventListener('input', () => { state.steps[i][el.dataset.subject !== undefined ? 'subject' : 'body'] = el.value; markDirty(); repaintPreview(); });
    });
    $$('[data-delay]', pane).forEach((el) => el.addEventListener('input', () => { state.steps[Number(el.dataset.delay)].delayDays = Math.max(0, Number(el.value) || 0); markDirty(); }));
    $$('[data-remove]', pane).forEach((b) => b.addEventListener('click', () => { state.steps.splice(Number(b.dataset.remove), 1); state.previewIdx = 0; markDirty(); paintSteps(); }));
    $$('[data-up]', pane).forEach((b) => b.addEventListener('click', () => {
      const i = Number(b.dataset.up);
      [state.steps[i - 1], state.steps[i]] = [state.steps[i], state.steps[i - 1]];
      markDirty(); paintSteps();
    }));
    $('[data-add]', pane).addEventListener('click', () => {
      const first = state.steps[0]?.subject ?? '';
      state.steps.push({ delayDays: 3, subject: first.startsWith('Re:') ? first : `Re: ${first}`, body: 'Hi {{first_name|there}},\n\n\n\n{{sender_name}}' });
      state.previewIdx = state.steps.length - 1;
      markDirty(); paintSteps();
    });
    $$('[data-var]', pane).forEach((b) => b.addEventListener('mousedown', (e) => {
      e.preventDefault();
      const el = state.lastField ?? $(`[data-body="${state.previewIdx}"]`, pane);
      const token = `{{${b.dataset.var}}}`;
      const [a, z] = [el.selectionStart ?? el.value.length, el.selectionEnd ?? el.value.length];
      el.value = el.value.slice(0, a) + token + el.value.slice(z);
      el.focus();
      el.setSelectionRange(a + token.length, a + token.length);
      el.dispatchEvent(new Event('input'));
    }));
  }

  function paintPeople() {
    const pane = $('[data-pane=people]', view);
    if (!s.enrollments.length) {
      pane.innerHTML = `<div class="card">${emptyState('👥', 'No one in this sequence yet', 'Open a list (or search results) and choose “Start sequence”.', '<a class="btn primary" href="#/lists">Go to lists</a>')}</div>`;
      return;
    }
    pane.innerHTML = `<div class="card"><div class="table-wrap"><table class="grid clickable">
      <thead><tr><th>Person</th><th>Progress</th><th>Status</th><th>Last email</th><th>Next send</th><th></th></tr></thead>
      <tbody>${s.enrollments.map((e) => `<tr data-contact="${esc(e.contact?.id ?? '')}">
        <td><div class="person">${avatar(e.contact?.fullName, e.contact?.email)}<div><div class="name">${esc(e.contact?.fullName || e.contact?.email || 'Deleted')}</div><div class="sub">${esc([e.contact?.title, e.contact?.company].filter(Boolean).join(' · '))}</div></div></div></td>
        <td><div class="dots">${s.steps.map((_, i) => `<i class="${i < e.currentStep ? 'done' : i === e.currentStep && e.status === 'active' ? 'next' : ''}"></i>`).join('')}</div><span class="muted small">${Math.min(e.currentStep, s.steps.length)}/${s.steps.length} sent</span></td>
        <td>${enrollChip(e.status)} ${e.contact ? stageChip(e.contact.stage) : ''}</td>
        <td>${e.lastMessage ? `${esc(e.lastMessage.subject)}<div class="muted small">${timeAgo(e.lastMessage.sentAt)}${e.lastMessage.opens ? ` · opened ${e.lastMessage.opens}×` : ''}</div>` : '<span class="muted">—</span>'}</td>
        <td class="small">${e.status === 'active' && e.nextSendAt ? `<span title="${fmtDate(e.nextSendAt)}">${timeAgo(e.nextSendAt)}</span>` : '<span class="muted">—</span>'}</td>
        <td class="row-actions">
          ${e.status === 'active' ? `<button class="btn tiny" data-act="send-now" data-e="${e.id}" title="Send the next email now">Send now</button><button class="btn tiny ghost" data-act="pause" data-e="${e.id}">Pause</button>` : ''}
          ${e.status === 'paused' ? `<button class="btn tiny" data-act="resume" data-e="${e.id}">Resume</button>` : ''}
          ${['active', 'paused'].includes(e.status) ? `<button class="btn tiny ghost" data-act="stop" data-e="${e.id}">Stop</button>` : ''}
        </td></tr>`).join('')}</tbody></table></div></div>`;
    $$('[data-act]', pane).forEach((b) => b.addEventListener('click', async (ev) => {
      ev.stopPropagation();
      await api(`/api/enrollments/${b.dataset.e}/${b.dataset.act}`, { body: {} });
      toast(b.dataset.act === 'send-now' ? 'Sent' : 'Updated', 'ok');
      renderSequence(view, { id });
    }));
    $$('tr[data-contact]', pane).forEach((tr) => tr.addEventListener('click', () => tr.dataset.contact && openContact(tr.dataset.contact, () => renderSequence(view, { id }))));
  }

  saveBtn.addEventListener('click', async () => {
    if (state.steps.some((st) => !st.subject.trim() || !st.body.trim())) return toast('Every email needs a subject and a body', 'bad');
    await api(`/api/sequences/${id}`, { method: 'PUT', body: { steps: state.steps } });
    state.dirty = false; saveBtn.disabled = true; saveBtn.textContent = 'Saved';
    toast('Sequence saved', 'ok');
  });
  $('[data-toggle]', view).addEventListener('click', async () => {
    await api(`/api/sequences/${id}`, { method: 'PUT', body: { status: s.status === 'paused' ? 'active' : 'paused' } });
    renderSequence(view, { id });
  });
  $('[data-delete]', view).addEventListener('click', async () => {
    if (!(await modal({ title: `Delete “${s.name}”?`, submit: 'Delete', content: '<p>Scheduled emails are cancelled. Sent emails and their history stay on each person.</p>' }))) return;
    await api(`/api/sequences/${id}`, { method: 'DELETE' });
    location.hash = '#/sequences';
  });
  const nameEl = $('[data-name]', view);
  nameEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); nameEl.blur(); } });
  nameEl.addEventListener('blur', async () => {
    const name = nameEl.textContent.trim();
    if (name && name !== s.name) { await api(`/api/sequences/${id}`, { method: 'PUT', body: { name } }); s.name = name; toast('Renamed', 'ok'); }
  });

  // Warn before leaving with unsaved edits.
  window.onbeforeunload = () => (state.dirty ? true : undefined);

  paintTabs();
  paintSteps();
  paintPeople();
}

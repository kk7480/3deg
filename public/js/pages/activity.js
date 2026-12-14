// Activity: what happened (signals), what's about to go out, and the outbox.
import { api } from '../api.js';
import { $, $$, esc, toast, avatar, timeAgo, fmtDate, stageChip, emptyState } from '../ui.js';
import { openContact, eventLabel } from '../actions.js';

const ICON = { sent: '✉️', opened: '👀', clicked: '🔗', replied: '💬', bounced: '⛔', unsubscribed: '🚫', enrolled: '➕', stage_changed: '🏷️', failed: '⚠️' };

export async function render(view) {
  const [a, d, settings] = await Promise.all([api('/api/activity'), api('/api/dashboard'), api('/api/settings')]);
  const tab = sessionStorage.getItem('activity-tab') || 'feed';
  view.innerHTML = `
    <header class="page-head"><div><h1>Activity</h1><p class="muted">Signals from your outreach: opens, clicks, replies, bounces.</p></div>
      <div class="actions"><button class="btn ghost" data-refresh>Refresh</button></div></header>
    <div class="stat-strip">
      <div><b>${d.contacts}</b><span>People saved</span></div>
      <div><b>${d.contacted}</b><span>Contacted</span></div>
      <div><b>${d.sent}</b><span>Emails sent</span></div>
      <div><b>${d.openRate}%</b><span>Open rate</span></div>
      <div class="hl"><b>${d.replyRate}%</b><span>Reply rate (${d.replied})</span></div>
      <div><b>${d.activeEnrollments}</b><span>In active sequences</span></div>
    </div>
    ${settings.simulatedSending ? '<p class="callout">Sending is <b>simulated</b>. Use the buttons in the Outbox to simulate an open, click, bounce or reply and see how 3 Degrees reacts.</p>' : ''}
    <nav class="subtabs">
      <button data-tab="feed">Feed</button>
      <button data-tab="upcoming">Upcoming (${a.upcoming.length})</button>
      <button data-tab="outbox">${settings.simulatedSending ? 'Outbox' : 'Sent'} (${a.sent.length})</button>
    </nav>
    <div class="card" data-pane="feed">${a.events.length ? `<ol class="feed">${a.events.map((e) => `
      <li data-contact="${esc(e.contact?.id ?? '')}"><span class="feed-icon">${ICON[e.type] ?? '•'}</span>
        <div><b>${esc(e.contact?.fullName || e.contact?.email || 'Someone')}</b> <span class="muted">${esc(eventLabel(e).toLowerCase())}</span>
          ${e.meta?.subject ? `<span class="muted">· “${esc(e.meta.subject)}”</span>` : ''}
          ${e.sequenceName ? `<a class="tag" href="#/sequences/${esc(e.sequenceId)}">${esc(e.sequenceName)}</a>` : ''}
          <div class="muted small">${esc(e.contact?.company ?? '')}</div></div>
        <span class="muted small" title="${fmtDate(e.at)}">${timeAgo(e.at)}</span></li>`).join('')}</ol>`
      : emptyState('📭', 'Nothing yet', 'Start a sequence and signals will show up here.')}</div>
    <div class="card" data-pane="upcoming">${a.upcoming.length ? `<table class="grid clickable"><thead><tr><th>When</th><th>To</th><th>Email</th><th>Sequence</th></tr></thead><tbody>
      ${a.upcoming.map((u) => `<tr data-contact="${esc(u.contact?.id ?? '')}"><td title="${fmtDate(u.at)}">${timeAgo(u.at)}</td><td>${esc(u.contact?.fullName || u.contact?.email)}<div class="sub">${esc(u.contact?.company ?? '')}</div></td><td>${esc(u.subject)}<div class="sub">Step ${u.step} of ${u.steps}</div></td><td>${esc(u.sequenceName)}</td></tr>`).join('')}
      </tbody></table>` : emptyState('🗓️', 'Nothing scheduled', 'Emails waiting for their delay will appear here.')}</div>
    <div class="card" data-pane="outbox">${a.sent.length ? `<table class="grid"><thead><tr><th>To</th><th>Email</th><th>Signals</th><th>${settings.simulatedSending ? 'Simulate' : ''}</th></tr></thead><tbody>
      ${a.sent.map((m) => `<tr>
        <td><a href="#" data-open="${esc(m.contactId)}">${esc(m.contact?.fullName || m.to)}</a><div class="sub">${esc(m.to)}</div></td>
        <td><details class="msg"><summary>${esc(m.subject)} <span class="muted small">${m.sentAt ? timeAgo(m.sentAt) : esc(m.status)}${m.error ? ` · ${esc(m.error)}` : ''}</span></summary><pre>${esc(m.text)}</pre></details></td>
        <td class="signals">${m.opens ? `<span class="chip violet">Opened ${m.opens}×</span>` : ''}${m.clicks ? `<span class="chip violet">Clicked</span>` : ''}${m.repliedAt ? '<span class="chip green">Replied</span>' : ''}${m.bouncedAt ? '<span class="chip red">Bounced</span>' : ''}${m.contact ? stageChip(m.contact.stage) : ''}</td>
        <td class="row-actions">
          ${settings.simulatedSending ? ['opened', 'clicked', 'bounced'].map((t) => `<button class="btn tiny ghost" data-sig="${t}" data-m="${esc(m.id)}">${t.replace('ed', '')}</button>`).join('') : ''}
          ${m.repliedAt ? '' : `<button class="btn tiny" data-sig="replied" data-m="${esc(m.id)}" title="Mark that this person replied: stops their sequence">Mark replied</button>`}
        </td></tr>`).join('')}
      </tbody></table>` : emptyState('📤', 'No emails sent yet', 'Start a sequence from a list.')}</div>`;

  const show = (t) => {
    sessionStorage.setItem('activity-tab', t);
    $$('[data-tab]', view).forEach((b) => b.classList.toggle('active', b.dataset.tab === t));
    $$('[data-pane]', view).forEach((p) => { p.hidden = p.dataset.pane !== t; });
  };
  $$('[data-tab]', view).forEach((b) => b.addEventListener('click', () => show(b.dataset.tab)));
  show(tab);
  $('[data-refresh]', view).addEventListener('click', () => render(view));
  $$('[data-contact]', view).forEach((el) => el.addEventListener('click', () => el.dataset.contact && openContact(el.dataset.contact, () => render(view))));
  $$('[data-open]', view).forEach((el) => el.addEventListener('click', (e) => { e.preventDefault(); openContact(el.dataset.open, () => render(view)); }));
  $$('[data-sig]', view).forEach((b) => b.addEventListener('click', async () => {
    await api(`/api/messages/${b.dataset.m}/signal`, { body: { type: b.dataset.sig } });
    toast(`Recorded: ${b.dataset.sig}`, 'ok');
    render(view);
  }));
}

// Settings: sender identity and sending limits.
import { api } from '../api.js';
import { $, esc, toast } from '../ui.js';

export async function render(view) {
  const [s, acct] = await Promise.all([api('/api/settings'), api('/api/account').catch(() => null)]);
  view.innerHTML = `
    <header class="page-head"><div><h1>Settings</h1></div></header>
    <form class="card settings-form">
      <h3>Sender</h3>
      <p class="muted small">Used in <code>{{sender_name}}</code> and as the From address.</p>
      <div class="form-grid two">
        <label class="field">Your name<input name="fromName" value="${esc(s.fromName)}" placeholder="Alex Rivera"></label>
        <label class="field">From email<input name="fromEmail" type="email" value="${esc(s.fromEmail)}" placeholder="alex@yourcompany.com"></label>
        <label class="field">Company<input name="company" value="${esc(s.company)}" placeholder="Seismo"></label>
        <label class="field">Daily sending limit<input name="dailyLimit" type="number" min="1" max="2000" value="${esc(s.dailyLimit)}"></label>
      </div>
      <div class="row-end"><button class="btn primary">Save</button></div>
    </form>
    <div class="card">
      <h3>Sending</h3>
      ${s.simulatedSending
        ? `<p><span class="chip amber">Simulated</span> Emails are written to the Activity outbox and not delivered. Sequences, scheduling, stop-on-reply and the tracking links all work, so the whole flow can be tested safely.</p>
           <p class="muted small">Next step: connect a real mailbox (Gmail / Microsoft 365 / SMTP, or the email accounts on your Hunter plan) so step emails are actually delivered and replies are detected automatically.</p>`
        : `<p><span class="chip green">${esc(s.mailer)}</span> Emails are delivered.</p>`}
      <p class="muted small">Open and click tracking use <code>${esc(s.baseUrl)}</code>. Opens are only recorded when recipients’ mail clients can reach that address, so set <code>PUBLIC_URL</code> to a public URL when sending for real.</p>
    </div>
    <div class="card">
      <h3>Hunter.io</h3>
      ${acct ? `<p>${acct.mock ? '<span class="chip amber">Mock data</span> ' : ''}Plan: <b>${esc(acct.plan ?? '—')}</b>${acct.credits ? ` · <b>${acct.credits.remaining}</b> of ${acct.credits.available} credits left` : ''}${acct.resetDate ? ` · resets ${esc(acct.resetDate)}` : ''}</p>` : '<p class="muted">Not reachable.</p>'}
      <p class="muted small">Company discovery is free. Finding people costs ~1 credit per company searched (up to 10 people), verifying costs 0.5 per email, and repeat lookups are served from cache for free.</p>
    </div>`;
  $('form', view).addEventListener('submit', async (e) => {
    e.preventDefault();
    await api('/api/settings', { method: 'PUT', body: Object.fromEntries(new FormData(e.target)) });
    toast('Settings saved', 'ok');
  });
}

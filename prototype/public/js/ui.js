// Small UI toolkit: escaping, toasts, modals, formatting, shared bits of markup.
export const $ = (sel, el = document) => el.querySelector(sel);
export const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const fmtNum = (n) => (n == null ? '—' : Number.isInteger(n) ? n.toLocaleString() : Number(n).toFixed(1));

export function toast(msg, kind = '', action = null) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(msg)}</span>${action ? `<a href="${esc(action.href)}">${esc(action.label)}</a>` : ''}`;
  t.className = `toast show ${kind}`;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { t.className = 'toast'; }, action ? 6000 : 3500);
}

export function timeAgo(iso) {
  if (!iso) return '—';
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  const future = s < 0;
  const a = Math.abs(s);
  if (a < 60) return future ? 'in <1m' : 'just now';
  const v = a < 3600 ? `${Math.round(a / 60)}m` : a < 86400 ? `${Math.round(a / 3600)}h` : `${Math.round(a / 86400)}d`;
  return future ? `in ${v}` : `${v} ago`;
}
export const fmtDate = (iso) => (iso ? new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—');

const PALETTE = ['#4f46e5', '#0891b2', '#059669', '#d97706', '#dc2626', '#7c3aed', '#db2777', '#2563eb', '#0d9488', '#9333ea'];
export function avatar(name, email) {
  const label = (name || email || '?').trim();
  const initials = label.split(/[\s.@]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  let h = 0;
  for (const ch of label) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return `<span class="avatar" style="--c:${PALETTE[h % PALETTE.length]}">${esc(initials)}</span>`;
}

/** Confidence ring with the score inside; hover/focus shows why. */
export function confidence(lead) {
  if (!lead.email) return '<span class="muted">—</span>';
  const c = lead.confidence ?? 0;
  const bandName = lead.band ?? (c >= 80 ? 'high' : c >= 50 ? 'medium' : c > 0 ? 'low' : 'none');
  const why = lead.why ?? [];
  const deg = Math.round((c / 100) * 360);
  return `<span class="conf ${bandName}" tabindex="0" style="--deg:${deg}deg">
    <span class="ring"><b>${c}</b></span>
    ${why.length ? `<span class="pop"><strong>Why ${c}?</strong>${why.map((w) => `<span>${esc(w)}</span>`).join('')}${
      lead.sources?.length ? `<em>Seen on</em>${lead.sources.slice(0, 3).map((s) => `<a href="${esc(s.uri)}" target="_blank" rel="noopener">${esc(s.domain)}</a>`).join('')}` : ''}</span>` : ''}
  </span>`;
}

export const STAGE_META = {
  new: ['New', 'neutral'], contacted: ['Contacted', 'blue'], opened: ['Opened', 'violet'], clicked: ['Clicked', 'violet'],
  replied: ['Replied', 'green'], interested: ['Interested', 'green'], meeting: ['Meeting booked', 'green'], not_interested: ['Not interested', 'muted'],
  bounced: ['Bounced', 'red'], unsubscribed: ['Unsubscribed', 'muted'],
};
export const stageChip = (s) => { const [l, k] = STAGE_META[s] ?? [s, 'neutral']; return `<span class="chip ${k}">${esc(l)}</span>`; };

export const VERIFY_META = { valid: ['Verified', 'green'], accept_all: ['Catch-all', 'amber'], unknown: ['Unknown', 'amber'], invalid: ['Invalid', 'red'], webmail: ['Webmail', 'amber'], disposable: ['Disposable', 'red'] };
export const verifyChip = (v) => { if (!v) return '<span class="chip muted">Unverified</span>'; const [l, k] = VERIFY_META[v] ?? [v, 'neutral']; return `<span class="chip ${k}">${esc(l)}</span>`; };

export const ENROLL_META = { active: ['Active', 'blue'], paused: ['Paused', 'amber'], finished: ['Finished', 'neutral'], replied: ['Replied', 'green'], bounced: ['Bounced', 'red'], unsubscribed: ['Unsubscribed', 'muted'], stopped: ['Stopped', 'muted'] };
export const enrollChip = (s) => { const [l, k] = ENROLL_META[s] ?? [s, 'neutral']; return `<span class="chip ${k}">${esc(l)}</span>`; };

export const linkedin = (url) => (url ? `<a class="li" href="${esc(url)}" target="_blank" rel="noopener" title="LinkedIn profile">in</a>` : '');

/** Modal dialog. Resolves with the form's values on submit, or null on cancel. */
export function modal({ title, content, submit = 'Save', cancel = 'Cancel', wide = false, onOpen }) {
  return new Promise((resolve) => {
    const root = $('#modal-root');
    root.innerHTML = `<div class="backdrop"><form class="modal ${wide ? 'wide' : ''}" novalidate>
      <header><h3>${esc(title)}</h3><button type="button" class="icon-btn" data-close aria-label="Close">✕</button></header>
      <div class="modal-body">${content}</div>
      <footer><button type="button" class="btn ghost" data-close>${esc(cancel)}</button>${submit ? `<button class="btn primary" type="submit">${esc(submit)}</button>` : ''}</footer>
    </form></div>`;
    const form = $('form', root);
    const close = (v) => { root.innerHTML = ''; document.removeEventListener('keydown', onKey); resolve(v); };
    const onKey = (e) => { if (e.key === 'Escape') close(null); };
    document.addEventListener('keydown', onKey);
    $$('[data-close]', root).forEach((b) => b.addEventListener('click', () => close(null)));
    $('.backdrop', root).addEventListener('mousedown', (e) => { if (e.target.classList.contains('backdrop')) close(null); });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(form));
      $$('input[type=checkbox]', form).forEach((c) => { data[c.name] = c.checked; });
      close(data);
    });
    onOpen?.(form);
    ($('[autofocus]', form) ?? $('input,select,textarea', form))?.focus();
  });
}

export async function copy(text, label = text) {
  try { await navigator.clipboard.writeText(text); toast(`Copied ${label}`, 'ok'); } catch { toast('Copy failed', 'bad'); }
}

export function emptyState(icon, title, text, actionHtml = '') {
  return `<div class="empty-state"><div class="empty-icon">${icon}</div><h3>${esc(title)}</h3><p>${esc(text)}</p>${actionHtml}</div>`;
}

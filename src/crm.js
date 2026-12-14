// CRM: contacts, lists, drip sequences, sending, tracking signals.
import { newId } from './store.js';

export const STAGES = ['new', 'contacted', 'opened', 'clicked', 'replied', 'interested', 'meeting', 'not_interested', 'bounced', 'unsubscribed'];
const STAGE_RANK = { new: 0, contacted: 1, opened: 2, clicked: 3, replied: 4, interested: 5, meeting: 6, not_interested: 5, bounced: 7, unsubscribed: 8 };
const STOP_STATUSES = new Set(['replied', 'bounced', 'unsubscribed']);

export const DEFAULT_STEPS = [
  {
    delayDays: 0,
    subject: 'Quick question, {{first_name|there}}',
    body: `Hi {{first_name|there}},

I came across {{company|your team}} and noticed you lead {{title|the team}} there. We help teams like yours [one-line outcome — e.g. cut onboarding time in half].

Would it be worth a 15-minute call to see if it fits {{company|your}} plans this quarter?

{{sender_name}}`,
  },
  {
    delayDays: 3,
    subject: 'Re: Quick question, {{first_name|there}}',
    body: `Hi {{first_name|there}},

Just floating this back to the top of your inbox. Happy to send a 2-minute overview instead of a call if that's easier.

{{sender_name}}`,
  },
  {
    delayDays: 4,
    subject: 'Re: Quick question, {{first_name|there}}',
    body: `Hi {{first_name|there}},

One idea that's worked for similar teams: [specific, useful idea]. Thought it might be relevant to {{company|you}} either way.

If someone else owns this, I'd be grateful for a pointer.

{{sender_name}}`,
  },
  {
    delayDays: 7,
    subject: 'Should I close the loop?',
    body: `Hi {{first_name|there}},

I haven't heard back, so I'll assume the timing isn't right. This is my last email — I won't bother you again.

If things change, just reply to this thread.

All the best,
{{sender_name}}`,
  },
];

const now = () => new Date();
const iso = (d = now()) => d.toISOString();

export function renderTemplate(text, contact, settings = {}) {
  const vars = {
    first_name: contact.firstName, last_name: contact.lastName, full_name: contact.fullName,
    title: contact.title, company: contact.company, domain: contact.domain, email: contact.email,
    sender_name: settings.fromName, sender_email: settings.fromEmail, sender_company: settings.company,
  };
  return String(text ?? '').replace(/\{\{\s*([a-z_]+)\s*(?:\|([^}]*))?\}\}/gi, (_, k, fallback) => {
    const v = vars[k.toLowerCase()];
    return v !== undefined && v !== null && String(v).trim() !== '' ? String(v) : (fallback ?? '');
  });
}

const escHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** Plain-text body → HTML with tracked links, open pixel and unsubscribe footer. */
export function toTrackedHtml(text, trackingId, baseUrl) {
  const linked = escHtml(text).replace(/https?:\/\/[^\s<]+/g, (url) => {
    const href = `${baseUrl}/t/c/${trackingId}?u=${encodeURIComponent(url.replace(/&amp;/g, '&'))}`;
    return `<a href="${href}">${url}</a>`;
  });
  const paras = linked.split(/\n{2,}/).map((p) => `<p>${p.replace(/\n/g, '<br>')}</p>`).join('\n');
  return `${paras}
<p style="color:#98a2b3;font-size:12px">Not relevant? <a href="${baseUrl}/u/${trackingId}" style="color:#98a2b3">Unsubscribe</a></p>
<img src="${baseUrl}/t/o/${trackingId}.gif" width="1" height="1" alt="" style="display:none">`;
}

export function createCrm({ store, mailer, baseUrl = 'http://127.0.0.1:3000', dayMs = 86400000 }) {
  const db = () => store.db;
  const settings = () => ({ fromName: '', fromEmail: '', company: '', dailyLimit: 50, ...db().settings });

  // ───────── Contacts ─────────
  function upsertContact(lead, source = {}) {
    const email = String(lead.email ?? '').toLowerCase().trim();
    if (!email) return null;
    let c = db().contacts.find((x) => x.email === email);
    const fields = {
      firstName: lead.firstName, lastName: lead.lastName, fullName: lead.fullName || [lead.firstName, lead.lastName].filter(Boolean).join(' '),
      title: lead.title, company: lead.company, domain: lead.domain || email.split('@')[1], linkedinUrl: lead.linkedinUrl,
      phone: lead.phone, location: lead.location, seniority: lead.seniority, department: lead.department,
    };
    if (!c) {
      c = {
        id: newId('ct'), email, ...fields, confidence: lead.confidence ?? null, band: lead.band ?? null,
        verification: lead.verification?.status ?? null, why: lead.why ?? [], sources: lead.sources ?? [],
        stage: 'new', stageManual: false, notes: '', createdAt: iso(), updatedAt: iso(), lastActivityAt: null,
        origin: { searchId: source.searchId ?? lead.searchId ?? null, query: source.query ?? null },
      };
      db().contacts.push(c);
    } else {
      for (const [k, v] of Object.entries(fields)) if (v && !c[k]) c[k] = v;
      if (lead.confidence != null && (c.confidence == null || lead.verification?.status)) {
        c.confidence = lead.confidence; c.band = lead.band; c.verification = lead.verification?.status ?? c.verification;
        if (lead.why?.length) c.why = lead.why;
      }
      c.updatedAt = iso();
    }
    return c;
  }

  function contactView(c) {
    const lists = db().memberships.filter((m) => m.contactId === c.id).map((m) => db().lists.find((l) => l.id === m.listId)).filter(Boolean).map((l) => ({ id: l.id, name: l.name }));
    const enrollments = db().enrollments.filter((e) => e.contactId === c.id).map((e) => ({ ...e, sequenceName: db().sequences.find((s) => s.id === e.sequenceId)?.name }));
    return { ...c, lists, enrollments };
  }

  function getContact(id) {
    const c = db().contacts.find((x) => x.id === id);
    if (!c) return null;
    const events = db().events.filter((e) => e.contactId === id).sort((a, b) => b.at.localeCompare(a.at));
    const messages = db().messages.filter((m) => m.contactId === id).sort((a, b) => (b.sentAt ?? b.scheduledFor ?? '').localeCompare(a.sentAt ?? a.scheduledFor ?? ''));
    return { ...contactView(c), events, messages };
  }

  function updateContact(id, patch) {
    const c = db().contacts.find((x) => x.id === id);
    if (!c) return null;
    if (patch.stage && STAGES.includes(patch.stage)) {
      c.stage = patch.stage; c.stageManual = true;
      logEvent('stage_changed', { contactId: c.id, meta: { stage: patch.stage } });
      if (['replied', 'interested', 'meeting', 'not_interested'].includes(patch.stage)) stopEnrollments(c.id, 'replied');
      if (patch.stage === 'unsubscribed') { c.unsubscribed = true; stopEnrollments(c.id, 'unsubscribed'); }
    }
    for (const k of ['notes', 'firstName', 'lastName', 'title', 'company']) if (patch[k] !== undefined) c[k] = patch[k];
    if (patch.firstName !== undefined || patch.lastName !== undefined) c.fullName = [c.firstName, c.lastName].filter(Boolean).join(' ');
    c.updatedAt = iso();
    store.save();
    return getContact(id);
  }

  function bumpStage(c, stage) {
    if (!c) return;
    if (c.stageManual && !['bounced', 'unsubscribed'].includes(stage)) return;
    if ((STAGE_RANK[stage] ?? 0) > (STAGE_RANK[c.stage] ?? 0)) c.stage = stage;
  }

  // ───────── Lists ─────────
  function lists() {
    return db().lists.map((l) => listSummary(l)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  function listSummary(l) {
    const ids = new Set(db().memberships.filter((m) => m.listId === l.id).map((m) => m.contactId));
    const contacts = db().contacts.filter((c) => ids.has(c.id));
    const count = (pred) => contacts.filter(pred).length;
    return {
      ...l, size: contacts.length,
      contacted: count((c) => STAGE_RANK[c.stage] >= 1),
      opened: count((c) => ['opened', 'clicked', 'replied', 'interested', 'meeting', 'not_interested'].includes(c.stage)),
      replied: count((c) => ['replied', 'interested', 'meeting', 'not_interested'].includes(c.stage)),
      verified: count((c) => c.verification === 'valid'),
    };
  }

  function createList({ name, description = '', query = null }) {
    const l = { id: newId('lst'), name: String(name || 'Untitled list').trim(), description, query, createdAt: iso(), updatedAt: iso() };
    db().lists.push(l);
    store.save();
    return listSummary(l);
  }

  function getList(id) {
    const l = db().lists.find((x) => x.id === id);
    if (!l) return null;
    const ms = db().memberships.filter((m) => m.listId === id);
    const contacts = ms.map((m) => {
      const c = db().contacts.find((x) => x.id === m.contactId);
      return c ? { ...contactView(c), addedAt: m.addedAt } : null;
    }).filter(Boolean);
    return { ...listSummary(l), contacts };
  }

  function updateList(id, patch) {
    const l = db().lists.find((x) => x.id === id);
    if (!l) return null;
    if (patch.name) l.name = String(patch.name).trim();
    if (patch.description !== undefined) l.description = patch.description;
    l.updatedAt = iso();
    store.save();
    return listSummary(l);
  }

  function deleteList(id) {
    db().lists = db().lists.filter((l) => l.id !== id);
    db().memberships = db().memberships.filter((m) => m.listId !== id);
    store.save();
  }

  function addToList(listId, leads = [], contactIds = [], source = {}) {
    const l = db().lists.find((x) => x.id === listId);
    if (!l) throw Object.assign(new Error('List not found'), { status: 404 });
    let added = 0; let already = 0;
    const ids = [...contactIds];
    for (const lead of leads) { const c = upsertContact(lead, source); if (c) ids.push(c.id); }
    for (const cid of ids) {
      if (db().memberships.some((m) => m.listId === listId && m.contactId === cid)) { already++; continue; }
      db().memberships.push({ listId, contactId: cid, addedAt: iso(), searchId: source.searchId ?? null });
      added++;
    }
    l.updatedAt = iso();
    store.save();
    return { added, already, list: listSummary(l) };
  }

  function removeFromList(listId, contactIds) {
    const set = new Set(contactIds);
    db().memberships = db().memberships.filter((m) => !(m.listId === listId && set.has(m.contactId)));
    store.save();
  }

  // ───────── Sequences ─────────
  function normalizeSteps(steps) {
    return (steps?.length ? steps : DEFAULT_STEPS).map((s, i) => ({
      id: s.id || newId('stp'),
      delayDays: i === 0 ? Math.max(0, Number(s.delayDays) || 0) : Math.max(0, Number(s.delayDays ?? 3)),
      subject: String(s.subject ?? ''),
      body: String(s.body ?? ''),
    }));
  }

  function sequences() {
    return db().sequences.map(sequenceSummary).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  function sequenceSummary(s) {
    const ens = db().enrollments.filter((e) => e.sequenceId === s.id);
    const msgs = db().messages.filter((m) => m.sequenceId === s.id && m.status === 'sent');
    const contactsWith = (pred) => new Set(msgs.filter(pred).map((m) => m.contactId)).size;
    const contacted = contactsWith(() => true);
    const st = {
      enrolled: ens.length,
      active: ens.filter((e) => e.status === 'active').length,
      finished: ens.filter((e) => e.status === 'finished').length,
      sent: msgs.length,
      contacted,
      opened: contactsWith((m) => m.openedAt),
      clicked: contactsWith((m) => m.clickedAt),
      replied: ens.filter((e) => e.status === 'replied').length,
      bounced: ens.filter((e) => e.status === 'bounced').length,
      unsubscribed: ens.filter((e) => e.status === 'unsubscribed').length,
    };
    const rate = (n) => (contacted ? Math.round((n / contacted) * 100) : 0);
    return { ...s, stats: { ...st, openRate: rate(st.opened), replyRate: rate(st.replied), clickRate: rate(st.clicked) } };
  }

  function createSequence({ name, steps, status = 'active' } = {}) {
    const s = { id: newId('seq'), name: String(name || 'New sequence').trim(), steps: normalizeSteps(steps), status, stopOnReply: true, createdAt: iso(), updatedAt: iso() };
    db().sequences.push(s);
    store.save();
    return sequenceSummary(s);
  }

  function getSequence(id) {
    const s = db().sequences.find((x) => x.id === id);
    if (!s) return null;
    const enrollments = db().enrollments.filter((e) => e.sequenceId === id).map((e) => {
      const c = db().contacts.find((x) => x.id === e.contactId);
      const last = db().messages.filter((m) => m.enrollmentId === e.id && m.status === 'sent').sort((a, b) => b.sentAt.localeCompare(a.sentAt))[0];
      return { ...e, contact: c ? { id: c.id, fullName: c.fullName, email: c.email, company: c.company, title: c.title, stage: c.stage } : null, lastMessage: last ? { subject: last.subject, sentAt: last.sentAt, openedAt: last.openedAt, opens: last.opens } : null };
    });
    return { ...sequenceSummary(s), enrollments };
  }

  function updateSequence(id, patch) {
    const s = db().sequences.find((x) => x.id === id);
    if (!s) return null;
    if (patch.name) s.name = String(patch.name).trim();
    if (patch.steps) s.steps = normalizeSteps(patch.steps);
    if (patch.status && ['active', 'paused'].includes(patch.status)) s.status = patch.status;
    s.updatedAt = iso();
    // Keep scheduled times of active enrollments in line with edited delays.
    for (const e of db().enrollments.filter((x) => x.sequenceId === id && x.status === 'active')) {
      if (e.currentStep >= s.steps.length) { e.status = 'finished'; e.nextSendAt = null; }
    }
    store.save();
    return getSequence(id);
  }

  function deleteSequence(id) {
    db().sequences = db().sequences.filter((s) => s.id !== id);
    for (const e of db().enrollments) if (e.sequenceId === id && e.status === 'active') { e.status = 'stopped'; e.nextSendAt = null; }
    store.save();
  }

  function enroll(sequenceId, { contactIds = [], listId = null, startAt = null } = {}) {
    const s = db().sequences.find((x) => x.id === sequenceId);
    if (!s) throw Object.assign(new Error('Sequence not found'), { status: 404 });
    const ids = new Set(contactIds);
    if (listId) for (const m of db().memberships) if (m.listId === listId) ids.add(m.contactId);
    const result = { enrolled: 0, skipped: [] };
    const first = startAt ? new Date(startAt) : now();
    let i = 0;
    for (const cid of ids) {
      const c = db().contacts.find((x) => x.id === cid);
      if (!c) continue;
      const name = c.fullName || c.email;
      if (c.unsubscribed || c.stage === 'unsubscribed') { result.skipped.push({ name, reason: 'unsubscribed' }); continue; }
      if (c.stage === 'bounced' || c.verification === 'invalid') { result.skipped.push({ name, reason: 'email invalid / bounced' }); continue; }
      if (db().enrollments.some((e) => e.contactId === cid && e.status === 'active')) { result.skipped.push({ name, reason: 'already in an active sequence' }); continue; }
      if (db().enrollments.some((e) => e.contactId === cid && e.sequenceId === sequenceId)) { result.skipped.push({ name, reason: 'already went through this sequence' }); continue; }
      // Stagger first sends a little so a whole list doesn't leave in the same second.
      const nextSendAt = new Date(first.getTime() + (s.steps[0].delayDays * dayMs) + i * 20000);
      db().enrollments.push({ id: newId('enr'), sequenceId, contactId: cid, currentStep: 0, status: 'active', enrolledAt: iso(), nextSendAt: iso(nextSendAt), listId });
      logEvent('enrolled', { contactId: cid, sequenceId });
      result.enrolled++;
      i++;
    }
    s.updatedAt = iso();
    store.save();
    return result;
  }

  function stopEnrollments(contactId, status) {
    for (const e of db().enrollments) {
      if (e.contactId === contactId && e.status === 'active') { e.status = status; e.nextSendAt = null; e.endedAt = iso(); }
    }
  }

  function enrollmentAction(id, action) {
    const e = db().enrollments.find((x) => x.id === id);
    if (!e) return null;
    if (action === 'pause' && e.status === 'active') { e.status = 'paused'; }
    else if (action === 'resume' && e.status === 'paused') { e.status = 'active'; e.nextSendAt ||= iso(); }
    else if (action === 'stop') { e.status = 'stopped'; e.nextSendAt = null; e.endedAt = iso(); }
    else if (action === 'send-now' && e.status === 'active') { e.nextSendAt = iso(); }
    store.save();
    return e;
  }

  // ───────── Sending ─────────
  let ticking = false;
  async function tick() {
    if (ticking) return { sent: 0 };
    ticking = true;
    let sent = 0;
    try {
      const st = settings();
      const today = iso().slice(0, 10);
      let sentToday = db().messages.filter((m) => m.status === 'sent' && m.sentAt?.startsWith(today)).length;
      const due = db().enrollments
        .filter((e) => e.status === 'active' && e.nextSendAt && e.nextSendAt <= iso())
        .sort((a, b) => a.nextSendAt.localeCompare(b.nextSendAt));
      for (const e of due) {
        if (sentToday >= st.dailyLimit) break;
        const s = db().sequences.find((x) => x.id === e.sequenceId);
        const c = db().contacts.find((x) => x.id === e.contactId);
        if (!s || !c) { e.status = 'stopped'; continue; }
        if (s.status === 'paused') continue;
        if (c.unsubscribed) { e.status = 'unsubscribed'; e.nextSendAt = null; continue; }
        const step = s.steps[e.currentStep];
        if (!step) { e.status = 'finished'; e.nextSendAt = null; continue; }
        const msg = await sendStep(e, s, c, step, st);
        if (msg.status === 'sent') { sent++; sentToday++; }
        e.currentStep++;
        const next = s.steps[e.currentStep];
        if (next) e.nextSendAt = iso(new Date(Date.now() + next.delayDays * dayMs));
        else { e.status = 'finished'; e.nextSendAt = null; e.endedAt = iso(); }
      }
    } finally {
      ticking = false;
      if (sent) store.save();
    }
    return { sent };
  }

  async function sendStep(e, s, c, step, st) {
    const trackingId = newId('trk').replace('trk_', '');
    const subject = renderTemplate(step.subject, c, st);
    const text = renderTemplate(step.body, c, st);
    const msg = {
      id: newId('msg'), trackingId, enrollmentId: e.id, sequenceId: s.id, contactId: c.id, stepIndex: e.currentStep,
      to: c.email, from: st.fromEmail, subject, text, status: 'sending', sentAt: null, opens: 0, clicks: 0,
      openedAt: null, clickedAt: null, repliedAt: null, bouncedAt: null, simulated: mailer.simulated,
    };
    db().messages.push(msg);
    try {
      const r = await mailer.send({ to: c.email, from: st.fromEmail, fromName: st.fromName, subject, text, html: toTrackedHtml(text, trackingId, baseUrl) });
      msg.status = 'sent'; msg.sentAt = iso(); msg.providerId = r.id ?? null;
      bumpStage(c, 'contacted');
      c.lastActivityAt = msg.sentAt;
      logEvent('sent', { contactId: c.id, sequenceId: s.id, messageId: msg.id, meta: { step: e.currentStep + 1, subject } });
    } catch (err) {
      msg.status = 'failed'; msg.error = err.message;
      logEvent('failed', { contactId: c.id, sequenceId: s.id, messageId: msg.id, meta: { error: err.message } });
    }
    return msg;
  }

  // ───────── Signals ─────────
  function logEvent(type, { contactId = null, sequenceId = null, messageId = null, meta = null } = {}) {
    const ev = { id: newId('evt'), type, contactId, sequenceId, messageId, meta, at: iso() };
    db().events.push(ev);
    if (db().events.length > 20000) db().events.splice(0, db().events.length - 20000);
    return ev;
  }

  /** opened | clicked | replied | bounced | unsubscribed */
  function recordSignal(type, { messageId, trackingId, meta } = {}) {
    const m = db().messages.find((x) => (messageId && x.id === messageId) || (trackingId && x.trackingId === trackingId));
    if (!m) return null;
    const c = db().contacts.find((x) => x.id === m.contactId);
    const e = db().enrollments.find((x) => x.id === m.enrollmentId);
    const t = iso();
    if (type === 'opened') { m.opens++; m.openedAt ||= t; bumpStage(c, 'opened'); }
    if (type === 'clicked') { m.clicks++; m.clickedAt ||= t; m.openedAt ||= t; bumpStage(c, 'clicked'); }
    if (type === 'replied') { m.repliedAt ||= t; bumpStage(c, 'replied'); if (c) stopEnrollments(c.id, 'replied'); }
    if (type === 'bounced') { m.bouncedAt ||= t; if (c) { c.stage = 'bounced'; c.verification = 'invalid'; stopEnrollments(c.id, 'bounced'); } }
    if (type === 'unsubscribed') { if (c) { c.unsubscribed = true; c.stage = 'unsubscribed'; stopEnrollments(c.id, 'unsubscribed'); } }
    if (e && STOP_STATUSES.has(type) && e.status === 'active') e.status = type;
    // Count only the first open per message as an event worth showing; repeated opens just bump the counter.
    if (type !== 'opened' || m.opens === 1) logEvent(type, { contactId: m.contactId, sequenceId: m.sequenceId, messageId: m.id, meta: { subject: m.subject, ...meta } });
    if (c) c.lastActivityAt = t;
    store.save();
    return m;
  }

  function activity({ limit = 100 } = {}) {
    const byId = new Map(db().contacts.map((c) => [c.id, c]));
    const seqById = new Map(db().sequences.map((s) => [s.id, s]));
    const events = db().events.slice(-limit).reverse().map((e) => ({
      ...e, contact: byId.get(e.contactId) ? pickContact(byId.get(e.contactId)) : null, sequenceName: seqById.get(e.sequenceId)?.name ?? null,
    }));
    const upcoming = db().enrollments.filter((e) => e.status === 'active' && e.nextSendAt).sort((a, b) => a.nextSendAt.localeCompare(b.nextSendAt)).slice(0, 50).map((e) => {
      const s = seqById.get(e.sequenceId);
      const c = byId.get(e.contactId);
      return { enrollmentId: e.id, at: e.nextSendAt, step: e.currentStep + 1, steps: s?.steps.length, sequenceName: s?.name, subject: c && s?.steps[e.currentStep] ? renderTemplate(s.steps[e.currentStep].subject, c, settings()) : '', contact: c ? pickContact(c) : null };
    });
    const sent = db().messages.filter((m) => m.status !== 'sending').slice(-100).reverse().map((m) => ({ ...m, contact: byId.get(m.contactId) ? pickContact(byId.get(m.contactId)) : null, sequenceName: seqById.get(m.sequenceId)?.name ?? null }));
    return { events, upcoming, sent };
  }

  function dashboard() {
    const d = db();
    const sentMsgs = d.messages.filter((m) => m.status === 'sent');
    const contacted = new Set(sentMsgs.map((m) => m.contactId)).size;
    const opened = new Set(sentMsgs.filter((m) => m.openedAt).map((m) => m.contactId)).size;
    const replied = d.contacts.filter((c) => ['replied', 'interested', 'meeting', 'not_interested'].includes(c.stage)).length;
    return {
      contacts: d.contacts.length, lists: d.lists.length, sequences: d.sequences.length,
      activeEnrollments: d.enrollments.filter((e) => e.status === 'active').length,
      sent: sentMsgs.length, contacted, opened, replied,
      openRate: contacted ? Math.round((opened / contacted) * 100) : 0,
      replyRate: contacted ? Math.round((replied / contacted) * 100) : 0,
      stages: Object.fromEntries(STAGES.map((s) => [s, d.contacts.filter((c) => c.stage === s).length])),
    };
  }

  return {
    settings, upsertContact, getContact, updateContact,
    lists, createList, getList, updateList, deleteList, addToList, removeFromList,
    sequences, createSequence, getSequence, updateSequence, deleteSequence, enroll, enrollmentAction,
    tick, recordSignal, activity, dashboard, logEvent,
  };
}

const pickContact = (c) => ({ id: c.id, fullName: c.fullName, email: c.email, company: c.company, title: c.title, stage: c.stage });

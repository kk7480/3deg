// 3 Degrees · Sequences — drip campaigns: first email, follow-ups, and the polite last one.
import React, { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowUp, X, Plus } from "lucide-react";
import {
  useListSequences,
  useGetSequence,
  useCreateSequence,
  useUpdateSequence,
  useDeleteSequence,
  useActOnEnrollment,
  useGetOutreachSettings,
  getListSequencesQueryKey,
  getGetSequenceQueryKey,
  type SequenceStep,
  type SequenceStats,
  type EnrollmentActionInputAction,
} from "@workspace/api-client-react";
import { PageLayout } from "@/components/PageLayout";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { ago } from "@/lib/threedeg";
import { Chip, EmptyState, EnrollChip, Initials, PageHeader, StageChip, Stat, ghostBtn, primaryBtn } from "@/components/threedeg/bits";
import { ContactSheet } from "@/components/threedeg/ContactSheet";

const VARS = ["first_name", "last_name", "full_name", "title", "company", "sender_name"];
const SAMPLE = { firstName: "Jane", lastName: "Doe", fullName: "Jane Doe", title: "VP Engineering", company: "Acme", email: "jane@acme.com" };

function render(text: string, c: Record<string, string | null | undefined>, s: { fromName?: string; fromEmail?: string; company?: string }) {
  const vars: Record<string, string | null | undefined> = {
    first_name: c.firstName, last_name: c.lastName, full_name: c.fullName, title: c.title, company: c.company, email: c.email,
    sender_name: s.fromName, sender_email: s.fromEmail, sender_company: s.company,
  };
  return String(text ?? "").replace(/\{\{\s*([a-z_]+)\s*(?:\|([^}]*))?\}\}/gi, (_m, k: string, fb?: string) => vars[k.toLowerCase()] || fb || `[${k}]`);
}

function StatsStrip({ st }: { st: SequenceStats }) {
  return (
    <div className="grid grid-cols-3 md:grid-cols-7 gap-px bg-border border border-border rounded-sm overflow-hidden">
      <Stat label="Enrolled" value={st.enrolled} />
      <Stat label="Active" value={st.active} tone="sky" />
      <Stat label="Emails sent" value={st.sent} tone="lilac" />
      <Stat label={`Opened · ${st.opened}`} value={`${st.openRate}%`} tone="sky" />
      <Stat label={`Clicked · ${st.clicked}`} value={`${st.clickRate}%`} />
      <Stat label={`Replied · ${st.replied}`} value={`${st.replyRate}%`} tone="butter" />
      <Stat label="Bounced" value={st.bounced} tone={st.bounced ? "coral" : undefined} />
    </div>
  );
}

export function SequencesIndex() {
  const { data: seqs, isLoading } = useListSequences();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [, navigate] = useLocation();
  const qc = useQueryClient();
  const create = useCreateSequence({ mutation: { onSuccess: (s) => { qc.invalidateQueries({ queryKey: getListSequencesQueryKey() }); navigate(`/3deg/sequences/${s.id}`); } } });

  const header = (
    <PageHeader title="Sequences" kicker="3 Degrees">
      <button className={primaryBtn} onClick={() => { setName(""); setOpen(true); }}>+ New sequence</button>
    </PageHeader>
  );
  return (
    <PageLayout header={header}>
      <div className="p-6">
        <p className="text-sm text-muted-foreground mb-5 max-w-2xl">A first email, follow-ups, and a last “I won’t bother you again”. Replies, bounces and unsubscribes stop the sequence for that person automatically.</p>
        {isLoading ? <div className="text-muted-foreground text-sm">Loading…</div> : !seqs?.length ? (
          <div className="border border-border bg-card rounded-sm">
            <EmptyState title="No sequences yet" text="Start from the 4-email template: intro, nudge, value, and break-up.">
              <button className={primaryBtn} onClick={() => setOpen(true)}>Create from template</button>
            </EmptyState>
          </div>
        ) : (
          <div className="border border-border bg-card rounded-sm overflow-hidden">
            <table className="w-full text-sm text-left">
              <thead className="bg-popover border-b border-border mono text-xs text-muted-foreground uppercase tracking-widest">
                <tr>
                  <th className="px-4 py-3 font-medium">Sequence</th><th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Emails</th><th className="px-4 py-3 font-medium">People</th>
                  <th className="px-4 py-3 font-medium">Opened</th><th className="px-4 py-3 font-medium">Replied</th><th className="px-4 py-3 font-medium">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {seqs.map((s) => (
                  <tr key={s.id} className="hover:bg-muted/30 cursor-pointer" onClick={() => navigate(`/3deg/sequences/${s.id}`)}>
                    <td className="px-4 py-3 font-medium"><Link href={`/3deg/sequences/${s.id}`} className="hover:text-sky">{s.name}</Link></td>
                    <td className="px-4 py-3">{s.status === "paused" ? <Chip tone="butter">Paused</Chip> : <Chip tone="sky">Active</Chip>}</td>
                    <td className="px-4 py-3 mono text-xs text-muted-foreground">{s.steps.length} over {s.steps.reduce((a, x) => a + x.delayDays, 0)}d</td>
                    <td className="px-4 py-3 mono">{s.stats.enrolled}</td>
                    <td className="px-4 py-3 mono text-sky">{s.stats.openRate}%</td>
                    <td className="px-4 py-3 mono text-butter">{s.stats.replyRate}%</td>
                    <td className="px-4 py-3 mono text-xs text-muted-foreground">{ago(s.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="bg-card border-border max-w-md">
          <DialogHeader><DialogTitle className="mono uppercase tracking-widest text-sm">New sequence</DialogTitle></DialogHeader>
          <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Agency intro — Q1" className="bg-background border-border" />
          <p className="text-xs text-muted-foreground">Starts from a 4-email template you can edit.</p>
          <DialogFooter>
            <button className={ghostBtn} onClick={() => setOpen(false)}>Cancel</button>
            <button className={primaryBtn} disabled={create.isPending} onClick={() => create.mutate({ data: { name: name.trim() || "New sequence" } })}>Create</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageLayout>
  );
}

export function SequenceDetail() {
  const { sequenceId } = useParams<{ sequenceId: string }>();
  const { data: s } = useGetSequence(sequenceId, { query: { refetchInterval: 10_000, queryKey: getGetSequenceQueryKey(sequenceId) } });
  const { data: settings } = useGetOutreachSettings();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [, navigate] = useLocation();
  const [steps, setSteps] = useState<SequenceStep[] | null>(null);
  const [focus, setFocus] = useState(0);
  const [lastField, setLastField] = useState<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const [contactId, setContactId] = useState<string | null>(null);
  const [tab, setTab] = useState<string | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: getGetSequenceQueryKey(sequenceId) });

  useEffect(() => { if (s && steps === null) setSteps(s.steps); }, [s, steps]);
  useEffect(() => { if (s && tab === null) setTab(s.enrollments.length ? "people" : "emails"); }, [s, tab]);
  const dirty = useMemo(() => Boolean(s && steps && JSON.stringify(steps) !== JSON.stringify(s.steps)), [s, steps]);

  const update = useUpdateSequence({ mutation: { onSuccess: (next) => { qc.setQueryData(getGetSequenceQueryKey(sequenceId), next); setSteps(next.steps); qc.invalidateQueries({ queryKey: getListSequencesQueryKey() }); } } });
  const del = useDeleteSequence({ mutation: { onSuccess: () => { qc.invalidateQueries({ queryKey: getListSequencesQueryKey() }); navigate("/3deg/sequences"); } } });
  const act = useActOnEnrollment({ mutation: { onSuccess: () => refresh() } });

  const sample = s?.enrollments.find((e) => e.contact)?.contact;
  const preview = sample ? { ...SAMPLE, ...sample, firstName: sample.fullName?.split(" ")[0] ?? SAMPLE.firstName, lastName: sample.fullName?.split(" ").slice(1).join(" ") ?? "" } : SAMPLE;

  const setStep = (i: number, patch: Partial<SequenceStep>) => setSteps((st) => st && st.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const insertVar = (v: string) => {
    const el = lastField;
    if (!el) return;
    const token = `{{${v}}}`;
    const a = el.selectionStart ?? el.value.length;
    const z = el.selectionEnd ?? el.value.length;
    const value = el.value.slice(0, a) + token + el.value.slice(z);
    const i = Number(el.dataset.step);
    setStep(i, el.dataset.field === "subject" ? { subject: value } : { body: value });
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(a + token.length, a + token.length); });
  };

  const header = (
    <PageHeader title={s?.name ?? "Sequence"} kicker="3 Degrees · Sequence">
      <button className={ghostBtn} onClick={() => { if (s && confirm(`Delete “${s.name}”? Scheduled emails are cancelled; history stays on each person.`)) del.mutate({ sequenceId }); }}>Delete</button>
      {s && <button className={ghostBtn} onClick={() => update.mutate({ sequenceId, data: { status: s.status === "paused" ? "active" : "paused" } })}>{s.status === "paused" ? "Resume sending" : "Pause sending"}</button>}
      <button className={primaryBtn} disabled={!dirty || update.isPending} onClick={() => {
        if (steps?.some((x) => !x.subject.trim() || !x.body.trim())) { toast({ title: "Every email needs a subject and a body", variant: "destructive" }); return; }
        update.mutate({ sequenceId, data: { steps: steps! } }, { onSuccess: () => toast({ title: "Sequence saved" }) });
      }}>{dirty ? "Save changes" : "Saved"}</button>
    </PageHeader>
  );

  if (!s || !steps || !tab) return <PageLayout header={header}><div className="p-6 text-muted-foreground text-sm">Loading…</div></PageLayout>;
  let day = 0;
  const cur = steps[focus] ?? steps[0]!;

  return (
    <PageLayout header={header}>
      <div className="p-6 space-y-4">
        <Link href="/3deg/sequences" className="text-xs text-muted-foreground hover:text-foreground mono uppercase tracking-widest">← Sequences</Link>
        {settings?.simulatedSending && <div className="text-xs border border-border rounded-sm px-3 py-2 text-muted-foreground">Sending is <span className="text-foreground">simulated</span>: emails land in the Signals outbox and nothing is delivered. Connect a mailbox to send for real.</div>}
        <StatsStrip st={s.stats} />
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="bg-card border border-border rounded-sm">
            <TabsTrigger value="emails" className="mono text-xs uppercase tracking-widest">Emails ({steps.length})</TabsTrigger>
            <TabsTrigger value="people" className="mono text-xs uppercase tracking-widest">People ({s.enrollments.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="emails" className="mt-4">
            <div className="grid lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] gap-6 items-start">
              {/* The editor scrolls on its own so the preview stays beside it (PageLayout's main clips sticky positioning). */}
              <div className="lg:max-h-[calc(100vh-15rem)] lg:overflow-y-auto lg:pr-2">
                {steps.map((st, i) => {
                  day += st.delayDays;
                  const last = i === steps.length - 1 && i > 0;
                  return (
                    <React.Fragment key={st.id ?? i}>
                      {i > 0 && (
                        <div className="ml-4 pl-5 py-3 border-l border-dashed border-muted text-xs text-muted-foreground flex items-center gap-2">
                          Wait
                          <Input type="number" min={0} max={60} value={st.delayDays} onChange={(e) => setStep(i, { delayDays: Math.max(0, Number(e.target.value) || 0) })} className="h-7 w-16 bg-background border-border mono text-center" />
                          days, then if no reply…
                        </div>
                      )}
                      <div className={`border rounded-sm bg-card p-4 transition-colors ${focus === i ? "border-coral/60" : "border-border"}`}>
                        <div className="flex items-center gap-2 mb-3">
                          <span className="w-5 h-5 rounded-sm bg-coral text-background grid place-items-center mono text-[11px] font-bold">{i + 1}</span>
                          <span className="font-semibold text-sm">{i === 0 ? "First email" : last ? "Last email · break-up" : `Follow-up ${i}`}</span>
                          <span className="mono text-[10px] uppercase tracking-widest text-muted-foreground">Day {day}</span>
                          <span className="flex-1" />
                          {i > 0 && <button className="text-muted-foreground hover:text-foreground p-1" title="Move up" onClick={() => setSteps((x) => { if (!x) return x; const n = [...x]; [n[i - 1], n[i]] = [n[i]!, n[i - 1]!]; return n; })}><ArrowUp className="w-3.5 h-3.5" /></button>}
                          {steps.length > 1 && <button className="text-muted-foreground hover:text-coral p-1" title="Remove" onClick={() => { setSteps((x) => x && x.filter((_, j) => j !== i)); setFocus(0); }}><X className="w-3.5 h-3.5" /></button>}
                        </div>
                        <Input data-step={i} data-field="subject" value={st.subject} placeholder="Subject" onFocus={(e) => { setFocus(i); setLastField(e.currentTarget); }}
                          onChange={(e) => setStep(i, { subject: e.target.value })} className="bg-background border-border font-semibold mb-2" />
                        <Textarea data-step={i} data-field="body" value={st.body} rows={8} placeholder="Write your email…" onFocus={(e) => { setFocus(i); setLastField(e.currentTarget); }}
                          onChange={(e) => setStep(i, { body: e.target.value })} className="bg-background border-border leading-relaxed" />
                      </div>
                    </React.Fragment>
                  );
                })}
                <button className={`${ghostBtn} mt-4 inline-flex items-center gap-1.5`} onClick={() => {
                  const first = steps[0]?.subject ?? "";
                  setSteps([...steps, { delayDays: 3, subject: first.startsWith("Re:") ? first : `Re: ${first}`, body: "Hi {{first_name|there}},\n\n\n\n{{sender_name}}" }]);
                  setFocus(steps.length);
                }}><Plus className="w-3.5 h-3.5" /> Add an email</button>
                <p className="text-xs text-muted-foreground mt-2">Tip: reuse the first subject with “Re:” so follow-ups land in the same thread. Use <code className="mono">{"{{first_name|there}}"}</code> for a fallback.</p>
              </div>

              <aside className="space-y-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="mono text-[10px] uppercase tracking-widest text-muted-foreground mr-1">Insert</span>
                  {VARS.map((v) => <button key={v} onMouseDown={(e) => { e.preventDefault(); insertVar(v); }} className="mono text-[11px] border border-border rounded-sm px-1.5 py-0.5 text-muted-foreground hover:text-sky hover:border-sky/50">{`{{${v}}}`}</button>)}
                </div>
                <div className="border border-border bg-popover rounded-sm p-5">
                  <div className="mono text-[10px] uppercase tracking-widest text-muted-foreground mb-3">Preview · email {focus + 1} to {preview.fullName}</div>
                  <div className="text-xs text-muted-foreground space-y-0.5 mb-3">
                    <div><span className="text-foreground">From</span> {settings?.fromName || "[your name]"} &lt;{settings?.fromEmail || "you@company.com"}&gt;</div>
                    <div><span className="text-foreground">To</span> {preview.email}</div>
                  </div>
                  <div className="font-semibold border-t border-border pt-3 mb-3">{render(cur.subject, preview, settings ?? {})}</div>
                  <div className="text-sm leading-relaxed whitespace-pre-wrap">{render(cur.body, preview, settings ?? {})}</div>
                  <div className="text-[11px] text-muted-foreground mt-5">Not relevant? Unsubscribe</div>
                </div>
              </aside>
            </div>
          </TabsContent>

          <TabsContent value="people" className="mt-4">
            {!s.enrollments.length ? (
              <div className="border border-border bg-card rounded-sm">
                <EmptyState title="No one in this sequence yet" text="Open a list (or search results) and choose “Start sequence”."><Link href="/3deg/lists" className={primaryBtn}>Go to lists</Link></EmptyState>
              </div>
            ) : (
              <div className="border border-border bg-card rounded-sm overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-popover border-b border-border mono text-xs text-muted-foreground uppercase tracking-widest">
                    <tr><th className="px-4 py-3 font-medium">Person</th><th className="px-4 py-3 font-medium">Progress</th><th className="px-4 py-3 font-medium">Status</th><th className="px-4 py-3 font-medium">Last email</th><th className="px-4 py-3 font-medium">Next send</th><th className="px-4 py-3" /></tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {s.enrollments.map((e) => (
                      <tr key={e.id} className="hover:bg-muted/30 cursor-pointer" onClick={() => e.contact && setContactId(e.contact.id)}>
                        <td className="px-4 py-3"><div className="flex items-center gap-3"><Initials name={e.contact?.fullName} email={e.contact?.email} /><div><div className="font-medium">{e.contact?.fullName || e.contact?.email || "Deleted"}</div><div className="text-xs text-muted-foreground">{[e.contact?.title, e.contact?.company].filter(Boolean).join(" · ")}</div></div></div></td>
                        <td className="px-4 py-3">
                          <div className="flex gap-1 mb-1">{s.steps.map((_, i) => <span key={i} className={`w-2 h-2 rounded-full ${i < e.currentStep ? "bg-coral" : i === e.currentStep && e.status === "active" ? "border border-coral" : "bg-muted"}`} />)}</div>
                          <span className="mono text-[10px] text-muted-foreground">{Math.min(e.currentStep, s.steps.length)}/{s.steps.length} sent</span>
                        </td>
                        <td className="px-4 py-3"><div className="flex flex-wrap gap-1"><EnrollChip status={e.status} />{e.contact && <StageChip stage={e.contact.stage} />}</div></td>
                        <td className="px-4 py-3">{e.lastMessage ? <><div className="text-xs">{e.lastMessage.subject}</div><div className="mono text-[10px] text-muted-foreground">{ago(e.lastMessage.sentAt)}{e.lastMessage.opens ? ` · opened ${e.lastMessage.opens}×` : ""}</div></> : <span className="text-muted-foreground">—</span>}</td>
                        <td className="px-4 py-3 mono text-xs">{e.status === "active" && e.nextSendAt ? ago(e.nextSendAt) : <span className="text-muted-foreground">—</span>}</td>
                        <td className="px-4 py-3 text-right whitespace-nowrap" onClick={(ev) => ev.stopPropagation()}>
                          {(["send_now", "pause", "resume", "stop"] as EnrollmentActionInputAction[]).filter((a) => (a === "resume" ? e.status === "paused" : a === "stop" ? ["active", "paused"].includes(e.status) : e.status === "active")).map((a) => (
                            <button key={a} className={`${a === "send_now" ? primaryBtn : ghostBtn} ml-1 !px-2 !py-1 !text-[10px]`} onClick={() => act.mutate({ enrollmentId: e.id, data: { action: a } }, { onSuccess: () => toast({ title: a === "send_now" ? "Sent" : "Updated" }) })}>{a.replace("_", " ")}</button>
                          ))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>
      <ContactSheet contactId={contactId} onOpenChange={(o) => !o && setContactId(null)} onChanged={refresh} />
    </PageLayout>
  );
}

// 3 Degrees · Signals — the outreach seismograph: opens, clicks, replies, bounces; what's about to go out; the outbox.
import React, { useState } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { Mail, Eye, MousePointerClick, MessageSquare, Ban, UserMinus, Plus, Tag, AlertTriangle } from "lucide-react";
import {
  useGetOutreachActivity,
  useGetOutreachOverview,
  useGetOutreachSettings,
  useRecordMessageSignal,
  getGetOutreachActivityQueryKey,
  getGetOutreachOverviewQueryKey,
  type MessageSignalInputType,
} from "@workspace/api-client-react";
import { PageLayout } from "@/components/PageLayout";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { ago } from "@/lib/threedeg";
import { Chip, EmptyState, PageHeader, StageChip, Stat, STAGES, ghostBtn } from "@/components/threedeg/bits";
import { ContactSheet } from "@/components/threedeg/ContactSheet";
import { CreditsPill } from "@/components/threedeg/CreditsPill";

const ICON: Record<string, [React.ComponentType<{ className?: string }>, string, string]> = {
  sent: [Mail, "text-lilac", "email sent"],
  opened: [Eye, "text-sky", "opened"],
  clicked: [MousePointerClick, "text-sky", "clicked a link"],
  replied: [MessageSquare, "text-butter", "replied"],
  bounced: [Ban, "text-coral", "bounced"],
  unsubscribed: [UserMinus, "text-muted-foreground", "unsubscribed"],
  enrolled: [Plus, "text-muted-foreground", "added to sequence"],
  stage_changed: [Tag, "text-muted-foreground", "stage changed"],
  failed: [AlertTriangle, "text-coral", "send failed"],
};

export default function Signals() {
  const { data: a } = useGetOutreachActivity({ query: { refetchInterval: 10_000, queryKey: getGetOutreachActivityQueryKey() } });
  const { data: o } = useGetOutreachOverview({ query: { refetchInterval: 10_000, queryKey: getGetOutreachOverviewQueryKey() } });
  const { data: settings } = useGetOutreachSettings();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [contactId, setContactId] = useState<string | null>(null);
  const refresh = () => { qc.invalidateQueries({ queryKey: getGetOutreachActivityQueryKey() }); qc.invalidateQueries({ queryKey: getGetOutreachOverviewQueryKey() }); };
  const signal = useRecordMessageSignal({ mutation: { onSuccess: (_d, v) => { toast({ title: `Recorded: ${v.data.type}` }); refresh(); } } });

  const header = (
    <PageHeader title="Signals" kicker="3 Degrees">
      <CreditsPill />
      <Link href="/3deg/settings" className={ghostBtn}>Settings</Link>
    </PageHeader>
  );

  return (
    <PageLayout header={header}>
      <div className="p-6 space-y-4">
        {o && (
          <div className="grid grid-cols-3 md:grid-cols-6 gap-px bg-border border border-border rounded-sm overflow-hidden">
            <Stat label="People saved" value={o.contacts} />
            <Stat label="Contacted" value={o.contacted} tone="lilac" />
            <Stat label="Emails sent" value={o.sent} />
            <Stat label={`Open rate · ${o.opened}`} value={`${o.openRate}%`} tone="sky" />
            <Stat label={`Reply rate · ${o.replied}`} value={`${o.replyRate}%`} tone="butter" />
            <Stat label="In active sequences" value={o.activeEnrollments} />
          </div>
        )}
        {settings?.simulatedSending && (
          <div className="text-xs border border-border rounded-sm px-3 py-2 text-muted-foreground">
            Sending is <span className="text-foreground">simulated</span>. In the outbox you can fake an open, click or bounce to see how 3 Degrees reacts. Replies can always be marked by hand.
          </div>
        )}
        <Tabs defaultValue="feed">
          <TabsList className="bg-card border border-border rounded-sm">
            <TabsTrigger value="feed" className="mono text-xs uppercase tracking-widest">Feed</TabsTrigger>
            <TabsTrigger value="upcoming" className="mono text-xs uppercase tracking-widest">Upcoming ({a?.upcoming.length ?? 0})</TabsTrigger>
            <TabsTrigger value="outbox" className="mono text-xs uppercase tracking-widest">{settings?.simulatedSending ? "Outbox" : "Sent"} ({a?.sent.length ?? 0})</TabsTrigger>
          </TabsList>

          <TabsContent value="feed" className="mt-4">
            <div className="border border-border bg-card rounded-sm">
              {!a?.events.length ? <EmptyState title="No signals yet" text="Start a sequence and opens, clicks and replies will register here." /> : (
                <ol className="divide-y divide-border/50">
                  {a.events.map((e) => {
                    const [Icon, tone, verb] = ICON[e.type] ?? [Tag, "text-muted-foreground", e.type];
                    return (
                      <li key={e.id} className="flex items-center gap-4 px-4 py-3 hover:bg-muted/30 cursor-pointer" onClick={() => e.contact && setContactId(e.contact.id)}>
                        <span className={`w-8 h-8 rounded-sm border border-border grid place-items-center ${tone}`}><Icon className="w-4 h-4" /></span>
                        <div className="flex-1 min-w-0">
                          <div className="text-sm truncate">
                            <b>{e.contact?.fullName || e.contact?.email || "Someone"}</b>{" "}
                            <span className="text-muted-foreground">{e.type === "stage_changed" ? `→ ${STAGES[String(e.meta?.stage)]?.[0] ?? e.meta?.stage}` : verb}</span>
                            {typeof e.meta?.subject === "string" && <span className="text-muted-foreground"> · “{e.meta.subject}”</span>}
                          </div>
                          <div className="text-xs text-muted-foreground">{e.contact?.company}{e.sequenceName && <> · <Link href={`/3deg/sequences/${e.sequenceId}`} className="hover:text-sky" onClick={(ev) => ev.stopPropagation()}>{e.sequenceName}</Link></>}</div>
                        </div>
                        <span className="mono text-[10px] text-muted-foreground shrink-0">{ago(e.at)}</span>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          </TabsContent>

          <TabsContent value="upcoming" className="mt-4">
            <div className="border border-border bg-card rounded-sm overflow-x-auto">
              {!a?.upcoming.length ? <EmptyState title="Nothing scheduled" text="Emails waiting on their delay appear here." /> : (
                <table className="w-full text-sm text-left">
                  <thead className="bg-popover border-b border-border mono text-xs text-muted-foreground uppercase tracking-widest">
                    <tr><th className="px-4 py-3 font-medium">When</th><th className="px-4 py-3 font-medium">To</th><th className="px-4 py-3 font-medium">Email</th><th className="px-4 py-3 font-medium">Sequence</th></tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {a.upcoming.map((u) => (
                      <tr key={u.enrollmentId} className="hover:bg-muted/30 cursor-pointer" onClick={() => u.contact && setContactId(u.contact.id)}>
                        <td className="px-4 py-3 mono text-xs">{ago(u.at)}</td>
                        <td className="px-4 py-3">{u.contact?.fullName || u.contact?.email}<div className="text-xs text-muted-foreground">{u.contact?.company}</div></td>
                        <td className="px-4 py-3">{u.subject}<div className="mono text-[10px] text-muted-foreground">Step {u.step} of {u.steps}</div></td>
                        <td className="px-4 py-3 text-muted-foreground">{u.sequenceName}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </TabsContent>

          <TabsContent value="outbox" className="mt-4">
            <div className="border border-border bg-card rounded-sm overflow-x-auto">
              {!a?.sent.length ? <EmptyState title="No emails sent yet" text="Start a sequence from a list." /> : (
                <table className="w-full text-sm text-left">
                  <thead className="bg-popover border-b border-border mono text-xs text-muted-foreground uppercase tracking-widest">
                    <tr><th className="px-4 py-3 font-medium">To</th><th className="px-4 py-3 font-medium">Email</th><th className="px-4 py-3 font-medium">Signals</th><th className="px-4 py-3" /></tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {a.sent.map((m) => (
                      <tr key={m.id} className="align-top">
                        <td className="px-4 py-3"><button className="text-left hover:text-sky" onClick={() => setContactId(m.contactId)}>{m.contact?.fullName || m.to}</button><div className="mono text-[10px] text-muted-foreground">{m.to}</div></td>
                        <td className="px-4 py-3 max-w-md">
                          <details>
                            <summary className="cursor-pointer">{m.subject} <span className="mono text-[10px] text-muted-foreground">{m.sentAt ? ago(m.sentAt) : m.status}{m.error ? ` · ${m.error}` : ""}</span></summary>
                            <pre className="whitespace-pre-wrap font-sans text-xs text-muted-foreground mt-2 p-3 bg-background border border-border rounded-sm">{m.text}</pre>
                          </details>
                        </td>
                        <td className="px-4 py-3"><div className="flex flex-wrap gap-1">
                          {m.opens > 0 && <Chip tone="sky">Opened {m.opens}×</Chip>}
                          {m.clicks > 0 && <Chip tone="sky">Clicked</Chip>}
                          {m.repliedAt && <Chip tone="butter">Replied</Chip>}
                          {m.bouncedAt && <Chip tone="coral">Bounced</Chip>}
                          {m.contact && <StageChip stage={m.contact.stage} />}
                        </div></td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          {settings?.simulatedSending && (["opened", "clicked", "bounced"] as MessageSignalInputType[]).map((t) => (
                            <button key={t} className={`${ghostBtn} ml-1 !px-2 !py-1 !text-[10px]`} onClick={() => signal.mutate({ messageId: m.id, data: { type: t } })}>{t.replace(/ed$/, "")}</button>
                          ))}
                          {!m.repliedAt && <button className={`${ghostBtn} ml-1 !px-2 !py-1 !text-[10px] !text-butter !border-butter/40`} title="Stops their sequence" onClick={() => signal.mutate({ messageId: m.id, data: { type: "replied" } })}>Mark replied</button>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </TabsContent>
        </Tabs>
      </div>
      <ContactSheet contactId={contactId} onOpenChange={(op) => !op && setContactId(null)} onChanged={refresh} />
    </PageLayout>
  );
}

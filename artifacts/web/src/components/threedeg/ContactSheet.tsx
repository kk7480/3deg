// Side panel with everything about one prospect: email & confidence, stage, lists, sequences, notes, timeline.
import React, { useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetProspectContact,
  useUpdateProspectContact,
  getGetProspectContactQueryKey,
  type ProspectStage,
} from "@workspace/api-client-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { formatDate, formatTime } from "@/lib/format";
import { ago } from "@/lib/threedeg";
import { Confidence, EnrollChip, Initials, LinkedInLink, STAGES, VerifyChip } from "./bits";

const EVENT_LABEL: Record<string, string> = {
  sent: "Email sent", opened: "Opened", clicked: "Clicked a link", replied: "Replied", bounced: "Bounced",
  unsubscribed: "Unsubscribed", enrolled: "Added to sequence", stage_changed: "Stage changed", failed: "Send failed",
};
const EVENT_TONE: Record<string, string> = {
  sent: "bg-lilac", opened: "bg-sky", clicked: "bg-sky", replied: "bg-butter", bounced: "bg-coral", failed: "bg-coral", unsubscribed: "bg-muted-foreground",
};

export function ContactSheet({ contactId, onOpenChange, onChanged }: { contactId: string | null; onOpenChange: (open: boolean) => void; onChanged?: () => void }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { data: c } = useGetProspectContact(contactId ?? "", { query: { enabled: Boolean(contactId), queryKey: getGetProspectContactQueryKey(contactId ?? "") } });
  const update = useUpdateProspectContact({
    mutation: {
      onSuccess: (next) => {
        qc.setQueryData(getGetProspectContactQueryKey(next.id), next);
        onChanged?.();
      },
    },
  });
  const [notes, setNotes] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => { setNotes(c?.notes ?? ""); }, [c?.id, c?.notes]);

  return (
    <Sheet open={Boolean(contactId)} onOpenChange={onOpenChange}>
      <SheetContent className="bg-card border-border w-full sm:max-w-md overflow-y-auto p-0">
        {!c ? (
          <div className="p-6 text-sm text-muted-foreground">Loading…</div>
        ) : (
          <>
            <SheetHeader className="p-5 border-b border-border text-left">
              <div className="flex items-center gap-3">
                <Initials name={c.fullName} email={c.email} />
                <div className="min-w-0">
                  <SheetTitle className="text-lg flex items-center gap-2">{c.fullName || c.email} <LinkedInLink url={c.linkedinUrl} /></SheetTitle>
                  <SheetDescription className="text-sm">{[c.title, c.company].filter(Boolean).join(" · ")}</SheetDescription>
                </div>
              </div>
            </SheetHeader>
            <div className="p-5 space-y-5">
              <dl className="grid grid-cols-[96px_1fr] gap-x-3 gap-y-3 text-sm items-center">
                <dt className="mono text-[10px] uppercase tracking-widest text-muted-foreground">Email</dt>
                <dd className="flex items-center gap-2 flex-wrap">
                  <button className="mono text-xs hover:text-sky" onClick={() => navigator.clipboard.writeText(c.email).then(() => toast({ title: "Copied", description: c.email }))}>{c.email}</button>
                  <VerifyChip status={c.verification} />
                </dd>
                <dt className="mono text-[10px] uppercase tracking-widest text-muted-foreground">Confidence</dt>
                <dd><Confidence value={c.confidence} why={c.why} sources={c.sources} /></dd>
                <dt className="mono text-[10px] uppercase tracking-widest text-muted-foreground">Stage</dt>
                <dd>
                  <Select value={c.stage} onValueChange={(stage) => update.mutate({ contactId: c.id, data: { stage: stage as ProspectStage } }, { onSuccess: () => toast({ title: "Stage updated" }) })}>
                    <SelectTrigger className="h-8 bg-background border-border w-44"><SelectValue /></SelectTrigger>
                    <SelectContent>{Object.entries(STAGES).map(([k, [label]]) => <SelectItem key={k} value={k}>{label}</SelectItem>)}</SelectContent>
                  </Select>
                </dd>
                <dt className="mono text-[10px] uppercase tracking-widest text-muted-foreground">Lists</dt>
                <dd className="flex flex-wrap gap-1">
                  {c.lists.length ? c.lists.map((l) => (
                    <Link key={l.id} href={`/3deg/lists/${l.id}`} className="mono text-[10px] uppercase tracking-wider border border-border rounded-sm px-1.5 py-0.5 hover:text-sky">{l.name}</Link>
                  )) : <span className="text-muted-foreground">—</span>}
                </dd>
                <dt className="mono text-[10px] uppercase tracking-widest text-muted-foreground">Sequences</dt>
                <dd className="space-y-1">
                  {c.enrollments.length ? c.enrollments.map((e) => (
                    <div key={e.id} className="flex items-center gap-2">
                      <Link href={`/3deg/sequences/${e.sequenceId}`} className="hover:text-sky">{e.sequenceName ?? "Deleted sequence"}</Link>
                      <EnrollChip status={e.status} />
                    </div>
                  )) : <span className="text-muted-foreground">—</span>}
                </dd>
                {c.originQuery && (
                  <>
                    <dt className="mono text-[10px] uppercase tracking-widest text-muted-foreground">Found by</dt>
                    <dd className="text-muted-foreground">“{c.originQuery}”</dd>
                  </>
                )}
              </dl>

              <div className="space-y-2">
                <div className="mono text-[10px] uppercase tracking-widest text-muted-foreground">Notes</div>
                <Textarea
                  value={notes}
                  rows={3}
                  placeholder="Anything worth remembering…"
                  className="bg-background border-border"
                  onChange={(e) => {
                    const v = e.target.value;
                    setNotes(v);
                    clearTimeout(timer.current);
                    timer.current = setTimeout(() => update.mutate({ contactId: c.id, data: { notes: v } }), 600);
                  }}
                />
              </div>

              <div>
                <div className="mono text-[10px] uppercase tracking-widest text-muted-foreground mb-3">Timeline</div>
                {c.events.length ? (
                  <ol className="relative border-l border-border ml-1 space-y-4">
                    {c.events.map((e) => (
                      <li key={e.id} className="pl-4 relative">
                        <span className={`absolute -left-[5px] top-1.5 w-2.5 h-2.5 rounded-full ${EVENT_TONE[e.type] ?? "bg-muted"}`} />
                        <div className="text-sm">
                          <span className="font-medium">{e.type === "stage_changed" ? `Stage → ${STAGES[String(e.meta?.stage)]?.[0] ?? e.meta?.stage}` : EVENT_LABEL[e.type] ?? e.type}</span>
                          {typeof e.meta?.subject === "string" && <span className="text-muted-foreground"> · {e.meta.subject}</span>}
                        </div>
                        <div className="mono text-[10px] text-muted-foreground">{formatDate(e.at)} {formatTime(e.at)}</div>
                      </li>
                    ))}
                  </ol>
                ) : <div className="text-sm text-muted-foreground">Nothing yet.</div>}
              </div>

              {c.messages.length > 0 && (
                <div>
                  <div className="mono text-[10px] uppercase tracking-widest text-muted-foreground mb-2">Emails</div>
                  <div className="space-y-2">
                    {c.messages.map((m) => (
                      <details key={m.id} className="border border-border rounded-sm bg-background">
                        <summary className="cursor-pointer px-3 py-2 text-sm flex items-baseline justify-between gap-2">
                          <span className="font-medium truncate">{m.subject}</span>
                          <span className="mono text-[10px] text-muted-foreground shrink-0">{m.sentAt ? ago(m.sentAt) : m.status}{m.opens ? ` · opened ${m.opens}×` : ""}{m.repliedAt ? " · replied" : ""}</span>
                        </summary>
                        <pre className="whitespace-pre-wrap text-xs px-3 pb-3 font-sans text-muted-foreground">{m.text}</pre>
                      </details>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

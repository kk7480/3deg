// 3 Degrees · Settings — sender identity, sending limit, sending + Hunter status.
import React, { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useGetOutreachSettings, useUpdateOutreachSettings, useGetProspectingAccount, getGetOutreachSettingsQueryKey, getGetProspectingAccountQueryKey } from "@workspace/api-client-react";
import { PageLayout } from "@/components/PageLayout";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Chip, PageHeader, primaryBtn } from "@/components/threedeg/bits";

const labelCls = "mono text-xs uppercase tracking-widest text-muted-foreground";

export default function OutreachSettings() {
  const { data: s } = useGetOutreachSettings();
  const { data: acct } = useGetProspectingAccount({ query: { retry: false, queryKey: getGetProspectingAccountQueryKey() } });
  const qc = useQueryClient();
  const { toast } = useToast();
  const [form, setForm] = useState({ fromName: "", fromEmail: "", company: "", dailyLimit: 50 });
  useEffect(() => { if (s) setForm({ fromName: s.fromName, fromEmail: s.fromEmail, company: s.company, dailyLimit: s.dailyLimit }); }, [s]);
  const save = useUpdateOutreachSettings({ mutation: { onSuccess: (next) => { qc.setQueryData(getGetOutreachSettingsQueryKey(), next); toast({ title: "Settings saved" }); } } });

  return (
    <PageLayout header={<PageHeader title="Outreach settings" kicker="3 Degrees" />}>
      <div className="p-6 max-w-3xl space-y-4">
        <form className="border border-border bg-card rounded-sm p-5 space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate({ data: { ...form, dailyLimit: Number(form.dailyLimit) || 50 } }); }}>
          <div>
            <div className="mono text-xs uppercase tracking-widest mb-1">Sender</div>
            <p className="text-xs text-muted-foreground">Fills <code className="mono">{"{{sender_name}}"}</code> and the From line.</p>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            {([["fromName", "Your name", "Maya Okonkwo"], ["fromEmail", "From email", "maya@yourcompany.com"], ["company", "Company", "Helios Industries"]] as const).map(([k, label, ph]) => (
              <div key={k} className="space-y-2">
                <Label className={labelCls}>{label}</Label>
                <Input value={form[k]} placeholder={ph} onChange={(e) => setForm({ ...form, [k]: e.target.value })} className="bg-background border-border" />
              </div>
            ))}
            <div className="space-y-2">
              <Label className={labelCls}>Daily sending limit</Label>
              <Input type="number" min={1} max={2000} value={form.dailyLimit} onChange={(e) => setForm({ ...form, dailyLimit: Number(e.target.value) })} className="bg-background border-border mono" />
            </div>
          </div>
          <div className="flex justify-end"><button className={primaryBtn} disabled={save.isPending}>Save</button></div>
        </form>

        <div className="border border-border bg-card rounded-sm p-5 space-y-2">
          <div className="mono text-xs uppercase tracking-widest">Sending</div>
          {s?.simulatedSending ? (
            <>
              <p className="text-sm"><Chip tone="butter">Simulated</Chip> <span className="ml-2">Emails are written to the Signals outbox and not delivered. Sequences, scheduling, stop-on-reply and tracking all work, so the loop can be tested safely.</span></p>
              <p className="text-xs text-muted-foreground">Next: connect a real mailbox (Gmail / Microsoft 365 / SMTP, or the email accounts on your Hunter plan) so steps are delivered and replies are detected automatically.</p>
            </>
          ) : <p className="text-sm"><Chip tone="sky">{s?.mailer ?? "…"}</Chip> Emails are delivered.</p>}
          <p className="text-xs text-muted-foreground">Open and click tracking use <code className="mono">{s?.trackingBaseUrl}</code> — it must be reachable from recipients’ mail clients for opens to register (set <code className="mono">PUBLIC_URL</code>).</p>
        </div>

        <div className="border border-border bg-card rounded-sm p-5 space-y-2">
          <div className="mono text-xs uppercase tracking-widest">Hunter.io</div>
          {acct ? (
            <p className="text-sm">{acct.mock && <Chip tone="butter">Mock data</Chip>} Plan <b>{acct.plan ?? "—"}</b>{acct.credits && <> · <b className="mono">{acct.credits.remaining}</b> of {acct.credits.available} credits left</>}{acct.resetDate && <> · resets {acct.resetDate}</>}</p>
          ) : <p className="text-sm text-coral">Not reachable — set HUNTER_API_KEY on the API server.</p>}
          <p className="text-xs text-muted-foreground">Company discovery is free. Finding people costs ~1 credit per company searched (up to 10 people), verifying 0.5 per email; repeat lookups come from cache at no cost.</p>
        </div>
      </div>
    </PageLayout>
  );
}

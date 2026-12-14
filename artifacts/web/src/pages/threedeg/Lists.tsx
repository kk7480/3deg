// 3 Degrees · Lists — people you intend to reach, with their outreach funnel.
import React, { useMemo, useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListProspectLists,
  useGetProspectList,
  useCreateProspectList,
  useUpdateProspectList,
  useDeleteProspectList,
  useRemoveProspectsFromList,
  getListProspectListsQueryKey,
  getGetProspectListQueryKey,
  type ProspectList,
} from "@workspace/api-client-react";
import { PageLayout } from "@/components/PageLayout";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { ago } from "@/lib/threedeg";
import { Confidence, EmptyState, EnrollChip, Initials, LinkedInLink, PageHeader, StageChip, STAGES, VerifyChip, ghostBtn, primaryBtn } from "@/components/threedeg/bits";
import { StartSequenceDialog } from "@/components/threedeg/dialogs";
import { ContactSheet } from "@/components/threedeg/ContactSheet";

const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);

function Funnel({ l, compact = false }: { l: ProspectList; compact?: boolean }) {
  const steps: [string, number, string][] = [["Saved", l.size, "hsl(var(--lilac))"], ["Contacted", l.contacted, "hsl(var(--sky))"], ["Opened", l.opened, "hsl(var(--sky))"], ["Replied", l.replied, "hsl(var(--butter))"]];
  return (
    <div className={`grid grid-cols-4 ${compact ? "gap-3" : "gap-6"}`}>
      {steps.map(([label, n, c], i) => (
        <div key={label}>
          <div className="h-1 bg-muted rounded-sm overflow-hidden mb-2"><div className="h-full" style={{ width: `${i === 0 ? (n ? 100 : 0) : pct(n, l.size)}%`, backgroundColor: c, boxShadow: `0 0 6px ${c}` }} /></div>
          <div className={`mono font-bold ${compact ? "text-base" : "text-xl"}`}>{n}{i > 0 && <span className="text-muted-foreground text-xs font-normal ml-1.5">{pct(n, l.size)}%</span>}</div>
          <div className="mono text-[10px] uppercase tracking-widest text-muted-foreground">{label}</div>
        </div>
      ))}
    </div>
  );
}

export function ProspectLists() {
  const { data: lists, isLoading } = useListProspectLists();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [, navigate] = useLocation();
  const qc = useQueryClient();
  const create = useCreateProspectList({
    mutation: { onSuccess: (l) => { qc.invalidateQueries({ queryKey: getListProspectListsQueryKey() }); setOpen(false); navigate(`/3deg/lists/${l.id}`); } },
  });

  const header = (
    <PageHeader title="Lists" kicker="3 Degrees">
      <Link href="/3deg" className={ghostBtn}>Find people</Link>
      <button className={primaryBtn} onClick={() => { setName(""); setOpen(true); }}>+ New list</button>
    </PageHeader>
  );

  return (
    <PageLayout header={header}>
      <div className="p-6">
        {isLoading ? <div className="text-muted-foreground text-sm">Loading…</div> : !lists?.length ? (
          <div className="border border-border bg-card rounded-sm">
            <EmptyState title="No lists yet" text="Search for people on the Prospect page and save them to a list — they become the audience for a sequence.">
              <Link href="/3deg" className={primaryBtn}>Find people</Link>
            </EmptyState>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {lists.map((l) => (
              <Link key={l.id} href={`/3deg/lists/${l.id}`} className="block border border-border bg-card rounded-sm p-5 hover:border-muted transition-colors">
                <div className="flex items-start justify-between gap-3 mb-1">
                  <div className="font-semibold">{l.name}</div>
                  <span className="mono text-[10px] text-muted-foreground shrink-0">{ago(l.updatedAt)}</span>
                </div>
                <div className="text-xs text-muted-foreground truncate mb-4 h-4">{l.query ? `“${l.query}”` : l.description}</div>
                <Funnel l={l} compact />
                {l.dealId && <div className="mono text-[10px] uppercase tracking-widest text-coral mt-3">Linked to a deal</div>}
              </Link>
            ))}
          </div>
        )}
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="bg-card border-border max-w-md">
          <DialogHeader><DialogTitle className="mono uppercase tracking-widest text-sm">New list</DialogTitle></DialogHeader>
          <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. London product agencies" className="bg-background border-border" />
          <DialogFooter>
            <button className={ghostBtn} onClick={() => setOpen(false)}>Cancel</button>
            <button className={primaryBtn} disabled={!name.trim() || create.isPending} onClick={() => create.mutate({ data: { name: name.trim() } })}>Create</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageLayout>
  );
}

export function ProspectListDetail() {
  const { listId } = useParams<{ listId: string }>();
  const { data: l, isLoading } = useGetProspectList(listId);
  const qc = useQueryClient();
  const { toast } = useToast();
  const [, navigate] = useLocation();
  const [q, setQ] = useState("");
  const [stage, setStage] = useState("all");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [seq, setSeq] = useState<{ ids: string[]; unverified: string[]; count: number } | null>(null);
  const [contactId, setContactId] = useState<string | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: getGetProspectListQueryKey(listId) });

  const rename = useUpdateProspectList({ mutation: { onSuccess: () => { refresh(); qc.invalidateQueries({ queryKey: getListProspectListsQueryKey() }); } } });
  const del = useDeleteProspectList({ mutation: { onSuccess: () => { qc.invalidateQueries({ queryKey: getListProspectListsQueryKey() }); navigate("/3deg/lists"); } } });
  const remove = useRemoveProspectsFromList({ mutation: { onSuccess: () => { toast({ title: `Removed ${selected.size}` }); setSelected(new Set()); refresh(); } } });

  const rows = useMemo(() => (l?.contacts ?? []).filter((c) => (stage === "all" || c.stage === stage)
    && (!q || [c.fullName, c.title, c.company, c.email].join(" ").toLowerCase().includes(q.toLowerCase()))), [l, q, stage]);
  const unverifiedOf = (cs: NonNullable<typeof l>["contacts"]) => cs.filter((c) => !c.verification || c.verification === "unknown").map((c) => c.email);

  const header = (
    <PageHeader title={l?.name ?? "List"} kicker="3 Degrees · List">
      <a href={`#`} onClick={(e) => { e.preventDefault(); exportCsv(l); }} className={ghostBtn}>Export CSV</a>
      <button className={ghostBtn} onClick={() => { if (l && confirm(`Delete “${l.name}”? People stay in 3 Degrees and in any sequences.`)) del.mutate({ listId }); }}>Delete</button>
      <button className={primaryBtn} disabled={!l?.size} onClick={() => l && setSeq({ ids: [], unverified: unverifiedOf(l.contacts), count: l.size })}>Start sequence</button>
    </PageHeader>
  );

  if (isLoading || !l) return <PageLayout header={header}><div className="p-6 text-muted-foreground text-sm">Loading…</div></PageLayout>;

  return (
    <PageLayout header={header}>
      <div className="p-6 space-y-4">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Link href="/3deg/lists" className="hover:text-foreground mono uppercase tracking-widest">← Lists</Link>
          {l.query && <span>· from “{l.query}”</span>}
          {l.dealId && <Link href={`/deals/${l.dealId}`} className="text-coral hover:underline">· linked deal</Link>}
        </div>
        <div className="border border-border bg-card rounded-sm p-5">
          <input
            defaultValue={l.name}
            onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== l.name) rename.mutate({ listId, data: { name: v } }); }}
            onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
            className="bg-transparent text-xl font-semibold outline-none w-full mb-4 hover:bg-muted/30 focus:bg-background rounded-sm px-1 -mx-1"
            aria-label="List name"
          />
          <Funnel l={l} />
        </div>

        <div className="border border-border bg-card rounded-sm overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-border">
            <div className="flex items-center gap-2">
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter people…" className="h-8 w-56 bg-background border-border" />
              <Select value={stage} onValueChange={setStage}>
                <SelectTrigger className="h-8 w-40 bg-background border-border"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All stages</SelectItem>
                  {Object.entries(STAGES).map(([k, [label]]) => <SelectItem key={k} value={k}>{label}</SelectItem>)}
                </SelectContent>
              </Select>
              {selected.size > 0 && <span className="mono text-[10px] uppercase tracking-widest text-coral">{selected.size} selected</span>}
            </div>
            {selected.size > 0 && (
              <div className="flex items-center gap-2">
                <button className={ghostBtn} onClick={() => remove.mutate({ listId, data: { contactIds: [...selected] } })}>Remove from list</button>
                <button className={primaryBtn} onClick={() => { const cs = l.contacts.filter((c) => selected.has(c.id)); setSeq({ ids: cs.map((c) => c.id), unverified: unverifiedOf(cs), count: cs.length }); }}>Sequence selected</button>
              </div>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-popover border-b border-border mono text-xs text-muted-foreground uppercase tracking-widest">
                <tr>
                  <th className="pl-4 pr-1 py-3 w-8">
                    <Checkbox checked={rows.length > 0 && rows.every((c) => selected.has(c.id))} onCheckedChange={(v) => setSelected(v ? new Set(rows.map((c) => c.id)) : new Set())} aria-label="Select all" />
                  </th>
                  <th className="px-4 py-3 font-medium">Person</th>
                  <th className="px-4 py-3 font-medium">Company</th>
                  <th className="px-4 py-3 font-medium">Email</th>
                  <th className="px-4 py-3 font-medium">Confidence</th>
                  <th className="px-4 py-3 font-medium">Stage</th>
                  <th className="px-4 py-3 font-medium">Sequence</th>
                  <th className="px-4 py-3 font-medium">Last activity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {rows.map((c) => {
                  const en = c.enrollments.at(-1);
                  return (
                    <tr key={c.id} className={`cursor-pointer transition-colors ${selected.has(c.id) ? "bg-coral/5" : "hover:bg-muted/30"}`} onClick={() => setContactId(c.id)}>
                      <td className="pl-4 pr-1 py-3" onClick={(e) => e.stopPropagation()}>
                        <Checkbox checked={selected.has(c.id)} onCheckedChange={() => setSelected((s) => { const n = new Set(s); if (n.has(c.id)) n.delete(c.id); else n.add(c.id); return n; })} />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3"><Initials name={c.fullName} email={c.email} />
                          <div><div className="font-medium flex items-center gap-1.5">{c.fullName || c.email} <LinkedInLink url={c.linkedinUrl} /></div><div className="text-xs text-muted-foreground">{c.title || "—"}</div></div>
                        </div>
                      </td>
                      <td className="px-4 py-3">{c.company}<div className="text-xs text-muted-foreground mono">{c.domain}</div></td>
                      <td className="px-4 py-3"><div className="mono text-xs mb-1">{c.email}</div><VerifyChip status={c.verification} /></td>
                      <td className="px-4 py-3"><Confidence value={c.confidence} why={c.why} sources={c.sources} /></td>
                      <td className="px-4 py-3"><StageChip stage={c.stage} /></td>
                      <td className="px-4 py-3">{en ? <div className="space-y-1"><div className="text-xs">{en.sequenceName}</div><EnrollChip status={en.status} /></div> : <span className="text-muted-foreground">—</span>}</td>
                      <td className="px-4 py-3 mono text-xs text-muted-foreground">{ago(c.lastActivityAt || c.addedAt)}</td>
                    </tr>
                  );
                })}
                {!rows.length && <tr><td colSpan={8} className="px-4 py-10 text-center text-muted-foreground">{l.size ? "No one matches these filters." : "This list is empty — save people to it from Prospect."}</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <StartSequenceDialog
        open={Boolean(seq)}
        onOpenChange={(o) => !o && setSeq(null)}
        contactIds={seq?.ids ?? []}
        listId={seq && !seq.ids.length ? listId : undefined}
        count={seq?.count ?? 0}
        unverifiedEmails={seq?.unverified ?? []}
        onStarted={(id) => navigate(`/3deg/sequences/${id}`)}
      />
      <ContactSheet contactId={contactId} onOpenChange={(o) => !o && setContactId(null)} onChanged={refresh} />
    </PageLayout>
  );
}

function exportCsv(l?: { name: string; contacts: { fullName?: string | null; firstName?: string | null; lastName?: string | null; title?: string | null; company?: string | null; domain?: string | null; email: string; confidence?: number | null; verification?: string | null; stage: string; linkedinUrl?: string | null }[] }) {
  if (!l) return;
  const cols = ["first_name", "last_name", "full_name", "title", "company", "domain", "email", "confidence", "verification", "stage", "linkedin_url"];
  const esc = (v: unknown) => { const s = v == null ? "" : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const lines = [cols.join(","), ...l.contacts.map((c) => [c.firstName, c.lastName, c.fullName, c.title, c.company, c.domain, c.email, c.confidence, c.verification, c.stage, c.linkedinUrl].map(esc).join(","))];
  const url = URL.createObjectURL(new Blob([lines.join("\n") + "\n"], { type: "text/csv" }));
  Object.assign(document.createElement("a"), { href: url, download: `${l.name.replace(/[^\w-]+/g, "-")}.csv` }).click();
  URL.revokeObjectURL(url);
}

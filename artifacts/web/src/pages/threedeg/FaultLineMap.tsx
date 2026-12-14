// The Fault-Line Map (Seismic Tool Kit #1): our executives matched to the prospect's decision-makers.
// "Their team" is filled by 3 Degrees; empty seats are TBD with a one-click targeted search.
import React, { useState } from "react";
import { Link, useParams } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { Search, X } from "lucide-react";
import {
  useGetDeal,
  useGetDealFaultLines,
  useListOwners,
  useSetDealFaultLine,
  getGetDealFaultLinesQueryKey,
  type FaultLine,
  type DealPhase,
} from "@workspace/api-client-react";
import { PageLayout } from "@/components/PageLayout";
import { Seismograph, type PhaseSegment } from "@/components/seismic/Seismograph";
import { MagnitudeBadge } from "@/components/seismic/MagnitudeBadge";
import { PhaseChip } from "@/components/seismic/PhaseChip";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Chip, PageHeader, StageChip, VerifyChip, ghostBtn, primaryBtn } from "@/components/threedeg/bits";
import { StartSequenceDialog } from "@/components/threedeg/dialogs";
import { ContactSheet } from "@/components/threedeg/ContactSheet";

const PHASE_ORDER: DealPhase[] = ["initial_shock", "locked_plate", "s_wave", "silent_crisis", "main_event"];
const DENSITY = [0.9, 0.05, 0.7, 0.2, 0.95];
const DAYS = [14, 40, 30, 20, 12];

function dealSegments(phase: DealPhase): PhaseSegment[] {
  const idx = phase === "closed_won" ? 4 : phase === "closed_lost" ? 3 : Math.max(0, PHASE_ORDER.indexOf(phase));
  return PHASE_ORDER.slice(0, idx + 1).map((p, i) => ({ phase: p, durationDays: DAYS[i]!, eventDensity: DENSITY[i]! }));
}

const STRENGTH: Record<FaultLine["strength"], { label: string; phase: 1 | 2 | 3 | 5; mag: number; density: number }> = {
  unmatched: { label: "Locked plate", phase: 2, mag: 1, density: 0 },
  locked: { label: "Not yet contacted", phase: 2, mag: 2, density: 0.15 },
  active: { label: "Tremor", phase: 3, mag: 5, density: 0.7 },
  strong: { label: "Aligned", phase: 5, mag: 8, density: 0.85 },
};

export default function FaultLineMap() {
  const { dealId } = useParams<{ dealId: string }>();
  const { data: deal } = useGetDeal(dealId);
  const { data: map } = useGetDealFaultLines(dealId);
  const { data: owners } = useListOwners();
  const qc = useQueryClient();
  const [seq, setSeq] = useState<{ ids: string[]; unverified: string[] } | null>(null);
  const [contactId, setContactId] = useState<string | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: getGetDealFaultLinesQueryKey(dealId) });
  const set = useSetDealFaultLine({ mutation: { onSuccess: (next) => qc.setQueryData(getGetDealFaultLinesQueryKey(dealId), next) } });

  // "Trigger executive match": open a sequence for every matched person on their side who hasn't been contacted yet.
  const ready = (map?.lines ?? []).filter((l) => l.theirContact && l.strength === "locked").map((l) => l.theirContact!);

  const header = (
    <PageHeader title="Fault-Line Map" kicker="Seismic Tool Kit">
      <Link href={`/deals/${dealId}`} className={ghostBtn}>Back to deal</Link>
    </PageHeader>
  );

  return (
    <PageLayout header={header}>
      <div className="bg-popover border-b border-border px-6 pt-6 pb-4">
        <div className="max-w-5xl mx-auto">
          <h1 className="text-3xl font-bold tracking-tight">The Fault-Line Map</h1>
          <div className="flex flex-wrap items-center gap-3 mt-2 text-muted-foreground">
            <span>{map?.dealName ?? deal?.name} · {map?.account ?? deal?.account}</span>
            {deal && <MagnitudeBadge magnitude={deal.magnitude} size="sm" />}
            {deal && <PhaseChip phase={deal.phase} />}
          </div>
          {deal && <div className="h-[160px] mt-4"><Seismograph mode="hero" magnitude={deal.magnitude} segments={dealSegments(deal.phase)} seed={dealId.length * 7} /></div>}
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 py-10">
        <p className="text-center text-muted-foreground max-w-2xl mx-auto mb-10">
          Org-chart multi-threading. Single-threaded deals die during silent periods — match each of our executives to their counterpart.
          {map?.epicenter && <> Epicenter of misalignment: <span className="text-coral">{map.epicenter}</span>.</>}
        </p>

        <div className="grid grid-cols-[minmax(0,16rem)_1fr_minmax(0,16rem)] gap-x-4 mb-6">
          <div className="mono text-lg tracking-widest text-muted-foreground uppercase text-center border-b border-border pb-2">Our team</div>
          <div />
          <div className="mono text-lg tracking-widest text-muted-foreground uppercase text-center border-b border-border pb-2">Their team</div>
        </div>

        <div className="space-y-10">
          {(map?.lines ?? []).map((l, i) => {
            const st = STRENGTH[l.strength];
            const c = l.theirContact;
            return (
              <div key={l.line} className="grid grid-cols-[minmax(0,16rem)_1fr_minmax(0,16rem)] gap-x-4 items-center">
                {/* Ours */}
                <div className={`p-4 rounded-sm border ${l.ourOwner ? "border-muted bg-card" : "border-border bg-popover"}`}>
                  <div className="text-muted-foreground text-sm mb-1">{l.ourLabel}</div>
                  <Select value={l.ourOwner?.id ?? "none"} onValueChange={(v) => set.mutate({ dealId, data: { line: l.line, ourOwnerId: v === "none" ? null : v } })}>
                    <SelectTrigger className="h-8 bg-transparent border-0 px-0 text-base font-bold focus:ring-0 shadow-none">
                      <SelectValue placeholder="Assign…" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">— Unassigned</SelectItem>
                      {owners?.map((o) => <SelectItem key={o.id} value={o.id}>{o.name}{o.title ? ` · ${o.title}` : ""}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>

                {/* Connector */}
                <div className="relative h-12 flex items-center justify-center">
                  <div className="absolute inset-0 opacity-90">
                    <Seismograph mode="sparkline" magnitude={st.mag} segments={[{ phase: st.phase, durationDays: 30, eventDensity: st.density }]} seed={i + 10} />
                  </div>
                  <span className="relative bg-background px-2 mono text-[10px] uppercase tracking-widest text-muted-foreground border border-border rounded-sm">{st.label}</span>
                </div>

                {/* Theirs */}
                {c ? (
                  <div className="p-4 rounded-sm border border-muted bg-card group relative">
                    <div className="text-muted-foreground text-sm mb-1">{l.theirLabel}</div>
                    <button className="font-bold text-lg text-left hover:text-sky leading-tight" onClick={() => setContactId(c.id)}>{c.fullName || c.email}</button>
                    <div className="text-xs text-muted-foreground truncate mt-0.5">{c.title}</div>
                    <div className="flex flex-wrap gap-1 mt-2"><StageChip stage={c.stage} /><VerifyChip status={c.verification} /></div>
                    <button title="Clear" className="absolute top-2 right-2 text-muted-foreground hover:text-coral opacity-0 group-hover:opacity-100" onClick={() => set.mutate({ dealId, data: { line: l.line, theirContactId: null } })}><X className="w-3.5 h-3.5" /></button>
                  </div>
                ) : (
                  <div className="p-4 rounded-sm border border-coral bg-coral/5">
                    <div className="text-muted-foreground text-sm mb-1">{l.theirLabel}</div>
                    <div className="font-bold text-lg text-coral mb-2">TBD</div>
                    <Link href={`/3deg?q=${encodeURIComponent(l.searchQuery)}&dealId=${dealId}&line=${l.line}`} className="inline-flex items-center gap-1.5 mono text-[10px] uppercase tracking-widest text-coral hover:text-foreground">
                      <Search className="w-3 h-3" /> Find with 3 Degrees
                    </Link>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-14 text-center space-y-3">
          <button className={`${primaryBtn} px-6 py-3 text-sm`} disabled={!ready.length} onClick={() => setSeq({ ids: ready.map((c) => c.id), unverified: ready.filter((c) => !c.verification || c.verification === "unknown").map((c) => c.email) })}>
            Trigger executive match
          </button>
          <div className="text-xs text-muted-foreground">
            {ready.length ? `Starts a sequence for ${ready.length} matched ${ready.length === 1 ? "executive" : "executives"} not yet contacted.` : "Match people on their side first — then reach them in one go."}
          </div>
          {map && <div className="flex justify-center gap-2 pt-2">{map.lines.map((l) => <Chip key={l.line} tone={l.strength === "strong" ? "butter" : l.strength === "active" ? "sky" : l.strength === "locked" ? "lilac" : "coral"}>{l.theirLabel.split(" / ")[0]}</Chip>)}</div>}
        </div>
      </div>

      <StartSequenceDialog open={Boolean(seq)} onOpenChange={(o) => { if (!o) { setSeq(null); refresh(); } }} contactIds={seq?.ids ?? []} count={seq?.ids.length ?? 0} unverifiedEmails={seq?.unverified ?? []} onStarted={refresh} />
      <ContactSheet contactId={contactId} onOpenChange={(o) => !o && setContactId(null)} onChanged={refresh} />
    </PageLayout>
  );
}

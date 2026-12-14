import React from "react";
import { PageLayout } from "@/components/PageLayout";
import {
  useGetDeal,
  useGetDealTimeline,
  useListDealShocks,
  useUpdateActionItem,
  getListDealActionItemsQueryKey,
  getGetDealQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useParams, Link } from "wouter";
import { Seismograph } from "@/components/seismic/Seismograph";
import { MagnitudeBadge } from "@/components/seismic/MagnitudeBadge";
import { formatCurrency, formatDate, formatTime } from "@/lib/format";
import { CreateShockDialog } from "@/components/forms/CreateShockDialog";
import { CreateActionItemDialog } from "@/components/forms/CreateActionItemDialog";
import { CreateFrictionDialog } from "@/components/forms/CreateFrictionDialog";

function ActionItemRow({
  item,
  dealId,
}: {
  item: { id: string; title: string; status: string; dueAt?: string | null };
  dealId: string;
}) {
  const qc = useQueryClient();
  const update = useUpdateActionItem({
    mutation: {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getListDealActionItemsQueryKey(dealId) });
        qc.invalidateQueries({ queryKey: getGetDealQueryKey(dealId) });
      },
    },
  });
  const done = item.status === "done";
  const cycle = () => {
    const next = done ? "open" : "done";
    update.mutate({ actionId: item.id, data: { status: next } });
  };
  return (
    <div className="p-4 border border-border bg-card rounded-sm flex justify-between items-center">
      <div className="flex items-center gap-3">
        <button
          onClick={cycle}
          disabled={update.isPending}
          className={`w-4 h-4 border ${done ? "bg-coral border-coral" : "border-muted-foreground"} rounded-sm transition-colors shrink-0`}
          aria-label={done ? "Mark as open" : "Mark as done"}
        />
        <div>
          <div className={`font-bold text-sm ${done ? "line-through text-muted-foreground" : ""}`}>
            {item.title}
          </div>
          <div className="text-xs text-muted-foreground mt-1 mono uppercase tracking-widest">
            {item.status.replace(/_/g, " ")}
          </div>
        </div>
      </div>
      {item.dueAt && <div className="mono text-xs text-muted-foreground">{formatDate(item.dueAt)}</div>}
    </div>
  );
}

export default function DealDetail() {
  const { dealId } = useParams();
  const { data: deal, isLoading: dealLoading } = useGetDeal(dealId!);
  const { data: timeline } = useGetDealTimeline(dealId!);
  const { data: shocks } = useListDealShocks(dealId!);

  if (dealLoading || !deal) {
    return (
      <PageLayout>
        <div className="flex items-center justify-center h-full">Loading...</div>
      </PageLayout>
    );
  }

  const segments = timeline?.phases.map(p => ({
    phase: p.phase,
    durationDays: 14, // Simplified
    eventDensity: Math.min(1, p.shockCount / 5),
  })) || [{ phase: deal.phase, durationDays: 30, eventDensity: 0.5 }];

  const header = (
    <header className="h-16 border-b border-border flex items-center px-6 shrink-0 bg-background z-10 gap-4">
       <Link href="/deals" className="mono text-muted-foreground text-sm uppercase tracking-widest cursor-pointer hover:text-foreground">← Back</Link>
       <div className="w-px h-6 bg-border"></div>
       <div className="mono font-bold tracking-tight text-lg text-foreground uppercase">{deal.name}</div>
       <div className="ml-auto flex items-center gap-4">
         <span className="mono text-lilac font-medium text-sm uppercase">CURRENT PHASE: {deal.phase.replace("_", " ")}</span>
         <Link
           href={`/deals/${deal.id}/fault-lines`}
           className="bg-white text-black px-4 py-1.5 text-xs mono font-bold uppercase tracking-widest rounded-sm hover:bg-gray-200"
         >
           Fault-Line Map
         </Link>
       </div>
    </header>
  );

  return (
    <PageLayout header={header}>
      <div className="flex flex-1 overflow-hidden min-h-full flex-col bg-background">
        <main className="flex-1 flex flex-col overflow-y-auto">
          {/* Hero Seismograph */}
          <div className="h-[400px] border-b border-border bg-popover relative p-6 flex flex-col shrink-0">
            <div className="flex justify-between items-start mb-4 shrink-0 relative z-10">
               <div>
                 <h1 className="text-4xl font-bold tracking-tight mb-2">{formatCurrency(deal.valueCents)}</h1>
                 <div className="text-muted-foreground text-sm max-w-xl">Target Close: {formatDate(deal.closeDate)} • Owner: {deal.ownerName} • Account: {deal.account}</div>
               </div>
               <MagnitudeBadge magnitude={deal.magnitude} label="Current Mag" size="lg" />
            </div>
            <div className="flex-1 relative mt-4">
              <Seismograph
                mode="hero"
                magnitude={deal.magnitude}
                segments={segments as any}
                nowCursorDay={40}
                seed={55}
              />
              <div className="absolute right-0 top-0 bottom-8 w-[15%] bg-gradient-to-l from-popover to-transparent pointer-events-none opacity-80" />
            </div>
          </div>

          <div className="flex flex-1">
            <div className="w-1/2 p-8 border-r border-border">
               <div className="flex items-center justify-between mb-6">
                 <h2 className="mono text-muted-foreground tracking-widest uppercase text-xs">Action Items</h2>
                 <CreateActionItemDialog
                   dealId={deal.id}
                   trigger={
                     <button className="mono text-xs uppercase tracking-widest text-sky hover:text-foreground">
                       + Add
                     </button>
                   }
                 />
               </div>
               <div className="space-y-4">
                 {deal.actionItems?.map(item => (
                   <ActionItemRow key={item.id} item={item} dealId={deal.id} />
                 ))}
                 {(!deal.actionItems || deal.actionItems.length === 0) && (
                   <div className="text-sm text-muted-foreground">No action items.</div>
                 )}
               </div>

               <div className="flex items-center justify-between mb-6 mt-10">
                 <h2 className="mono text-muted-foreground tracking-widest uppercase text-xs">Friction Signals</h2>
                 <CreateFrictionDialog
                   dealId={deal.id}
                   trigger={
                     <button className="mono text-xs uppercase tracking-widest text-coral hover:text-foreground">
                       + Report
                     </button>
                   }
                 />
               </div>
               <div className="space-y-4">
                 {deal.frictionSignals?.map(f => (
                   <div key={f.id} className="p-4 border border-border bg-card rounded-sm">
                     <div className="font-bold text-sm text-coral uppercase mb-1">{f.kind} • {f.severity}</div>
                     <div className="text-sm">{f.summary}</div>
                     {f.detail && <div className="text-xs text-muted-foreground mt-1">{f.detail}</div>}
                   </div>
                 ))}
                 {(!deal.frictionSignals || deal.frictionSignals.length === 0) && (
                   <div className="text-sm text-muted-foreground">No friction signals.</div>
                 )}
               </div>
            </div>

            {/* Tectonic Action Log */}
            <div className="w-1/2 flex flex-col bg-popover">
               <div className="p-6 border-b border-border bg-background shrink-0 flex items-center justify-between">
                 <h2 className="mono text-muted-foreground tracking-widest uppercase text-xs">Tectonic Action Log (Shocks)</h2>
                 <CreateShockDialog
                   dealId={deal.id}
                   trigger={
                     <button className="mono text-xs uppercase tracking-widest text-sky hover:text-foreground">
                       + Log Shock
                     </button>
                   }
                 />
               </div>
               <div className="flex-1 overflow-y-auto p-6 space-y-6">
                 {shocks?.map((shock, i) => (
                   <div key={shock.id} className="relative pl-6 border-l border-border">
                      <div className="absolute w-3 h-3 rounded-full bg-popover border-2 border-primary -left-[6.5px] top-1"></div>
                      <div className="flex items-baseline justify-between mb-1">
                        <span className="mono text-xs text-muted-foreground">{formatDate(shock.occurredAt)} • {formatTime(shock.occurredAt)}</span>
                        <span className="mono text-[10px] text-muted-foreground">{shock.actorName || "System"}</span>
                      </div>
                      <div className="text-sm font-medium">{shock.title}</div>
                      {shock.body && <div className="text-xs text-muted-foreground mt-1">{shock.body}</div>}
                   </div>
                 ))}
                 {(!shocks || shocks.length === 0) && (
                   <div className="text-sm text-muted-foreground">No shocks recorded.</div>
                 )}
               </div>
            </div>
          </div>
        </main>
      </div>
    </PageLayout>
  );
}
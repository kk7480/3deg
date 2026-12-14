import React from "react";
import { PageLayout } from "@/components/PageLayout";
import { useGetTenantRollup, useGetCurrentTenant } from "@workspace/api-client-react";
import { Seismograph } from "@/components/seismic/Seismograph";
import { MagnitudeBadge } from "@/components/seismic/MagnitudeBadge";
import { formatCurrency } from "@/lib/format";

export default function Dashboard() {
  const { data: tenant } = useGetCurrentTenant();
  const { data: rollup, isLoading } = useGetTenantRollup();

  const aggregateSegments = [
    { phase: 3 as const, durationDays: 30, eventDensity: 0.6 },
    { phase: 2 as const, durationDays: 15, eventDensity: 0.2 },
    { phase: 1 as const, durationDays: 10, eventDensity: 0.9 },
    { phase: 4 as const, durationDays: 25, eventDensity: 0.4 },
    { phase: 5 as const, durationDays: 10, eventDensity: 0.95 },
  ];

  const header = (
    <header className="h-16 border-b border-border flex items-center justify-between px-6 shrink-0">
      <div className="flex items-center gap-4">
        <div className="mono font-bold tracking-tight text-lg uppercase">{tenant?.name || "Loading..."}</div>
      </div>
      <div className="flex items-center bg-card border border-border rounded p-1">
        {["Q1", "Q2", "Q3", "Q4", "YTD"].map((q) => (
          <button key={q} className={`px-4 py-1 text-sm mono font-medium rounded-sm ${q === "YTD" ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground"}`}>
            {q}
          </button>
        ))}
      </div>
    </header>
  );

  if (isLoading || !rollup) {
    return (
      <PageLayout header={header}>
        <div className="flex items-center justify-center h-full">Loading...</div>
      </PageLayout>
    );
  }

  return (
    <PageLayout header={header}>
      <div className="flex h-full">
        {/* Main Area */}
        <main className="flex-1 flex flex-col">
          <div className="p-6 border-b border-border">
            <h1 className="text-2xl font-semibold mb-2">YTD Tectonic Rollup</h1>
            <p className="text-muted-foreground text-sm max-w-2xl">Aggregate reading of all seismic activity across the entire {tenant?.name} book of business. Total Pipeline: {formatCurrency(rollup.totalPipelineCents)}</p>
          </div>
          
          <div className="flex-1 p-6 relative">
             <div className="absolute inset-6 border border-border bg-popover rounded-lg overflow-hidden">
               <Seismograph
                  mode="hero"
                  magnitude={rollup.avgMagnitude || 5.0}
                  segments={aggregateSegments}
                  seed={42}
                  nowCursorDay={80}
               />
               <div className="absolute top-6 left-6">
                 <MagnitudeBadge magnitude={rollup.avgMagnitude || 5.0} label="YTD Aggregate Peak" size="lg" />
               </div>
             </div>
          </div>
        </main>

        {/* Right Sidebar - Feed */}
        <aside className="w-80 border-l border-border flex flex-col bg-card/50">
          <div className="p-4 border-b border-border">
            <div className="mono text-xs text-muted-foreground tracking-widest uppercase mb-1">Recent Shocks</div>
            <div className="text-sm">Live Activity Feed</div>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-6">
            {rollup.recentShocks?.map((shock) => (
              <div key={shock.id} className="space-y-1">
                <div className="flex justify-between items-baseline">
                  <span className="mono text-xs text-muted-foreground truncate mr-2">{shock.dealName}</span>
                  <span className="mono text-[10px] border px-1 rounded-sm border-border text-muted-foreground uppercase">{shock.kind}</span>
                </div>
                <div className="font-medium text-sm">{shock.title}</div>
                <div className="text-xs text-muted-foreground">{shock.actorName || "System"} • M {shock.magnitude.toFixed(1)}</div>
              </div>
            ))}
            {(!rollup.recentShocks || rollup.recentShocks.length === 0) && (
              <div className="text-sm text-muted-foreground">No recent shocks recorded.</div>
            )}
          </div>
        </aside>
      </div>
    </PageLayout>
  );
}
import React from "react";
import { PageLayout } from "@/components/PageLayout";
import { useGetFrictionRadar } from "@workspace/api-client-react";
import { Seismograph } from "@/components/seismic/Seismograph";
import { Link } from "wouter";

export default function FrictionRadar() {
  const { data: radar, isLoading } = useGetFrictionRadar();

  if (isLoading || !radar) {
    return (
      <PageLayout>
        <div className="flex items-center justify-center h-full">Loading...</div>
      </PageLayout>
    );
  }

  return (
    <PageLayout>
      <div className="min-h-full bg-background text-foreground flex flex-col">
        <header className="p-8 border-b border-border bg-popover flex flex-col shrink-0">
          <div className="max-w-6xl mx-auto w-full">
              <h1 className="text-3xl font-bold tracking-tight mb-2">Friction Radar</h1>
              <p className="text-muted-foreground text-sm mb-6">Scanning for tectonic anomalies across all active accounts. Total Active Signals: {radar.totalActive}</p>
              
              <div className="h-[250px] relative bg-background border border-border rounded-sm p-4">
                <Seismograph
                  mode="hero"
                  magnitude={8.2}
                  segments={[
                     { phase: 1, durationDays: 10, eventDensity: 0.8 },
                     { phase: 2, durationDays: 30, eventDensity: 0.1 },
                     { phase: 3, durationDays: 20, eventDensity: 0.6 },
                     { phase: 4, durationDays: 40, eventDensity: 0.2 },
                  ]}
                  markers={[
                    { day: 15, label: "Sudden Trough (Ghost)" },
                    { day: 35, label: "Jagged Spike (Saboteur)" },
                    { day: 75, label: "Flat Plateau (Wall)" }
                  ]}
                  nowCursorDay={80}
                  seed={77}
                />
              </div>
          </div>
        </header>

        <div className="flex flex-1 p-8 overflow-auto max-w-6xl mx-auto w-full gap-8">
          <div className="flex-1 grid grid-cols-3 gap-6 auto-rows-max">
            {radar.items.map((item) => (
              <div key={`${item.kind}-${item.severity}`} className="border border-border bg-card p-6 rounded-sm relative flex flex-col">
                <div className="absolute top-0 left-0 w-full h-1 bg-coral"></div>
                <h3 className="text-lg font-bold mb-1 uppercase">{item.kind}</h3>
                <p className="text-xs text-muted-foreground mb-6">Severity: {item.severity} • Count: {item.count}</p>
              </div>
            ))}
            {radar.items.length === 0 && (
              <div className="col-span-3 text-center text-muted-foreground py-12">
                No active friction signals detected.
              </div>
            )}
          </div>
          
          <div className="w-80 shrink-0 space-y-4">
            <h3 className="mono text-sm tracking-widest text-muted-foreground uppercase">Hot Deals</h3>
            {radar.hotDeals.map(deal => (
              <Link key={deal.id} href={`/deals/${deal.id}`} className="block border border-border bg-card p-4 rounded-sm hover:bg-muted/50 transition-colors">
                <div className="font-bold text-sm mb-1">{deal.name}</div>
                <div className="mono text-xs text-coral">M {deal.magnitude.toFixed(1)} • {deal.phase}</div>
              </Link>
            ))}
            {radar.hotDeals.length === 0 && (
              <div className="text-sm text-muted-foreground">No hot deals currently.</div>
            )}
          </div>
        </div>
      </div>
    </PageLayout>
  );
}
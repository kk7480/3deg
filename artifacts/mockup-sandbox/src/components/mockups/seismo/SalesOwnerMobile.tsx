import React from "react";
import { Seismograph } from "./_shared/Seismograph";
import { MagnitudeBadge } from "./_shared/MagnitudeBadge";
import { PhaseChip } from "./_shared/PhaseChip";
import "./_shared/tokens.css";

export function SalesOwnerMobile() {
  const deals = [
    { name: "Helios × Stratera", mag: 7.8, phase: 4 as const, segments: [{ phase: 4 as const, durationDays: 14, eventDensity: 0.2 }] },
    { name: "Acme Vault", mag: 7.2, phase: 5 as const, segments: [{ phase: 5 as const, durationDays: 5, eventDensity: 0.9 }] },
    { name: "Northwind Atlas", mag: 6.5, phase: 2 as const, segments: [{ phase: 2 as const, durationDays: 20, eventDensity: 0.05 }] },
    { name: "Quanta Helix", mag: 8.1, phase: 1 as const, segments: [{ phase: 1 as const, durationDays: 5, eventDensity: 0.95 }] },
  ];

  return (
    <div className="max-w-[390px] mx-auto min-h-screen bg-[var(--panel-bg)] text-[var(--text-main)] instrument-panel flex flex-col border-x border-[var(--panel-border)]">
      <header className="p-4 border-b border-[var(--panel-border)] bg-[var(--panel-elev)]">
        <div className="flex justify-between items-center mb-4">
          <div className="mono font-bold text-lg">M. OKONKWO</div>
          <MagnitudeBadge magnitude={8.2} size="sm" />
        </div>
        <div className="flex bg-[var(--panel-surface)] rounded p-1 text-center">
          <div className="flex-1 py-1 text-xs mono bg-[var(--panel-muted)] rounded-sm">Q3</div>
          <div className="flex-1 py-1 text-xs mono text-[var(--text-muted)]">Q4</div>
          <div className="flex-1 py-1 text-xs mono text-[var(--text-muted)]">YTD</div>
        </div>
      </header>

      <div className="flex-1 overflow-auto p-4 space-y-4">
        {deals.map((deal, i) => (
          <div key={i} className="border border-[var(--panel-border)] bg-[var(--panel-surface)]/50 rounded-sm overflow-hidden p-4">
             <div className="flex justify-between items-start mb-3">
               <div className="font-semibold text-[15px] truncate">{deal.name}</div>
               <PhaseChip phase={deal.phase} />
             </div>
             <div className="h-16 opacity-80">
               <Seismograph
                  mode="sparkline"
                  magnitude={deal.mag}
                  segments={deal.segments}
                  seed={i * 20}
                  width="100%"
                  height="100%"
               />
             </div>
          </div>
        ))}
      </div>
      
      {/* Mobile nav bar */}
      <nav className="h-16 border-t border-[var(--panel-border)] bg-[var(--panel-elev)] flex items-center justify-around px-4">
         <div className="text-[var(--text-main)]">Book</div>
         <div className="text-[var(--text-muted)]">Radar</div>
         <div className="text-[var(--text-muted)]">Tools</div>
      </nav>
    </div>
  );
}

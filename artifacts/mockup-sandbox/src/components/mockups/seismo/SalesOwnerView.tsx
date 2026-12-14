import React from "react";
import { Seismograph } from "./_shared/Seismograph";
import { MagnitudeBadge } from "./_shared/MagnitudeBadge";
import { PhaseChip } from "./_shared/PhaseChip";
import "./_shared/tokens.css";

export function SalesOwnerView() {
  const deals = [
    { name: "Helios × Stratera", account: "Stratera Holdings", value: "$14.2M", mag: 7.8, phase: 4 as const, segments: [
      { phase: 1 as const, durationDays: 10, eventDensity: 0.9 },
      { phase: 2 as const, durationDays: 30, eventDensity: 0.1 },
      { phase: 3 as const, durationDays: 45, eventDensity: 0.7 },
      { phase: 4 as const, durationDays: 14, eventDensity: 0.2 },
    ]},
    { name: "Acme Vault Expansion", account: "Acme Corp", value: "$8.4M", mag: 7.2, phase: 5 as const, segments: [
      { phase: 3 as const, durationDays: 20, eventDensity: 0.8 },
      { phase: 4 as const, durationDays: 10, eventDensity: 0.4 },
      { phase: 5 as const, durationDays: 5, eventDensity: 0.95 },
    ]},
    { name: "Northwind Atlas Core", account: "Northwind", value: "$4.1M", mag: 6.5, phase: 2 as const, segments: [
      { phase: 1 as const, durationDays: 7, eventDensity: 0.8 },
      { phase: 2 as const, durationDays: 40, eventDensity: 0.05 },
    ]},
    { name: "Quanta Helix Pilot", account: "Quanta", value: "$22.0M", mag: 8.1, phase: 1 as const, segments: [
      { phase: 1 as const, durationDays: 5, eventDensity: 0.95 },
    ]},
    { name: "Riverstone Mesh", account: "Riverstone", value: "$3.2M", mag: 6.0, phase: 3 as const, segments: [
      { phase: 1 as const, durationDays: 14, eventDensity: 0.7 },
      { phase: 2 as const, durationDays: 21, eventDensity: 0.1 },
      { phase: 3 as const, durationDays: 10, eventDensity: 0.8 },
    ]},
  ];

  return (
    <div className="min-h-screen bg-[var(--panel-bg)] text-[var(--text-main)] instrument-panel flex flex-col">
      <header className="h-16 border-b border-[var(--panel-border)] flex items-center justify-between px-6 shrink-0 bg-[var(--panel-bg)] z-10">
        <div className="flex items-center gap-4">
          <svg width="24" height="24" viewBox="0 0 100 100" fill="none">
            <rect width="100" height="100" rx="8" fill="var(--panel-surface)" />
            <path d="M 20 50 L 35 50 L 45 20 L 60 80 L 70 50 L 80 50" stroke="#FF8F8F" strokeWidth="6" strokeLinejoin="round" fill="none" />
          </svg>
          <div className="mono font-bold tracking-tight text-lg text-[var(--text-muted)]">HELIOS / <span className="text-[var(--text-main)]">MAYA OKONKWO</span></div>
        </div>
        <div className="flex items-center bg-[var(--panel-surface)] border border-[var(--panel-border)] rounded p-1">
          {["Q1", "Q2", "Q3", "Q4", "YTD"].map((q) => (
            <button key={q} className={`px-4 py-1 text-sm mono font-medium rounded-sm ${q === "Q3" ? "bg-[var(--panel-muted)] text-[var(--text-main)]" : "text-[var(--text-muted)] hover:text-[var(--text-main)]"}`}>
              {q}
            </button>
          ))}
        </div>
      </header>

      <div className="p-8 border-b border-[var(--panel-border)] bg-[var(--panel-elev)] flex items-end justify-between">
        <div>
          <h1 className="text-3xl font-bold mb-2 tracking-tight">Active Book of Business</h1>
          <p className="text-[var(--text-muted)] text-sm max-w-xl">5 tectonic events currently being tracked in Q3. Major friction detected on Stratera Holdings.</p>
        </div>
        <MagnitudeBadge magnitude={8.2} label="Total Book Peak Magnitude" size="lg" />
      </div>

      <div className="flex-1 overflow-auto p-8 relative">
        {/* Shared time axis background guides */}
        <div className="absolute inset-y-8 left-[350px] right-8 flex justify-between pointer-events-none opacity-20">
           <div className="w-px bg-[var(--text-muted)]"></div>
           <div className="w-px bg-[var(--text-muted)]"></div>
           <div className="w-px bg-[var(--text-muted)]"></div>
           <div className="w-px bg-[var(--text-muted)]"></div>
           <div className="w-px bg-[var(--coral)] border-l border-dashed border-[var(--coral)] opacity-50"></div>
        </div>

        <div className="space-y-4">
          {deals.map((deal, i) => (
            <div key={i} className="flex h-28 border border-[var(--panel-border)] bg-[var(--panel-surface)]/50 rounded-sm overflow-hidden hover:bg-[var(--panel-surface)] transition-colors cursor-pointer group">
              <div className="w-[350px] p-4 flex flex-col justify-center border-r border-[var(--panel-border)] shrink-0 bg-[var(--panel-bg)]">
                <div className="flex justify-between items-start mb-2">
                  <h3 className="font-semibold text-[15px] truncate pr-2 group-hover:text-[var(--text-main)] transition-colors">{deal.name}</h3>
                  <span className="mono text-sm text-[var(--text-muted)] shrink-0">{deal.value}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="mono font-bold text-xs" style={{ color: `var(--${deal.phase === 1 ? 'coral' : deal.phase === 2 ? 'lilac' : deal.phase === 3 ? 'sky' : deal.phase === 4 ? 'lilac' : 'butter'})`}}>
                    M {deal.mag.toFixed(1)}
                  </span>
                  <PhaseChip phase={deal.phase} />
                </div>
              </div>
              <div className="flex-1 relative flex items-center pr-8">
                {/* We scale the segments to fit a 90-day window visually */}
                <div className="w-full flex justify-end">
                   <div style={{ width: `${Math.min(100, deal.segments.reduce((a,b)=>a+b.durationDays,0))}%` }} className="h-full">
                     <Seismograph
                        mode="sparkline"
                        magnitude={deal.mag}
                        segments={deal.segments}
                        seed={i * 10}
                        width="100%"
                        height="80px"
                     />
                   </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

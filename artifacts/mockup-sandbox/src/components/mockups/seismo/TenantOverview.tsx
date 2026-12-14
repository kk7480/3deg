import React from "react";
import { Seismograph } from "./_shared/Seismograph";
import { MagnitudeBadge } from "./_shared/MagnitudeBadge";
import "./_shared/tokens.css";

export function TenantOverview() {
  const aggregateSegments = [
    { phase: 3 as const, durationDays: 30, eventDensity: 0.6 },
    { phase: 2 as const, durationDays: 15, eventDensity: 0.2 },
    { phase: 1 as const, durationDays: 10, eventDensity: 0.9 },
    { phase: 4 as const, durationDays: 25, eventDensity: 0.4 },
    { phase: 5 as const, durationDays: 10, eventDensity: 0.95 },
  ];

  const markers = [
    { day: 15, label: "M 6.5 S-Wave" },
    { day: 40, label: "12-day flatline across Acme" },
    { day: 65, label: "M 8.1 Shock" },
    { day: 85, label: "M 8.0 Mega-Deal closed Q2-W7" },
  ];

  const owners = [
    { name: "Maya Okonkwo", mag: 8.2 },
    { name: "Daniel Park", mag: 7.5 },
    { name: "Priya Raman", mag: 6.8 },
    { name: "Theo Castellanos", mag: 6.5 },
    { name: "Jin-Sun Lee", mag: 6.1 },
    { name: "Marcus Webb", mag: 5.8 },
    { name: "Sara Bell", mag: 5.2 },
    { name: "Eli Fischer", mag: 4.5 },
  ];

  return (
    <div className="min-h-screen bg-[var(--panel-bg)] text-[var(--text-main)] instrument-panel flex flex-col">
      {/* Top Bar */}
      <header className="h-16 border-b border-[var(--panel-border)] flex items-center justify-between px-6 shrink-0">
        <div className="flex items-center gap-4">
          <svg width="24" height="24" viewBox="0 0 100 100" fill="none">
            <rect width="100" height="100" rx="8" fill="var(--panel-surface)" />
            <path d="M 20 50 L 35 50 L 45 20 L 60 80 L 70 50 L 80 50" stroke="#FF8F8F" strokeWidth="6" strokeLinejoin="round" fill="none" />
          </svg>
          <div className="mono font-bold tracking-tight text-lg">HELIOS INDUSTRIES</div>
        </div>
        <div className="flex items-center bg-[var(--panel-surface)] border border-[var(--panel-border)] rounded p-1">
          {["Q1", "Q2", "Q3", "Q4", "YTD"].map((q) => (
            <button key={q} className={`px-4 py-1 text-sm mono font-medium rounded-sm ${q === "YTD" ? "bg-[var(--panel-muted)] text-[var(--text-main)]" : "text-[var(--text-muted)] hover:text-[var(--text-main)]"}`}>
              {q}
            </button>
          ))}
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* Left Sidebar - Roster */}
        <aside className="w-72 border-r border-[var(--panel-border)] flex flex-col bg-[var(--panel-surface)]/50">
          <div className="p-4 border-b border-[var(--panel-border)]">
            <div className="mono text-xs text-[var(--text-muted)] tracking-widest uppercase mb-1">Sales Roster</div>
            <div className="text-2xl font-semibold tracking-tight">8 Active Owners</div>
          </div>
          <div className="flex-1 overflow-y-auto">
            {owners.map((owner, i) => (
              <div key={owner.name} className="px-4 py-3 border-b border-[var(--panel-border)]/50 flex items-center justify-between hover:bg-[var(--panel-border)]/30 cursor-pointer">
                <span className="font-medium text-[15px]">{owner.name}</span>
                <span className="mono text-sm text-[var(--coral)]">M {owner.mag.toFixed(1)}</span>
              </div>
            ))}
          </div>
        </aside>

        {/* Main Area */}
        <main className="flex-1 flex flex-col">
          <div className="p-6 border-b border-[var(--panel-border)]">
            <h1 className="text-2xl font-semibold mb-2">YTD Tectonic Rollup</h1>
            <p className="text-[var(--text-muted)] text-sm max-w-2xl">Aggregate reading of all seismic activity across the entire Helios Industries book of business.</p>
          </div>
          
          <div className="flex-1 p-6 relative">
             <div className="absolute inset-6 border border-[var(--panel-border)] bg-[var(--panel-elev)] rounded-lg overflow-hidden">
               <Seismograph
                  mode="hero"
                  magnitude={8.5}
                  segments={aggregateSegments}
                  markers={markers}
                  seed={42}
                  nowCursorDay={80}
               />
               <div className="absolute top-6 left-6">
                 <MagnitudeBadge magnitude={8.8} label="YTD Aggregate Peak" size="lg" />
               </div>
             </div>
          </div>
        </main>

        {/* Right Sidebar - Feed */}
        <aside className="w-80 border-l border-[var(--panel-border)] flex flex-col bg-[var(--panel-surface)]/50">
          <div className="p-4 border-b border-[var(--panel-border)]">
            <div className="mono text-xs text-[var(--text-muted)] tracking-widest uppercase mb-1">Recent Shocks</div>
            <div className="text-sm">Live Activity Feed</div>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-6">
            <div className="space-y-1">
              <div className="flex justify-between items-baseline">
                <span className="mono text-xs text-[var(--text-muted)]">Just Now</span>
                <span className="mono text-[10px] text-[var(--coral)] border border-[var(--coral)] px-1 rounded-sm">PHASE 1</span>
              </div>
              <div className="font-medium text-sm">Quanta Helix executive intro</div>
              <div className="text-xs text-[var(--text-muted)]">Maya Okonkwo triggered a new Phase 1 shock.</div>
            </div>
            
            <div className="space-y-1">
              <div className="flex justify-between items-baseline">
                <span className="mono text-xs text-[var(--text-muted)]">2 hrs ago</span>
                <span className="mono text-[10px] text-[var(--butter)] border border-[var(--butter)] px-1 rounded-sm">PHASE 5</span>
              </div>
              <div className="font-medium text-sm">Acme Vault signatures complete</div>
              <div className="text-xs text-[var(--text-muted)]">Aftershocks hitting Customer Success queue.</div>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between items-baseline">
                <span className="mono text-xs text-[var(--text-muted)]">Yesterday</span>
                <span className="mono text-[10px] text-[var(--lilac)] border border-[var(--lilac)] px-1 rounded-sm">PHASE 4</span>
              </div>
              <div className="font-medium text-sm">Helios × Stratera redlines</div>
              <div className="text-xs text-[var(--text-muted)]">Legal deadlock entered day 14. Silent crisis.</div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

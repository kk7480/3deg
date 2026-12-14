import React from "react";
import { Seismograph } from "./_shared/Seismograph";
import { MagnitudeBadge } from "./_shared/MagnitudeBadge";
import "./_shared/tokens.css";

export function DealDetailMobile() {
  return (
    <div className="max-w-[390px] mx-auto min-h-screen bg-[var(--panel-bg)] text-[var(--text-main)] instrument-panel flex flex-col border-x border-[var(--panel-border)]">
      <header className="p-4 border-b border-[var(--panel-border)] flex items-center justify-between">
        <span className="mono text-[var(--text-muted)] text-sm">←</span>
        <div className="mono font-bold text-sm truncate px-4">HELIOS × STRATERA</div>
        <span className="w-4"></span>
      </header>

      <div className="border-b border-[var(--panel-border)] bg-[var(--panel-elev)] p-4 flex flex-col">
        <div className="flex justify-between items-start mb-6">
           <div>
             <h1 className="text-2xl font-bold tracking-tight mb-1">$14.2M</h1>
             <div className="text-[var(--text-muted)] text-xs">Target: Jan 1</div>
           </div>
           <MagnitudeBadge magnitude={7.8} size="sm" />
        </div>
        <div className="h-40 relative -mx-4 border-y border-[var(--panel-border)]/50 bg-[var(--panel-bg)]">
          <Seismograph
            mode="hero"
            magnitude={7.8}
            segments={[
              { phase: 3 as const, durationDays: 30, eventDensity: 0.7 },
              { phase: 4 as const, durationDays: 20, eventDensity: 0.2 },
            ]}
            nowCursorDay={40}
            seed={55}
            width="100%"
            height="100%"
          />
        </div>
        <div className="mt-4 flex justify-between items-center text-xs">
          <span className="text-[var(--text-muted)]">Phase 4: Silent Crisis</span>
          <span className="text-[var(--lilac)] mono font-bold">ACTIVE</span>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-4 space-y-6">
        <div>
          <h2 className="mono text-[var(--text-muted)] tracking-widest uppercase text-xs mb-3">Tectonic Log</h2>
          <div className="space-y-4">
             <div className="border-l-2 border-[var(--lilac)] pl-3">
               <div className="text-xs text-[var(--text-muted)] mb-1">Today • Dana Wexler</div>
               <div className="text-sm font-medium">Procurement flagged Net-90</div>
             </div>
             <div className="border-l-2 border-[var(--panel-muted)] pl-3">
               <div className="text-xs text-[var(--text-muted)] mb-1">Oct 10 • System</div>
               <div className="text-sm">Legal deadlock Day 14</div>
             </div>
          </div>
        </div>
        
        <div>
          <h2 className="mono text-[var(--text-muted)] tracking-widest uppercase text-xs mb-3">Seismic Tools</h2>
          <button className="w-full bg-[var(--panel-surface)] border border-[var(--panel-border)] p-3 text-left rounded-sm mb-2 font-medium text-sm text-[var(--sky)]">Map Fault Lines →</button>
          <button className="w-full bg-[var(--panel-surface)] border border-[var(--panel-border)] p-3 text-left rounded-sm font-medium text-sm text-[var(--coral)]">Match Executives →</button>
        </div>
      </div>
    </div>
  );
}

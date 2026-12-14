import React from "react";
import { Seismograph } from "./_shared/Seismograph";
import "./_shared/tokens.css";

export function FaultLineMap() {
  const pairs = [
    { ourTitle: "CEO", ourName: "Jordan Vega", theirTitle: "CEO / Board", theirName: "TBD", status: "unmatched", mag: 2 },
    { ourTitle: "CFO / Legal GC", ourName: "Sara Bell", theirTitle: "CFO / Procurement", theirName: "Karim Aldarwish", status: "active", mag: 6 },
    { ourTitle: "VP Engineering", ourName: "Eli Fischer", theirTitle: "CTO / InfoSec", theirName: "Hiroshi Tanaka", status: "active", mag: 5 },
    { ourTitle: "Account Exec", ourName: "Maya Okonkwo", theirTitle: "Executive Champion", theirName: "Joel Mbeki", status: "strong", mag: 8 },
  ];

  return (
    <div className="min-h-screen bg-[var(--panel-bg)] text-[var(--text-main)] instrument-panel flex flex-col items-center">
      {/* Hero Waveform */}
      <div className="w-full bg-[var(--panel-elev)] border-b border-[var(--panel-border)] p-8 shrink-0 flex flex-col relative overflow-hidden">
         <div className="max-w-5xl mx-auto w-full mb-4 z-10 relative">
            <h1 className="text-3xl font-bold tracking-tight">The Fault-Line Map</h1>
            <p className="text-[var(--text-muted)] mt-2">Helios × Stratera • M 7.8 • Phase 4 Silent Crisis</p>
         </div>
         <div className="max-w-5xl mx-auto w-full h-[200px] relative">
            <Seismograph
              mode="hero"
              magnitude={7.8}
              segments={[
                 { phase: 1, durationDays: 14, eventDensity: 0.9 },
                 { phase: 2, durationDays: 45, eventDensity: 0.05 },
                 { phase: 3, durationDays: 30, eventDensity: 0.7 },
                 { phase: 4, durationDays: 20, eventDensity: 0.2 },
              ]}
              nowCursorDay={109}
              seed={55}
            />
         </div>
      </div>

      <div className="w-full max-w-5xl p-12 flex-1">
        <header className="mb-12 text-center">
          <p className="text-[var(--text-muted)] max-w-2xl mx-auto">Org-chart multi-threading matrix. Single-threaded deals die during silent periods. Map internal resources against the corresponding executive level to stabilize the plates. Epicenter of misalignment: CFO ↔ Procurement.</p>
        </header>

        <div className="relative">
          {/* Header Row */}
          <div className="flex justify-between mb-8">
            <div className="w-64 text-center">
              <h2 className="mono text-xl tracking-widest text-[var(--text-muted)] uppercase border-b border-[var(--panel-border)] pb-2">OUR TEAM</h2>
            </div>
            <div className="w-64 text-center">
              <h2 className="mono text-xl tracking-widest text-[var(--text-muted)] uppercase border-b border-[var(--panel-border)] pb-2">THEIR TEAM</h2>
            </div>
          </div>

          {/* Matrix Rows */}
          <div className="space-y-12 relative z-10">
            {pairs.map((pair, i) => (
              <div key={i} className="flex justify-between items-center relative group">
                
                {/* Connector Line / Sparkline */}
                <div className="absolute left-64 right-64 h-12 flex items-center justify-center z-0 opacity-80 group-hover:opacity-100 transition-opacity">
                   <div className="w-full h-full relative flex items-center justify-center">
                      <Seismograph
                        mode="sparkline"
                        magnitude={pair.status === 'unmatched' ? 1 : pair.mag}
                        segments={[{ phase: pair.status === 'unmatched' ? 2 : pair.status === 'strong' ? 5 : 3, durationDays: 30, eventDensity: pair.status === 'unmatched' ? 0.0 : 0.8 }]}
                        seed={i + 10}
                      />
                      {pair.status === 'unmatched' && (
                        <div className="absolute bg-[var(--panel-bg)] px-2 mono text-[10px] text-[var(--text-muted)] border border-[var(--panel-border)] rounded-sm top-1/2 -translate-y-1/2">LOCKED PLATE</div>
                      )}
                   </div>
                </div>

                {/* Left Card */}
                <div className={`w-64 p-4 rounded-sm border ${pair.status === 'unmatched' ? 'border-[var(--panel-border)] bg-[var(--panel-elev)]' : 'border-[var(--panel-muted)] bg-[var(--panel-surface)]'} relative z-10`}>
                   <div className="text-[var(--text-muted)] text-sm mb-1">{pair.ourTitle}</div>
                   <div className="font-bold text-lg">{pair.ourName}</div>
                </div>

                {/* Right Card */}
                <div className={`w-64 p-4 rounded-sm border ${pair.status === 'unmatched' ? 'border-[var(--coral)] bg-[var(--coral)]/5' : 'border-[var(--panel-muted)] bg-[var(--panel-surface)]'} relative z-10`}>
                   <div className="text-[var(--text-muted)] text-sm mb-1">{pair.theirTitle}</div>
                   <div className={`font-bold text-lg ${pair.theirName === 'TBD' ? 'text-[var(--coral)]' : ''}`}>{pair.theirName}</div>
                </div>

              </div>
            ))}
          </div>

        </div>
        
        <div className="mt-16 text-center">
           <button className="bg-white text-black px-6 py-3 mono text-sm font-bold uppercase tracking-widest hover:bg-gray-200 transition-colors">
             Trigger Executive Match
           </button>
        </div>
      </div>
    </div>
  );
}

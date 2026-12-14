import React from "react";
import { Seismograph } from "./_shared/Seismograph";
import { MagnitudeBadge } from "./_shared/MagnitudeBadge";
import { PhaseChip } from "./_shared/PhaseChip";
import "./_shared/tokens.css";

export function DealDetail() {
  const segments = [
    { phase: 1 as const, durationDays: 14, eventDensity: 0.9 },
    { phase: 2 as const, durationDays: 45, eventDensity: 0.05 },
    { phase: 3 as const, durationDays: 30, eventDensity: 0.7 },
    { phase: 4 as const, durationDays: 20, eventDensity: 0.2 },
    { phase: 5 as const, durationDays: 15, eventDensity: 0.95 },
  ];

  const markers = [
    { day: 5, label: "Exec Alignment" },
    { day: 14, label: "NDAs Signed" },
    { day: 59, label: "PoC Requested" },
    { day: 89, label: "Redlines Begin" },
  ];

  const log = [
    { date: "Oct 12", time: "14:20", event: "Procurement flagged Net-90 clause", author: "Dana Wexler", phase: 4 },
    { date: "Oct 10", time: "09:00", event: "Legal deadlock entered Day 14", author: "System", phase: 4 },
    { date: "Oct 01", time: "16:45", event: "Security Architecture Assessment passed", author: "Hiroshi Tanaka", phase: 3 },
    { date: "Sep 22", time: "11:30", event: "War room technical alignment", author: "Eli Fischer", phase: 3 },
    { date: "Aug 15", time: "08:00", event: "Epicenter: Stratera CFO escalated to board", author: "System", phase: 2 },
  ];

  return (
    <div className="min-h-screen bg-[var(--panel-bg)] text-[var(--text-main)] instrument-panel flex flex-col">
      <header className="h-16 border-b border-[var(--panel-border)] flex items-center px-6 shrink-0 bg-[var(--panel-bg)] z-10 gap-4">
         <span className="mono text-[var(--text-muted)] text-sm uppercase tracking-widest cursor-pointer hover:text-[var(--text-main)]">← Back to Book</span>
         <div className="w-px h-6 bg-[var(--panel-border)]"></div>
         <div className="mono font-bold tracking-tight text-lg text-[var(--text-main)]">HELIOS × STRATERA HOLDINGS</div>
         <div className="ml-auto flex items-center gap-4">
           <span className="mono text-[var(--lilac)] font-medium text-sm">CURRENT PHASE: SILENT CRISIS</span>
         </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* Main Content */}
        <main className="flex-1 flex flex-col overflow-y-auto">
          {/* Hero Seismograph */}
          <div className="h-[400px] border-b border-[var(--panel-border)] bg-[var(--panel-elev)] relative p-6 flex flex-col">
            <div className="flex justify-between items-start mb-4 shrink-0 relative z-10">
               <div>
                 <h1 className="text-4xl font-bold tracking-tight mb-2">$14,200,000</h1>
                 <div className="text-[var(--text-muted)] text-sm max-w-xl">Target Close: Jan 1 • Owner: Maya Okonkwo</div>
               </div>
               <MagnitudeBadge magnitude={7.8} label="Major Deal" size="lg" />
            </div>
            <div className="flex-1 relative mt-4">
              <Seismograph
                mode="hero"
                magnitude={7.8}
                segments={segments}
                markers={markers}
                nowCursorDay={109}
                seed={55}
              />
              <div className="absolute right-0 top-0 bottom-8 w-[15%] bg-gradient-to-l from-[var(--panel-elev)] to-transparent pointer-events-none opacity-80" />
            </div>
          </div>

          <div className="flex flex-1">
            {/* Toolkit Quick Actions */}
            <div className="w-1/2 p-8 border-r border-[var(--panel-border)]">
               <h2 className="mono text-[var(--text-muted)] tracking-widest uppercase text-xs mb-6">Deploy Seismic Tool Kit</h2>
               <div className="grid grid-cols-2 gap-4">
                 {[
                   { name: "Fault-Line Map", desc: "Align executive matrix" },
                   { name: "Exec Matching", desc: "CEO-to-CEO leverage" },
                   { name: "Pressure Release", desc: "Concession trading" },
                   { name: "Mutual Action Plan", desc: "Shared roadmap" }
                 ].map(tool => (
                   <button key={tool.name} className="p-4 border border-[var(--panel-border)] bg-[var(--panel-surface)] hover:bg-[var(--panel-muted)] text-left transition-colors rounded-sm group">
                      <div className="font-semibold text-sm mb-1 group-hover:text-[var(--text-main)] text-gray-200">{tool.name}</div>
                      <div className="text-xs text-[var(--text-muted)]">{tool.desc}</div>
                   </button>
                 ))}
               </div>

               <h2 className="mono text-[var(--text-muted)] tracking-widest uppercase text-xs mb-6 mt-10">Knowledge Graph Nodes</h2>
               <div className="border border-[var(--panel-border)] bg-[var(--panel-surface)] rounded-sm p-4">
                  <div className="flex justify-between items-center mb-4">
                    <span className="text-sm font-medium">9 Active Stakeholders</span>
                    <button className="text-xs text-[var(--text-muted)] hover:text-[var(--text-main)] underline">View Graph</button>
                  </div>
                  <div className="flex -space-x-3">
                    {["KA", "DW", "HT", "RP", "JM", "MO", "EF", "SB", "JV"].map((init, i) => (
                      <div key={i} className="w-10 h-10 rounded-full bg-[var(--panel-muted)] border-2 border-[var(--panel-bg)] flex items-center justify-center text-xs font-mono font-bold">
                        {init}
                      </div>
                    ))}
                  </div>
               </div>
            </div>

            {/* Tectonic Action Log */}
            <div className="w-1/2 flex flex-col bg-[var(--panel-elev)]">
               <div className="p-6 border-b border-[var(--panel-border)] bg-[var(--panel-bg)] shrink-0">
                 <h2 className="mono text-[var(--text-muted)] tracking-widest uppercase text-xs">Tectonic Action Log</h2>
               </div>
               <div className="flex-1 overflow-y-auto p-6 space-y-6">
                 {log.map((entry, i) => (
                   <div key={i} className="relative pl-6 border-l border-[var(--panel-border)]">
                      <div className="absolute w-3 h-3 rounded-full bg-[var(--panel-elev)] border-2 -left-[6.5px] top-1" style={{ borderColor: `var(--${entry.phase === 4 ? 'lilac' : entry.phase === 3 ? 'sky' : entry.phase === 2 ? 'butter' : 'muted'})` }}></div>
                      <div className="flex items-baseline justify-between mb-1">
                        <span className="mono text-xs text-[var(--text-muted)]">{entry.date} • {entry.time}</span>
                        <span className="mono text-[10px] text-[var(--text-muted)]">{entry.author}</span>
                      </div>
                      <div className="text-sm font-medium">{entry.event}</div>
                   </div>
                 ))}
                 <div className="relative pl-6 border-l border-dashed border-[var(--panel-border)] opacity-50">
                    <div className="text-xs italic text-[var(--text-muted)] pb-8 pt-2">Phase 1 Initial Shock (Aug 01)</div>
                 </div>
               </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

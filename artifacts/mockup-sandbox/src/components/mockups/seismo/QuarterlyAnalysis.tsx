import React from "react";
import { Seismograph } from "./_shared/Seismograph";
import "./_shared/tokens.css";

export function QuarterlyAnalysis() {
  const quarters = [
    { label: "Q1", mag: 6.2, segments: [{ phase: 1 as const, durationDays: 90, eventDensity: 0.4 }] },
    { label: "Q2", mag: 8.5, segments: [{ phase: 3 as const, durationDays: 30, eventDensity: 0.8 }, { phase: 5 as const, durationDays: 60, eventDensity: 0.9 }] },
    { label: "Q3", mag: 7.8, segments: [{ phase: 2 as const, durationDays: 45, eventDensity: 0.1 }, { phase: 4 as const, durationDays: 45, eventDensity: 0.3 }] },
    { label: "Q4", mag: 5.0, segments: [{ phase: 1 as const, durationDays: 90, eventDensity: 0.2 }] },
  ];

  return (
    <div className="min-h-screen bg-[var(--panel-bg)] text-[var(--text-main)] instrument-panel flex flex-col">
      <header className="h-16 border-b border-[var(--panel-border)] flex items-center justify-between px-6 shrink-0 bg-[var(--panel-bg)] z-10">
        <div className="flex items-center gap-4">
          <div className="mono font-bold tracking-tight text-lg">QUARTERLY ANALYSIS</div>
        </div>
        <div className="flex items-center bg-[var(--panel-surface)] border border-[var(--panel-border)] rounded-sm p-1">
          {["Q1", "Q2", "Q3", "Q4", "YTD"].map((q) => (
            <button key={q} className={`px-4 py-1 text-sm mono font-medium rounded-sm ${q === "YTD" ? "bg-[var(--panel-muted)] text-[var(--text-main)]" : "text-[var(--text-muted)] hover:text-[var(--text-main)]"}`}>
              {q}
            </button>
          ))}
        </div>
      </header>

      <div className="flex-1 overflow-auto p-8">
        <div className="max-w-6xl mx-auto space-y-12">
          
          {/* YTD Hero */}
          <div className="border border-[var(--panel-border)] bg-[var(--panel-elev)] rounded-sm p-8">
            <div className="flex justify-between items-baseline mb-6">
                <h2 className="text-2xl font-bold">YTD Seismic Aggregate</h2>
                <div className="mono text-xs text-[var(--text-muted)] uppercase tracking-widest">YTD epicenter: Q2 mega-deal closure</div>
            </div>
            <div className="h-48 relative border border-[var(--panel-border)] bg-[var(--panel-bg)] rounded-sm p-4">
               <Seismograph
                 mode="hero"
                 magnitude={8.8}
                 segments={[
                   { phase: 1 as const, durationDays: 30, eventDensity: 0.6 },
                   { phase: 3 as const, durationDays: 40, eventDensity: 0.8 },
                   { phase: 5 as const, durationDays: 20, eventDensity: 0.95 },
                   { phase: 2 as const, durationDays: 40, eventDensity: 0.1 },
                   { phase: 4 as const, durationDays: 50, eventDensity: 0.3 }
                 ]}
                 nowCursorDay={140}
                 seed={101}
                 width="100%"
                 height="100%"
               />
            </div>
            
            <div className="grid grid-cols-4 gap-4 mt-8 pt-8 border-t border-[var(--panel-border)]">
               {quarters.map((q, i) => (
                 <div key={i} className="bg-[var(--panel-surface)] border border-[var(--panel-border)] p-4 rounded-sm flex flex-col">
                   <div className="flex justify-between items-center mb-4">
                     <span className="mono text-sm text-[var(--text-muted)]">{q.label}</span>
                     <span className="mono font-bold text-xs" style={{ color: q.mag >= 8 ? 'var(--coral)' : q.mag >= 7 ? 'var(--sky)' : 'var(--butter)' }}>M {q.mag.toFixed(1)}</span>
                   </div>
                   {/* Horizontal time strip per quarter using sparkline as the primary visual progress */}
                   <div className="h-16 w-full bg-[var(--panel-bg)] border border-[var(--panel-border)] rounded-sm relative overflow-hidden">
                      <Seismograph
                        mode="sparkline"
                        magnitude={q.mag}
                        segments={q.segments}
                        seed={i}
                        width="100%"
                        height="100%"
                      />
                   </div>
                 </div>
               ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-8">
            {/* Richter Scale View */}
            <div className="border border-[var(--panel-border)] bg-[var(--panel-elev)] rounded-sm p-8">
               <h3 className="mono text-xs text-[var(--text-muted)] tracking-widest uppercase mb-6">Vertical Richter Distribution</h3>
               <div className="flex flex-col border border-[var(--panel-border)] bg-[var(--panel-bg)] rounded-sm py-4">
                  {[
                      { mag: "M 8-9", deals: ["Stratera", "Acme Corp", "Initech"], color: "var(--coral)", val: 8.5 },
                      { mag: "M 6-7", deals: ["GlobalNet", "DataSys", "Synergy", "Apex"], color: "var(--sky)", val: 6.5 },
                      { mag: "M 4-5", deals: ["Nexus", "Vanguard", "Horizon"], color: "var(--butter)", val: 4.5 },
                      { mag: "M 1-3", deals: ["Pinnacle", "Summit", "Vertex", "Meridian", "Zenith"], color: "var(--lilac)", val: 2.0 },
                  ].map((row, i) => (
                      <div key={i} className="flex min-h-[80px] border-b border-[var(--panel-border)] last:border-0 relative">
                          <div className="w-24 shrink-0 flex items-center justify-center border-r border-[var(--panel-border)] mono text-sm font-bold" style={{ color: row.color }}>
                              {row.mag}
                          </div>
                          <div className="flex-1 p-4 flex flex-wrap gap-4 items-center">
                              {row.deals.map((deal, j) => (
                                  <div key={j} className="flex flex-col gap-1">
                                      <span className="mono text-[10px] text-[var(--text-muted)]">{deal}</span>
                                      <div className="w-24 h-6 bg-[var(--panel-surface)] border border-[var(--panel-muted)] rounded-sm">
                                          <Seismograph
                                            mode="sparkline"
                                            magnitude={row.val}
                                            segments={[{ phase: row.val > 7 ? 5 : 3, durationDays: 30, eventDensity: row.val / 10 }]}
                                            seed={i * 10 + j}
                                            width="100%"
                                            height="100%"
                                          />
                                      </div>
                                  </div>
                              ))}
                          </div>
                      </div>
                  ))}
               </div>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}

import React from "react";
import { Seismograph } from "./_shared/Seismograph";
import "./_shared/tokens.css";

export function SeismicToolKit() {
  const tools = [
    {
      id: "01",
      title: "The Fault-Line Map",
      desc: "Org-chart multi-threading",
      summary: "Single-threaded deals die during silent periods. Map internal resources against their execs.",
      action: "Map the Fault Lines",
      effectSegments: [{ phase: 4, durationDays: 10, eventDensity: 0.1 }, { phase: 3, durationDays: 10, eventDensity: 0.8 }]
    },
    {
      id: "02",
      title: "Executive Matching",
      desc: "CEO-to-CEO leverage",
      summary: "Deploy your C-suite to break a deadlock when a lower-level stakeholder blocks progress.",
      action: "Draft Exec Brief",
      effectSegments: [{ phase: 2, durationDays: 10, eventDensity: 0.0 }, { phase: 5, durationDays: 5, eventDensity: 1.0 }]
    },
    {
      id: "03",
      title: "Valued Pressure Release",
      desc: "Concession matrix",
      summary: "Never give away a concession for free. Demand equal value: 3-year term or upfront billing.",
      action: "Configure Matrix",
      effectSegments: [{ phase: 4, durationDays: 15, eventDensity: 0.4 }, { phase: 5, durationDays: 10, eventDensity: 0.9 }]
    },
    {
      id: "04",
      title: "Mutual Action Plan",
      desc: "Shared seismic roadmap",
      summary: "Shift conversation to the launch date. Make their internal stakeholders accountable.",
      action: "Generate MAP",
      effectSegments: [{ phase: 2, durationDays: 5, eventDensity: 0.1 }, { phase: 3, durationDays: 15, eventDensity: 0.5 }]
    }
  ];

  return (
    <div className="min-h-screen bg-[var(--panel-bg)] text-[var(--text-main)] instrument-panel p-12">
      <div className="max-w-6xl mx-auto">
        
        <header className="mb-12">
           <div className="mono text-[var(--text-muted)] tracking-widest uppercase text-sm mb-2">Deal Action Console</div>
           <h1 className="text-3xl font-bold tracking-tight mb-2">Seismic Tool Kit</h1>
           <p className="text-[var(--text-muted)]">When a deal flatlines or hits a legal wall, deploy these tools to force a tectonic shift. Strike at the epicenter of friction.</p>
        </header>

        <div className="grid grid-cols-2 gap-8">
          {tools.map((tool) => (
            <div key={tool.id} className="border border-[var(--panel-border)] bg-[var(--panel-elev)] rounded-sm flex flex-col group hover:border-[var(--panel-muted)] transition-colors overflow-hidden">
              {/* Prominent Card-Mode Seismograph */}
              <div className="h-[140px] w-full border-b border-[var(--panel-border)] bg-[var(--panel-bg)] relative p-4 shrink-0">
                  <div className="absolute top-2 left-4 mono text-[10px] text-[var(--text-muted)] z-10 tracking-widest uppercase">IMPACT PROJECTION</div>
                  <Seismograph
                    mode="card"
                    magnitude={8}
                    segments={tool.effectSegments as any}
                    width="100%"
                    height="100%"
                    seed={parseInt(tool.id) * 10}
                  />
              </div>

              <div className="p-6 flex-1 bg-[var(--panel-surface)]">
                <div className="flex justify-between items-start mb-2">
                  <h3 className="text-xl font-bold group-hover:text-[var(--sky)] transition-colors">{tool.title}</h3>
                  <div className="mono text-[var(--text-muted)] text-sm font-bold">{tool.id}</div>
                </div>
                <div className="mono text-xs text-[var(--sky)] uppercase tracking-widest mb-4">{tool.desc}</div>
                <p className="text-[var(--text-muted)] text-sm leading-relaxed">{tool.summary}</p>
              </div>
              <div className="p-4 border-t border-[var(--panel-border)] bg-[var(--panel-elev)] mt-auto">
                <button className="w-full flex items-center justify-between text-sm mono font-bold uppercase tracking-widest text-[var(--text-main)] hover:text-[var(--sky)] transition-colors">
                  <span>{tool.action}</span>
                  <span>→</span>
                </button>
              </div>
            </div>
          ))}
        </div>

      </div>
    </div>
  );
}

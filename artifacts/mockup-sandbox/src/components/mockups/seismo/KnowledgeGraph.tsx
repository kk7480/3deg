import React from "react";
import { Seismograph } from "./_shared/Seismograph";
import "./_shared/tokens.css";

export function KnowledgeGraph() {
  return (
    <div className="min-h-screen bg-[var(--panel-bg)] text-[var(--text-main)] instrument-panel flex flex-col">
      <header className="h-16 border-b border-[var(--panel-border)] flex items-center px-6 shrink-0 bg-[var(--panel-bg)] z-10 justify-between">
         <div className="flex items-center gap-4">
           <div className="mono font-bold tracking-tight text-lg">KNOWLEDGE GRAPH</div>
           <span className="px-2 py-0.5 bg-[var(--panel-muted)] text-xs mono rounded-sm text-[var(--text-muted)]">HELIOS × STRATERA</span>
         </div>
         <div className="mono text-xs text-[var(--text-muted)]">Every node here is an epicenter that contributes to the waveform above.</div>
      </header>

      {/* Load-bearing Top Strip Seismograph */}
      <div className="h-[200px] w-full border-b border-[var(--panel-border)] bg-[var(--panel-elev)] p-6 shrink-0">
         <div className="max-w-6xl mx-auto w-full h-full relative">
            <Seismograph
              mode="hero"
              magnitude={7.8}
              segments={[
                  { phase: 1, durationDays: 14, eventDensity: 0.9 }, 
                  { phase: 2, durationDays: 45, eventDensity: 0.05 }, 
                  { phase: 3, durationDays: 30, eventDensity: 0.7 }, 
                  { phase: 4, durationDays: 20, eventDensity: 0.2 }
              ]}
              markers={[
                  { day: 50, label: "Node Event: Dana Wexler Friction" }
              ]}
              width="100%"
              height="100%"
              nowCursorDay={109}
              seed={22}
            />
         </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar */}
        <aside className="w-80 border-r border-[var(--panel-border)] bg-[var(--panel-bg)] flex flex-col">
          <div className="p-6 border-b border-[var(--panel-border)]">
            <h2 className="text-lg font-semibold mb-2">Relational Data</h2>
            <p className="text-sm text-[var(--text-muted)]">Your contacts live in the graph that powers the primary seismograph.</p>
          </div>
          
          <div className="p-6 flex-1 space-y-6">
            <div>
              <h3 className="mono text-xs text-[var(--text-muted)] tracking-widest uppercase mb-3">Filter Nodes</h3>
              <div className="space-y-2">
                {[
                  { label: "Accounts", color: "#FFFFFF" },
                  { label: "Deals", color: "var(--coral)" },
                  { label: "People (Theirs)", color: "var(--sky)" },
                  { label: "People (Ours)", color: "var(--butter)" },
                  { label: "Artifacts", color: "var(--lilac)" },
                ].map(f => (
                  <label key={f.label} className="flex items-center gap-3 text-sm cursor-pointer group">
                    <input type="checkbox" defaultChecked className="hidden" />
                    <div className="w-4 h-4 rounded-sm border border-[var(--panel-border)] bg-[var(--panel-surface)] flex items-center justify-center group-hover:border-gray-400">
                      <div className="w-2 h-2 rounded-sm" style={{ backgroundColor: f.color }}></div>
                    </div>
                    {f.label}
                  </label>
                ))}
              </div>
            </div>

            <div className="border-t border-[var(--panel-border)] pt-6">
              <h3 className="mono text-xs text-[var(--text-muted)] tracking-widest uppercase mb-3">Selected Node</h3>
              <div className="bg-[var(--panel-surface)] border border-[var(--panel-border)] p-4 rounded-sm">
                 <div className="font-bold mb-1 text-[var(--lilac)]">Dana Wexler</div>
                 <div className="text-sm text-[var(--text-muted)] mb-4">General Counsel • Stratera</div>
                 <div className="space-y-2 text-xs">
                   <div className="flex justify-between border-b border-[var(--panel-border)] pb-1">
                     <span className="text-[var(--text-muted)]">Connected to</span>
                     <span>4 nodes</span>
                   </div>
                   <div className="flex justify-between border-b border-[var(--panel-border)] pb-1">
                     <span className="text-[var(--text-muted)]">Sentiment</span>
                     <span className="text-[var(--lilac)] font-bold">Friction Point</span>
                   </div>
                   <div className="flex justify-between pb-1">
                     <span className="text-[var(--text-muted)]">Last touch</span>
                     <span>Oct 12</span>
                   </div>
                 </div>
              </div>
            </div>
          </div>
        </aside>

        {/* Graph Area */}
        <main className="flex-1 bg-[var(--panel-surface)] relative overflow-hidden flex items-center justify-center shadow-inner">
          {/* Decorative background grid */}
          <div className="absolute inset-0 opacity-[0.03]" style={{ backgroundImage: 'linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)', backgroundSize: '40px 40px' }}></div>
          
          <svg className="w-full h-full relative z-10" viewBox="0 0 800 600">
            {/* Edges */}
            <g stroke="var(--panel-muted)" strokeWidth="1.5" fill="none">
              <path d="M 400 300 L 250 200" />
              <path d="M 400 300 L 250 400" />
              <path d="M 400 300 L 550 200" />
              <path d="M 400 300 L 550 400" />
              
              <path d="M 550 200 L 650 150" />
              <path d="M 550 200 L 650 250" />
              <path d="M 550 400 L 650 350" stroke="var(--lilac)" strokeDasharray="4 4" />
              <path d="M 550 400 L 650 450" />

              <path d="M 250 200 L 150 150" />
              <path d="M 250 400 L 150 450" />
            </g>

            {/* Nodes */}
            <g>
              {/* Account */}
              <circle cx="400" cy="300" r="30" fill="var(--panel-bg)" stroke="var(--text-main)" strokeWidth="2" />
              <text x="400" y="345" textAnchor="middle" fill="#FFFFFF" fontSize="12" className="mono">Stratera</text>

              {/* Deal */}
              <circle cx="550" cy="200" r="20" fill="var(--panel-bg)" stroke="var(--coral)" strokeWidth="2" />
              <text x="550" y="235" textAnchor="middle" fill="var(--coral)" fontSize="10" className="mono">H × S Deal</text>

              <circle cx="250" cy="200" r="20" fill="var(--panel-bg)" stroke="var(--coral)" strokeWidth="2" />
              <text x="250" y="235" textAnchor="middle" fill="var(--coral)" fontSize="10" className="mono">Q3 Renewal</text>

              {/* People (Theirs) */}
              <circle cx="650" cy="150" r="15" fill="var(--panel-bg)" stroke="var(--sky)" strokeWidth="2" />
              <text x="650" y="145" textAnchor="middle" fill="var(--sky)" fontSize="10" className="mono">K. Aldarwish</text>

              <circle cx="650" cy="250" r="15" fill="var(--panel-bg)" stroke="var(--sky)" strokeWidth="2" />
              <text x="650" y="245" textAnchor="middle" fill="var(--sky)" fontSize="10" className="mono">J. Mbeki</text>

              <circle cx="650" cy="350" r="15" fill="var(--lilac)" fillOpacity="0.2" stroke="var(--lilac)" strokeWidth="3" />
              <text x="650" y="345" textAnchor="middle" fill="var(--lilac)" fontSize="10" className="mono font-bold">D. Wexler</text>
              <circle cx="650" cy="350" r="25" fill="none" stroke="var(--lilac)" strokeWidth="1" strokeDasharray="2 2">
                <animateTransform attributeName="transform" type="rotate" from="0 650 350" to="360 650 350" dur="10s" repeatCount="indefinite"/>
              </circle>

              <circle cx="650" cy="450" r="15" fill="var(--panel-bg)" stroke="var(--sky)" strokeWidth="2" />
              <text x="650" y="445" textAnchor="middle" fill="var(--sky)" fontSize="10" className="mono">H. Tanaka</text>

              {/* People (Ours) */}
              <circle cx="150" cy="150" r="15" fill="var(--panel-bg)" stroke="var(--butter)" strokeWidth="2" />
              <text x="150" y="145" textAnchor="middle" fill="var(--butter)" fontSize="10" className="mono">M. Okonkwo</text>

              <circle cx="150" cy="450" r="15" fill="var(--panel-bg)" stroke="var(--butter)" strokeWidth="2" />
              <text x="150" y="445" textAnchor="middle" fill="var(--butter)" fontSize="10" className="mono">E. Fischer</text>
            </g>

            {/* Edge labels */}
            <g fill="var(--text-muted)" fontSize="9" className="mono" textAnchor="middle">
              <rect x="580" y="365" width="40" height="14" fill="var(--panel-bg)" rx="2" stroke="var(--panel-border)" strokeWidth="1" />
              <text x="600" y="375">BLOCKS</text>
            </g>
          </svg>
        </main>
      </div>
    </div>
  );
}

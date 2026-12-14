import React from "react";
import { Seismograph } from "./_shared/Seismograph";
import "./_shared/tokens.css";

export function MutualActionPlan() {
  return (
    <div className="min-h-screen bg-[var(--panel-bg)] text-[var(--text-main)] instrument-panel font-sans flex flex-col">
      <header className="h-16 border-b border-[var(--panel-border)] flex items-center px-6 justify-between bg-[var(--panel-bg)] shrink-0">
         <div className="flex items-center gap-3">
           <div className="mono font-bold tracking-tight text-lg">MUTUAL ACTION PLAN</div>
           <span className="mono text-xs border border-[var(--panel-border)] px-2 py-0.5 rounded-sm bg-[var(--panel-surface)]">Helios × Stratera</span>
         </div>
         <div className="flex items-center gap-4">
           <div className="text-sm font-medium text-[var(--text-muted)]">Target Go-Live: <span className="mono font-bold text-[var(--coral)]">JAN 1</span></div>
           <div className="mono text-xs text-[var(--text-muted)]">42 Days Remaining</div>
         </div>
      </header>

      <div className="flex-1 overflow-auto p-8 relative flex flex-col">
        <div className="max-w-6xl mx-auto w-full bg-[var(--panel-surface)] border border-[var(--panel-border)] shadow-xl min-h-[800px] flex flex-col rounded-sm overflow-hidden">
          
          <div className="p-12 border-b border-[var(--panel-border)] bg-[var(--panel-elev)]">
            <h1 className="text-4xl font-serif font-bold mb-4 tracking-tight">Deployment Roadmap</h1>
            <p className="text-[var(--text-muted)] leading-relaxed max-w-2xl">Shared execution plan to guarantee successful rollout by Q1. All dependencies and redlines must be cleared according to this timeline to secure engineering resources.</p>
          </div>

          {/* Forward-looking seismograph as dominant element */}
          <div className="bg-[var(--panel-bg)] border-b border-[var(--panel-border)] relative overflow-hidden flex-1 min-h-[300px] p-8">
             <div className="absolute top-4 left-4 mono text-xs text-[var(--text-muted)] z-10 tracking-widest uppercase">Projected Seismic Tension Timeline</div>
             <Seismograph
               mode="hero"
               magnitude={8.0}
               segments={[
                 { phase: 4, durationDays: 14, eventDensity: 0.3 }, // current silent crisis
                 { phase: 3, durationDays: 10, eventDensity: 0.7 }, // final tech review
                 { phase: 5, durationDays: 18, eventDensity: 0.95 } // close and aftershocks
               ]}
               markers={[
                 { day: 5, label: "Client Legal Review" },
                 { day: 15, label: "Architecture Sign-off" },
                 { day: 25, label: "Epicenter event: contract signature, Jan 1" }
               ]}
               nowCursorDay={10}
               seed={99}
               width="100%"
               height="100%"
             />
          </div>

          <div className="p-12 bg-[var(--panel-elev)] flex-1">
            <div className="space-y-8 relative">
              <div className="absolute left-[20px] top-4 bottom-0 w-px bg-[var(--panel-border)]"></div>

              {/* Milestones */}
              <div className="relative pl-12">
                <div className="absolute left-[16px] top-1.5 w-2 h-2 rounded-full bg-[var(--lilac)] border-2 border-[var(--panel-elev)] shadow-[0_0_0_2px_var(--panel-border)]"></div>
                <div className="mono text-xs text-[var(--text-muted)] mb-1">OCT 15 • STRATERA LEGAL</div>
                <div className="font-bold text-lg mb-1">Client Legal Review Complete</div>
                <div className="text-[var(--text-muted)] text-sm">Dana Wexler to finalize liability language. Deadlock breaker deployed.</div>
              </div>

              <div className="relative pl-12">
                <div className="absolute left-[16px] top-1.5 w-2 h-2 rounded-full bg-[var(--sky)] border-2 border-[var(--panel-elev)] shadow-[0_0_0_2px_var(--panel-border)]"></div>
                <div className="mono text-xs text-[var(--text-muted)] mb-1">OCT 22 • HELIOS ENG</div>
                <div className="font-bold text-lg mb-1">Architecture Sign-off</div>
                <div className="text-[var(--text-muted)] text-sm">Eli Fischer to commit Q4 engineering pods based on signed SOW.</div>
              </div>

              <div className="relative pl-12">
                <div className="absolute left-[16px] top-1.5 w-2 h-2 rounded-full bg-[var(--butter)] border-2 border-[var(--panel-elev)] shadow-[0_0_0_2px_var(--panel-border)]"></div>
                <div className="mono text-xs text-[var(--text-muted)] mb-1">NOV 01 • STRATERA BOARD</div>
                <div className="font-bold text-lg mb-1">Epicenter event: contract signature, Jan 1</div>
                <div className="text-[var(--text-muted)] text-sm bg-[#1A1814] p-3 border-l-2 border-[var(--butter)] mt-2">
                  Draft comment (Maya): Ensure Joel has the business case PDF prepped for the CFO.
                </div>
              </div>

              <div className="relative pl-12 opacity-50">
                <div className="absolute left-[16px] top-1.5 w-2 h-2 rounded-full bg-[var(--panel-muted)] border-2 border-[var(--panel-elev)]"></div>
                <div className="mono text-xs text-[var(--text-muted)] mb-1">JAN 01 • JOINT TEAMS</div>
                <div className="font-bold text-lg mb-1">Go-Live</div>
              </div>

            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

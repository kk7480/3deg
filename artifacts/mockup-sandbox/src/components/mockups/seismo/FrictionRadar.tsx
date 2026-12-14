import React from "react";
import { Seismograph } from "./_shared/Seismograph";
import "./_shared/tokens.css";

export function FrictionRadar() {
  return (
    <div className="min-h-screen bg-[var(--panel-bg)] text-[var(--text-main)] instrument-panel flex flex-col">
      <header className="p-8 border-b border-[var(--panel-border)] bg-[var(--panel-elev)] flex flex-col shrink-0">
        <div className="max-w-6xl mx-auto w-full">
            <h1 className="text-3xl font-bold tracking-tight mb-2">Friction Radar</h1>
            <p className="text-[var(--text-muted)] text-sm mb-6">Scanning for tectonic anomalies across all active accounts. Epicenter of current deal friction detected.</p>
            
            <div className="h-[250px] relative bg-[var(--panel-bg)] border border-[var(--panel-border)] rounded-sm p-4">
              <Seismograph
                mode="hero"
                magnitude={8.2}
                segments={[
                   { phase: 1, durationDays: 10, eventDensity: 0.8 },
                   { phase: 2, durationDays: 30, eventDensity: 0.1 },
                   { phase: 3, durationDays: 20, eventDensity: 0.6 },
                   { phase: 4, durationDays: 40, eventDensity: 0.2 },
                ]}
                markers={[
                  { day: 15, label: "Sudden Trough (Ghost)" },
                  { day: 35, label: "Jagged Spike (Saboteur)" },
                  { day: 75, label: "Flat Plateau (Wall)" }
                ]}
                nowCursorDay={80}
                seed={77}
              />
            </div>
        </div>
      </header>

      <div className="flex flex-1 p-8 overflow-hidden max-w-6xl mx-auto w-full gap-8">
        {/* Radar Visualization - Secondary */}
        <div className="relative w-[300px] h-[300px] shrink-0 flex items-center justify-center border border-[var(--panel-border)] rounded-full self-start mt-8 bg-[var(--panel-elev)]">
          {/* Concentric rings */}
          <div className="absolute inset-0 rounded-full flex items-center justify-center">
            <div className="w-[200px] h-[200px] border border-[var(--panel-border)] rounded-full flex items-center justify-center">
              <div className="w-[100px] h-[100px] border border-[var(--panel-border)] rounded-full flex items-center justify-center bg-[var(--panel-surface)]">
                <div className="w-2 h-2 bg-white rounded-full"></div>
              </div>
            </div>
          </div>
          
          {/* Radar Sweep */}
          <div className="absolute inset-0 rounded-full overflow-hidden pointer-events-none">
            <div className="w-1/2 h-1/2 origin-bottom-right bg-gradient-to-tr from-[var(--sky)]/20 to-transparent animate-[spin_4s_linear_infinite]"></div>
          </div>

          {/* Dots */}
          <div className="absolute top-[30%] left-[20%] w-4 h-4 bg-[var(--coral)] rounded-full shadow-[0_0_15px_var(--coral)] border-2 border-[var(--panel-bg)]"></div>
          <div className="absolute top-[60%] left-[70%] w-4 h-4 bg-[var(--lilac)] rounded-full shadow-[0_0_15px_var(--lilac)] border-2 border-[var(--panel-bg)]"></div>
          <div className="absolute top-[20%] left-[60%] w-3 h-3 bg-[var(--butter)] rounded-full shadow-[0_0_10px_var(--butter)] border-2 border-[var(--panel-bg)]"></div>
          
          <div className="absolute -left-4 top-[25%] mono text-[10px] text-[var(--coral)]">Stratera<br/>CTO</div>
          <div className="absolute right-0 top-[65%] mono text-[10px] text-[var(--lilac)]">Acme<br/>Legal</div>
        </div>

        {/* Categories */}
        <div className="flex-1 grid grid-cols-3 gap-6">
          <div className="border border-[var(--coral)]/30 bg-[var(--panel-surface)] p-6 rounded-sm relative overflow-hidden flex flex-col">
            <div className="absolute top-0 left-0 w-full h-1 bg-[var(--coral)]"></div>
            <h3 className="text-lg font-bold mb-1">1. The Saboteur</h3>
            <p className="text-xs text-[var(--text-muted)] mb-6 h-12">Cynical questions, skips meetings, defends legacy systems. Epicenter of technical friction.</p>
            
            <div className="space-y-4 mt-auto">
              <div>
                <div className="mono text-[10px] text-[var(--text-muted)] mb-1">ACKNOWLEDGE</div>
                <div className="text-xs border-l-2 border-[var(--panel-muted)] pl-3 italic text-gray-300">"Your team's deep understanding of this architecture is obvious..."</div>
              </div>
              <div>
                <div className="mono text-[10px] text-[var(--text-muted)] mb-1">BREAK</div>
                <div className="text-xs border-l-2 border-[var(--coral)] pl-3">Turn the saboteur into the architect. Give them active role.</div>
              </div>
            </div>
          </div>

          <div className="border border-[var(--butter)]/30 bg-[var(--panel-surface)] p-6 rounded-sm relative overflow-hidden flex flex-col">
            <div className="absolute top-0 left-0 w-full h-1 bg-[var(--butter)]"></div>
            <h3 className="text-lg font-bold mb-1">2. The Silent Ghost</h3>
            <p className="text-xs text-[var(--text-muted)] mb-6 h-12">Champion stops texting, formal emails, reschedules by 15 days.</p>
            
            <div className="space-y-4 mt-auto">
              <div>
                <div className="mono text-[10px] text-[var(--text-muted)] mb-1">ACKNOWLEDGE</div>
                <div className="text-xs border-l-2 border-[var(--panel-muted)] pl-3 italic text-gray-300">"Usually when a project slows down, budget is scrutinized..."</div>
              </div>
              <div>
                <div className="mono text-[10px] text-[var(--text-muted)] mb-1">BREAK</div>
                <div className="text-xs border-l-2 border-[var(--butter)] pl-3">Equip champion with "Business Case PDF" for their CFO.</div>
              </div>
            </div>
          </div>

          <div className="border border-[var(--lilac)]/30 bg-[var(--panel-surface)] p-6 rounded-sm relative overflow-hidden flex flex-col">
            <div className="absolute top-0 left-0 w-full h-1 bg-[var(--lilac)]"></div>
            <h3 className="text-lg font-bold mb-1">3. Bureaucratic Wall</h3>
            <p className="text-xs text-[var(--text-muted)] mb-6 h-12">Procurement risk assessments, legal rewrite of standard IP.</p>
            
            <div className="space-y-4 mt-auto">
              <div>
                <div className="mono text-[10px] text-[var(--text-muted)] mb-1">ACKNOWLEDGE</div>
                <div className="text-xs border-l-2 border-[var(--panel-muted)] pl-3 italic text-gray-300">"It is your legal team's job to protect from enterprise risk..."</div>
              </div>
              <div>
                <div className="mono text-[10px] text-[var(--text-muted)] mb-1">BREAK</div>
                <div className="text-xs border-l-2 border-[var(--lilac)] pl-3">The "Give-to-Get" Deadline. Tie resolution to massive event.</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

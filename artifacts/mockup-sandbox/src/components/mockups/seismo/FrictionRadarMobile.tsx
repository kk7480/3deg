import React from "react";
import { Seismograph } from "./_shared/Seismograph";
import "./_shared/tokens.css";

export function FrictionRadarMobile() {
  return (
    <div className="max-w-[390px] mx-auto min-h-screen bg-[var(--panel-bg)] text-[var(--text-main)] instrument-panel flex flex-col border-x border-[var(--panel-border)] overflow-hidden">
      <header className="p-4 border-b border-[var(--panel-border)] text-center shrink-0">
        <div className="mono font-bold text-lg">FRICTION RADAR</div>
      </header>

      {/* Hero Waveform */}
      <div className="h-[220px] bg-[var(--panel-elev)] border-b border-[var(--panel-border)] p-4 flex flex-col justify-end relative shrink-0">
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
                { day: 15, label: "Ghost" },
                { day: 35, label: "Saboteur" },
                { day: 75, label: "Wall" }
            ]}
            nowCursorDay={80}
            seed={77}
          />
      </div>

      <div className="flex-1 flex flex-col p-4 bg-[var(--panel-bg)] overflow-y-auto">
        {/* Radar dial */}
        <div className="h-[120px] flex items-center justify-center relative mb-6 shrink-0">
            <div className="w-[100px] h-[100px] rounded-full border border-[var(--panel-border)] flex items-center justify-center bg-[var(--panel-elev)]">
                <div className="w-[50px] h-[50px] border border-[var(--panel-border)] rounded-full bg-[var(--panel-surface)]"></div>
            </div>
            <div className="absolute top-1 w-[100px] h-[100px] rounded-full overflow-hidden pointer-events-none">
                <div className="w-1/2 h-1/2 origin-bottom-right bg-gradient-to-tr from-[var(--coral)]/30 to-transparent animate-[spin_4s_linear_infinite]"></div>
            </div>
            <div className="absolute top-[30px] left-[150px] w-3 h-3 bg-[var(--coral)] rounded-full shadow-[0_0_10px_var(--coral)] border-2 border-[var(--panel-bg)]"></div>
        </div>

        {/* Swipeable Card */}
        <div className="flex-1 relative pb-6">
            <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-[var(--coral)] text-black mono text-[10px] px-3 py-1 font-bold rounded-sm uppercase tracking-widest shadow-lg z-10">
                THREAT DETECTED
            </div>
            
            <div className="h-full border border-[var(--coral)]/30 bg-[var(--panel-surface)] p-5 rounded-sm relative flex flex-col pt-8">
                <div className="absolute top-0 left-0 w-full h-1 bg-[var(--coral)]"></div>
                <h3 className="text-xl font-bold mb-1">1. The Saboteur</h3>
                <p className="text-xs text-[var(--text-muted)] mb-6">Stratera CTO (Hiroshi Tanaka) is defending homegrown legacy system.</p>
                
                <div className="space-y-4 flex-1">
                    <div>
                        <div className="mono text-[10px] text-[var(--text-muted)] mb-1">ACKNOWLEDGE</div>
                        <div className="text-xs border-l-2 border-[var(--panel-muted)] pl-3 italic text-gray-300">"Your team's deep understanding is obvious."</div>
                    </div>
                    <div>
                        <div className="mono text-[10px] text-[var(--text-muted)] mb-1">BREAK</div>
                        <div className="text-xs border-l-2 border-[var(--coral)] pl-3">Turn saboteur into architect. Epicenter of technical delay.</div>
                    </div>
                </div>
                
                <button className="w-full mt-6 bg-[var(--coral)]/10 text-[var(--coral)] border border-[var(--coral)]/30 py-3 rounded-sm text-sm font-bold mono uppercase tracking-widest shrink-0">
                    Deploy Toolkit
                </button>
            </div>
        </div>
      </div>
    </div>
  );
}

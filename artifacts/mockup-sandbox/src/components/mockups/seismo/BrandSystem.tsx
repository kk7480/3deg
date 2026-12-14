import React from "react";
import { Seismograph } from "./_shared/Seismograph";
import { MagnitudeBadge } from "./_shared/MagnitudeBadge";
import { PhaseChip } from "./_shared/PhaseChip";
import "./_shared/tokens.css";

export function BrandSystem() {
  const sampleSegments: any[] = [
    { phase: 1, durationDays: 14, eventDensity: 0.9 },
    { phase: 2, durationDays: 30, eventDensity: 0.1 },
    { phase: 3, durationDays: 45, eventDensity: 0.7 },
    { phase: 4, durationDays: 21, eventDensity: 0.3 },
    { phase: 5, durationDays: 14, eventDensity: 0.95 },
  ];

  return (
    <div className="min-h-screen bg-[var(--panel-bg)] text-[var(--text-main)] p-12 instrument-panel">
      <div className="max-w-6xl mx-auto space-y-16">
        
        {/* Header */}
        <div className="border-b border-[var(--panel-border)] pb-8 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <svg width="40" height="40" viewBox="0 0 100 100" fill="none">
              <rect width="100" height="100" rx="8" fill="var(--panel-surface)" />
              <path d="M 20 50 L 35 50 L 45 20 L 60 80 L 70 50 L 80 50" stroke="#FF8F8F" strokeWidth="6" strokeLinejoin="round" fill="none" />
            </svg>
            <h1 className="text-4xl mono font-bold tracking-tighter">SEISMO</h1>
          </div>
          <div className="mono text-[var(--text-muted)] text-sm uppercase tracking-widest">
            Brand & Design System
          </div>
        </div>

        {/* Colors */}
        <section>
          <h2 className="text-xl mono mb-6 text-[var(--text-muted)] uppercase tracking-widest border-b border-[var(--panel-border)] pb-2 inline-block">Color Tokens</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            <div className="space-y-3">
              <div className="h-24 rounded bg-[var(--coral)] shadow-[0_0_20px_rgba(255,143,143,0.15)] flex items-end p-3">
                <span className="text-[var(--panel-bg)] mono font-bold">--coral</span>
              </div>
              <div className="text-sm text-[var(--text-muted)]">High-magnitude, Phase 1, Current shocks</div>
            </div>
            <div className="space-y-3">
              <div className="h-24 rounded bg-[var(--butter)] shadow-[0_0_20px_rgba(255,241,203,0.15)] flex items-end p-3">
                <span className="text-[var(--panel-bg)] mono font-bold">--butter</span>
              </div>
              <div className="text-sm text-[var(--text-muted)]">Warm baseline, Phase 5 glow</div>
            </div>
            <div className="space-y-3">
              <div className="h-24 rounded bg-[var(--sky)] shadow-[0_0_20px_rgba(194,226,250,0.15)] flex items-end p-3">
                <span className="text-[var(--panel-bg)] mono font-bold">--sky</span>
              </div>
              <div className="text-sm text-[var(--text-muted)]">Calm, S-wave, Phase 3</div>
            </div>
            <div className="space-y-3">
              <div className="h-24 rounded bg-[var(--lilac)] shadow-[0_0_20px_rgba(183,163,227,0.15)] flex items-end p-3">
                <span className="text-[var(--panel-bg)] mono font-bold">--lilac</span>
              </div>
              <div className="text-sm text-[var(--text-muted)]">Silence, Phase 2, Phase 4</div>
            </div>
          </div>
        </section>

        {/* Typography */}
        <section>
          <h2 className="text-xl mono mb-6 text-[var(--text-muted)] uppercase tracking-widest border-b border-[var(--panel-border)] pb-2 inline-block">Typography</h2>
          <div className="grid md:grid-cols-2 gap-12">
            <div>
              <div className="text-[var(--text-muted)] mono text-xs mb-2">DISPLAY / DATA (MONO)</div>
              <div className="mono text-5xl font-bold mb-4 tracking-tighter">JetBrains Mono</div>
              <div className="mono text-lg text-[var(--text-muted)] leading-relaxed">
                M 8.2 • MEGA-DEAL • TECTONIC SHIFT<br/>
                ABCDEFGHIJKLMNOPQRSTUVWXYZ<br/>
                0123456789
              </div>
            </div>
            <div>
              <div className="text-[var(--text-muted)] mono text-xs mb-2">BODY / NARRATIVE (SANS)</div>
              <div className="font-sans text-5xl font-semibold mb-4 tracking-tight">Inter</div>
              <div className="font-sans text-lg text-[var(--text-muted)] leading-relaxed">
                The prospect sends over a 300-row Security Architecture Assessment. Your engineering and InfoSec teams are pulled into the war room.<br/>
                abcdefghijklmnopqrstuvwxyz<br/>
              </div>
            </div>
          </div>
        </section>

        {/* Components */}
        <section>
          <h2 className="text-xl mono mb-6 text-[var(--text-muted)] uppercase tracking-widest border-b border-[var(--panel-border)] pb-2 inline-block">Components</h2>
          
          <div className="space-y-12">
            <div className="space-y-4">
              <h3 className="mono text-[var(--text-muted)]">Badges & Chips</h3>
              <div className="flex flex-wrap items-center gap-6 p-6 bg-[var(--panel-surface)] border border-[var(--panel-border)] rounded">
                <MagnitudeBadge magnitude={8.2} label="Mega-Deal" size="lg" />
                <MagnitudeBadge magnitude={7.8} label="Major" size="md" />
                <MagnitudeBadge magnitude={4.1} label="Tremor" size="sm" />
                
                <div className="w-px h-8 bg-[var(--panel-border)] mx-4" />
                
                <PhaseChip phase={1} />
                <PhaseChip phase={2} />
                <PhaseChip phase={3} />
                <PhaseChip phase={4} />
                <PhaseChip phase={5} />
              </div>
            </div>

            <div className="space-y-4">
              <h3 className="mono text-[var(--text-muted)]">Seismograph (Sparkline Mode)</h3>
              <div className="p-6 bg-[var(--panel-surface)] border border-[var(--panel-border)] rounded flex items-center justify-between">
                <div>
                  <div className="font-medium text-lg">Acme Vault</div>
                  <div className="text-[var(--text-muted)] text-sm">Phase 2 • $8.4M</div>
                </div>
                <Seismograph 
                  mode="sparkline" 
                  magnitude={7.2} 
                  segments={[{ phase: 1, durationDays: 10, eventDensity: 0.8 }, { phase: 2, durationDays: 20, eventDensity: 0.1 }]} 
                />
              </div>
            </div>

            <div className="space-y-4">
              <h3 className="mono text-[var(--text-muted)]">Seismograph (Card Mode)</h3>
              <div className="p-6 bg-[var(--panel-surface)] border border-[var(--panel-border)] rounded">
                <Seismograph 
                  mode="card" 
                  magnitude={8.1} 
                  segments={sampleSegments}
                  markers={[{day: 14, label: "Demo"}, {day: 89, label: "Redlines"}]}
                />
              </div>
            </div>

            <div className="space-y-4">
              <h3 className="mono text-[var(--text-muted)]">Seismograph (Hero Mode)</h3>
              <div className="p-0 bg-[var(--panel-surface)] border border-[var(--panel-border)] rounded overflow-hidden">
                <Seismograph 
                  mode="hero" 
                  magnitude={7.8} 
                  segments={sampleSegments}
                  markers={[{day: 14, label: "Demo"}, {day: 89, label: "Redlines"}, {day: 110, label: "Close"}]}
                  nowCursorDay={100}
                />
              </div>
            </div>
          </div>
        </section>

      </div>
    </div>
  );
}

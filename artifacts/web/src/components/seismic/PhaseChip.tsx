import React from "react";

type Phase = 1 | 2 | 3 | 4 | 5 | "initial_shock" | "locked_plate" | "s_wave" | "silent_crisis" | "main_event" | "closed_won" | "closed_lost";

interface PhaseChipProps {
  phase: Phase;
  className?: string;
}

const mapPhaseToNumber = (phase: Phase): 1 | 2 | 3 | 4 | 5 => {
  if (typeof phase === "number") return phase as 1|2|3|4|5;
  switch (phase) {
    case "initial_shock": return 1;
    case "locked_plate": return 2;
    case "s_wave": return 3;
    case "silent_crisis": return 4;
    case "main_event": return 5;
    case "closed_won": return 5;
    case "closed_lost": return 4;
    default: return 3;
  }
};

const PHASE_INFO = {
  1: { label: "Initial Shock", colorVar: "hsl(var(--coral))" },
  2: { label: "Locked Plate", colorVar: "hsl(var(--lilac))" },
  3: { label: "S-Wave", colorVar: "hsl(var(--sky))" },
  4: { label: "Silent Crisis", colorVar: "hsl(var(--lilac))" },
  5: { label: "Main Event", colorVar: "hsl(var(--butter))" },
};

export function PhaseChip({ phase, className = "" }: PhaseChipProps) {
  const phaseNum = mapPhaseToNumber(phase);
  const info = PHASE_INFO[phaseNum];
  
  return (
    <div 
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm border border-opacity-30 bg-black/40 ${className}`}
      style={{ borderColor: info.colorVar }}
    >
      <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: info.colorVar }}></div>
      <span className="mono text-[10px] uppercase tracking-widest" style={{ color: info.colorVar }}>
        {info.label}
      </span>
    </div>
  );
}
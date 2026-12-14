import React from "react";
import "./tokens.css";

interface PhaseChipProps {
  phase: 1 | 2 | 3 | 4 | 5;
  className?: string;
}

const PHASE_INFO = {
  1: { label: "Initial Shock", colorVar: "var(--coral)" },
  2: { label: "Locked Plate", colorVar: "var(--lilac)" },
  3: { label: "S-Wave", colorVar: "var(--sky)" },
  4: { label: "Silent Crisis", colorVar: "var(--lilac)" },
  5: { label: "Main Event", colorVar: "var(--butter)" },
};

export function PhaseChip({ phase, className = "" }: PhaseChipProps) {
  const info = PHASE_INFO[phase];
  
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

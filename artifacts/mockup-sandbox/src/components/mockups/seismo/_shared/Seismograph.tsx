import React from "react";
import "./tokens.css";

type Phase = 1 | 2 | 3 | 4 | 5;

interface PhaseSegment {
  phase: Phase;
  durationDays: number;
  eventDensity: number; // 0.0 to 1.0
}

interface EventMarker {
  day: number;
  label: string;
}

interface SeismographProps {
  mode?: "sparkline" | "card" | "hero";
  segments: PhaseSegment[];
  magnitude: number;
  markers?: EventMarker[];
  nowCursorDay?: number;
  seed?: number;
  className?: string;
  width?: number | string;
  height?: number | string;
}

const PHASE_COLORS: Record<Phase, string> = {
  1: "var(--coral)",
  2: "var(--lilac)",
  3: "var(--sky)",
  4: "var(--lilac)",
  5: "var(--butter)",
};

const PHASE_NAMES: Record<Phase, string> = {
  1: "Initial Shock",
  2: "Locked Plate",
  3: "S-Wave",
  4: "Silent Crisis",
  5: "Main Event",
};

// Simple pseudo-random generator
function mulberry32(a: number) {
  return function () {
    var t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function Seismograph({
  mode = "card",
  segments,
  magnitude,
  markers = [],
  nowCursorDay,
  seed = 42,
  className = "",
  width = "100%",
  height = "100%",
}: SeismographProps) {
  const rand = mulberry32(seed);

  const totalDays = segments.reduce((acc, seg) => acc + seg.durationDays, 0);
  
  let w = 800;
  let h = 200;
  if (mode === "sparkline") {
    w = 200;
    h = 40;
  } else if (mode === "hero") {
    w = 1200;
    h = 320;
  }

  const centerY = h / 2;
  const pixelsPerDay = w / (totalDays || 1);

  // Generate trace points
  let currentDay = 0;
  let currentX = 0;
  const points: { x: number; y: number; color: string }[] = [];
  const phaseRegions: { xStart: number; xEnd: number; phase: Phase; color: string; label: string }[] = [];

  // Helper to get amplitude based on phase and magnitude
  const getAmplitude = (phase: Phase, density: number, mag: number, progress: number) => {
    const baseAmp = (mag / 10) * (h / 2) * 0.9; // max 90% of half-height
    switch (phase) {
      case 1: // Initial Shock: violent high-frequency
        return baseAmp * (0.5 + density * 0.5);
      case 2: // Locked Plate: flat line
        return baseAmp * 0.05;
      case 3: // S-Wave: sustained heavy rumble
        return baseAmp * 0.4 * (0.8 + density * 0.2);
      case 4: // Silent Crisis: irregular wobble
        return baseAmp * 0.15 * (rand() > 0.5 ? 1 : 0.5);
      case 5: // Main Event: off-the-charts settling
        const decay = Math.max(0, 1 - progress * 1.5); // settles near end
        return baseAmp * decay;
      default:
        return baseAmp * 0.1;
    }
  };

  segments.forEach((seg, i) => {
    const xStart = currentX;
    const ptsInSegment = Math.max(2, Math.floor(seg.durationDays * (mode === "sparkline" ? 1 : 4)));
    
    for (let p = 0; p <= ptsInSegment; p++) {
      const progress = p / ptsInSegment;
      const x = xStart + progress * (seg.durationDays * pixelsPerDay);
      
      const amp = getAmplitude(seg.phase, seg.eventDensity, magnitude, progress);
      // Randomly go up or down
      const sign = rand() > 0.5 ? 1 : -1;
      // Jitter
      const jitter = (rand() - 0.5) * amp * 0.2;
      
      let y = centerY;
      if (seg.phase !== 2 || rand() > 0.8) { // occasional tiny bump in phase 2
        y = centerY + (amp + jitter) * sign;
      }
      
      points.push({ x, y, color: PHASE_COLORS[seg.phase] });
    }
    
    const xEnd = currentX + seg.durationDays * pixelsPerDay;
    phaseRegions.push({
      xStart,
      xEnd,
      phase: seg.phase,
      color: PHASE_COLORS[seg.phase],
      label: PHASE_NAMES[seg.phase],
    });
    
    currentDay += seg.durationDays;
    currentX = xEnd;
  });

  // Group points by color to draw separate paths (SVG doesn't support gradient stroke nicely across many segments without complex defs)
  const paths = [];
  let currentPathStr = "";
  let currentColor = points[0]?.color;

  points.forEach((pt, i) => {
    if (i === 0) {
      currentPathStr = `M ${pt.x} ${pt.y}`;
    } else {
      // If color changes, end current path and start new one overlapping the last point
      if (pt.color !== currentColor) {
        paths.push({ d: currentPathStr, color: currentColor });
        currentPathStr = `M ${points[i-1].x} ${points[i-1].y} L ${pt.x} ${pt.y}`;
        currentColor = pt.color;
      } else {
        currentPathStr += ` L ${pt.x} ${pt.y}`;
      }
    }
  });
  if (currentPathStr) {
    paths.push({ d: currentPathStr, color: currentColor });
  }

  return (
    <div className={`relative overflow-hidden ${className}`} style={{ width, height, backgroundColor: 'transparent' }}>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        preserveAspectRatio="none"
        className="w-full h-full"
        style={{ display: "block" }}
      >
        {/* Phase Background Shading (only in hero mode) */}
        {mode === "hero" && phaseRegions.map((region, i) => (
          <rect
            key={i}
            x={region.xStart}
            y={0}
            width={region.xEnd - region.xStart}
            height={h}
            fill={region.color}
            opacity={0.03}
          />
        ))}

        {/* Center Line */}
        <line
          x1={0}
          y1={centerY}
          x2={w}
          y2={centerY}
          stroke="var(--panel-muted)"
          strokeWidth="1"
          strokeDasharray="4 4"
        />

        {/* The Waveform */}
        {paths.map((p, i) => (
          <path
            key={i}
            d={p.d}
            stroke={p.color}
            strokeWidth={mode === "sparkline" ? 1.5 : mode === "hero" ? 2.5 : 2}
            fill="none"
            vectorEffect="non-scaling-stroke"
            strokeLinejoin="round"
            strokeLinecap="round"
            style={{
              filter: `drop-shadow(0 0 ${mode === "sparkline" ? 2 : 6}px ${p.color}40)`
            }}
          />
        ))}

        {/* Event Markers */}
        {mode !== "sparkline" && markers.map((m, i) => {
          const x = m.day * pixelsPerDay;
          return (
            <g key={i} transform={`translate(${x}, 0)`}>
              <line y1={0} y2={h} stroke="var(--panel-muted)" strokeWidth="1" opacity="0.5" />
              <circle cx={0} cy={centerY} r={3} fill="var(--panel-surface)" stroke="var(--text-muted)" strokeWidth="1.5" />
              {mode === "hero" && (
                <text
                  x={5}
                  y={20 + (i % 3) * 15}
                  fill="var(--text-muted)"
                  fontSize="11"
                  className="mono uppercase tracking-wider"
                >
                  {m.label}
                </text>
              )}
            </g>
          );
        })}

        {/* Now Cursor */}
        {nowCursorDay !== undefined && (
          <g transform={`translate(${nowCursorDay * pixelsPerDay}, 0)`}>
            <line y1={0} y2={h} stroke="var(--text-main)" strokeWidth="1" strokeDasharray="2 2" opacity="0.7" />
            <polygon points="-4,0 4,0 0,6" fill="var(--text-main)" />
            <polygon points={`-4,${h} 4,${h} 0,${h-6}`} fill="var(--text-main)" />
          </g>
        )}

        {/* Phase Labels (bottom) */}
        {mode === "hero" && phaseRegions.map((region, i) => (
          <text
            key={`label-${i}`}
            x={region.xStart + 10}
            y={h - 15}
            fill={region.color}
            fontSize="12"
            opacity="0.8"
            className="mono tracking-widest uppercase font-bold"
          >
            {region.label}
          </text>
        ))}
      </svg>
    </div>
  );
}

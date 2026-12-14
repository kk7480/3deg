import React from "react";

interface MagnitudeBadgeProps {
  magnitude: number;
  label?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

export function MagnitudeBadge({ magnitude, label, size = "md", className = "" }: MagnitudeBadgeProps) {
  let colorVar = "hsl(var(--foreground))";
  if (magnitude >= 8.0) colorVar = "hsl(var(--coral))";
  else if (magnitude >= 6.0) colorVar = "hsl(var(--sky))";
  else if (magnitude >= 4.0) colorVar = "hsl(var(--butter))";
  else colorVar = "hsl(var(--lilac))";

  const sizeClasses = {
    sm: "px-2 py-0.5 text-xs",
    md: "px-3 py-1 text-sm",
    lg: "px-4 py-2 text-base",
  };

  return (
    <div 
      className={`inline-flex items-center gap-2 border border-opacity-20 rounded-sm bg-black/20 backdrop-blur-sm ${sizeClasses[size]} ${className}`}
      style={{ borderColor: colorVar }}
    >
      <span className="mono font-bold tracking-tight" style={{ color: colorVar }}>
        M {magnitude.toFixed(1)}
      </span>
      {label && (
        <>
          <span className="w-px h-3 bg-white/20"></span>
          <span className="mono text-white/70 uppercase tracking-widest text-[0.85em]">{label}</span>
        </>
      )}
    </div>
  );
}
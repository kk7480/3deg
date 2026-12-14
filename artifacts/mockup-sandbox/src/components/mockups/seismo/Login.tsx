import React from "react";
import { Seismograph } from "./_shared/Seismograph";
import "./_shared/tokens.css";

export function Login() {
  const bgSegments = [
    { phase: 1 as const, durationDays: 10, eventDensity: 0.8 },
    { phase: 2 as const, durationDays: 30, eventDensity: 0.1 },
    { phase: 3 as const, durationDays: 20, eventDensity: 0.6 },
    { phase: 4 as const, durationDays: 40, eventDensity: 0.2 },
  ];

  return (
    <div className="relative min-h-screen bg-[var(--panel-bg)] text-[var(--text-main)] overflow-hidden flex flex-col items-center justify-center font-sans instrument-panel">
      {/* Background ambient seismograph */}
      <div className="absolute inset-0 pointer-events-none flex flex-col justify-center">
        <Seismograph
          mode="hero"
          magnitude={9.0}
          segments={bgSegments}
          seed={123}
          width="120vw"
          height="100vh"
          className="-ml-[10vw] opacity-30"
        />
      </div>

      <div className="relative z-10 w-full max-w-md p-10 bg-[var(--panel-surface)]/90 backdrop-blur-md border border-[var(--panel-border)] rounded-sm shadow-2xl">
        <div className="flex flex-col items-center mb-10">
           <svg width="48" height="48" viewBox="0 0 100 100" fill="none" className="mb-4">
              <rect width="100" height="100" rx="8" fill="var(--panel-bg)" />
              <path d="M 20 50 L 35 50 L 45 20 L 60 80 L 70 50 L 80 50" stroke="#FF8F8F" strokeWidth="6" strokeLinejoin="round" fill="none" />
            </svg>
          <h1 className="text-3xl mono font-bold tracking-tighter">SEISMO</h1>
          <p className="text-[var(--text-muted)] mono text-xs uppercase tracking-widest mt-2 text-center">Observatory at the epicenter of every deal</p>
        </div>

        <div className="space-y-6">
          <div className="space-y-2">
            <label className="mono text-xs font-bold uppercase tracking-widest text-[var(--text-muted)] block">Tenant Subdomain</label>
            <input 
              type="text" 
              defaultValue="helios-industries"
              className="w-full bg-transparent border-b-2 border-[var(--panel-muted)] py-2 px-0 text-xl font-medium focus:outline-none focus:border-white transition-colors text-[var(--text-main)]"
            />
          </div>

          <div className="space-y-2">
            <label className="mono text-xs font-bold uppercase tracking-widest text-[var(--text-muted)] block">Sales Owner</label>
            <select className="w-full bg-transparent border-b-2 border-[var(--panel-muted)] py-2 px-0 text-xl font-medium focus:outline-none focus:border-white transition-colors appearance-none rounded-none cursor-pointer text-[var(--text-main)]">
              <option value="maya">Maya Okonkwo</option>
              <option value="daniel">Daniel Park</option>
              <option value="priya">Priya Raman</option>
              <option value="theo">Theo Castellanos</option>
              <option value="jin">Jin-Sun Lee</option>
            </select>
          </div>

          <button className="w-full mt-8 bg-white text-black mono uppercase tracking-widest py-4 font-bold text-sm hover:bg-gray-200 transition-colors flex items-center justify-center gap-3 group">
            Enter the Observatory
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="group-hover:translate-x-1 transition-transform">
              <path d="M5 12h14M12 5l7 7-7 7" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}

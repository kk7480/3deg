import React from "react";
import { Link } from "wouter";
import { Seismograph } from "@/components/seismic/Seismograph";

export default function Home() {
  const bgSegments = [
    { phase: 1 as const, durationDays: 10, eventDensity: 0.8 },
    { phase: 2 as const, durationDays: 30, eventDensity: 0.1 },
    { phase: 3 as const, durationDays: 20, eventDensity: 0.6 },
    { phase: 4 as const, durationDays: 40, eventDensity: 0.2 },
  ];

  return (
    <div className="relative min-h-screen bg-background text-foreground overflow-hidden flex flex-col items-center justify-center font-sans instrument-panel">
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

      <div className="relative z-10 w-full max-w-md p-10 bg-card/90 backdrop-blur-md border border-border rounded-sm shadow-2xl">
        <div className="flex flex-col items-center mb-10">
          <img src={`${import.meta.env.BASE_URL}logo.svg`} alt="Seismo Logo" className="w-16 h-16 mb-4" />
          <h1 className="text-3xl mono font-bold tracking-tighter">SEISMO</h1>
          <p className="text-muted-foreground mono text-xs uppercase tracking-widest mt-2 text-center">
            Observatory at the epicenter of every deal
          </p>
        </div>

        <div className="space-y-6">
          <Link href="/sign-in" className="w-full mt-8 bg-white text-black mono uppercase tracking-widest py-4 font-bold text-sm hover:bg-gray-200 transition-colors flex items-center justify-center gap-3 group">
            Enter the Observatory
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="group-hover:translate-x-1 transition-transform">
              <path d="M5 12h14M12 5l7 7-7 7" />
            </svg>
          </Link>
          <div className="text-center">
            <Link href="/sign-up" className="text-muted-foreground hover:text-foreground text-sm mono tracking-widest uppercase">
              Register as a Seismologist
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
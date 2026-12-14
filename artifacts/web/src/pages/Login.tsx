// Access-code screen (design screen 11, with a single code field).
import React, { useState } from "react";
import { ArrowRight, Loader2 } from "lucide-react";
import { Seismograph } from "@/components/seismic/Seismograph";
import { useAuth } from "@/lib/auth";

export default function Login() {
  const { login, configured } = useAuth();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!code.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await login(code);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative min-h-[100dvh] bg-background text-foreground overflow-hidden flex items-center justify-center px-4">
      <div className="absolute inset-0 pointer-events-none flex flex-col justify-center opacity-25">
        <Seismograph
          mode="hero"
          magnitude={8.0}
          segments={[{ phase: 1, durationDays: 12, eventDensity: 0.9 }, { phase: 2, durationDays: 26, eventDensity: 0.08 }, { phase: 3, durationDays: 26, eventDensity: 0.6 }, { phase: 4, durationDays: 20, eventDensity: 0.25 }]}
          seed={11}
          width="100vw"
          height="100vh"
        />
      </div>
      <form onSubmit={submit} className="relative w-full max-w-[448px] bg-card border border-border rounded-sm p-10 shadow-[var(--panel-shadow)]">
        <div className="flex flex-col items-center mb-8">
          <img src={`${import.meta.env.BASE_URL}logo.svg`} alt="" className="w-12 h-12 mb-4" />
          <div className="mono font-bold text-2xl tracking-tight">SEISMO</div>
          <div className="mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground mt-2 text-center">Observatory at the epicenter of every deal</div>
        </div>
        <label className="block mono text-[11px] uppercase tracking-widest text-muted-foreground mb-2" htmlFor="code">Access code</label>
        <input
          id="code"
          type="password"
          autoFocus
          autoComplete="current-password"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          className="w-full bg-transparent border-0 border-b border-muted focus:border-coral outline-none text-lg py-2 mono tracking-wider"
          placeholder="••••••••"
        />
        {error && <div className="text-coral text-sm mt-3">{error}</div>}
        {!configured && <div className="text-butter text-xs mt-3">The server has no ACCESS_CODE set yet.</div>}
        <button disabled={busy || !code.trim()} className="mt-8 w-full bg-white text-black mono uppercase tracking-widest py-4 font-bold text-sm hover:bg-gray-200 disabled:opacity-60 transition-colors flex items-center justify-center gap-3">
          {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <>Enter the observatory <ArrowRight className="w-4 h-4" /></>}
        </button>
      </form>
    </div>
  );
}

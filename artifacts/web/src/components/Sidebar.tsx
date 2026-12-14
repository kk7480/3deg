import React from "react";
import { Link } from "wouter";
import { useClerk } from "@clerk/react";
import { Activity, BarChart2, Briefcase, Users, LayoutDashboard, Target } from "lucide-react";

export function Sidebar() {
  const { signOut } = useClerk();

  return (
    <aside className="w-64 border-r border-border bg-card/50 flex flex-col shrink-0">
      <div className="p-4 border-b border-border flex items-center gap-3 h-16 shrink-0">
        <img src={`${import.meta.env.BASE_URL}logo.svg`} alt="Seismo Logo" className="w-8 h-8" />
        <div className="mono font-bold tracking-tighter text-lg">SEISMO</div>
      </div>
      
      <nav className="flex-1 overflow-y-auto p-4 space-y-1">
        <div className="mono text-xs text-muted-foreground tracking-widest uppercase mb-4 mt-2">Observatory</div>
        
        <Link href="/dashboard" className="flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-sm hover:bg-muted/50 text-foreground transition-colors">
          <LayoutDashboard className="w-4 h-4 text-sky-400" />
          Tenant Rollup
        </Link>
        <Link href="/friction-radar" className="flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-sm hover:bg-muted/50 text-foreground transition-colors">
          <Target className="w-4 h-4 text-coral" />
          Friction Radar
        </Link>
        
        <div className="mono text-xs text-muted-foreground tracking-widest uppercase mb-4 mt-8">Records</div>
        
        <Link href="/deals" className="flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-sm hover:bg-muted/50 text-foreground transition-colors">
          <Briefcase className="w-4 h-4 text-butter" />
          All Deals
        </Link>
        <Link href="/owners" className="flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-sm hover:bg-muted/50 text-foreground transition-colors">
          <Users className="w-4 h-4 text-lilac" />
          Seismologists
        </Link>
      </nav>

      <div className="p-4 border-t border-border">
        <button 
          onClick={() => signOut({ redirectUrl: import.meta.env.BASE_URL || "/" })}
          className="w-full flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-sm hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors"
        >
          Sign Out
        </button>
      </div>
    </aside>
  );
}
import React from "react";
import { Link, useLocation } from "wouter";
import { useAuth } from "@/lib/auth";
import { Briefcase, Users, LayoutDashboard, Target, Radar, ListChecks, Send, Activity } from "lucide-react";

function NavLink({ href, icon, children, match }: { href: string; icon: React.ReactNode; children: React.ReactNode; match?: (path: string) => boolean }) {
  const [path] = useLocation();
  const active = match ? match(path) : path === href;
  return (
    <Link
      href={href}
      className={`flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-sm transition-colors ${active ? "bg-muted/60 text-foreground" : "hover:bg-muted/50 text-foreground"}`}
    >
      {icon}
      {children}
    </Link>
  );
}

const Section = ({ children, first = false }: { children: React.ReactNode; first?: boolean }) => (
  <div className={`mono text-xs text-muted-foreground tracking-widest uppercase mb-4 ${first ? "mt-2" : "mt-8"}`}>{children}</div>
);

export function Sidebar() {
  const { logout, workspace } = useAuth();

  return (
    <aside className="w-64 border-r border-border bg-card/50 flex flex-col shrink-0">
      <div className="p-4 border-b border-border flex items-center gap-3 h-16 shrink-0">
        <img src={`${import.meta.env.BASE_URL}logo.svg`} alt="Seismo Logo" className="w-8 h-8" />
        <div className="mono font-bold tracking-tighter text-lg">SEISMO</div>
      </div>

      <nav className="flex-1 overflow-y-auto p-4 space-y-1">
        <Section first>Observatory</Section>
        <NavLink href="/dashboard" icon={<LayoutDashboard className="w-4 h-4 text-sky-400" />}>Tenant Rollup</NavLink>
        <NavLink href="/friction-radar" icon={<Target className="w-4 h-4 text-coral" />}>Friction Radar</NavLink>

        <Section>Records</Section>
        <NavLink href="/deals" icon={<Briefcase className="w-4 h-4 text-butter" />} match={(p) => p.startsWith("/deals")}>All Deals</NavLink>
        <NavLink href="/owners" icon={<Users className="w-4 h-4 text-lilac" />} match={(p) => p.startsWith("/owners")}>Seismologists</NavLink>

        <Section>3 Degrees</Section>
        <NavLink href="/3deg" icon={<Radar className="w-4 h-4 text-coral" />} match={(p) => p === "/3deg" || p.startsWith("/3deg/search")}>Prospect</NavLink>
        <NavLink href="/3deg/lists" icon={<ListChecks className="w-4 h-4 text-sky" />} match={(p) => p.startsWith("/3deg/lists")}>Lists</NavLink>
        <NavLink href="/3deg/sequences" icon={<Send className="w-4 h-4 text-butter" />} match={(p) => p.startsWith("/3deg/sequences")}>Sequences</NavLink>
        <NavLink href="/3deg/signals" icon={<Activity className="w-4 h-4 text-lilac" />} match={(p) => p.startsWith("/3deg/signals") || p.startsWith("/3deg/settings")}>Signals</NavLink>
      </nav>

      <div className="p-4 border-t border-border">
        <button
          onClick={() => logout()}
          title={`Signed in to ${workspace}`}
          className="w-full flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-sm hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-colors"
        >
          Sign Out
        </button>
      </div>
    </aside>
  );
}

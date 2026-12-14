// Small 3 Degrees display pieces in the Seismo idiom: mono uppercase chips with a coloured border,
// colour by meaning (sky = good/verified, butter = caution, coral = alarm, lilac = quiet/waiting).
import React from "react";
import { Linkedin } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

type Tone = "sky" | "butter" | "coral" | "lilac" | "muted" | "white";
const TONE: Record<Tone, string> = {
  sky: "hsl(var(--sky))",
  butter: "hsl(var(--butter))",
  coral: "hsl(var(--coral))",
  lilac: "hsl(var(--lilac))",
  muted: "hsl(var(--muted-foreground))",
  white: "hsl(var(--foreground))",
};

export function Chip({ tone = "muted", children, dot = true, title }: { tone?: Tone; children: React.ReactNode; dot?: boolean; title?: string }) {
  const c = TONE[tone];
  return (
    <span title={title} className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-sm border bg-black/40 whitespace-nowrap" style={{ borderColor: `color-mix(in srgb, ${c} 45%, transparent)` }}>
      {dot && <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: c }} />}
      <span className="mono text-[10px] uppercase tracking-widest" style={{ color: c }}>{children}</span>
    </span>
  );
}

const VERIFY: Record<string, [string, Tone]> = {
  valid: ["Verified", "sky"], accept_all: ["Catch-all", "butter"], unknown: ["Unknown", "butter"], webmail: ["Webmail", "butter"],
  invalid: ["Invalid", "coral"], disposable: ["Disposable", "coral"],
};
export const VerifyChip = ({ status }: { status?: string | null }) => {
  if (!status) return <Chip tone="muted">Unverified</Chip>;
  const [label, tone] = VERIFY[status] ?? [status, "muted" as Tone];
  return <Chip tone={tone}>{label}</Chip>;
};

export const STAGES: Record<string, [string, Tone]> = {
  new: ["New", "muted"], contacted: ["Contacted", "lilac"], opened: ["Opened", "sky"], clicked: ["Clicked", "sky"],
  replied: ["Replied", "butter"], interested: ["Interested", "butter"], meeting: ["Meeting", "coral"], not_interested: ["Not interested", "muted"],
  bounced: ["Bounced", "coral"], unsubscribed: ["Unsubscribed", "muted"],
};
export const StageChip = ({ stage }: { stage?: string | null }) => {
  const [label, tone] = STAGES[stage ?? "new"] ?? [stage ?? "", "muted" as Tone];
  return <Chip tone={tone}>{label}</Chip>;
};

const ENROLL: Record<string, [string, Tone]> = {
  active: ["Active", "sky"], paused: ["Paused", "butter"], finished: ["Finished", "muted"], replied: ["Replied", "butter"],
  bounced: ["Bounced", "coral"], unsubscribed: ["Unsubscribed", "muted"], stopped: ["Stopped", "muted"],
};
export const EnrollChip = ({ status }: { status: string }) => {
  const [label, tone] = ENROLL[status] ?? [status, "muted" as Tone];
  return <Chip tone={tone}>{label}</Chip>;
};

/** Confidence as a seismic reading: M-badge-like number with a bar, and the reasons on hover. */
export function Confidence({ value, why = [], sources = [] }: { value?: number | null; why?: string[]; sources?: { domain?: string; uri?: string }[] }) {
  if (value == null) return <span className="text-muted-foreground">—</span>;
  const tone: Tone = value >= 80 ? "sky" : value >= 50 ? "butter" : "coral";
  const c = TONE[tone];
  const body = (
    <span className="inline-flex items-center gap-2 cursor-help" tabIndex={0}>
      <span className="w-14 h-1.5 bg-muted rounded-sm overflow-hidden">
        <span className="block h-full" style={{ width: `${value}%`, backgroundColor: c, boxShadow: `0 0 6px ${c}` }} />
      </span>
      <span className="mono text-xs font-bold w-6 text-right" style={{ color: c }}>{value}</span>
    </span>
  );
  if (!why.length) return body;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{body}</TooltipTrigger>
      <TooltipContent side="left" className="max-w-xs bg-popover border border-border text-foreground p-3 space-y-1">
        <div className="mono text-[10px] uppercase tracking-widest text-muted-foreground mb-1">Why {value}</div>
        {why.map((w) => <div key={w} className="text-xs">{w}</div>)}
        {sources.length > 0 && (
          <div className="pt-1 mt-1 border-t border-border text-xs text-muted-foreground">
            Seen on {sources.slice(0, 3).map((s) => s.domain).filter(Boolean).join(", ")}
          </div>
        )}
      </TooltipContent>
    </Tooltip>
  );
}

export const LinkedInLink = ({ url }: { url?: string | null }) =>
  url ? (
    <a href={url} target="_blank" rel="noopener noreferrer" className="text-muted-foreground hover:text-foreground inline-flex" title="LinkedIn profile" onClick={(e) => e.stopPropagation()}>
      <Linkedin className="w-3.5 h-3.5" />
    </a>
  ) : null;

export function Initials({ name, email }: { name?: string | null; email?: string }) {
  const label = (name || email || "?").trim();
  const initials = label.split(/[\s.@]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  const tones = [TONE.coral, TONE.sky, TONE.butter, TONE.lilac];
  let h = 0;
  for (const ch of label) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const c = tones[h % tones.length];
  return (
    <span className="w-8 h-8 shrink-0 rounded-sm border grid place-items-center mono text-[11px] font-bold" style={{ borderColor: `color-mix(in srgb, ${c} 50%, transparent)`, color: c, background: `color-mix(in srgb, ${c} 8%, transparent)` }}>
      {initials}
    </span>
  );
}

/** Page header in the Seismo style: mono title, optional sub-label, actions on the right. */
export function PageHeader({ title, kicker, children }: { title: React.ReactNode; kicker?: string; children?: React.ReactNode }) {
  return (
    <header className="h-16 border-b border-border flex items-center justify-between px-6 shrink-0 bg-background z-10 gap-4">
      <div className="min-w-0">
        {kicker && <div className="mono text-[10px] text-muted-foreground tracking-widest uppercase">{kicker}</div>}
        <div className="mono font-bold tracking-tight text-lg uppercase truncate">{title}</div>
      </div>
      <div className="flex items-center gap-2 shrink-0">{children}</div>
    </header>
  );
}

export const primaryBtn = "bg-white text-black px-4 py-1.5 text-xs mono font-bold uppercase tracking-widest rounded-sm hover:bg-gray-200 disabled:opacity-50 disabled:cursor-default transition-colors";
export const ghostBtn = "border border-border px-3 py-1.5 text-xs mono uppercase tracking-widest rounded-sm text-muted-foreground hover:text-foreground hover:bg-muted/40 disabled:opacity-40 disabled:cursor-default transition-colors";

export function Stat({ label, value, tone }: { label: string; value: React.ReactNode; tone?: Tone }) {
  return (
    <div className="bg-card px-4 py-3">
      <div className="mono text-xl font-bold" style={tone ? { color: TONE[tone] } : undefined}>{value}</div>
      <div className="mono text-[10px] uppercase tracking-widest text-muted-foreground mt-0.5">{label}</div>
    </div>
  );
}

export function EmptyState({ title, text, children }: { title: string; text: string; children?: React.ReactNode }) {
  return (
    <div className="py-14 text-center">
      <div className="mono text-xs uppercase tracking-widest text-muted-foreground mb-2">{title}</div>
      <p className="text-sm text-muted-foreground max-w-md mx-auto mb-4">{text}</p>
      {children}
    </div>
  );
}

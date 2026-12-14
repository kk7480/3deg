// 3 Degrees client helpers: the streamed search (NDJSON — not part of the generated client) and formatting.
import type { Lead, SearchChip } from "@workspace/api-client-react";
import { formatDistanceToNowStrict } from "date-fns";

export type CompanyProgress = {
  domain: string | null;
  organization: string;
  size: number | null;
  status: "queued" | "searching" | "done" | "empty";
  shown?: number;
};

export type SearchEvent =
  | { type: "intent"; searchId: string; intentKind: string; chips: SearchChip[]; hunterFilters: Record<string, unknown> | null }
  | { type: "filters"; hunterFilters: Record<string, unknown>; totalCompanies: number }
  | { type: "company"; company: CompanyProgress }
  | { type: "lead"; lead: Lead }
  | { type: "note"; text: string }
  | { type: "error"; error: string }
  | { type: "done"; searchId: string; produced: number; total: number; creditsSpent: number; reserve: number; hasMore: boolean; companiesSearched: number };

/** POST to a streaming 3 Degrees endpoint and call onEvent for every NDJSON line. */
export async function streamSearch(path: string, body: unknown, onEvent: (e: SearchEvent) => void, signal?: AbortSignal) {
  const res = await fetch(`/api${path}`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json", Accept: "application/x-ndjson" },
    body: JSON.stringify(body),
    signal,
  });
  if (res.status === 401) window.dispatchEvent(new Event("seismo:unauthorized"));
  if (!res.ok || !res.body) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `Search failed (${res.status})`);
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl);
      buf = buf.slice(nl + 1);
      if (line.trim()) onEvent(JSON.parse(line) as SearchEvent);
    }
  }
}

export const isMoreRequest = (q: string) => /^(?:(?:give|show|find|get)\s+(?:me\s+)?)?(\d+|[a-z]+)?\s*more\b/i.test(q.trim());

export function ago(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  const s = (Date.now() - d.getTime()) / 1000;
  if (Math.abs(s) < 45) return s >= 0 ? "just now" : "in <1m";
  const txt = formatDistanceToNowStrict(d);
  return s >= 0 ? `${txt} ago` : `in ${txt}`;
}

/** Hunter Discover's reading of the company part of a request, as short phrases. */
export function describeHunterFilters(hf: Record<string, unknown> | null | undefined): string[] {
  if (!hf) return [];
  const out: string[] = [];
  const f = hf as {
    headquarters_location?: { include?: { city?: string; state?: string; country?: string; continent?: string }[] };
    industry?: { include?: string[] };
    keywords?: { include?: string[] };
    headcount?: string[];
  };
  if (f.headquarters_location?.include?.length) out.push(`HQ in ${f.headquarters_location.include.map((l) => [l.city, l.state, l.country, l.continent].filter(Boolean).join(", ")).join(" / ")}`);
  if (f.industry?.include?.length) out.push(`industry: ${f.industry.include.join(", ")}`);
  if (f.keywords?.include?.length) out.push(`keywords: ${f.keywords.include.join(", ")}`);
  if (f.headcount?.length) out.push(`size: ${f.headcount.join(", ")}`);
  return out;
}

export const listNameFromQuery = (q: string) => {
  const s = q.replace(/^(i want to (talk to|find|reach)|find( me)?|give me|show me)\s+/i, "").trim();
  return s.length <= 60 ? s : `${s.slice(0, 60).replace(/\s+\S*$/, "")}…`;
};

// 3 Degrees · Prospect — one search box: plain English in, people with emails out.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useParams, useSearch } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { Search, Loader2, ArrowRight, Check, Minus } from "lucide-react";
import {
  useListProspectSearches,
  useVerifyProspectEmails,
  useSetDealFaultLine,
  getGetDealFaultLinesQueryKey,
  getGetProspectingAccountQueryKey,
  getListProspectSearchesQueryKey,
  getProspectSearch,
  type Lead,
  type SearchChip,
  type FaultLineKind,
} from "@workspace/api-client-react";
import { PageLayout } from "@/components/PageLayout";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Seismograph } from "@/components/seismic/Seismograph";
import { streamSearch, isMoreRequest, describeHunterFilters, listNameFromQuery, ago, type CompanyProgress, type SearchEvent } from "@/lib/threedeg";
import { Chip, Confidence, Initials, LinkedInLink, PageHeader, VerifyChip, primaryBtn, ghostBtn } from "@/components/threedeg/bits";
import { SaveToListDialog, StartSequenceDialog } from "@/components/threedeg/dialogs";
import { CreditsPill } from "@/components/threedeg/CreditsPill";

const EXAMPLES = [
  "Senior leadership in technology, infra and ops at Monzo",
  "15 product design agencies in London",
  "Heads of programs at aid and development agencies working with youth in Kenya",
  "CTOs at fintech startups in Berlin",
  "Marketing directors at hotel chains in Dubai",
  "Jane Doe, VP Sales at stripe.com",
];

const LINE_LABEL: Record<string, string> = { executive: "CEO / Board", financial: "CFO / Procurement", technical: "CTO / InfoSec", champion: "Executive Champion" };

type State = {
  id: string | null;
  query: string;
  intentKind: string | null;
  chips: SearchChip[];
  hunterFilters: Record<string, unknown> | null;
  totalCompanies: number | null;
  leads: Lead[];
  companies: Map<string, CompanyProgress>;
  notes: string[];
  running: boolean;
  done: Extract<SearchEvent, { type: "done" }> | null;
  credits: number;
  dealId: string | null;
};
const fresh = (query: string, dealId: string | null = null): State => ({
  id: null, query, intentKind: null, chips: [], hunterFilters: null, totalCompanies: null, leads: [], companies: new Map(),
  notes: [], running: true, done: null, credits: 0, dealId,
});

// Results survive navigating away and back.
let cached: State | null = null;

export default function Prospect() {
  const params = useParams<{ searchId?: string }>();
  const search = useSearch();
  const [, navigate] = useLocation();
  const qs = useMemo(() => new URLSearchParams(search), [search]);
  const dealId = qs.get("dealId");
  const line = qs.get("line") as FaultLineKind | null;
  const qc = useQueryClient();
  const { toast } = useToast();

  const [state, setState] = useState<State | null>(() => (cached && (!params.searchId || cached.id === params.searchId) ? cached : null));
  const [input, setInput] = useState(state?.query ?? qs.get("q") ?? "");
  const [count, setCount] = useState("auto");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [saveOpen, setSaveOpen] = useState(false);
  const [seqAfterSave, setSeqAfterSave] = useState(false);
  const [seq, setSeq] = useState<{ ids: string[]; unverified: string[] } | null>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => { cached = state; }, [state]);

  // Reopen a past search from its URL.
  useEffect(() => {
    if (!params.searchId || state?.id === params.searchId) return;
    getProspectSearch(params.searchId).then((s) => {
      const st = fresh(s.query, s.dealId ?? null);
      st.id = s.id; st.intentKind = s.intentKind; st.chips = s.chips; st.hunterFilters = (s.hunterFilters as Record<string, unknown>) ?? null;
      st.leads = s.leads; st.running = false; st.credits = s.creditsSpent;
      st.done = { type: "done", searchId: s.id, produced: 0, total: s.leads.length, creditsSpent: 0, reserve: 0, hasMore: s.hasMore, companiesSearched: 0 };
      for (const l of s.leads) {
        const key = l.domain ?? l.company ?? "";
        const prev = st.companies.get(key);
        st.companies.set(key, { domain: l.domain ?? null, organization: l.company ?? key, size: null, status: "done", shown: (prev?.shown ?? 0) + 1 });
      }
      setState(st);
      setInput(s.query);
    }).catch(() => navigate("/3deg"));
  }, [params.searchId]); // eslint-disable-line react-hooks/exhaustive-deps

  const apply = useCallback((ev: SearchEvent) => {
    setState((prev) => {
      if (!prev) return prev;
      const s: State = { ...prev };
      switch (ev.type) {
        case "intent": s.id = ev.searchId; s.intentKind = ev.intentKind; s.chips = ev.chips; if (ev.hunterFilters) s.hunterFilters = ev.hunterFilters; break;
        case "filters": s.hunterFilters = ev.hunterFilters; s.totalCompanies = ev.totalCompanies; break;
        case "company": {
          s.companies = new Map(s.companies);
          const key = ev.company.domain || ev.company.organization;
          // A company named in the query gets its domain only once searched: merge the two entries.
          const byName = ev.company.domain ? s.companies.get(ev.company.organization) : undefined;
          if (byName) s.companies.delete(ev.company.organization);
          s.companies.set(key, { ...(byName ?? {}), ...(s.companies.get(key) ?? {}), ...ev.company });
          break;
        }
        case "lead": s.leads = [...s.leads, ev.lead]; break;
        case "note": s.notes = [...s.notes, ev.text]; break;
        case "error": toast({ title: "Search problem", description: ev.error, variant: "destructive" }); break;
        case "done": s.done = ev; s.credits += ev.creditsSpent; break;
      }
      return s;
    });
  }, [toast]);

  const run = useCallback(async (query: string, opts: { more?: number } = {}) => {
    const q = query.trim();
    if (!q) return;
    if (state?.running) return;
    const more = opts.more ?? (isMoreRequest(q) && state?.id ? Number(q.match(/\d+/)?.[0]) || 10 : 0);
    abort.current = new AbortController();
    if (more && state?.id) {
      setState({ ...state, running: true, done: null, notes: [] });
      try { await streamSearch(`/3deg/searches/${state.id}/more`, { count: more }, apply, abort.current.signal); }
      catch (e) { toast({ title: "Search failed", description: (e as Error).message, variant: "destructive" }); }
    } else {
      setSelected(new Set());
      setState(fresh(q, dealId));
      try { await streamSearch("/3deg/search", { query: q, count: count === "auto" ? undefined : Number(count), dealId: dealId ?? undefined }, apply, abort.current.signal); }
      catch (e) { toast({ title: "Search failed", description: (e as Error).message, variant: "destructive" }); }
    }
    setState((s) => (s ? { ...s, running: false } : s));
    qc.invalidateQueries({ queryKey: getGetProspectingAccountQueryKey() });
    qc.invalidateQueries({ queryKey: getListProspectSearchesQueryKey() });
  }, [state, count, dealId, apply, qc, toast]);

  // Keep the URL on the search id (so it can be reopened / shared within the workspace).
  useEffect(() => {
    if (state?.id && !state.running && params.searchId !== state.id) {
      navigate(`/3deg/search/${state.id}${dealId ? `?dealId=${dealId}${line ? `&line=${line}` : ""}` : ""}`, { replace: true });
    }
  }, [state?.id, state?.running]); // eslint-disable-line react-hooks/exhaustive-deps

  // Arriving from the Fault-Line Map (or any deep link) with ?q= runs the search straight away.
  useEffect(() => {
    const q = qs.get("q");
    if (q && !params.searchId && (!state || state.query !== q)) { setInput(q); run(q); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => abort.current?.abort(), []);

  const leads = state?.leads ?? [];
  const chosen = selected.size ? leads.filter((l) => selected.has(l.email)) : leads;
  const unverified = chosen.filter((l) => !l.verification?.status || l.verification.status === "unknown");

  const verify = useVerifyProspectEmails({
    mutation: {
      onSuccess: (r) => {
        let invalid = 0;
        setState((s) => s && ({
          ...s,
          leads: s.leads.map((l) => {
            const v = r.results[l.email];
            if (!v || v.error || !v.verification) return l;
            if (v.verification.status === "invalid") invalid++;
            const why = [...l.why.filter((w) => !/^(Not verified|Mailbox verified|Verifier|Catch-all)/.test(w)),
              v.verification.status === "valid" ? "Mailbox verified just now" : v.verification.status === "accept_all" ? "Catch-all domain: mailbox can’t be confirmed" : `Verifier: ${v.verification.status}`];
            return { ...l, verification: v.verification, confidence: v.confidence ?? l.confidence, band: v.band ?? l.band, status: v.status ?? l.status, why };
          }),
        }));
        toast({ title: `Verified ${Object.keys(r.results).length}`, description: invalid ? `${invalid} invalid` : `~${r.creditsSpent} credits` });
        qc.invalidateQueries({ queryKey: getGetProspectingAccountQueryKey() });
      },
    },
  });

  const assign = useSetDealFaultLine({
    mutation: {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getGetDealFaultLinesQueryKey(dealId!) });
        toast({ title: `Assigned to ${LINE_LABEL[line!] ?? "fault line"}` });
        navigate(`/deals/${dealId}/fault-lines`);
      },
    },
  });

  const toggle = (email: string) => setSelected((s) => { const n = new Set(s); if (n.has(email)) n.delete(email); else n.add(email); return n; });
  const allSelected = leads.length > 0 && selected.size === leads.length;

  const header = (
    <PageHeader title="Prospect" kicker="3 Degrees">
      <CreditsPill />
      <Link href="/3deg/lists" className={ghostBtn}>Lists</Link>
    </PageHeader>
  );

  const searchBar = (
    <form
      onSubmit={(e) => { e.preventDefault(); run(input); }}
      className="flex items-center gap-2 border border-border bg-card rounded-sm pl-4 pr-1.5 py-1.5 focus-within:border-coral/70 transition-colors shadow-[var(--panel-shadow)]"
    >
      <Search className="w-4 h-4 text-muted-foreground shrink-0" />
      <input
        value={input}
        onChange={(e) => setInput(e.target.value)}
        autoFocus={!state}
        aria-label="Who do you want to reach?"
        placeholder="e.g. senior leaders in technology and ops at fintech startups in Berlin"
        className="flex-1 bg-transparent outline-none text-base py-2 min-w-0 placeholder:text-muted-foreground/60"
      />
      <Select value={count} onValueChange={setCount}>
        <SelectTrigger className="w-28 h-9 bg-background border-border mono text-xs uppercase tracking-wider"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="auto">Auto</SelectItem>
          <SelectItem value="10">10 people</SelectItem>
          <SelectItem value="25">25 people</SelectItem>
          <SelectItem value="50">50 people</SelectItem>
        </SelectContent>
      </Select>
      <button type="submit" className={`${primaryBtn} h-9 px-5`} disabled={state?.running}>
        {state?.running ? <Loader2 className="w-4 h-4 animate-spin" /> : "Search"}
      </button>
    </form>
  );

  if (!state) return <PageLayout header={header}><Hero searchBar={searchBar} onExample={(q) => { setInput(q); run(q); }} /></PageLayout>;

  const companies = [...state.companies.values()];
  const searched = companies.filter((c) => c.status === "done" || c.status === "empty");
  const hunterBits = describeHunterFilters(state.hunterFilters);
  const high = leads.filter((l) => l.band === "high").length;
  const verifiedN = leads.filter((l) => l.verification?.status === "valid").length;

  return (
    <PageLayout header={header}>
      <div className="p-6 space-y-4">
        {dealId && line && (
          <div className="border border-coral/50 bg-coral/5 rounded-sm px-4 py-2.5 flex items-center justify-between gap-4 text-sm">
            <span><span className="mono text-[10px] uppercase tracking-widest text-coral mr-2">Fault-Line Map</span>Pick the person to place on <b>{LINE_LABEL[line]}</b>.</span>
            <Link href={`/deals/${dealId}/fault-lines`} className={ghostBtn}>Back to map</Link>
          </div>
        )}
        {searchBar}

        {/* How the request was read */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mono text-[10px] uppercase tracking-widest text-muted-foreground mr-1">Reading</span>
          {state.chips.length ? state.chips.map((c) => (
            <span key={c.key} className="text-xs border border-border bg-card rounded-sm px-2 py-1"><span className="mono text-[10px] uppercase tracking-wider text-muted-foreground mr-1.5">{c.label}</span>{c.value}</span>
          )) : <Loader2 className="w-3.5 h-3.5 animate-spin text-muted-foreground" />}
        </div>
        {hunterBits.length > 0 && (
          <div className="text-xs text-muted-foreground">Companies matched by {hunterBits.join(" · ")}{state.totalCompanies ? ` · ${state.totalCompanies.toLocaleString()} companies` : ""}</div>
        )}

        {/* Company progress */}
        {state.intentKind !== "person" && companies.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mono text-[10px] uppercase tracking-widest text-muted-foreground mr-1">{searched.length} searched</span>
            {companies.filter((c) => c.status !== "queued").slice(-16).map((c) => (
              <span key={c.domain ?? c.organization} title={c.status === "empty" ? "Nobody matching here" : c.domain ?? ""}
                className={`inline-flex items-center gap-1 text-xs rounded-sm border px-2 py-0.5 ${c.status === "done" ? "border-sky/40 text-sky" : c.status === "searching" ? "border-coral/60 text-coral" : "border-border text-muted-foreground line-through"}`}>
                {c.status === "searching" ? <Loader2 className="w-3 h-3 animate-spin" /> : c.status === "done" ? <Check className="w-3 h-3" /> : <Minus className="w-3 h-3" />}
                {c.organization}{c.status === "done" && c.shown ? <b className="mono ml-0.5">{c.shown}</b> : null}
              </span>
            ))}
          </div>
        )}

        {/* Results */}
        <div className="border border-border bg-card rounded-sm overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-border">
            <div className="text-sm flex items-center gap-3">
              <span><b className="mono">{leads.length}</b> {leads.length === 1 ? "person" : "people"}</span>
              {leads.length > 0 && <span className="text-muted-foreground text-xs">{high} high confidence · {verifiedN} verified</span>}
              {selected.size > 0 && <Chip tone="coral" dot={false}>{selected.size} selected</Chip>}
            </div>
            <div className="flex items-center gap-2">
              <button className={ghostBtn} disabled={!unverified.length || verify.isPending}
                title="Check these mailboxes exist (0.5 credit each)"
                onClick={() => verify.mutate({ data: { emails: unverified.map((l) => l.email), scores: Object.fromEntries(unverified.map((l) => [l.email, l.emailScore ?? null])) } })}>
                {verify.isPending ? "Verifying…" : `Verify${unverified.length ? ` ${unverified.length}` : ""}`}
              </button>
              <button className={ghostBtn} disabled={!leads.length} onClick={() => { setSeqAfterSave(false); setSaveOpen(true); }}>Save {selected.size || "all"} to list</button>
              <button className={primaryBtn} disabled={!leads.length} onClick={() => { setSeqAfterSave(true); setSaveOpen(true); }}>Save &amp; start sequence</button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-popover border-b border-border mono text-xs text-muted-foreground uppercase tracking-widest whitespace-nowrap">
                <tr>
                  <th className="pl-4 pr-1 py-3 w-8"><Checkbox checked={allSelected} onCheckedChange={(v) => setSelected(v ? new Set(leads.map((l) => l.email)) : new Set())} aria-label="Select all" /></th>
                  <th className="px-4 py-3 font-medium">Person</th>
                  <th className="px-4 py-3 font-medium">Company</th>
                  <th className="px-4 py-3 font-medium">Email</th>
                  <th className="px-4 py-3 font-medium">Confidence</th>
                  <th className="px-4 py-3 font-medium">Mailbox</th>
                  <th className="px-4 py-3 font-medium">{dealId && line ? "Fault line" : "Saved in"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {leads.map((l) => (
                  <tr key={l.email} className={`transition-colors ${selected.has(l.email) ? "bg-coral/5" : "hover:bg-muted/30"}`}>
                    <td className="pl-4 pr-1 py-3"><Checkbox checked={selected.has(l.email)} onCheckedChange={() => toggle(l.email)} aria-label={`Select ${l.fullName ?? l.email}`} /></td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <Initials name={l.fullName} email={l.email} />
                        <div className="min-w-0">
                          <div className="font-medium flex items-center gap-1.5">{l.fullName || l.email} <LinkedInLink url={l.linkedinUrl} /></div>
                          <div className="text-xs text-muted-foreground flex items-center gap-1.5 flex-wrap">
                            {l.title || "—"}
                            {l.seniority && <span className="mono text-[9px] uppercase tracking-wider border border-border rounded-sm px-1">{l.seniority}</span>}
                            {l.broaderMatch && <span className="mono text-[9px] uppercase tracking-wider border border-butter/50 text-butter rounded-sm px-1" title="Nobody at this company is listed in the teams you asked for; this person matches the seniority only">Broader match</span>}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3"><div>{l.company}</div><div className="text-xs text-muted-foreground mono">{l.domain}</div></td>
                    <td className="px-4 py-3">
                      <button className="mono text-xs hover:text-sky text-left" title="Copy" onClick={() => navigator.clipboard.writeText(l.email).then(() => toast({ title: "Copied", description: l.email }))}>{l.email}</button>
                    </td>
                    <td className="px-4 py-3"><Confidence value={l.confidence} why={l.why} sources={l.sources} /></td>
                    <td className="px-4 py-3"><VerifyChip status={l.verification?.status} /></td>
                    <td className="px-4 py-3">
                      {dealId && line ? (
                        <button className={ghostBtn} disabled={assign.isPending} onClick={() => assign.mutate({ dealId, data: { line, lead: l } })}>Assign</button>
                      ) : l.inLists?.length ? (
                        <div className="flex flex-wrap gap-1">{l.inLists.map((n) => <span key={n} className="mono text-[10px] uppercase tracking-wider border border-border rounded-sm px-1.5 py-0.5 max-w-[160px] truncate">{n}</span>)}</div>
                      ) : <span className="text-muted-foreground">—</span>}
                    </td>
                  </tr>
                ))}
                {state.running && (
                  <tr><td colSpan={7} className="px-4 py-6 text-center text-muted-foreground text-sm"><Loader2 className="w-4 h-4 animate-spin inline mr-2" />{leads.length ? "Finding more…" : "Reading the plates — finding people…"}</td></tr>
                )}
                {!state.running && !leads.length && (
                  <tr><td colSpan={7} className="px-4 py-12 text-center text-muted-foreground text-sm">{state.notes[0] ?? "No one found. Try a broader role (e.g. “leadership”) or a different kind of company."}</td></tr>
                )}
              </tbody>
            </table>
          </div>
          {!state.running && state.done && (
            <div className="border-t border-border px-4 py-3 space-y-2">
              {state.notes.slice(-3).map((n) => <div key={n} className="text-xs text-butter">{n}</div>)}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-muted-foreground mono">
                  {leads.length} people{searched.length > 1 ? ` · ${searched.filter((c) => c.shown).length} companies` : ""} · {state.credits} credits used{state.done.reserve ? ` · ${state.done.reserve} more ready at no cost` : ""}
                </span>
                {state.intentKind !== "person" && (state.done.hasMore ? (
                  <span className="flex items-center gap-2 text-xs mono uppercase tracking-widest text-muted-foreground">
                    Get more
                    {[10, 25, 50].map((n) => <button key={n} className={ghostBtn} onClick={() => run(state.query, { more: n })}>+{n}</button>)}
                  </span>
                ) : <span className="text-xs text-muted-foreground">That’s everyone we could find for this search.</span>)}
              </div>
            </div>
          )}
        </div>
      </div>

      <SaveToListDialog
        open={saveOpen}
        onOpenChange={setSaveOpen}
        leads={chosen}
        suggestedName={listNameFromQuery(state.query)}
        searchId={state.id}
        query={state.query}
        dealId={state.dealId}
        onSaved={(list, contactIds) => {
          setState((s) => s && ({ ...s, leads: s.leads.map((l) => (chosen.some((c) => c.email === l.email) ? { ...l, inLists: [...new Set([...(l.inLists ?? []), list.name])] } : l)) }));
          setSelected(new Set());
          if (seqAfterSave) setSeq({ ids: contactIds, unverified: chosen.filter((l) => !l.verification?.status || l.verification.status === "unknown").map((l) => l.email) });
        }}
      />
      <StartSequenceDialog
        open={Boolean(seq)}
        onOpenChange={(o) => !o && setSeq(null)}
        contactIds={seq?.ids ?? []}
        count={seq?.ids.length ?? 0}
        unverifiedEmails={seq?.unverified ?? []}
        onStarted={(id) => navigate(`/3deg/sequences/${id}`)}
      />
    </PageLayout>
  );
}

function Hero({ searchBar, onExample }: { searchBar: React.ReactNode; onExample: (q: string) => void }) {
  const { data: recent } = useListProspectSearches();
  return (
    <div className="max-w-3xl mx-auto px-6 pt-[8vh] pb-16">
      <div className="h-16 mb-6 opacity-80 pointer-events-none">
        <Seismograph mode="sparkline" magnitude={7.5} segments={[{ phase: 2, durationDays: 20, eventDensity: 0.05 }, { phase: 1, durationDays: 8, eventDensity: 0.9 }, { phase: 3, durationDays: 22, eventDensity: 0.5 }]} seed={3} />
      </div>
      <div className="mono text-xs uppercase tracking-widest text-coral mb-3">3 Degrees · Prospecting</div>
      <h1 className="text-3xl font-semibold tracking-tight mb-2">Who do you want to reach?</h1>
      <p className="text-muted-foreground mb-6">Describe the people or companies in plain English. 3 Degrees finds them, their titles and email addresses — each with a confidence reading and the evidence behind it.</p>
      {searchBar}
      <div className="flex flex-wrap gap-2 mt-4">
        {EXAMPLES.map((x) => (
          <button key={x} onClick={() => onExample(x)} className="text-xs border border-border rounded-sm px-2.5 py-1.5 text-muted-foreground hover:text-foreground hover:border-coral/60 transition-colors text-left">{x}</button>
        ))}
      </div>
      <div className="grid sm:grid-cols-3 gap-px bg-border border border-border rounded-sm overflow-hidden mt-10">
        {[
          ["01 · Describe", "A person (“Jane Doe at Acme”), roles at one company, or a kind of organisation and a place."],
          ["02 · Read the results", "Names, titles and emails with a 0–100 confidence reading. Hover it to see where it came from."],
          ["03 · Reach out", "Save to a list, start a drip sequence. Opens, clicks and replies come back as signals."],
        ].map(([t, d]) => (
          <div key={t} className="bg-card p-4"><div className="mono text-[10px] uppercase tracking-widest text-sky mb-1.5">{t}</div><div className="text-sm text-muted-foreground">{d}</div></div>
        ))}
      </div>
      {!!recent?.length && (
        <div className="mt-10">
          <div className="mono text-[10px] uppercase tracking-widest text-muted-foreground mb-2">Recent searches</div>
          <div className="border border-border rounded-sm divide-y divide-border/50 bg-card">
            {recent.slice(0, 8).map((s) => (
              <Link key={s.id} href={`/3deg/search/${s.id}`} className="flex items-center justify-between gap-4 px-4 py-2.5 text-sm hover:bg-muted/30 group">
                <span className="truncate">{s.query}</span>
                <span className="flex items-center gap-3 shrink-0 mono text-xs text-muted-foreground">{s.count} people · {ago(s.updatedAt)} <ArrowRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100" /></span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

import React from "react";
import { useGetProspectingAccount, getGetProspectingAccountQueryKey } from "@workspace/api-client-react";

/** Hunter.io credits left, in the header. */
export function CreditsPill() {
  const { data, isError } = useGetProspectingAccount({ query: { staleTime: 30_000, retry: false, queryKey: getGetProspectingAccountQueryKey() } });
  if (isError) return <span className="mono text-[10px] uppercase tracking-widest text-coral border border-coral/40 rounded-sm px-2 py-1">Hunter unavailable</span>;
  if (!data) return null;
  const c = data.credits;
  const low = c && c.remaining < 10;
  return (
    <span
      title={c ? `Hunter.io ${data.plan ?? ""} plan · ${c.used} of ${c.available} used${data.resetDate ? ` · resets ${data.resetDate}` : ""}` : undefined}
      className={`mono text-[10px] uppercase tracking-widest border rounded-sm px-2 py-1 ${low ? "border-butter/50 text-butter" : "border-border text-muted-foreground"}`}
    >
      {data.mock && <span className="text-butter mr-1.5">Mock ·</span>}
      {c ? <><b className="text-foreground">{Math.round(c.remaining * 10) / 10}</b> credits</> : data.plan}
    </span>
  );
}

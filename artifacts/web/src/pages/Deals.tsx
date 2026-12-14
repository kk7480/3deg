import React from "react";
import { PageLayout } from "@/components/PageLayout";
import { useListDeals } from "@workspace/api-client-react";
import { Link } from "wouter";
import { MagnitudeBadge } from "@/components/seismic/MagnitudeBadge";
import { PhaseChip } from "@/components/seismic/PhaseChip";
import { formatCurrency, formatDate } from "@/lib/format";
import { CreateDealDialog } from "@/components/forms/CreateDealDialog";

export default function Deals() {
  const { data: deals, isLoading } = useListDeals();

  const header = (
    <header className="h-16 border-b border-border flex items-center justify-between px-6 shrink-0 bg-background z-10">
      <div className="mono font-bold tracking-tight text-lg">ALL DEALS</div>
      <CreateDealDialog
        trigger={
          <button className="bg-white text-black px-4 py-1.5 text-xs mono font-bold uppercase tracking-widest rounded-sm hover:bg-gray-200">
            + New Deal
          </button>
        }
      />
    </header>
  );

  return (
    <PageLayout header={header}>
      <div className="p-6">
        <div className="border border-border bg-card rounded-sm overflow-hidden">
          <table className="w-full text-sm text-left">
            <thead className="bg-popover border-b border-border mono text-xs text-muted-foreground uppercase tracking-widest">
              <tr>
                <th className="px-4 py-3 font-medium">Deal</th>
                <th className="px-4 py-3 font-medium">Account</th>
                <th className="px-4 py-3 font-medium">Value</th>
                <th className="px-4 py-3 font-medium">Magnitude</th>
                <th className="px-4 py-3 font-medium">Phase</th>
                <th className="px-4 py-3 font-medium">Owner</th>
                <th className="px-4 py-3 font-medium">Target Close</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">Loading deals...</td>
                </tr>
              ) : deals?.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">No deals found.</td>
                </tr>
              ) : (
                deals?.map((deal) => (
                  <tr key={deal.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-4 py-3 font-medium">
                      <Link href={`/deals/${deal.id}`} className="hover:text-sky-400">{deal.name}</Link>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{deal.account}</td>
                    <td className="px-4 py-3 mono">{formatCurrency(deal.valueCents)}</td>
                    <td className="px-4 py-3">
                      <MagnitudeBadge magnitude={deal.magnitude} size="sm" />
                    </td>
                    <td className="px-4 py-3">
                      <PhaseChip phase={deal.phase} />
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{deal.ownerName}</td>
                    <td className="px-4 py-3 mono text-xs text-muted-foreground">{formatDate(deal.closeDate)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </PageLayout>
  );
}
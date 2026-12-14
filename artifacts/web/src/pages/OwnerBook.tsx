import React from "react";
import { PageLayout } from "@/components/PageLayout";
import { useGetOwnerBook } from "@workspace/api-client-react";
import { useParams, Link } from "wouter";
import { Seismograph } from "@/components/seismic/Seismograph";
import { MagnitudeBadge } from "@/components/seismic/MagnitudeBadge";
import { PhaseChip } from "@/components/seismic/PhaseChip";
import { formatCurrency } from "@/lib/format";

export default function OwnerBook() {
  const { ownerId } = useParams();
  const { data: book, isLoading } = useGetOwnerBook(ownerId!);

  if (isLoading || !book) {
    return (
      <PageLayout>
        <div className="flex items-center justify-center h-full">Loading...</div>
      </PageLayout>
    );
  }

  const header = (
    <header className="h-16 border-b border-border flex items-center justify-between px-6 shrink-0 bg-background z-10">
      <div className="flex items-center gap-4">
        <div className="mono font-bold tracking-tight text-lg text-muted-foreground">HELIOS / <span className="text-foreground uppercase">{book.owner.name}</span></div>
      </div>
    </header>
  );

  return (
    <PageLayout header={header}>
      <div className="min-h-full flex flex-col bg-background text-foreground instrument-panel">
        <div className="p-8 border-b border-border bg-popover flex items-end justify-between">
          <div>
            <h1 className="text-3xl font-bold mb-2 tracking-tight">Active Book of Business</h1>
            <p className="text-muted-foreground text-sm max-w-xl">Total Pipeline: {formatCurrency(book.totalPipelineCents)} across {book.deals.length} active deals.</p>
          </div>
          <MagnitudeBadge magnitude={book.avgMagnitude} label="Avg Magnitude" size="lg" />
        </div>

        <div className="flex-1 overflow-auto p-8 relative">
          <div className="space-y-4">
            {book.deals.length === 0 && (
              <div className="text-center text-muted-foreground py-12">No active deals in book.</div>
            )}
            {book.deals.map((deal, i) => (
              <Link key={deal.id} href={`/deals/${deal.id}`} className="flex h-28 border border-border bg-card/50 rounded-sm overflow-hidden hover:bg-card transition-colors cursor-pointer group">
                <div className="w-[350px] p-4 flex flex-col justify-center border-r border-border shrink-0 bg-background">
                  <div className="flex justify-between items-start mb-2">
                    <h3 className="font-semibold text-[15px] truncate pr-2 group-hover:text-foreground text-muted-foreground transition-colors">{deal.name}</h3>
                    <span className="mono text-sm text-muted-foreground shrink-0">{formatCurrency(deal.valueCents)}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <MagnitudeBadge magnitude={deal.magnitude} size="sm" />
                    <PhaseChip phase={deal.phase} />
                  </div>
                </div>
                <div className="flex-1 relative flex items-center pr-8 overflow-hidden">
                  <div className="w-full flex justify-end h-full">
                    <Seismograph
                      mode="sparkline"
                      magnitude={deal.magnitude}
                      segments={[{ phase: deal.phase, durationDays: 30, eventDensity: 0.5 }]}
                      seed={i * 10}
                      width="100%"
                      height="80px"
                    />
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </PageLayout>
  );
}
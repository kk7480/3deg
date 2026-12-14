import React from "react";
import { PageLayout } from "@/components/PageLayout";
import { useListOwners } from "@workspace/api-client-react";
import { Link } from "wouter";
import { CreateOwnerDialog } from "@/components/forms/CreateOwnerDialog";

export default function Owners() {
  const { data: owners, isLoading } = useListOwners();

  const header = (
    <header className="h-16 border-b border-border flex items-center justify-between px-6 shrink-0 bg-background z-10">
      <div className="mono font-bold tracking-tight text-lg">SEISMOLOGISTS (OWNERS)</div>
      <CreateOwnerDialog
        trigger={
          <button className="bg-white text-black px-4 py-1.5 text-xs mono font-bold uppercase tracking-widest rounded-sm hover:bg-gray-200">
            + Add Owner
          </button>
        }
      />
    </header>
  );

  return (
    <PageLayout header={header}>
      <div className="p-6 max-w-4xl mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {isLoading ? (
            <div className="col-span-full text-center text-muted-foreground py-8">Loading owners...</div>
          ) : owners?.length === 0 ? (
             <div className="col-span-full text-center text-muted-foreground py-8">No owners found.</div>
          ) : (
            owners?.map(owner => (
              <Link key={owner.id} href={`/owners/${owner.id}`} className="block border border-border bg-card p-6 rounded-sm hover:border-muted-foreground transition-colors">
                <div className="flex items-center gap-4 mb-4">
                  {owner.avatarUrl ? (
                    <img src={owner.avatarUrl} alt={owner.name} className="w-12 h-12 rounded-full border border-border" />
                  ) : (
                    <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center font-bold font-mono">
                      {owner.name.substring(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div>
                    <div className="font-bold text-lg">{owner.name}</div>
                    <div className="text-sm text-muted-foreground">{owner.title || "Sales"}</div>
                  </div>
                </div>
                <div className="mono text-xs text-muted-foreground truncate">{owner.email || "No email"}</div>
              </Link>
            ))
          )}
        </div>
      </div>
    </PageLayout>
  );
}
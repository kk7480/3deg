import React from "react";
import { Sidebar } from "./Sidebar";

export function PageLayout({ children, header }: { children: React.ReactNode, header?: React.ReactNode }) {
  return (
    <div className="flex min-h-screen bg-background text-foreground instrument-panel">
      <Sidebar />
      <main className="flex-1 flex flex-col overflow-hidden">
        {header}
        <div className="flex-1 overflow-y-auto">
          {children}
        </div>
      </main>
    </div>
  );
}
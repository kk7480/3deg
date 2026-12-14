import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  useCreateDealShock,
  getListDealShocksQueryKey,
  getGetDealQueryKey,
  getGetDealTimelineQueryKey,
  getListRecentShocksQueryKey,
  getGetTenantRollupQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";

const KINDS = ["meeting", "email", "call", "milestone", "risk", "win", "note"] as const;

export function CreateShockDialog({ dealId, trigger }: { dealId: string; trigger: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<(typeof KINDS)[number]>("note");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [magnitude, setMagnitude] = useState("2.0");
  const [actorName, setActorName] = useState("");

  const qc = useQueryClient();
  const create = useCreateDealShock({
    mutation: {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getListDealShocksQueryKey(dealId) });
        qc.invalidateQueries({ queryKey: getGetDealQueryKey(dealId) });
        qc.invalidateQueries({ queryKey: getGetDealTimelineQueryKey(dealId) });
        qc.invalidateQueries({ queryKey: getListRecentShocksQueryKey() });
        qc.invalidateQueries({ queryKey: getGetTenantRollupQueryKey() });
        setOpen(false);
        setTitle("");
        setBody("");
        setMagnitude("2.0");
      },
    },
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="bg-card border-border max-w-lg">
        <DialogHeader>
          <DialogTitle className="mono uppercase tracking-widest text-sm">Log Shock</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label className="mono text-xs uppercase tracking-widest text-muted-foreground">Kind</Label>
              <Select value={kind} onValueChange={(v) => setKind(v as typeof kind)}>
                <SelectTrigger className="bg-background border-border"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {KINDS.map((k) => <SelectItem key={k} value={k}>{k}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="mono text-xs uppercase tracking-widest text-muted-foreground">Magnitude</Label>
              <Input type="number" step="0.1" min="0" max="10" value={magnitude} onChange={(e) => setMagnitude(e.target.value)} className="bg-background border-border mono" />
            </div>
          </div>
          <div className="space-y-2">
            <Label className="mono text-xs uppercase tracking-widest text-muted-foreground">Title</Label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Champion confirmed pricing approval" className="bg-background border-border" />
          </div>
          <div className="space-y-2">
            <Label className="mono text-xs uppercase tracking-widest text-muted-foreground">Details (optional)</Label>
            <Textarea value={body} onChange={(e) => setBody(e.target.value)} className="bg-background border-border min-h-[80px]" />
          </div>
          <div className="space-y-2">
            <Label className="mono text-xs uppercase tracking-widest text-muted-foreground">Recorded by (optional)</Label>
            <Input value={actorName} onChange={(e) => setActorName(e.target.value)} placeholder="Your name" className="bg-background border-border" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)} className="mono uppercase text-xs tracking-widest">Cancel</Button>
          <Button
            disabled={!title.trim() || create.isPending}
            onClick={() => create.mutate({
              dealId,
              data: {
                kind,
                title: title.trim(),
                body: body.trim() || undefined,
                magnitude: parseFloat(magnitude || "0"),
                actorName: actorName.trim() || undefined,
                occurredAt: new Date().toISOString(),
              },
            })}
            className="bg-white text-black hover:bg-gray-200 mono uppercase text-xs tracking-widest"
          >
            {create.isPending ? "Logging..." : "Log Shock"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

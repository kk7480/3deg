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
  useCreateDealFrictionSignal,
  getListDealFrictionSignalsQueryKey,
  getGetDealQueryKey,
  getGetFrictionRadarQueryKey,
  getGetTenantRollupQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";

const KINDS = ["pricing", "legal", "security", "technical", "champion_loss", "timing", "no_response"] as const;
const SEVERITIES = ["low", "medium", "high", "critical"] as const;

export function CreateFrictionDialog({ dealId, trigger }: { dealId: string; trigger: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<(typeof KINDS)[number]>("pricing");
  const [severity, setSeverity] = useState<(typeof SEVERITIES)[number]>("medium");
  const [summary, setSummary] = useState("");
  const [detail, setDetail] = useState("");

  const qc = useQueryClient();
  const create = useCreateDealFrictionSignal({
    mutation: {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getListDealFrictionSignalsQueryKey(dealId) });
        qc.invalidateQueries({ queryKey: getGetDealQueryKey(dealId) });
        qc.invalidateQueries({ queryKey: getGetFrictionRadarQueryKey() });
        qc.invalidateQueries({ queryKey: getGetTenantRollupQueryKey() });
        setOpen(false);
        setSummary("");
        setDetail("");
      },
    },
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="bg-card border-border max-w-lg">
        <DialogHeader>
          <DialogTitle className="mono uppercase tracking-widest text-sm">Report Friction Signal</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label className="mono text-xs uppercase tracking-widest text-muted-foreground">Kind</Label>
              <Select value={kind} onValueChange={(v) => setKind(v as typeof kind)}>
                <SelectTrigger className="bg-background border-border"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {KINDS.map((k) => <SelectItem key={k} value={k}>{k.replace(/_/g, " ")}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="mono text-xs uppercase tracking-widest text-muted-foreground">Severity</Label>
              <Select value={severity} onValueChange={(v) => setSeverity(v as typeof severity)}>
                <SelectTrigger className="bg-background border-border"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {SEVERITIES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-2">
            <Label className="mono text-xs uppercase tracking-widest text-muted-foreground">Summary</Label>
            <Input value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="Security review stalled in legal" className="bg-background border-border" />
          </div>
          <div className="space-y-2">
            <Label className="mono text-xs uppercase tracking-widest text-muted-foreground">Detail (optional)</Label>
            <Textarea value={detail} onChange={(e) => setDetail(e.target.value)} className="bg-background border-border min-h-[80px]" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)} className="mono uppercase text-xs tracking-widest">Cancel</Button>
          <Button
            disabled={!summary.trim() || create.isPending}
            onClick={() => create.mutate({
              dealId,
              data: {
                kind,
                severity,
                summary: summary.trim(),
                detail: detail.trim() || undefined,
                detectedAt: new Date().toISOString(),
              },
            })}
            className="bg-coral text-black hover:bg-coral/90 mono uppercase text-xs tracking-widest"
          >
            {create.isPending ? "Reporting..." : "Report"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

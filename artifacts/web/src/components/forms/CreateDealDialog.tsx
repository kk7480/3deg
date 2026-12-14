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
  useCreateDeal,
  useListOwners,
  getListDealsQueryKey,
  getGetTenantRollupQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";

const PHASES = [
  "initial_shock",
  "locked_plate",
  "s_wave",
  "silent_crisis",
  "main_event",
  "closed_won",
  "closed_lost",
] as const;

export function CreateDealDialog({ trigger }: { trigger: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [account, setAccount] = useState("");
  const [ownerId, setOwnerId] = useState<string>("");
  const [phase, setPhase] = useState<(typeof PHASES)[number]>("initial_shock");
  const [valueDollars, setValueDollars] = useState("");
  const [magnitude, setMagnitude] = useState("3.0");
  const [epicenter, setEpicenter] = useState("");

  const qc = useQueryClient();
  const { data: owners } = useListOwners();
  const create = useCreateDeal({
    mutation: {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getListDealsQueryKey() });
        qc.invalidateQueries({ queryKey: getGetTenantRollupQueryKey() });
        setOpen(false);
        setName("");
        setAccount("");
        setValueDollars("");
        setMagnitude("3.0");
        setEpicenter("");
      },
    },
  });

  const canSubmit = name.trim() && account.trim() && ownerId && valueDollars;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="bg-card border-border max-w-lg">
        <DialogHeader>
          <DialogTitle className="mono uppercase tracking-widest text-sm">
            New Seismic Event
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label htmlFor="deal-name" className="mono text-xs uppercase tracking-widest text-muted-foreground">
              Deal Name
            </Label>
            <Input
              id="deal-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Helios × Stratera Q3"
              className="bg-background border-border"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="deal-account" className="mono text-xs uppercase tracking-widest text-muted-foreground">
              Account
            </Label>
            <Input
              id="deal-account"
              value={account}
              onChange={(e) => setAccount(e.target.value)}
              placeholder="Stratera Industries"
              className="bg-background border-border"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label className="mono text-xs uppercase tracking-widest text-muted-foreground">
                Value (USD)
              </Label>
              <Input
                type="number"
                value={valueDollars}
                onChange={(e) => setValueDollars(e.target.value)}
                placeholder="250000"
                className="bg-background border-border mono"
              />
            </div>
            <div className="space-y-2">
              <Label className="mono text-xs uppercase tracking-widest text-muted-foreground">
                Magnitude
              </Label>
              <Input
                type="number"
                step="0.1"
                min="0"
                max="10"
                value={magnitude}
                onChange={(e) => setMagnitude(e.target.value)}
                className="bg-background border-border mono"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label className="mono text-xs uppercase tracking-widest text-muted-foreground">
                Phase
              </Label>
              <Select value={phase} onValueChange={(v) => setPhase(v as typeof phase)}>
                <SelectTrigger className="bg-background border-border">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PHASES.map((p) => (
                    <SelectItem key={p} value={p}>
                      {p.replace(/_/g, " ")}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="mono text-xs uppercase tracking-widest text-muted-foreground">
                Owner
              </Label>
              <Select value={ownerId} onValueChange={setOwnerId}>
                <SelectTrigger className="bg-background border-border">
                  <SelectValue placeholder={owners?.length ? "Select owner" : "Add an owner first"} />
                </SelectTrigger>
                <SelectContent>
                  {owners?.map((o) => (
                    <SelectItem key={o.id} value={o.id}>
                      {o.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-2">
            <Label className="mono text-xs uppercase tracking-widest text-muted-foreground">
              Epicenter (optional)
            </Label>
            <Textarea
              value={epicenter}
              onChange={(e) => setEpicenter(e.target.value)}
              placeholder="Where in the org is this deal originating?"
              className="bg-background border-border min-h-[60px]"
            />
          </div>
        </div>
        <DialogFooter>
          <Button
            variant="ghost"
            onClick={() => setOpen(false)}
            className="mono uppercase text-xs tracking-widest"
          >
            Cancel
          </Button>
          <Button
            disabled={!canSubmit || create.isPending}
            onClick={() =>
              create.mutate({
                data: {
                  name: name.trim(),
                  account: account.trim(),
                  ownerId,
                  phase,
                  valueCents: Math.round(parseFloat(valueDollars || "0") * 100),
                  magnitude: parseFloat(magnitude || "0"),
                  epicenter: epicenter.trim() || undefined,
                },
              })
            }
            className="bg-white text-black hover:bg-gray-200 mono uppercase text-xs tracking-widest"
          >
            {create.isPending ? "Recording..." : "Record Event"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

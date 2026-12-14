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
  useCreateDealActionItem,
  getListDealActionItemsQueryKey,
  getGetDealQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";

export function CreateActionItemDialog({ dealId, trigger }: { dealId: string; trigger: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [dueAt, setDueAt] = useState("");

  const qc = useQueryClient();
  const create = useCreateDealActionItem({
    mutation: {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getListDealActionItemsQueryKey(dealId) });
        qc.invalidateQueries({ queryKey: getGetDealQueryKey(dealId) });
        setOpen(false);
        setTitle("");
        setNotes("");
        setDueAt("");
      },
    },
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="bg-card border-border max-w-md">
        <DialogHeader>
          <DialogTitle className="mono uppercase tracking-widest text-sm">New Action Item</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label className="mono text-xs uppercase tracking-widest text-muted-foreground">Title</Label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Send pricing proposal" className="bg-background border-border" />
          </div>
          <div className="space-y-2">
            <Label className="mono text-xs uppercase tracking-widest text-muted-foreground">Notes</Label>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} className="bg-background border-border min-h-[60px]" />
          </div>
          <div className="space-y-2">
            <Label className="mono text-xs uppercase tracking-widest text-muted-foreground">Due (optional)</Label>
            <Input type="date" value={dueAt} onChange={(e) => setDueAt(e.target.value)} className="bg-background border-border mono" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)} className="mono uppercase text-xs tracking-widest">Cancel</Button>
          <Button
            disabled={!title.trim() || create.isPending}
            onClick={() => create.mutate({
              dealId,
              data: {
                title: title.trim(),
                notes: notes.trim() || undefined,
                status: "open",
                dueAt: dueAt ? new Date(dueAt).toISOString() : undefined,
              },
            })}
            className="bg-white text-black hover:bg-gray-200 mono uppercase text-xs tracking-widest"
          >
            {create.isPending ? "Adding..." : "Add"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

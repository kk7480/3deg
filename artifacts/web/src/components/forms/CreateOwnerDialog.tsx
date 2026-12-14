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
import {
  useCreateOwner,
  getListOwnersQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";

export function CreateOwnerDialog({ trigger }: { trigger: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [title, setTitle] = useState("");

  const qc = useQueryClient();
  const create = useCreateOwner({
    mutation: {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: getListOwnersQueryKey() });
        setOpen(false);
        setName("");
        setEmail("");
        setTitle("");
      },
    },
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="bg-card border-border max-w-md">
        <DialogHeader>
          <DialogTitle className="mono uppercase tracking-widest text-sm">
            Register Seismologist
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label className="mono text-xs uppercase tracking-widest text-muted-foreground">Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} className="bg-background border-border" />
          </div>
          <div className="space-y-2">
            <Label className="mono text-xs uppercase tracking-widest text-muted-foreground">Email</Label>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="bg-background border-border" />
          </div>
          <div className="space-y-2">
            <Label className="mono text-xs uppercase tracking-widest text-muted-foreground">Title</Label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Senior Account Executive" className="bg-background border-border" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)} className="mono uppercase text-xs tracking-widest">Cancel</Button>
          <Button
            disabled={!name.trim() || create.isPending}
            onClick={() => create.mutate({ data: { name: name.trim(), email: email.trim() || undefined, title: title.trim() || undefined } })}
            className="bg-white text-black hover:bg-gray-200 mono uppercase text-xs tracking-widest"
          >
            {create.isPending ? "Registering..." : "Register"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

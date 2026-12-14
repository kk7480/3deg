// Shared 3 Degrees dialogs: save people to a list, start a sequence for people.
import React, { useEffect, useState } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListProspectLists,
  useAddProspectsToList,
  useListSequences,
  useCreateSequence,
  useEnrollInSequence,
  useVerifyProspectEmails,
  useGetOutreachSettings,
  getListProspectListsQueryKey,
  getGetProspectListQueryKey,
  getListSequencesQueryKey,
  getGetSequenceQueryKey,
  getGetOutreachOverviewQueryKey,
  getGetOutreachSettingsQueryKey,
  type Lead,
  type ProspectList,
} from "@workspace/api-client-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { primaryBtn, ghostBtn } from "./bits";

const labelCls = "mono text-xs uppercase tracking-widest text-muted-foreground";
const errMsg = (e: unknown) => (e as { data?: { error?: string } })?.data?.error ?? (e as Error)?.message ?? "Something went wrong";

/** Save search results (leads) or existing contacts to a new or existing list. */
export function SaveToListDialog({
  open, onOpenChange, leads = [], contactIds = [], suggestedName = "", searchId, query, dealId, onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  leads?: Lead[];
  contactIds?: string[];
  suggestedName?: string;
  searchId?: string | null;
  query?: string | null;
  dealId?: string | null;
  onSaved?: (list: ProspectList, contactIds: string[]) => void;
}) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { data: lists } = useListProspectLists(undefined, { query: { enabled: open, queryKey: getListProspectListsQueryKey() } });
  const [listId, setListId] = useState("new");
  const [name, setName] = useState(suggestedName);
  useEffect(() => { if (open) { setName(suggestedName); setListId("new"); } }, [open, suggestedName]);
  const add = useAddProspectsToList({
    mutation: {
      onSuccess: (r) => {
        qc.invalidateQueries({ queryKey: getListProspectListsQueryKey() });
        qc.invalidateQueries({ queryKey: getGetProspectListQueryKey(r.list.id) });
        qc.invalidateQueries({ queryKey: getGetOutreachOverviewQueryKey() });
        toast({ title: `Saved ${r.added} to “${r.list.name}”`, description: r.already ? `${r.already} were already on the list.` : undefined });
        onOpenChange(false);
        onSaved?.(r.list, r.contactIds);
      },
      onError: (e) => toast({ title: "Couldn’t save", description: errMsg(e), variant: "destructive" }),
    },
  });
  const n = leads.length + contactIds.length;
  const canSave = listId !== "new" || name.trim().length > 0;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-card border-border max-w-md">
        <DialogHeader>
          <DialogTitle className="mono uppercase tracking-widest text-sm">Save {n} {n === 1 ? "person" : "people"} to a list</DialogTitle>
          <DialogDescription className="text-xs">People are stored once, by email. Anyone already on the list is skipped.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          {!!lists?.length && (
            <div className="space-y-2">
              <Label className={labelCls}>List</Label>
              <Select value={listId} onValueChange={setListId}>
                <SelectTrigger className="bg-background border-border"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="new">+ New list</SelectItem>
                  {lists.map((l) => <SelectItem key={l.id} value={l.id}>{l.name} ({l.size})</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          )}
          {listId === "new" && (
            <div className="space-y-2">
              <Label className={labelCls}>New list name</Label>
              <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Berlin fintech CTOs" className="bg-background border-border" />
            </div>
          )}
        </div>
        <DialogFooter>
          <button className={ghostBtn} onClick={() => onOpenChange(false)}>Cancel</button>
          <button
            className={primaryBtn}
            disabled={!canSave || add.isPending || n === 0}
            onClick={() => add.mutate({ listId, data: { name: name.trim(), query: query ?? undefined, searchId: searchId ?? undefined, dealId: dealId ?? undefined, leads, contactIds } })}
          >
            {add.isPending ? "Saving…" : "Save"}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Enroll contacts (or a whole list) into a sequence, optionally verifying unverified emails first. */
export function StartSequenceDialog({
  open, onOpenChange, contactIds = [], listId, count, unverifiedEmails = [], onStarted,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  contactIds?: string[];
  listId?: string;
  count: number;
  unverifiedEmails?: string[];
  onStarted?: (sequenceId: string) => void;
}) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { data: sequences } = useListSequences({ query: { enabled: open, queryKey: getListSequencesQueryKey() } });
  const { data: settings } = useGetOutreachSettings({ query: { enabled: open, queryKey: getGetOutreachSettingsQueryKey() } });
  const [sequenceId, setSequenceId] = useState<string>("new");
  const [name, setName] = useState("");
  const [verify, setVerify] = useState(true);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) setSequenceId(sequences?.[0]?.id ?? "new"); }, [open, sequences]);

  const create = useCreateSequence();
  const enroll = useEnrollInSequence();
  const verifyEmails = useVerifyProspectEmails();

  async function start() {
    setBusy(true);
    try {
      let id = sequenceId;
      if (id === "new") id = (await create.mutateAsync({ data: { name: name.trim() || "New sequence" } })).id;
      let invalid = 0;
      if (verify && unverifiedEmails.length) {
        const r = await verifyEmails.mutateAsync({ data: { emails: unverifiedEmails } });
        invalid = Object.values(r.results).filter((v) => v.verification?.status === "invalid").length;
      }
      // Invalid emails are refused server-side at enrollment, so verifying first is enough.
      const r = await enroll.mutateAsync({ sequenceId: id, data: contactIds.length ? { contactIds } : { listId } });
      qc.invalidateQueries({ queryKey: getListSequencesQueryKey() });
      qc.invalidateQueries({ queryKey: getGetSequenceQueryKey(id) });
      qc.invalidateQueries({ queryKey: getListProspectListsQueryKey() });
      if (listId) qc.invalidateQueries({ queryKey: getGetProspectListQueryKey(listId) });
      qc.invalidateQueries({ queryKey: getGetOutreachOverviewQueryKey() });
      const reasons = [...new Set(r.skipped.map((s) => s.reason))].join(", ");
      toast({
        title: `${r.enrolled} started`,
        description: [r.skipped.length ? `${r.skipped.length} skipped (${reasons})` : "", invalid ? `${invalid} invalid emails found` : ""].filter(Boolean).join(" · ") || "Step 1 is on its way; later steps follow their delays.",
      });
      onOpenChange(false);
      onStarted?.(id);
    } catch (e) {
      toast({ title: "Couldn’t start the sequence", description: errMsg(e), variant: "destructive" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-card border-border max-w-md">
        <DialogHeader>
          <DialogTitle className="mono uppercase tracking-widest text-sm">Start a sequence · {count} {count === 1 ? "person" : "people"}</DialogTitle>
          <DialogDescription className="text-xs">Anyone who replies, bounces or unsubscribes is stopped automatically.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label className={labelCls}>Sequence</Label>
            <Select value={sequenceId} onValueChange={setSequenceId}>
              <SelectTrigger className="bg-background border-border"><SelectValue /></SelectTrigger>
              <SelectContent>
                {sequences?.map((s) => <SelectItem key={s.id} value={s.id}>{s.name} · {s.steps.length} emails</SelectItem>)}
                <SelectItem value="new">+ New from the 4-email template</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {sequenceId === "new" && (
            <div className="space-y-2">
              <Label className={labelCls}>Sequence name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Agency intro — Q1" className="bg-background border-border" />
            </div>
          )}
          {unverifiedEmails.length > 0 && (
            <label className="flex items-start gap-2 text-sm cursor-pointer">
              <Checkbox checked={verify} onCheckedChange={(v) => setVerify(Boolean(v))} className="mt-0.5" />
              <span>Verify {unverifiedEmails.length} unverified {unverifiedEmails.length === 1 ? "email" : "emails"} first <span className="text-muted-foreground">(~{unverifiedEmails.length * 0.5} credits) and skip invalid ones</span></span>
            </label>
          )}
          {settings && (!settings.fromName || !settings.fromEmail) && (
            <p className="text-xs border border-butter/40 text-butter rounded-sm p-2">
              Add your name and sending address in <Link href="/3deg/settings" className="underline">Outreach settings</Link>; they fill <code className="mono">{"{{sender_name}}"}</code>.
            </p>
          )}
          {settings?.simulatedSending && (
            <p className="text-xs border border-border text-muted-foreground rounded-sm p-2">
              Sending is <span className="text-foreground">simulated</span>: emails go to the Signals outbox; nothing is delivered yet.
            </p>
          )}
        </div>
        <DialogFooter>
          <button className={ghostBtn} onClick={() => onOpenChange(false)}>Cancel</button>
          <button className={primaryBtn} disabled={busy || count === 0} onClick={start}>{busy ? "Starting…" : "Start sequence"}</button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Plus, Copy, Pencil, Trash2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { db, uid, now } from "@/lib/db";
import { BUILTIN_TEMPLATES, templateIcon } from "@/lib/templates";
import { Panel } from "./Panel";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";

function TemplateDialog({ value, onClose }) {
  const [t, setT] = useState(value);
  const save = async () => {
    if (!t.name.trim() || !t.prompt.trim()) return toast.error("Name and prompt are required");
    await db.templates.put({ ...t, name: t.name.trim(), id: t.id || uid(), createdAt: t.createdAt || now() });
    toast.success("Template saved");
    onClose();
  };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-2xl overflow-y-auto border-[#2E3548] bg-[#12151E] p-4 sm:p-6" data-testid="template-dialog">
        <DialogHeader>
          <DialogTitle className="font-display">{value.id ? "Edit template" : "New document template"}</DialogTitle>
          <DialogDescription>Describe the document you want. The transcript is attached automatically.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5"><Label>Name</Label><Input value={t.name} onChange={(e) => setT({ ...t, name: e.target.value })} placeholder="Sales call debrief" data-testid="template-name-input" /></div>
          <div className="space-y-1.5"><Label>Short description</Label><Input value={t.description} onChange={(e) => setT({ ...t, description: e.target.value })} placeholder="Objections, buying signals, next steps" data-testid="template-description-input" /></div>
          <div className="space-y-1.5">
            <Label>Prompt</Label>
            <Textarea rows={9} value={t.prompt} onChange={(e) => setT({ ...t, prompt: e.target.value })} placeholder="Write a sales call debrief with sections: Customer pains, Objections, Buying signals, Pricing discussed, Next steps with owners…" className="font-mono text-xs" data-testid="template-prompt-input" />
          </div>
        </div>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={save} data-testid="template-save-btn">Save template</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Card({ t, actions }) {
  const Icon = templateIcon(t);
  return (
    <div className="group flex min-w-0 flex-col rounded-xl border border-[#2E3548] bg-[#12151E] p-5 transition-colors hover:border-indigo-500/40" data-testid={`template-card-${t.id}`}>
      <div className="flex items-start justify-between">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#1A1E2B] text-indigo-300"><Icon className="h-4 w-4" /></div>
        <div className="flex gap-1 opacity-70 group-hover:opacity-100">{actions}</div>
      </div>
      <h3 className="mt-4 break-words font-display text-base font-semibold text-white">{t.name}</h3>
      <p className="mt-1 break-words text-xs text-slate-400">{t.description || "Custom prompt"}</p>
      <p className="mt-3 break-words line-clamp-3 font-mono text-[11px] leading-relaxed text-slate-500">{t.prompt}</p>
    </div>
  );
}

const blank = { name: "", description: "", prompt: "" };

export function TemplatesSettings() {
  const custom = useLiveQuery(() => db.templates.orderBy("createdAt").toArray(), [], []);
  const [editing, setEditing] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  const iconBtn = (Icon, onClick, title, testId) => (
    <Button size="icon" variant="ghost" className="h-8 w-8" onClick={onClick} title={title} data-testid={testId}><Icon className="h-3.5 w-3.5" /></Button>
  );

  return (
    <div data-testid="templates-page">
      <Panel title="Document templates" description="Turn any transcript into the document your team needs. Duplicate a built-in or write your own prompt." testId="templates-panel"
        right={<Button onClick={() => setEditing(blank)} className="shrink-0" data-testid="new-template-btn"><Plus className="mr-1.5 h-4 w-4" />New template</Button>}
      />

      <h2 className="mt-8 font-mono text-[11px] uppercase tracking-[0.2em] text-slate-500">Your templates</h2>
      <div className="mt-3 grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-3" data-testid="custom-templates-grid">
        {custom.map((t) => (
          <Card key={t.id} t={t} actions={<>{iconBtn(Pencil, () => setEditing(t), "Edit", `edit-template-${t.id}`)}{iconBtn(Trash2, () => setToDelete(t), "Delete", `delete-template-${t.id}`)}</>} />
        ))}
        {!custom.length && (
          <button onClick={() => setEditing(blank)} className="flex min-h-[180px] flex-col items-center justify-center rounded-xl border border-dashed border-[#2E3548] text-sm text-slate-500 hover:border-indigo-500/50 hover:text-slate-300" data-testid="empty-custom-template-btn">
            <Sparkles className="mb-2 h-5 w-5" />Create your first custom prompt
          </button>
        )}
      </div>

      <h2 className="mt-10 font-mono text-[11px] uppercase tracking-[0.2em] text-slate-500">Built-in</h2>
      <div className="mt-3 grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {BUILTIN_TEMPLATES.map((t) => (
          <Card key={t.id} t={t} actions={iconBtn(Copy, () => setEditing({ name: `${t.name} (custom)`, description: t.description, prompt: t.prompt }), "Duplicate", `duplicate-template-${t.id}`)} />
        ))}
      </div>
      {editing && <TemplateDialog value={editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)} title={`Delete “${toDelete?.name}”?`} description="This custom template will be removed. Documents already generated stay." onConfirm={() => db.templates.delete(toDelete.id).then(() => toast.success("Template deleted"))} />
    </div>
  );
}

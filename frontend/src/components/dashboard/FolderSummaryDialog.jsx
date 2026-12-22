import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { Layers, Loader2, Sparkles, ChevronLeft } from "lucide-react";
import { toast } from "sonner";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { DocViewer } from "@/components/docs/DocViewer";
import { db } from "@/lib/db";
import { BUILTIN_TEMPLATES, templateIcon } from "@/lib/templates";
import { generateFolderDocument, folderDocKey } from "@/lib/actions";
import { isConfigured } from "@/lib/providers";
import { useSettings } from "@/lib/settings";
import { fmtDate, fmtTime } from "@/lib/format";

function SessionPicker({ sessions, picked, setPicked }) {
  const all = sessions.length > 0 && picked.length === sessions.length;
  const toggle = (id) => setPicked(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]);
  return (
    <div className="rounded-lg border border-[#1f2433]">
      <div className="flex items-center justify-between border-b border-[#1f2433] px-3 py-2 text-xs text-slate-400">
        <span data-testid="folder-summary-picked-count">{picked.length} of {sessions.length} transcribed sessions</span>
        <button onClick={() => setPicked(all ? [] : sessions.map((s) => s.id))} className="text-indigo-300 hover:text-indigo-200" data-testid="folder-summary-toggle-all">{all ? "Select none" : "Select all"}</button>
      </div>
      <div className="max-h-48 overflow-y-auto scroll-thin">
        {sessions.map((s) => (
          <label key={s.id} className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm hover:bg-[#12151E]">
            <Checkbox checked={picked.includes(s.id)} onCheckedChange={() => toggle(s.id)} data-testid={`folder-summary-session-${s.id}`} />
            <span className="flex-1 truncate text-slate-200">{s.title}</span>
            <span className="font-mono text-[10px] text-slate-500">{fmtTime(s.duration)}</span>
          </label>
        ))}
        {!sessions.length && <p className="px-3 py-4 text-xs text-slate-500" data-testid="folder-summary-no-sessions">No transcribed sessions in this folder yet.</p>}
      </div>
    </div>
  );
}

export function FolderSummaryDialog({ folder, open, onOpenChange }) {
  const navigate = useNavigate();
  const { settings } = useSettings();
  const custom = useLiveQuery(() => db.templates.orderBy("createdAt").toArray(), [], []);
  const docs = useLiveQuery(() => db.documents.where("sessionId").equals(folderDocKey(folder.id)).reverse().sortBy("createdAt"), [folder.id], []);
  const sessions = useLiveQuery(() => db.sessions.where("folderId").equals(folder.id).reverse().sortBy("createdAt"), [folder.id], []);
  const ready = useMemo(() => sessions.filter((s) => s.segments?.length), [sessions]);
  const cancelRef = useRef(false);
  const templates = [...BUILTIN_TEMPLATES, ...custom];
  const [tab, setTab] = useState("new");
  const [templateId, setTemplateId] = useState("brief");
  const [picked, setPicked] = useState([]);
  const [extra, setExtra] = useState("");
  const [stage, setStage] = useState("");
  const [stream, setStream] = useState(null);
  const [viewId, setViewId] = useState(null);
  const viewDoc = docs.find((d) => d.id === viewId);

  useEffect(() => {
    if (!open) return;
    setPicked(ready.map((s) => s.id));
    cancelRef.current = false;
    setViewId(null);
    setTab("new");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const run = async () => {
    if (!isConfigured(settings.chat)) {
      toast.error("Set up an AI chat provider first", { action: { label: "Open settings", onClick: () => navigate("/app/settings/providers") } });
      return;
    }
    const template = templates.find((t) => t.id === templateId);
    cancelRef.current = false;
    setStream("");
    setStage("Preparing…");
    try {
      const doc = await generateFolderDocument(folder, ready.filter((s) => picked.includes(s.id)), template, settings.chat, { extra, onToken: setStream, onStage: setStage, cancelled: () => cancelRef.current });
      toast.success("Folder document saved");
      setViewId(doc.id);
      setTab("saved");
    } catch (e) {
      toast.error(e.message);
    } finally {
      setStream(null);
      setStage("");
    }
  };

  const busy = stream !== null;
  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto border-[#2E3548] bg-[#12151E] scroll-thin" data-testid="folder-summary-dialog">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display text-xl"><Layers className="h-5 w-5 text-amber-400" />Folder summary · {folder.name}</DialogTitle>
          <DialogDescription>One combined document from every transcript in this folder, such as a whole playlist or project.</DialogDescription>
        </DialogHeader>
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="bg-[#0B0D12]">
            <TabsTrigger value="new" disabled={busy} data-testid="folder-summary-tab-new">New</TabsTrigger>
            <TabsTrigger value="saved" disabled={busy} data-testid="folder-summary-tab-saved">Saved ({docs.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="new" className="space-y-4">
            {busy ? (
              <div data-testid="folder-summary-progress">
                <div className="flex items-center gap-2 text-sm text-cyan-200"><Loader2 className="h-4 w-4 animate-spin" /><span className="flex-1">{stage}</span>
                  <Button size="sm" variant="ghost" onClick={() => { cancelRef.current = true; setStage("Cancelling after the current step…"); }} data-testid="folder-summary-cancel-btn">Cancel</Button>
                </div>
                {stream && <div className="doc-md mt-3 max-h-[50vh] overflow-y-auto rounded-lg border border-[#1f2433] bg-[#0B0D12] p-5 scroll-thin" data-testid="folder-summary-stream"><ReactMarkdown remarkPlugins={[remarkGfm]}>{stream}</ReactMarkdown></div>}
              </div>
            ) : (
              <>
                <div className="flex flex-wrap gap-2" data-testid="folder-summary-templates">
                  {templates.map((t) => {
                    const Icon = templateIcon(t);
                    return (
                      <button key={t.id} onClick={() => setTemplateId(t.id)} data-testid={`folder-summary-template-${t.id}`}
                        className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition-colors ${templateId === t.id ? "border-amber-400 bg-amber-400/10 text-amber-200" : "border-[#2E3548] text-slate-300 hover:border-slate-500"}`}>
                        <Icon className="h-3.5 w-3.5" />{t.name}
                      </button>
                    );
                  })}
                </div>
                <SessionPicker sessions={ready} picked={picked} setPicked={setPicked} />
                <Input value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="Extra instructions (optional), e.g. focus on pricing objections" data-testid="folder-summary-extra-input" />
                <p className="text-[11px] text-slate-500">Large folders are condensed session by session first. Those notes are cached, so the next run is faster.</p>
                <div className="flex justify-end">
                  <Button onClick={run} disabled={!picked.length} className="bg-amber-500 font-semibold text-slate-950 hover:bg-amber-400" data-testid="folder-summary-generate-btn">
                    <Sparkles className="mr-2 h-4 w-4" />Generate from {picked.length} session{picked.length === 1 ? "" : "s"}
                  </Button>
                </div>
              </>
            )}
          </TabsContent>

          <TabsContent value="saved">
            {viewDoc ? (
              <div className="space-y-3">
                <button onClick={() => setViewId(null)} className="flex items-center gap-1 text-xs text-slate-400 hover:text-white" data-testid="folder-summary-back-btn"><ChevronLeft className="h-3.5 w-3.5" />All folder documents</button>
                <DocViewer key={viewDoc.id} doc={viewDoc} onDeleted={() => setViewId(null)} />
              </div>
            ) : (
              <div className="space-y-1.5" data-testid="folder-summary-saved-list">
                {docs.map((d) => (
                  <button key={d.id} onClick={() => setViewId(d.id)} className="flex w-full items-center gap-3 rounded-lg border border-[#1f2433] px-4 py-3 text-left hover:border-slate-600" data-testid={`folder-doc-${d.id}`}>
                    <Layers className="h-4 w-4 shrink-0 text-amber-400" />
                    <span className="flex-1 truncate text-sm text-slate-100">{d.title}</span>
                    <span className="font-mono text-[10px] text-slate-500">{fmtDate(d.createdAt)}</span>
                  </button>
                ))}
                {!docs.length && <p className="py-8 text-center text-sm text-slate-500" data-testid="folder-summary-saved-empty">No folder documents yet.</p>}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

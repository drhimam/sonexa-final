import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { Loader2, Sparkles, Plus } from "lucide-react";
import { toast } from "sonner";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { db } from "@/lib/db";
import { BUILTIN_TEMPLATES, templateIcon } from "@/lib/templates";
import { generateDocument } from "@/lib/actions";
import { isConfigured } from "@/lib/providers";
import { useSettings } from "@/lib/settings";
import { DocViewer } from "@/components/docs/DocViewer";

export function DocumentPane({ session, viewDocId, setViewDocId }) {
  const navigate = useNavigate();
  const { settings } = useSettings();
  const custom = useLiveQuery(() => db.templates.orderBy("createdAt").toArray(), [], []);
  const viewDoc = useLiveQuery(() => (viewDocId ? db.documents.get(viewDocId) : null), [viewDocId]);
  const all = [...BUILTIN_TEMPLATES, ...custom];
  const [tplId, setTplId] = useState(settings.prefs.defaultTemplate);
  const [extra, setExtra] = useState("");
  const [stream, setStream] = useState(null);
  const tpl = all.find((t) => t.id === tplId) || all[0];
  const ready = session.segments?.length > 0;

  const generate = async () => {
    if (!isConfigured(settings.chat)) {
      toast.error("Set up an AI chat provider first", { action: { label: "Open settings", onClick: () => navigate("/app/settings/providers") } });
      return;
    }
    setStream("");
    setViewDocId(null);
    try {
      const doc = await generateDocument(session, tpl, settings.chat, { extra, onToken: setStream });
      setViewDocId(doc.id);
      toast.success(`${tpl.name} saved`);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setStream(null);
    }
  };

  return (
    <div className="p-4" data-testid="document-pane">
      <div className="flex flex-wrap gap-2" data-testid="template-chips">
        {all.map((t) => {
          const Icon = templateIcon(t);
          return (
            <button key={t.id} onClick={() => setTplId(t.id)} data-testid={`template-chip-${t.id}`} className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition-colors ${tplId === t.id ? "border-indigo-500 bg-indigo-500/15 text-indigo-100" : "border-[#2E3548] text-slate-400 hover:text-slate-200"}`}>
              <Icon className="h-3.5 w-3.5" />{t.name}
            </button>
          );
        })}
        <button onClick={() => navigate("/app/settings/templates")} className="flex items-center gap-1 rounded-full border border-dashed border-[#2E3548] px-3 py-1.5 text-xs text-slate-500 hover:text-slate-300" data-testid="add-custom-template-chip"><Plus className="h-3.5 w-3.5" />Custom prompt</button>
      </div>

      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <Input value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="Optional: extra instructions (tone, length, audience)…" className="h-10 min-w-0 text-xs" data-testid="doc-extra-instructions-input" />
        <Button onClick={generate} disabled={!ready || stream !== null} className="h-10 w-full shrink-0 bg-amber-500 font-semibold text-slate-950 hover:bg-amber-400 sm:w-auto" data-testid="generate-document-btn">
          {stream !== null ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}Generate
        </Button>
      </div>
      {!ready && <p className="mt-2 text-xs text-slate-500">Transcribe this session to generate documents.</p>}

      <div className="mt-4">
        {stream !== null && (
          <div className="doc-md max-h-[560px] overflow-y-auto rounded-lg border border-[#1f2433] bg-[#0B0D12] p-5 scroll-thin" data-testid="document-streaming-output">
            {stream ? <ReactMarkdown remarkPlugins={[remarkGfm]}>{stream}</ReactMarkdown> : <span className="text-slate-500">Writing {tpl.name.toLowerCase()}…</span>}
          </div>
        )}
        {stream === null && viewDoc && <DocViewer key={viewDoc.id} doc={viewDoc} onDeleted={() => setViewDocId(null)} />}
        {stream === null && !viewDoc && ready && (
          <div className="rounded-lg border border-dashed border-[#2E3548] px-6 py-14 text-center text-sm text-slate-500" data-testid="document-empty">
            Pick a template and hit Generate. Documents are saved to this session automatically.
          </div>
        )}
      </div>
    </div>
  );
}

import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Sparkles, Loader2, Copy, Download, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Button } from "@/components/ui/button";
import { enhanceTranscript } from "@/lib/actions";
import { isConfigured } from "@/lib/providers";
import { useSettings } from "@/lib/settings";
import { fmtDate, downloadFile, slug } from "@/lib/format";

export function EnhancedPane({ session }) {
  const navigate = useNavigate();
  const { settings } = useSettings();
  const [stream, setStream] = useState(null);
  const enhanced = session.enhanced;
  const ready = session.segments?.length > 0;

  const run = async () => {
    if (!isConfigured(settings.chat)) {
      toast.error("Set up an AI chat provider first", { action: { label: "Open settings", onClick: () => navigate("/app/settings/providers") } });
      return;
    }
    setStream("");
    try {
      await enhanceTranscript(session, settings.chat, setStream);
      toast.success("Enhanced transcript saved");
    } catch (e) {
      toast.error(e.message);
    } finally {
      setStream(null);
    }
  };

  const content = stream ?? enhanced?.content;
  return (
    <div className="p-5" data-testid="enhanced-pane">
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h3 className="font-display text-sm font-semibold text-white">Enhanced transcript</h3>
          <p className="text-xs text-slate-500">
            {enhanced && stream === null ? `Generated ${fmtDate(enhanced.createdAt)} · ${enhanced.model}` : "AI-cleaned: no filler words, fixed punctuation, readable paragraphs, timestamps kept."}
          </p>
        </div>
        {enhanced && stream === null && (
          <>
            <Button size="icon" variant="ghost" title="Copy" onClick={() => navigator.clipboard.writeText(enhanced.content).then(() => toast.success("Copied"))} data-testid="enhanced-copy-btn"><Copy className="h-4 w-4" /></Button>
            <Button size="icon" variant="ghost" title="Download .md" onClick={() => downloadFile(`${slug(session.title)}-enhanced.md`, enhanced.content, "text/markdown")} data-testid="enhanced-download-btn"><Download className="h-4 w-4" /></Button>
          </>
        )}
        <Button onClick={run} disabled={!ready || stream !== null} className="bg-amber-500 font-semibold text-slate-950 hover:bg-amber-400" data-testid="enhance-transcript-btn">
          {stream !== null ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : enhanced ? <RefreshCw className="mr-2 h-4 w-4" /> : <Sparkles className="mr-2 h-4 w-4" />}
          {enhanced ? "Regenerate" : "Enhance transcript"}
        </Button>
      </div>
      <div className="mt-4">
        {content ? (
          <div className="doc-md max-h-[70vh] overflow-y-auto rounded-lg border border-[#1f2433] bg-[#0B0D12] p-6 scroll-thin" data-testid="enhanced-content">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-[#2E3548] px-6 py-16 text-center text-sm text-slate-500" data-testid="enhanced-empty">
            {stream !== null ? "Polishing transcript…" : ready ? "Turn the raw transcript into a clean, readable version." : "Transcribe this session first."}
          </div>
        )}
      </div>
    </div>
  );
}

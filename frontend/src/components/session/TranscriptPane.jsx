import { useEffect, useRef, useState } from "react";
import { Search, Copy, Download, Pencil, Check, Wand2, Loader2, Captions } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { updateSession } from "@/lib/actions";
import { useSettings } from "@/lib/settings";
import { fmtTime, transcriptText, toSrt, downloadFile, slug } from "@/lib/format";

function Segment({ seg, active, jumped, editing, showTs, onSeek, onChange }) {
  const ref = useRef(null);
  const { settings } = useSettings();
  useEffect(() => {
    if (active && settings.prefs.autoScroll && !editing) ref.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [active, editing, settings.prefs.autoScroll]);
  useEffect(() => {
    if (jumped) ref.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [jumped]);
  return (
    <div ref={ref} className={`group flex gap-3 rounded-lg px-3 py-2 transition-colors ${active ? "bg-indigo-500/10" : "hover:bg-[#1A1E2B]"} ${jumped ? "ring-1 ring-amber-400/60" : ""}`} data-testid={`transcript-segment-${seg.id}`}>
      {showTs && (
        <button onClick={() => onSeek(seg.start)} className={`shrink-0 pt-0.5 font-mono text-[11px] tabular-nums ${active ? "text-indigo-300" : "text-slate-500 hover:text-indigo-300"}`} data-testid={`segment-seek-${seg.id}`}>
          {fmtTime(seg.start)}
        </button>
      )}
      <div className="min-w-0 flex-1">
        {editing ? (
          <>
            <input defaultValue={seg.speaker} placeholder="Speaker" onBlur={(e) => onChange({ speaker: e.target.value })} className="mb-1 w-32 rounded border border-[#2E3548] bg-[#0B0D12] px-2 py-0.5 text-[11px] text-amber-300 outline-none focus:border-indigo-500" />
            <textarea defaultValue={seg.text} onBlur={(e) => onChange({ text: e.target.value })} rows={Math.max(2, Math.ceil(seg.text.length / 80))} className="w-full resize-y rounded border border-[#2E3548] bg-[#0B0D12] px-2 py-1 text-sm text-slate-200 outline-none focus:border-indigo-500" data-testid={`segment-edit-${seg.id}`} />
          </>
        ) : (
          <p className="text-sm leading-relaxed text-slate-300">
            {seg.speaker && <span className="mr-2 font-semibold text-amber-300">{seg.speaker}:</span>}
            {seg.text}
          </p>
        )}
      </div>
    </div>
  );
}

export function TranscriptPane({ session, time, seek, hasAudio, onTranscribe, busy, jumpTo }) {
  const { settings, update } = useSettings();
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState(false);
  const segs = session.segments || [];
  const shown = q ? segs.filter((s) => s.text.toLowerCase().includes(q.toLowerCase())) : segs;
  const activeId = segs.find((s) => time >= s.start && time < s.end)?.id;
  const jumpId = jumpTo ? (segs.find((s) => jumpTo.t >= s.start - 0.05 && jumpTo.t < s.end) || segs.find((s) => s.start >= jumpTo.t))?.id : undefined;

  const changeSeg = (id, patch) => {
    const next = segs.map((s) => (s.id === id ? { ...s, ...patch } : s));
    updateSession(session.id, { segments: next, text: next.map((s) => s.text).join(" ") });
  };
  const copy = () => navigator.clipboard.writeText(transcriptText(session, settings.prefs.showTimestamps)).then(() => toast.success("Transcript copied"));

  return (
    <div className="flex max-h-[720px] min-h-[420px] flex-col rounded-xl border border-[#2E3548] bg-[#12151E]" data-testid="transcript-pane">
      <div className="flex flex-wrap items-center gap-1.5 border-b border-[#1f2433] px-3 py-2 sm:flex-nowrap sm:gap-2 sm:px-4 sm:py-3">
        <h3 className="mr-auto basis-full font-display text-sm font-semibold text-white sm:basis-auto">Transcript</h3>
        {segs.length > 0 && (
          <>
            <div className="relative order-last w-full sm:order-none sm:w-36">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find" className="h-8 w-full pl-8 text-xs sm:w-36" data-testid="transcript-search-input" />
            </div>
            <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => update("prefs", { showTimestamps: !settings.prefs.showTimestamps })} title="Toggle timestamps" data-testid="toggle-timestamps-btn"><Captions className="h-4 w-4" /></Button>
            <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setEditing(!editing)} title={editing ? "Done editing" : "Edit transcript"} data-testid="edit-transcript-btn">{editing ? <Check className="h-4 w-4 text-emerald-400" /> : <Pencil className="h-4 w-4" />}</Button>
            <Button size="icon" variant="ghost" className="h-8 w-8" onClick={copy} title="Copy" data-testid="copy-transcript-btn"><Copy className="h-4 w-4" /></Button>
            <DropdownMenu>
              <DropdownMenuTrigger className="rounded-md p-2 text-slate-300 hover:bg-[#24293A]" data-testid="export-transcript-menu"><Download className="h-4 w-4" /></DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => downloadFile(`${slug(session.title)}.txt`, transcriptText(session))} data-testid="export-transcript-txt">Text (.txt)</DropdownMenuItem>
                <DropdownMenuItem onClick={() => downloadFile(`${slug(session.title)}.srt`, toSrt(session))} data-testid="export-transcript-srt">Subtitles (.srt)</DropdownMenuItem>
                <DropdownMenuItem onClick={() => downloadFile(`${slug(session.title)}.md`, `# ${session.title}\n\n${transcriptText(session)}`, "text/markdown")} data-testid="export-transcript-md">Markdown (.md)</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        )}
      </div>
      <div className="flex-1 space-y-0.5 overflow-y-auto p-2 scroll-thin" data-testid="transcript-segments">
        {shown.map((s) => (
          <Segment key={s.id} seg={s} active={s.id === activeId} jumped={s.id === jumpId ? jumpTo.at : 0} editing={editing} showTs={settings.prefs.showTimestamps} onSeek={seek} onChange={(p) => changeSeg(s.id, p)} />
        ))}
        {!segs.length && (
          <div className="flex h-full flex-col items-center justify-center px-8 py-16 text-center" data-testid="transcript-empty">
            <p className="text-sm text-slate-400">{session.source === "youtube" ? (busy ? "Fetching transcript from YouTube…" : "Fetch this video's transcript with your YouTube transcript key.") : hasAudio ? "Audio is saved on this device. Transcribe it with your provider." : "Record or attach audio to get a transcript."}</p>
            {hasAudio && (
              <Button className="mt-4" onClick={onTranscribe} disabled={busy} data-testid="transcript-empty-transcribe-btn">
                {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Wand2 className="mr-2 h-4 w-4" />}Transcribe now
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

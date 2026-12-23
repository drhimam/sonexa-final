import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { ChevronLeft, Wand2, Loader2, Trash2, FileAudio2, AlertTriangle, RotateCw, MoreHorizontal } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { db } from "@/lib/db";
import { runTranscription, runYoutubeTranscription, ytIsPolling, updateSession, deleteSession, saveAudio, generateDocument, canResume } from "@/lib/actions";
import { ytConfigured, ytWatchUrl } from "@/lib/youtube";
import { VideoCard } from "@/components/session/VideoCard";
import { isConfigured } from "@/lib/providers";
import { BUILTIN_TEMPLATES } from "@/lib/templates";
import { useSettings } from "@/lib/settings";
import { fmtDate } from "@/lib/format";
import { StatusPill, SourceIcon } from "@/components/common/Bits";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Recorder } from "@/components/session/Recorder";
import { AudioTimeline } from "@/components/session/AudioTimeline";
import { TranscriptPane } from "@/components/session/TranscriptPane";
import { DocumentPane } from "@/components/session/DocumentPane";
import { ChatPane } from "@/components/session/ChatPane";
import { SavedDocs } from "@/components/session/SavedDocs";
import { EnhancedPane } from "@/components/session/EnhancedPane";

function AttachAudio({ sessionId }) {
  return (
    <label className="flex cursor-pointer flex-col items-center rounded-xl border border-dashed border-[#2E3548] bg-[#12151E] px-6 py-10 text-center transition-colors hover:border-indigo-500/50" data-testid="attach-audio-dropzone">
      <FileAudio2 className="h-7 w-7 text-slate-500" />
      <span className="mt-3 text-sm text-slate-300">Attach an audio or video file to this session</span>
      <input type="file" accept="audio/*,video/*" className="hidden" data-testid="attach-audio-input" onChange={(e) => e.target.files?.[0] && saveAudio(sessionId, e.target.files[0], e.target.files[0].name)} />
    </label>
  );
}

export default function SessionPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { settings } = useSettings();
  const session = useLiveQuery(() => db.sessions.get(id).then((s) => s || null), [id]);
  const audio = useLiveQuery(() => db.audio.get(id).then((a) => a || null), [id]);
  const folder = useLiveQuery(() => (session ? db.folders.get(session.folderId) : null), [session?.folderId]);
  const customTemplates = useLiveQuery(() => db.templates.toArray(), [], []);
  const audioRef = useRef(null);
  const [time, setTime] = useState(0);
  const [tab, setTab] = useState("transcript");
  const [viewDocId, setViewDocId] = useState(null);
  const [savedDocId, setSavedDocId] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const [jumpTo, setJumpTo] = useState(null);
  const autoRan = useRef(false);

  useEffect(() => {
    setTab("transcript");
    setViewDocId(null);
    setSavedDocId(null);
    setTime(0);
    setJumpTo(null);
    autoRan.current = false;
  }, [id]);

  useEffect(() => {
    const t = params.get("t");
    const doc = params.get("doc");
    const tabParam = params.get("tab");
    if (t === null && !doc && !tabParam) return;
    if (t !== null) {
      setTab("transcript");
      setTime(+t);
      setJumpTo({ t: +t, at: Date.now() });
      if (audioRef.current) audioRef.current.currentTime = +t;
    }
    if (doc) {
      setSavedDocId(doc);
      setTab("saved");
    }
    if (tabParam) setTab(tabParam);
    const next = new URLSearchParams(params);
    ["t", "doc", "tab"].forEach((k) => next.delete(k));
    setParams(next, { replace: true });
  }, [id, params, setParams]);

  const src = useMemo(() => (audio?.blob ? URL.createObjectURL(audio.blob) : null), [audio?.blob]);
  useEffect(() => () => src && URL.revokeObjectURL(src), [src]);

  const ytVideo = session?.source === "youtube" && !audio ? session.youtube?.videoId : null;
  const seek = useCallback((t) => {
    if (ytVideo) return void window.open(ytWatchUrl(ytVideo, t), "_blank", "noopener");
    if (!audioRef.current) return;
    audioRef.current.currentTime = t;
    audioRef.current.play().catch(() => {});
  }, [ytVideo]);

  const transcribe = useCallback(async (fresh = false) => {
    const yt = Boolean(ytVideo);
    const cfg = yt ? settings.youtube : settings.transcription;
    if (yt ? !ytConfigured(cfg) : !isConfigured(cfg)) {
      toast.error(yt ? "Connect your YouTube transcript key first" : "Set up a transcription provider first", { action: { label: "Open settings", onClick: () => navigate(yt ? "/app/settings/providers#youtube" : "/app/settings/providers") } });
      return;
    }
    const tId = toast.loading(yt ? "Fetching transcript from YouTube…" : "Transcribing…");
    try {
      const res = yt ? await runYoutubeTranscription(id, cfg, { fresh: true }) : await runTranscription(id, cfg, { fresh: fresh === true });
      if (!res) return toast.dismiss(tId);
      toast.success(`Transcribed ${res.segments.length} segment${res.segments.length === 1 ? "" : "s"}`, { id: tId });
      if (settings.prefs.autoGenerate && isConfigured(settings.chat)) {
        const all = [...BUILTIN_TEMPLATES, ...customTemplates];
        const tpl = all.find((t) => t.id === settings.prefs.defaultTemplate) || BUILTIN_TEMPLATES[0];
        const fresh = await db.sessions.get(id);
        const doc = await generateDocument(fresh, tpl, settings.chat, {});
        setViewDocId(doc.id);
        setTab("document");
        toast.success(`${tpl.name} generated`);
      }
    } catch (e) {
      toast.error(e.message, { id: tId });
    }
  }, [id, settings, navigate, customTemplates, ytVideo]);

  useEffect(() => {
    if (params.get("auto") && audio && session?.status === "audio" && !autoRan.current) {
      autoRan.current = true;
      setParams({}, { replace: true });
      if (settings.prefs.autoTranscribe && isConfigured(settings.transcription)) transcribe();
    }
  }, [params, audio, session?.status, settings, transcribe, setParams]);

  useEffect(() => {
    if (!ytVideo || !session) return;
    if (params.get("auto") && session.status === "draft" && !autoRan.current) {
      autoRan.current = true;
      setParams({}, { replace: true });
      transcribe();
    } else if (session.status === "transcribing" && !ytIsPolling(id)) {
      if (session.ytJob && ytConfigured(settings.youtube)) runYoutubeTranscription(id, settings.youtube).catch(() => {});
      else updateSession(id, { status: "error", progress: "", error: "The transcript request was interrupted. Press Re-transcribe to start again." });
    }
  }, [ytVideo, session, params, setParams, transcribe, id, settings.youtube]);

  useEffect(() => {
    const h = (e) => {
      if (e.code !== "Space" || ["INPUT", "TEXTAREA"].includes(e.target.tagName) || e.target.isContentEditable || !audioRef.current) return;
      e.preventDefault();
      audioRef.current.paused ? audioRef.current.play() : audioRef.current.pause();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  if (session === undefined) return <div className="p-10 text-sm text-slate-500">Loading…</div>;
  if (session === null)
    return (
      <div className="p-10 text-sm text-slate-400" data-testid="session-not-found">
        Session not found. <Link to="/app" className="text-indigo-400">Back to workspace</Link>
      </div>
    );

  const hasTranscript = session.segments?.length > 0;
  const canRecord = !audio && (session.source === "mic" || session.source === "system");
  const busy = session.status === "transcribing";

  const onRecorded = async (blob) => {
    await saveAudio(id, blob, `recording.${blob.type.includes("mp4") ? "mp4" : "webm"}`);
    if (params.get("record")) setParams({}, { replace: true });
    if (settings.prefs.autoTranscribe && isConfigured(settings.transcription)) transcribe();
    else toast.success("Recording saved on this device");
  };

  return (
    <div className="mx-auto max-w-[1500px] px-4 py-4 sm:px-6 sm:py-6 lg:px-8" data-testid="session-page">
      <div className="flex flex-wrap items-center gap-3">
        <Link to="/app" className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-300" data-testid="back-to-dashboard-link">
          <ChevronLeft className="h-3.5 w-3.5" /> Workspace
        </Link>
        <span className="text-slate-700">/</span>
        <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.15em] text-amber-400" data-testid="session-folder-name">{folder?.name}</span>
      </div>

      <div className="mt-3 flex flex-col gap-4 lg:flex-row lg:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#1A1E2B] text-indigo-300"><SourceIcon source={session.source} className="h-5 w-5" /></div>
          <div className="min-w-0 flex-1">
            <Input
              key={session.id + session.title}
              defaultValue={session.title}
              onBlur={(e) => e.target.value.trim() && e.target.value !== session.title && updateSession(id, { title: e.target.value.trim() })}
              className="h-auto border-transparent bg-transparent px-1 py-0.5 font-display text-xl font-bold text-white hover:border-[#2E3548] focus:border-indigo-500 sm:text-2xl"
              data-testid="session-title-edit-input"
            />
            <div className="flex items-center gap-3 px-1 font-mono text-[11px] text-slate-500">
              <span>{fmtDate(session.createdAt)}</span>
              <StatusPill status={session.status} testId="session-status-pill" />
            </div>
          </div>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger className="rounded-md p-2 text-slate-400 hover:bg-[#24293A] hover:text-white" aria-label="Session actions" title="Session actions" data-testid="session-actions-menu">
            <MoreHorizontal className="h-5 w-5" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {audio && canResume(session) && (
              <DropdownMenuItem onClick={() => transcribe(false)} data-testid="resume-transcription-btn">
                <RotateCw className="mr-2 h-4 w-4" />Resume (part {session.resume.done + 1} of {session.resume.total})
              </DropdownMenuItem>
            )}
            {(audio || ytVideo) && (
              <>
                <DropdownMenuItem onClick={() => transcribe(true)} disabled={busy} data-testid="transcribe-btn">
                  {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Wand2 className="mr-2 h-4 w-4" />}
                  {canResume(session) ? "Start over" : hasTranscript ? "Re-transcribe" : "Transcribe"}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
              </>
            )}
            <DropdownMenuItem className="text-rose-400" onClick={() => setConfirm(true)} data-testid="delete-session-btn">
              <Trash2 className="mr-2 h-4 w-4" />Delete session
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {session.status === "error" && session.error && (
        <div className="mt-4 flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300" data-testid="session-error-banner">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {session.error}
        </div>
      )}

      {busy && session.progress && (
        <div className="mt-4 flex items-center gap-2 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-4 py-2.5 text-sm text-cyan-200" data-testid="transcription-progress">
          <Loader2 className="h-4 w-4 animate-spin" /> {session.progress === "youtube" ? "Fetching transcript from YouTube… (this can take a few minutes)" : `Long recording split automatically — transcribing ${session.progress}`}
        </div>
      )}

      {audio && src && <audio ref={audioRef} src={src} preload="metadata" onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)} onLoadedMetadata={(e) => { e.currentTarget.playbackRate = settings.prefs.playbackRate; if (jumpTo) e.currentTarget.currentTime = jumpTo.t; }} />}

      <Tabs value={tab} onValueChange={setTab} className="mt-5">
        <TabsList className="h-auto flex-wrap justify-start gap-1 border border-[#2E3548] bg-[#12151E] p-1" data-testid="session-tabs">
          <TabsTrigger value="transcript" className="px-3 py-2 text-xs sm:px-4 sm:text-sm" data-testid="tab-transcript">Transcript</TabsTrigger>
          <TabsTrigger value="enhanced" className="px-3 py-2 text-xs sm:px-4 sm:text-sm" data-testid="tab-enhanced">Enhanced transcript</TabsTrigger>
          <TabsTrigger value="document" className="px-3 py-2 text-xs sm:px-4 sm:text-sm" data-testid="tab-document">Generate</TabsTrigger>
          <TabsTrigger value="chat" className="px-3 py-2 text-xs sm:px-4 sm:text-sm" data-testid="tab-chat">Chat</TabsTrigger>
          <TabsTrigger value="saved" className="px-3 py-2 text-xs sm:px-4 sm:text-sm" data-testid="tab-saved">Saved docs</TabsTrigger>
        </TabsList>

        <TabsContent value="transcript" className="mt-4 space-y-4">
          {canRecord && <Recorder defaultMode={session.source} onRecorded={onRecorded} />}
          {ytVideo && <VideoCard session={session} />}
          {!audio && !canRecord && !ytVideo && <AttachAudio sessionId={id} />}
          {audio && src && <AudioTimeline audioRef={audioRef} audio={audio} session={session} time={time} seek={seek} src={src} />}
          <TranscriptPane session={session} time={time} seek={seek} hasAudio={!!audio || !!ytVideo} onTranscribe={transcribe} busy={busy} jumpTo={jumpTo} />
        </TabsContent>
        <TabsContent value="enhanced" className="mt-4 rounded-xl border border-[#2E3548] bg-[#12151E]"><EnhancedPane session={session} /></TabsContent>
        <TabsContent value="document" className="mt-4 rounded-xl border border-[#2E3548] bg-[#12151E]"><DocumentPane session={session} viewDocId={viewDocId} setViewDocId={setViewDocId} /></TabsContent>
        <TabsContent value="chat" className="mt-4 rounded-xl border border-[#2E3548] bg-[#12151E]"><ChatPane session={session} /></TabsContent>
        <TabsContent value="saved" className="mt-4 rounded-xl border border-[#2E3548] bg-[#12151E]"><SavedDocs sessionId={id} selectedDocId={savedDocId} setSelectedDocId={setSavedDocId} onOpen={() => setTab("saved")} /></TabsContent>
      </Tabs>

      <ConfirmDialog open={confirm} onOpenChange={setConfirm} title="Delete this session?" description="Audio, transcript, chat and documents will be permanently removed from this device." onConfirm={() => deleteSession(id).then(() => navigate("/app"))} />
    </div>
  );
}

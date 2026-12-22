import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { Mic, MonitorSpeaker, Upload, Link2, Youtube, FolderPlus, Loader2, X, KeyRound } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { db } from "@/lib/db";
import { createFolder, createSession, saveAudio, updateSession, importYoutubeBatch } from "@/lib/actions";
import { fetchMedia } from "@/lib/providers";
import { ytConfigured, ytMetadata, videoInfo, parseYoutubeInput, ytPlaylist, ytWatchUrl, MAX_BATCH } from "@/lib/youtube";
import { Textarea } from "@/components/ui/textarea";
import { useSettings } from "@/lib/settings";

export const SOURCES = [
  { id: "mic", label: "Microphone", icon: Mic, hint: "Record your voice or an in-person meeting" },
  { id: "system", label: "System audio", icon: MonitorSpeaker, hint: "Zoom, Teams, Meet or any app — plus your mic" },
  { id: "upload", label: "Upload file", icon: Upload, hint: "Audio or video from your computer" },
  { id: "url", label: "Media URL", icon: Link2, hint: "Direct link to an audio/video file" },
  { id: "youtube", label: "YouTube", icon: Youtube, hint: "Paste a YouTube video link" },
];

const defaultTitle = () => (defaultTitle.last = `Session ${new Date().toLocaleDateString(undefined, { month: "short", day: "numeric" })}, ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`);

function FolderField({ folders, folderId, setFolderId, creating, setCreating, newName, setNewName }) {
  if (creating)
    return (
      <div className="flex gap-2">
        <Input
          autoFocus
          data-testid="new-folder-name-input"
          placeholder="E.G. CLIENT CALLS"
          value={newName}
          onChange={(e) => setNewName(e.target.value.toUpperCase())}
          className="uppercase tracking-wide"
        />
        <Button variant="ghost" size="icon" data-testid="cancel-new-folder-btn" onClick={() => setCreating(false)}>
          <X className="h-4 w-4" />
        </Button>
      </div>
    );
  return (
    <div className="flex gap-2">
      <Select value={folderId} onValueChange={setFolderId}>
        <SelectTrigger data-testid="folder-select-trigger" className="flex-1">
          <SelectValue placeholder="Select a folder…" />
        </SelectTrigger>
        <SelectContent>
          {folders.map((f) => (
            <SelectItem key={f.id} value={f.id} data-testid={`folder-option-${f.name}`}>
              {f.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button variant="secondary" data-testid="create-folder-inline-btn" onClick={() => setCreating(true)}>
        <FolderPlus className="mr-1.5 h-4 w-4" /> New folder
      </Button>
    </div>
  );
}

export function NewSessionDialog({ open, onOpenChange, source: initialSource, folderId: initialFolder }) {
  const navigate = useNavigate();
  const { settings } = useSettings();
  const folders = useLiveQuery(() => db.folders.orderBy("name").toArray(), [], []);
  const [folderId, setFolderId] = useState("");
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [title, setTitle] = useState("");
  const [source, setSource] = useState("mic");
  const [file, setFile] = useState(null);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setSource(initialSource || "mic");
    setFolderId(initialFolder || settings.prefs.defaultFolderId || localStorage.getItem("sonexa.sidebarFolder") || "");
    setTitle(defaultTitle());
    setFile(null);
    setUrl("");
    setNewName("");
    setCreating(false);
    setBusy(false);
  }, [open, initialSource, initialFolder, settings.prefs.defaultFolderId]);

  useEffect(() => {
    if (open && folders.length === 0) setCreating(true);
  }, [open, folders.length]);

  const validFolder = folderId && folders.some((f) => f.id === folderId);
  const yt = useMemo(() => parseYoutubeInput(url), [url]);
  const ytCount = yt.videos.length + yt.playlists.length;
  const batch = source === "youtube" && (ytCount > 1 || yt.playlists.length > 0);
  const ytReady = ytConfigured(settings.youtube) && ytCount > 0 && !yt.invalid.length;
  const ready = (creating ? newName.trim() : validFolder) && (source !== "upload" || file) && (source !== "url" || /^https?:\/\//.test(url)) && (source !== "youtube" || ytReady);

  const importBatch = async () => {
    const cfg = settings.youtube;
    let ids = [...yt.videos];
    for (const p of yt.playlists) ids.push(...(await ytPlaylist(cfg, p)));
    ids = [...new Set(ids)];
    if (!ids.length) throw new Error("No public videos were found in that playlist.");
    const cut = ids.length > MAX_BATCH;
    ids = ids.slice(0, MAX_BATCH);
    const folder = creating ? await createFolder(newName) : folders.find((f) => f.id === folderId);
    const tId = toast.loading(`Importing ${ids.length} videos into ${folder.name}…${cut ? ` (first ${MAX_BATCH} only)` : ""}`);
    const { sessions, finished } = await importYoutubeBatch(folder.id, ids, cfg, ({ done, failed, total }) =>
      toast.loading(`Transcribing YouTube videos: ${done + failed} of ${total} finished`, { id: tId }),
    );
    const note = cut ? ` Only the first ${MAX_BATCH} videos were imported.` : "";
    finished
      .then(({ done, failed, stop }) =>
        failed ? toast.warning(`${done} transcribed, ${failed} failed${stop ? ` (${stop})` : ""}.${note}`, { id: tId, duration: 10000 }) : toast.success(`All ${done} videos transcribed into ${folder.name}.${note}`, { id: tId, duration: cut ? 10000 : 4000 }),
      )
      .catch((e) => toast.error(`Import stopped: ${e.message}`, { id: tId }));
    setCreating(false);
    onOpenChange(false);
    navigate(`/session/${sessions[0].id}`);
  };

  const submit = async () => {
    setBusy(true);
    try {
      if (batch) return await importBatch();
      const ytUrl = source === "youtube" ? ytWatchUrl(yt.videos[0]) : "";
      const media = source === "url" ? await fetchMedia(url) : null;
      const meta = source === "youtube" ? await ytMetadata(settings.youtube, ytUrl).catch((e) => { if ([401, 402, 429].includes(e.code)) throw e; return null; }) : null;
      const ytInfo = source === "youtube" ? videoInfo(ytUrl, meta) : null;
      const fid = creating ? (await createFolder(newName)).id : folderId;
      const autoTitle = title === defaultTitle.last && ytInfo?.title ? ytInfo.title : title;
      const s = await createSession({ folderId: fid, title: autoTitle || (file?.name ?? ""), source });
      if (source === "upload") await saveAudio(s.id, file, file.name);
      if (source === "url") await saveAudio(s.id, media, url.split("/").pop().split("?")[0]);
      if (ytInfo) await updateSession(s.id, { youtube: ytInfo, duration: ytInfo.duration });
      setCreating(false);
      onOpenChange(false);
      navigate(`/session/${s.id}${source === "mic" || source === "system" ? "?record=1" : "?auto=1"}`);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl border-[#2E3548] bg-[#12151E]" data-testid="new-session-dialog">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">New session</DialogTitle>
          <DialogDescription>Everything is saved on this device. Pick where it lives first.</DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <div className="space-y-2">
            <Label className="text-xs uppercase tracking-wider text-slate-400">Folder <span className="text-rose-400">*</span></Label>
            <FolderField {...{ folders, folderId, setFolderId, creating, setCreating, newName, setNewName }} />
          </div>

          {!batch && (
            <div className="space-y-2">
              <Label className="text-xs uppercase tracking-wider text-slate-400">Title</Label>
              <Input data-testid="session-title-input" value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
          )}

          <div className="space-y-2">
            <Label className="text-xs uppercase tracking-wider text-slate-400">Source</Label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {SOURCES.map(({ id, label, icon: Icon, hint }) => (
                <button
                  key={id}
                  data-testid={`source-option-${id}`}
                  onClick={() => setSource(id)}
                  className={`rounded-lg border p-3 text-left transition-colors ${source === id ? "border-indigo-500 bg-indigo-500/10" : "border-[#2E3548] bg-[#1A1E2B] hover:border-slate-600"}`}
                >
                  <Icon className={`h-4 w-4 ${source === id ? "text-indigo-400" : "text-slate-400"}`} />
                  <div className="mt-2 text-sm font-medium text-slate-100">{label}</div>
                  <div className="text-[11px] leading-snug text-slate-500">{hint}</div>
                </button>
              ))}
            </div>
          </div>

          {source === "upload" && (
            <Input data-testid="upload-file-input" type="file" accept="audio/*,video/*" onChange={(e) => setFile(e.target.files?.[0] || null)} />
          )}
          {source === "url" && (
            <div className="space-y-1">
              <Input data-testid="media-url-input" placeholder="https://example.com/recording.mp3" value={url} onChange={(e) => setUrl(e.target.value)} />
              <p className="text-[11px] text-slate-500">Fetched through the stateless relay straight into your device — nothing is kept.</p>
            </div>
          )}
          {source === "youtube" && !ytConfigured(settings.youtube) && (
            <div className="flex flex-col gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 sm:flex-row sm:items-center" data-testid="youtube-key-guard">
              <KeyRound className="h-5 w-5 shrink-0 text-amber-300" />
              <p className="flex-1 text-sm text-amber-100">Connect your YouTube transcript key in Settings to transcribe YouTube links.</p>
              <Button variant="secondary" onClick={() => { onOpenChange(false); navigate("/settings/providers#youtube"); }} data-testid="youtube-open-settings-btn">Open settings</Button>
            </div>
          )}
          {source === "youtube" && ytConfigured(settings.youtube) && (
            <div className="space-y-1.5">
              <Textarea data-testid="youtube-url-input" rows={3} placeholder={"Paste one or more YouTube links, one per line, or a playlist link\nhttps://www.youtube.com/watch?v=…\nhttps://www.youtube.com/playlist?list=…"} value={url} onChange={(e) => setUrl(e.target.value)} className="font-mono text-xs" />
              <p className="text-[11px] text-slate-500" data-testid="youtube-parse-summary">
                {yt.invalid.length ? (
                  <span className="text-rose-400">Not a YouTube video or playlist link: {yt.invalid.slice(0, 2).join(", ")}{yt.invalid.length > 2 ? "…" : ""}</span>
                ) : batch ? (
                  `${yt.videos.length} video${yt.videos.length === 1 ? "" : "s"}${yt.playlists.length ? ` + ${yt.playlists.length} playlist${yt.playlists.length === 1 ? "" : "s"}` : ""}. Each video becomes its own session in this folder, titled from YouTube (up to ${MAX_BATCH}). Uses about 1 Supadata credit per video.`
                ) : (
                  "Uses your Supadata key. The video title becomes the session name, and the transcript is saved only on this device. For a whole playlist, paste its playlist link."
                )}
              </p>
            </div>
          )}
        </div>

        <div className="mt-2 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)} data-testid="new-session-cancel-btn">Cancel</Button>
          <Button onClick={submit} disabled={!ready || busy} data-testid="new-session-submit-btn" className="bg-indigo-600 hover:bg-indigo-500">
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {source === "mic" || source === "system" ? "Continue to recorder" : batch ? "Import videos" : "Create session"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

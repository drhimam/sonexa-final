import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { Mic, MonitorSpeaker, Upload, Link2, Youtube, FolderPlus, Loader2, X, KeyRound, Cloud, Folder, FileAudio2 } from "lucide-react";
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
import * as cloud from "@/lib/cloud";

export const SOURCES = [
  { id: "mic", label: "Microphone", icon: Mic, hint: "Record your voice or an in-person meeting" },
  { id: "system", label: "System audio", icon: MonitorSpeaker, hint: "Zoom, Teams, Meet or any app — plus your mic" },
  { id: "upload", label: "Upload file", icon: Upload, hint: "Audio or video from your computer" },
  { id: "gdrive", label: "Google Drive", icon: Cloud, hint: "Choose audio or video from your Drive" },
  { id: "onedrive", label: "OneDrive", icon: Cloud, hint: "Choose audio or video from your OneDrive" },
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
  const [cloudFile, setCloudFile] = useState(null);
  const [cloudItems, setCloudItems] = useState([]);
  const [cloudPath, setCloudPath] = useState([]);
  const [cloudBusy, setCloudBusy] = useState(false);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setSource(initialSource || "mic");
    setFolderId(initialFolder || settings.prefs.defaultFolderId || localStorage.getItem("sonexa.sidebarFolder") || "");
    setTitle(defaultTitle());
    setFile(null);
    setCloudFile(null);
    setCloudItems([]);
    setCloudPath([]);
    setCloudBusy(false);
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
  const ready =
    (creating ? newName.trim() : validFolder) &&
    (source !== "upload" || file) &&
    (source !== "gdrive" && source !== "onedrive" || cloudFile) &&
    (source !== "url" || /^https?:\/\//.test(url)) &&
    (source !== "youtube" || ytReady);

  const chooseGoogleFile = async () => {
    setCloudBusy(true);
    try {
      const picked = await cloud.pickDriveFile(settings.cloud.gdrive.clientId.trim(), settings.cloud.gdrive.apiKey);
      if (picked) setCloudFile({ id: picked.id, name: picked.name, mimeType: picked.mimeType });
    } catch (e) {
      toast.error(e.message);
    } finally {
      setCloudBusy(false);
    }
  };

  const browseOneDrive = async (folder = { id: "root", name: "OneDrive" }, path = []) => {
    setCloudBusy(true);
    try {
      const { token } = await cloud.oneDriveToken(settings.cloud.onedrive.clientId.trim());
      const items = await cloud.oneDriveList(token, folder.id);
      setCloudItems(items);
      setCloudPath([...path, folder]);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setCloudBusy(false);
    }
  };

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
      const cloudMedia =
        source === "gdrive"
          ? await cloud.driveDownloadFile(await cloud.getDriveToken(settings.cloud.gdrive.clientId.trim()), cloudFile.id)
          : source === "onedrive"
            ? await cloud.oneDriveDownloadFile((await cloud.oneDriveToken(settings.cloud.onedrive.clientId.trim())).token, cloudFile.id)
            : null;
      const meta = source === "youtube" ? await ytMetadata(settings.youtube, ytUrl).catch((e) => { if ([401, 402, 429].includes(e.code)) throw e; return null; }) : null;
      const ytInfo = source === "youtube" ? videoInfo(ytUrl, meta) : null;
      const fid = creating ? (await createFolder(newName)).id : folderId;
      const autoTitle = title === defaultTitle.last ? ytInfo?.title || cloudFile?.name || (source === "upload" ? file?.name : "") || title : title;
      const s = await createSession({ folderId: fid, title: autoTitle || (file?.name ?? ""), source });
      if (source === "upload") await saveAudio(s.id, file, file.name);
      if (source === "url") await saveAudio(s.id, media, url.split("/").pop().split("?")[0]);
      if (cloudMedia) await saveAudio(s.id, cloudMedia, cloudFile.name);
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
                  onClick={() => { setSource(id); setCloudFile(null); setCloudItems([]); setCloudPath([]); }}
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
          {source === "gdrive" && (
            <div className="space-y-2">
              {!settings.cloud.gdrive.clientId.trim() || !settings.cloud.gdrive.apiKey?.trim() ? (
                <div className="flex flex-col gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 sm:flex-row sm:items-center">
                  <KeyRound className="h-5 w-5 shrink-0 text-amber-300" />
                  <p className="flex-1 text-sm text-amber-100">Add your Google OAuth Client ID and Picker API key in Cloud Sync settings to choose a Drive file.</p>
                  <Button variant="secondary" onClick={() => { onOpenChange(false); navigate("/settings/cloud"); }}>Open settings</Button>
                </div>
              ) : (
                <>
                  <Button variant="secondary" onClick={chooseGoogleFile} disabled={cloudBusy} data-testid="gdrive-choose-file-btn">
                    {cloudBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Cloud className="h-4 w-4" />}
                    {cloudFile?.name || "Choose from Google Drive"}
                  </Button>
                  <p className="text-[11px] text-slate-500">Only the file you select is read and copied to this device.</p>
                </>
              )}
            </div>
          )}
          {source === "onedrive" && (
            <div className="space-y-2">
              {!settings.cloud.onedrive.clientId.trim() ? (
                <div className="flex flex-col gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 sm:flex-row sm:items-center">
                  <KeyRound className="h-5 w-5 shrink-0 text-amber-300" />
                  <p className="flex-1 text-sm text-amber-100">Add your Microsoft Application ID in Cloud Sync settings to choose a OneDrive file.</p>
                  <Button variant="secondary" onClick={() => { onOpenChange(false); navigate("/settings/cloud"); }}>Open settings</Button>
                </div>
              ) : (
                <>
                  {!cloudPath.length ? (
                    <Button variant="secondary" onClick={() => browseOneDrive()} disabled={cloudBusy} data-testid="onedrive-browse-btn">
                      {cloudBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Cloud className="h-4 w-4" />}Browse OneDrive
                    </Button>
                  ) : (
                    <div className="space-y-2 rounded-lg border border-[#2E3548] bg-[#12151E] p-3" data-testid="onedrive-file-browser">
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                        <span>{cloudPath.map((item) => item.name).join(" / ")}</span>
                        <Button variant="ghost" size="sm" disabled={cloudBusy || cloudPath.length < 2} onClick={() => browseOneDrive(cloudPath[cloudPath.length - 2], cloudPath.slice(0, -2))} data-testid="onedrive-up-btn">Up</Button>
                      </div>
                      <div className="max-h-40 space-y-1 overflow-y-auto">
                        {cloudItems.filter((item) => item.folder || /^(audio|video)\//i.test(item.file?.mimeType || "") || /\.(mp3|m4a|wav|ogg|oga|webm|mp4|mov|m4v|mpeg|mpg)$/i.test(item.name)).map((item) => (
                          <button key={item.id} type="button" disabled={cloudBusy} onClick={() => item.folder ? browseOneDrive(item, cloudPath) : setCloudFile({ id: item.id, name: item.name, mimeType: item.file?.mimeType })} className={`flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs ${cloudFile?.id === item.id ? "bg-indigo-500/20 text-indigo-200" : "text-slate-300 hover:bg-[#1A1E2B]"}`} data-testid={item.folder ? "onedrive-folder-entry" : "onedrive-file-entry"}>
                            {item.folder ? <Folder className="h-3.5 w-3.5" /> : <FileAudio2 className="h-3.5 w-3.5" />}
                            <span className="truncate">{item.name}</span>
                          </button>
                        ))}
                        {!cloudBusy && cloudItems.length === 0 && <p className="p-2 text-xs text-slate-500">This folder is empty.</p>}
                      </div>
                      {cloudBusy && <Loader2 className="h-4 w-4 animate-spin text-slate-400" />}
                    </div>
                  )}
                  {cloudFile && <p className="text-[11px] text-emerald-300" data-testid="onedrive-selected-file">Selected: {cloudFile.name}</p>}
                  <p className="text-[11px] text-slate-500">The selected file is copied to this device before transcription.</p>
                </>
              )}
            </div>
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

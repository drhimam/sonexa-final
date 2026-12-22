import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { Mic, Cloud, FolderPlus, Search, ChevronsDownUp, ChevronsUpDown, FolderOpen } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { db } from "@/lib/db";
import { createFolder } from "@/lib/actions";
import { fmtTime } from "@/lib/format";
import { PageHeader } from "@/components/common/Bits";
import { PromptDialog } from "@/components/common/PromptDialog";
import { FolderSection } from "@/components/dashboard/FolderSection";
import { useNewSession } from "@/components/session/NewSessionContext";

const SORTS = {
  newest: (a, b) => b.createdAt.localeCompare(a.createdAt),
  oldest: (a, b) => a.createdAt.localeCompare(b.createdAt),
  name: (a, b) => a.title.localeCompare(b.title),
  longest: (a, b) => (b.duration || 0) - (a.duration || 0),
};

function Stat({ label, value, testId }) {
  return (
    <div className="rounded-xl border border-[#2E3548] bg-[#12151E] px-5 py-4" data-testid={testId}>
      <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500">{label}</div>
      <div className="mt-1 font-display text-2xl font-bold text-white">{value}</div>
    </div>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const { openNew } = useNewSession();
  const folders = useLiveQuery(() => db.folders.orderBy("name").toArray(), [], []);
  const sessions = useLiveQuery(() => db.sessions.toArray(), [], []);
  const docCounts = useLiveQuery(async () => {
    const m = {};
    await db.documents.each((d) => (m[d.sessionId] = (m[d.sessionId] || 0) + 1));
    return m;
  }, [], {});
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("newest");
  const [open, setOpen] = useState({});
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    const fid = params.get("folder");
    if (!fid) return;
    setOpen((o) => ({ ...o, [fid]: true }));
    setParams({}, { replace: true });
    setTimeout(() => document.getElementById(`folder-${fid}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 150);
  }, [params, setParams]);
  const [newFolder, setNewFolder] = useState(false);

  const grouped = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const by = {};
    sessions
      .filter((s) => !needle || s.title.toLowerCase().includes(needle) || (s.text || "").toLowerCase().includes(needle))
      .sort(SORTS[sort])
      .forEach((s) => (by[s.folderId] = [...(by[s.folderId] || []), s]));
    return by;
  }, [sessions, q, sort]);

  const searching = q.trim().length > 0;
  const visibleFolders = searching ? folders.filter((f) => grouped[f.id]?.length || f.name.includes(q.trim().toUpperCase())) : folders;
  const totalDur = sessions.reduce((a, s) => a + (s.duration || 0), 0);
  const docTotal = Object.values(docCounts).reduce((a, b) => a + b, 0);
  const setAll = (v) => setOpen(Object.fromEntries(folders.map((f) => [f.id, v])));

  const addFolder = async (name) => {
    try {
      await createFolder(name);
      toast.success("Folder created");
      return true;
    } catch (e) {
      toast.error(e.message);
      return false;
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-6 py-10 lg:px-10" data-testid="dashboard-page">
      <div className="fade-up">
        <PageHeader eyebrow="Workspace" title="Your sessions, filed." subtitle="Record, upload or link audio. Transcripts and documents are stored privately on this device and organised by folder.">
          <Button data-testid="start-recording-free-btn" onClick={() => openNew({ source: "mic" })} className="h-11 rounded-full bg-indigo-600 px-5 hover:bg-indigo-500">
            <Mic className="mr-2 h-4 w-4" /> Start Recording for Free
          </Button>
          <Button data-testid="connect-cloud-provider-btn" variant="secondary" onClick={() => navigate("/app/settings/cloud")} className="h-11 rounded-full border border-[#2E3548] px-5">
            <Cloud className="mr-2 h-4 w-4" /> Connect Cloud Storage Provider
          </Button>
        </PageHeader>
      </div>

      <div className="fade-up mt-8 grid grid-cols-2 gap-3 md:grid-cols-4" style={{ animationDelay: "80ms" }}>
        <Stat label="Folders" value={folders.length} testId="stat-folders" />
        <Stat label="Sessions" value={sessions.length} testId="stat-sessions" />
        <Stat label="Audio" value={fmtTime(totalDur)} testId="stat-duration" />
        <Stat label="Documents" value={docTotal} testId="stat-documents" />
      </div>

      <div className="fade-up mt-10 flex flex-col gap-3 md:flex-row md:items-center" style={{ animationDelay: "140ms" }}>
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <Input data-testid="session-search-input" placeholder="Search sessions and transcripts…" value={q} onChange={(e) => setQ(e.target.value)} className="h-10 pl-9" />
        </div>
        <Select value={sort} onValueChange={setSort}>
          <SelectTrigger className="h-10 w-full md:w-40" data-testid="session-sort-select">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="newest">Newest first</SelectItem>
            <SelectItem value="oldest">Oldest first</SelectItem>
            <SelectItem value="name">Title A–Z</SelectItem>
            <SelectItem value="longest">Longest</SelectItem>
          </SelectContent>
        </Select>
        <Button variant="ghost" className="h-10" onClick={() => setAll(true)} data-testid="expand-all-btn"><ChevronsUpDown className="mr-1.5 h-4 w-4" />Expand all</Button>
        <Button variant="ghost" className="h-10" onClick={() => setAll(false)} data-testid="collapse-all-btn"><ChevronsDownUp className="mr-1.5 h-4 w-4" />Collapse all</Button>
        <Button variant="secondary" className="h-10 border border-[#2E3548]" onClick={() => setNewFolder(true)} data-testid="new-folder-btn"><FolderPlus className="mr-1.5 h-4 w-4" />New folder</Button>
      </div>

      <div className="mt-5 space-y-3" data-testid="folder-list">
        {visibleFolders.map((f, i) => (
          <FolderSection
            key={f.id}
            folder={f}
            folders={folders}
            sessions={grouped[f.id] || []}
            docCounts={docCounts}
            open={searching || !!open[f.id]}
            onToggle={() => setOpen((o) => ({ ...o, [f.id]: !o[f.id] }))}
            delay={i * 40}
          />
        ))}
        {folders.length === 0 && (
          <div className="rounded-xl border border-dashed border-[#2E3548] bg-[#12151E]/60 px-6 py-16 text-center" data-testid="empty-folders-state">
            <FolderOpen className="mx-auto h-8 w-8 text-slate-600" />
            <h3 className="mt-4 font-display text-lg font-semibold text-white">Create your first folder</h3>
            <p className="mx-auto mt-1 max-w-sm text-sm text-slate-400">Every session lives in a folder, e.g. CLIENT CALLS, LECTURES or PODCAST.</p>
            <Button className="mt-5" onClick={() => setNewFolder(true)} data-testid="empty-new-folder-btn"><FolderPlus className="mr-1.5 h-4 w-4" />New folder</Button>
          </div>
        )}
        {searching && folders.length > 0 && visibleFolders.length === 0 && <p className="py-10 text-center text-sm text-slate-500" data-testid="no-search-results">No sessions match “{q}”.</p>}
      </div>

      <PromptDialog open={newFolder} onOpenChange={setNewFolder} title="New folder" description="Folder names are always saved in UPPERCASE." uppercase confirmLabel="Create folder" onSubmit={addFolder} testId="new-folder-dialog" />
    </div>
  );
}

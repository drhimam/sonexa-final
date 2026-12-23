import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { FolderPlus, Search, ChevronsDownUp, ChevronsUpDown, FolderOpen } from "lucide-react";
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
import { useAccountDatabase } from "@/lib/AccountDatabaseContext";

const SORTS = {
  newest: (a, b) => b.createdAt.localeCompare(a.createdAt),
  oldest: (a, b) => a.createdAt.localeCompare(b.createdAt),
  name: (a, b) => a.title.localeCompare(b.title),
  longest: (a, b) => (b.duration || 0) - (a.duration || 0),
};

function Stat({ label, value, testId }) {
  return (
    <div className="rounded-xl border border-[#2E3548] bg-[#12151E] px-3 py-3 sm:px-5 sm:py-4" data-testid={testId}>
      <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500">{label}</div>
      <div className="mt-1 font-display text-2xl font-bold text-white">{value}</div>
    </div>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();
  const { openNew } = useNewSession();
  const accountDatabase = useAccountDatabase();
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
  const allExpanded = visibleFolders.length > 0 && visibleFolders.every((f) => searching ? open[f.id] !== false : !!open[f.id]);
  const setAll = (expanded) => setOpen((current) => ({
    ...current,
    ...Object.fromEntries(visibleFolders.map((f) => [f.id, expanded])),
  }));
  const totalDur = sessions.reduce((a, s) => a + (s.duration || 0), 0);
  const docTotal = Object.values(docCounts).reduce((a, b) => a + b, 0);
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
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-10 lg:px-10" data-testid="dashboard-page">
      <div className="fade-up">
        <PageHeader eyebrow="Workspace" title="Your sessions, filed." subtitle="Record, upload or link audio. Transcripts and documents are stored privately on this device and organised by folder." />
      </div>

      {accountDatabase.legacyDataFound && (
        <div className="mt-5 rounded-lg border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm text-amber-100" role="status" data-testid="legacy-shared-data-notice">
          For privacy, workspace data from an older shared browser database is not shown in this account. It remains on this device, but Sonexa cannot safely determine which account owns those older records.
        </div>
      )}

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
        <Button
          variant="ghost"
          className="h-10"
          onClick={() => setAll(!allExpanded)}
          aria-label={allExpanded ? "Collapse all folders" : "Expand all folders"}
          aria-pressed={allExpanded}
          disabled={visibleFolders.length === 0}
          data-testid="toggle-all-folders-btn"
        >
          {allExpanded ? <ChevronsDownUp className="mr-1.5 h-4 w-4" /> : <ChevronsUpDown className="mr-1.5 h-4 w-4" />}
          {allExpanded ? "Collapse all" : "Expand all"}
        </Button>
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
            open={searching ? open[f.id] !== false : !!open[f.id]}
            onToggle={() => setOpen((o) => ({ ...o, [f.id]: searching ? o[f.id] === false : !o[f.id] }))}
            delay={i * 40}
          />
        ))}
        {folders.length === 0 && (
          <div className="rounded-xl border border-dashed border-[#2E3548] bg-[#12151E]/60 px-4 py-12 text-center sm:px-6 sm:py-16" data-testid="empty-folders-state">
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

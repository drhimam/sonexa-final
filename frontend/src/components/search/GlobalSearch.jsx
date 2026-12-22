import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { Search, Folder, FileText, Layers, Sparkles, ChevronLeft, Loader2, CornerDownLeft } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DocViewer } from "@/components/docs/DocViewer";
import { SourceIcon } from "@/components/common/Bits";
import { db } from "@/lib/db";
import { searchAll, SCOPES } from "@/lib/search";
import { fmtTime } from "@/lib/format";

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function Hl({ text, terms }) {
  if (!terms.length) return text;
  const re = new RegExp(`(${terms.map(esc).join("|")})`, "gi");
  return text.split(re).map((p, i) => (i % 2 ? <mark key={i} className="rounded-sm bg-amber-400/25 px-0.5 text-amber-100">{p}</mark> : <Fragment key={i}>{p}</Fragment>));
}

function buildItems(res, go) {
  const items = [];
  res.folders.forEach((f) => items.push({ key: `f-${f.id}`, group: "Folders", icon: Folder, title: f.name, meta: `${f.count} session${f.count === 1 ? "" : "s"}`, open: () => go(`/app?folder=${f.id}`) }));
  res.sessions.forEach(({ session: s, folder }) => items.push({ key: `s-${s.id}`, group: "Sessions", source: s.source, title: s.title, meta: `${folder || ""} · ${new Date(s.createdAt).toLocaleDateString()}`, open: () => go(`/app/session/${s.id}`) }));
  res.transcripts.forEach(({ session: s, folder, hits, total, enhanced }) => {
    hits.forEach((h, i) => items.push({ key: `t-${s.id}-${h.id}`, group: "Transcripts", source: s.source, title: s.title, meta: folder, time: h.start, text: h.text, more: i === hits.length - 1 && total > hits.length ? total - hits.length : 0, open: () => go(`/app/session/${s.id}?t=${h.start}`) }));
    if (enhanced) items.push({ key: `e-${s.id}`, group: "Transcripts", icon: Sparkles, title: `${s.title} · Enhanced`, meta: folder, text: enhanced, open: () => go(`/app/session/${s.id}?tab=enhanced`) });
  });
  res.documents.forEach(({ doc, folder, session, kind, text }) =>
    items.push({ key: `d-${doc.id}`, group: "Documents", icon: doc.scope === "folder" ? Layers : FileText, title: doc.title, meta: `${kind} · ${session || `Folder ${folder || ""}`}`, text, doc, open: doc.scope === "folder" ? null : () => go(`/app/session/${doc.sessionId}?doc=${doc.id}`) }),
  );
  return items;
}

function ResultRow({ item, active, terms, onClick, onHover }) {
  const ref = useRef(null);
  useEffect(() => {
    if (active) ref.current?.scrollIntoView({ block: "nearest" });
  }, [active]);
  const Icon = item.icon;
  return (
    <button ref={ref} onClick={onClick} onMouseMove={onHover} className={`flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left transition-colors ${active ? "bg-[#1A1E2B]" : ""}`} data-testid={`search-result-${item.key}`}>
      <span className="mt-0.5 text-slate-400">{Icon ? <Icon className="h-4 w-4" /> : <SourceIcon source={item.source} className="h-4 w-4" />}</span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="truncate text-sm text-slate-100"><Hl text={item.title} terms={terms} /></span>
          {item.time !== undefined && <span className="shrink-0 rounded bg-indigo-500/15 px-1.5 font-mono text-[10px] text-indigo-300">{fmtTime(item.time)}</span>}
        </span>
        {item.text && <span className="mt-0.5 line-clamp-2 block text-xs leading-relaxed text-slate-400"><Hl text={item.text} terms={terms} /></span>}
        <span className="mt-0.5 block font-mono text-[10px] uppercase tracking-wider text-slate-600">{item.meta}{item.more ? ` · +${item.more} more matches` : ""}</span>
      </span>
      {active && <CornerDownLeft className="mt-1 h-3.5 w-3.5 shrink-0 text-slate-600" />}
    </button>
  );
}

export function GlobalSearch({ open, onOpenChange }) {
  const navigate = useNavigate();
  const folders = useLiveQuery(() => db.folders.orderBy("name").toArray(), [], []);
  const [q, setQ] = useState("");
  const [scope, setScope] = useState("all");
  const [folderId, setFolderId] = useState("all");
  const [res, setRes] = useState(null);
  const [loading, setLoading] = useState(false);
  const [idx, setIdx] = useState(0);
  const [viewDoc, setViewDoc] = useState(null);

  useEffect(() => {
    if (open) setViewDoc(null);
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    setLoading(true);
    const t = setTimeout(async () => {
      setRes(await searchAll(q, { scope, folderId: folderId === "all" ? "" : folderId }));
      setIdx(0);
      setLoading(false);
    }, 150);
    return () => clearTimeout(t);
  }, [q, scope, folderId, open]);

  const go = (path) => {
    onOpenChange(false);
    navigate(path);
  };
  const items = useMemo(() => (res ? buildItems(res, go) : []), [res]); // eslint-disable-line react-hooks/exhaustive-deps
  const choose = (item) => (item.open ? item.open() : setViewDoc(item.doc));
  const terms = res?.terms || [];

  const onKey = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setIdx((i) => Math.min(items.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setIdx((i) => Math.max(0, i - 1));
    } else if (e.key === "Enter" && items[idx] && !loading) {
      e.preventDefault();
      choose(items[idx]);
    }
  };

  const counts = items.reduce((m, it) => ({ ...m, [it.group]: (m[it.group] || 0) + 1 }), {});
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="top-[12%] max-w-2xl translate-y-0 gap-0 overflow-hidden border-[#2E3548] bg-[#12151E] p-0" data-testid="global-search-dialog">
        <DialogTitle className="sr-only">Search everything</DialogTitle>
        <DialogDescription className="sr-only">Search folders, sessions, transcripts and documents on this device</DialogDescription>
        {viewDoc ? (
          <div className="max-h-[75vh] overflow-y-auto p-4 scroll-thin">
            <button onClick={() => setViewDoc(null)} className="mb-3 flex items-center gap-1 text-xs text-slate-400 hover:text-white" data-testid="search-doc-back-btn"><ChevronLeft className="h-3.5 w-3.5" />Back to results</button>
            <DocViewer key={viewDoc.id} doc={viewDoc} onDeleted={() => setViewDoc(null)} />
          </div>
        ) : (
          <>
            <div className="flex items-center gap-3 border-b border-[#1f2433] px-4">
              {loading ? <Loader2 className="h-4 w-4 shrink-0 animate-spin text-slate-500" /> : <Search className="h-4 w-4 shrink-0 text-slate-500" />}
              <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey} placeholder="Search folders, sessions, transcripts and documents…" className="h-14 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-slate-600" data-testid="global-search-input" />
              <kbd className="mr-8 hidden rounded border border-[#2E3548] px-1.5 py-0.5 font-mono text-[10px] text-slate-500 sm:inline">ESC</kbd>
            </div>
            <div className="flex flex-wrap items-center gap-2 border-b border-[#1f2433] px-4 py-2.5">
              {SCOPES.map((s) => (
                <button key={s.id} onClick={() => setScope(s.id)} className={`rounded-full px-3 py-1 text-xs transition-colors ${scope === s.id ? "bg-indigo-600 text-white" : "bg-[#1A1E2B] text-slate-400 hover:text-slate-200"}`} data-testid={`search-scope-${s.id}`}>{s.label}</button>
              ))}
              <Select value={folderId} onValueChange={setFolderId}>
                <SelectTrigger className="ml-auto h-7 w-40 border-[#2E3548] bg-transparent text-xs" data-testid="search-folder-filter"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all" data-testid="search-folder-option-all">All folders</SelectItem>
                  {folders.map((f) => <SelectItem key={f.id} value={f.id} data-testid={`search-folder-option-${f.name}`}>{f.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="max-h-[55vh] overflow-y-auto p-2 scroll-thin" data-testid="global-search-results">
              {!terms.length && <p className="px-3 py-10 text-center text-sm text-slate-500" data-testid="search-hint">Type to search across every folder and session. Searching happens only on this device.</p>}
              {terms.length > 0 && !loading && !items.length && <p className="px-3 py-10 text-center text-sm text-slate-500" data-testid="search-no-results">No matches for “{q}”.</p>}
              {items.map((item, i) => (
                <Fragment key={item.key}>
                  {(i === 0 || items[i - 1].group !== item.group) && (
                    <div className="px-3 pb-1 pt-3 font-mono text-[10px] uppercase tracking-[0.2em] text-slate-500" data-testid={`search-group-${item.group.toLowerCase()}`}>{item.group} · {counts[item.group]}</div>
                  )}
                  <ResultRow item={item} active={i === idx} terms={terms} onClick={() => choose(item)} onHover={() => setIdx(i)} />
                </Fragment>
              ))}
            </div>
            <div className="flex gap-4 border-t border-[#1f2433] px-4 py-2 font-mono text-[10px] text-slate-600">
              <span>↑↓ navigate</span><span>↵ open</span><span>⌘K / Ctrl+K or / to open search</span>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

import { useEffect, useMemo, useState } from "react";
import { NavLink, useLocation, useMatch, useNavigate } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { Settings, Plus, Search, FolderTree, LogOut, MoreHorizontal, UserRound } from "lucide-react";
import { toast } from "sonner";
import { useNewSession } from "@/components/session/NewSessionContext";
import { useSearch } from "@/components/search/SearchContext";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { db } from "@/lib/db";
import { fmtTime } from "@/lib/format";
import { useSettings } from "@/lib/settings";
import { useAuth } from "@/lib/AuthContext";

function MobileSessionsDrawer() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setOpen(false), [pathname]);
  return (
    <>
      <button onClick={() => setOpen(true)} className="mt-1 flex items-center justify-center rounded-lg px-3 py-2 text-slate-400 hover:bg-[#12151E] hover:text-white lg:hidden" title="Folder sessions" data-testid="mobile-sessions-drawer-btn">
        <FolderTree className="h-4 w-4" />
      </button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="flex w-[300px] flex-col border-[#1f2433] bg-[#0B0D12] p-5" data-testid="mobile-sessions-drawer">
          <SheetHeader className="text-left">
            <SheetTitle className="font-display text-white">Sessions</SheetTitle>
            <SheetDescription className="text-xs">Browse every session in a folder.</SheetDescription>
          </SheetHeader>
          <div className="mt-4 flex min-h-0 flex-1 flex-col"><FolderSessions drawer /></div>
        </SheetContent>
      </Sheet>
    </>
  );
}

function UserBlock({ onOpenSettings }) {
  const { settings, accountSync, providerVault } = useSettings();
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const p = settings.profile;
  const name = p.name || user?.name || "Account";
  const initials = name.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  const logout = async () => {
    try {
      await accountSync.flush();
      if (providerVault.status === "unlocked") await providerVault.lock();
      await signOut();
      navigate("/");
    } catch (e) {
      toast.error(e.message);
    }
  };
  return (
    <div className="mt-4 border-t border-[#1f2433] pt-4" data-testid="sidebar-user-block">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button className="flex w-full items-center justify-center gap-2 rounded-lg px-1.5 py-2 text-left hover:bg-[#12151E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 lg:justify-start" aria-label="Account menu" title="Account menu" data-testid="sidebar-account-menu">
            <div className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-600 font-display text-xs font-bold text-white lg:flex">{initials}</div>
            <div className="hidden min-w-0 flex-1 lg:block">
              <div className="truncate text-sm font-medium text-slate-100" data-testid="sidebar-user-name">{name}</div>
              <div className="truncate text-[11px] text-slate-500" data-testid="sidebar-user-email">{user?.email}</div>
            </div>
            <MoreHorizontal className="h-4 w-4 shrink-0 text-slate-400 lg:ml-auto" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="end" className="w-56 border-[#2E3548] bg-[#12151E] text-slate-200">
          <DropdownMenuLabel className="font-normal">
            <div className="flex flex-col gap-1">
              <span className="truncate text-sm font-medium text-white">{name}</span>
              {user?.email && <span className="truncate text-xs text-slate-400">{user.email}</span>}
            </div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => onOpenSettings("profile")} data-testid="sidebar-user-profile">
            <UserRound />Profile
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onOpenSettings("providers")} data-testid="nav-settings">
            <Settings />Settings
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => logout()} className="text-rose-400 focus:text-rose-300" data-testid="logout-button">
            <LogOut />Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

const DOT = { draft: "bg-slate-500", audio: "bg-amber-400", transcribing: "bg-cyan-400 animate-pulse", transcribed: "bg-emerald-400", error: "bg-rose-500" };
const FOLDER_KEY = "sonexa.sidebarFolder";

function FolderSessions({ drawer }) {
  const match = useMatch("/app/session/:id");
  const activeId = match?.params.id;
  const folders = useLiveQuery(() => db.folders.orderBy("name").toArray(), [], []);
  const active = useLiveQuery(() => (activeId ? db.sessions.get(activeId) : null), [activeId]);
  const [folderId, setFolderId] = useState(() => localStorage.getItem(FOLDER_KEY) || "");
  const [q, setQ] = useState("");

  useEffect(() => {
    if (active?.folderId) setFolderId(active.folderId);
  }, [active?.folderId]);
  useEffect(() => {
    if (folders.length && !folders.some((f) => f.id === folderId)) setFolderId(folders[0].id);
  }, [folders, folderId]);
  useEffect(() => {
    if (folderId) localStorage.setItem(FOLDER_KEY, folderId);
  }, [folderId]);

  const sessions = useLiveQuery(() => (folderId ? db.sessions.where("folderId").equals(folderId).reverse().sortBy("createdAt") : []), [folderId], []);
  const shown = useMemo(() => sessions.filter((s) => !q || s.title.toLowerCase().includes(q.toLowerCase())), [sessions, q]);

  if (!folders.length) return <p className={`${drawer ? "" : "hidden lg:block"} px-2 text-[11px] text-slate-500`}>Create a folder to start organising sessions.</p>;
  return (
    <div className={`${drawer ? "flex" : "hidden lg:flex"} min-h-0 flex-1 flex-col`} data-testid={drawer ? "drawer-folder-sessions" : "sidebar-folder-sessions"}>
      <div className="px-1 font-mono text-[10px] uppercase tracking-[0.2em] text-slate-500">Folder</div>
      <Select value={folderId} onValueChange={setFolderId}>
        <SelectTrigger className="mt-1.5 h-9 border-[#2E3548] bg-[#12151E] text-xs font-semibold uppercase tracking-wider text-amber-300" data-testid="sidebar-folder-select">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {folders.map((f) => <SelectItem key={f.id} value={f.id} data-testid={`sidebar-folder-option-${f.name}`}>{f.name}</SelectItem>)}
        </SelectContent>
      </Select>
      <div className="relative mt-2">
        <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-600" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter sessions" className="h-8 w-full rounded-md border border-[#1f2433] bg-transparent pl-8 pr-2 text-xs text-slate-300 outline-none placeholder:text-slate-600 focus:border-indigo-500" data-testid="sidebar-session-filter" />
      </div>
      <div className="mt-2 min-h-0 flex-1 space-y-0.5 overflow-y-auto pr-1 scroll-thin" data-testid="sidebar-session-list">
        {shown.map((s) => (
          <NavLink key={s.id} to={`/app/session/${s.id}`} data-testid={`sidebar-session-${s.id}`}
            className={({ isActive }) => `block rounded-md px-2.5 py-2 transition-colors ${isActive ? "bg-[#1A1E2B] text-white" : "text-slate-400 hover:bg-[#12151E] hover:text-slate-200"}`}>
            <div className="flex items-center gap-2">
              <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${DOT[s.status] || DOT.draft}`} />
              <span className="truncate text-[13px]">{s.title}</span>
            </div>
            <div className="ml-3.5 font-mono text-[10px] text-slate-600">{new Date(s.createdAt).toLocaleDateString()} · {fmtTime(s.duration)}</div>
          </NavLink>
        ))}
        {!shown.length && <p className="px-2 py-3 text-[11px] text-slate-600" data-testid="sidebar-no-sessions">{q ? "No matches" : "No sessions in this folder yet"}</p>}
      </div>
    </div>
  );
}

export function Sidebar({ onOpenSettings }) {
  const { openNew } = useNewSession();
  const { openSearch } = useSearch();
  return (
    <aside className="relative z-20 flex w-16 shrink-0 flex-col border-r border-[#1f2433] bg-[#0B0D12] px-2 py-5 lg:w-72 lg:px-4" data-testid="sidebar">
      <NavLink
        to="/app"
        end
        aria-label="Sonexa workspace"
        title="Workspace"
        data-testid="nav-dashboard"
        className="mb-7 flex items-center gap-2.5 rounded-lg px-1.5 py-1.5 transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
      >
        <div className="flex h-8 w-8 items-end justify-center gap-[3px] rounded-lg bg-indigo-600 pb-2">
          {[6, 12, 8, 14].map((h, i) => (
            <span key={i} className="w-[3px] rounded-full bg-white" style={{ height: h }} />
          ))}
        </div>
        <span className="hidden font-display text-lg font-extrabold tracking-tight text-white lg:inline">
          sonexa<span className="text-indigo-400">.app</span>
        </span>
      </NavLink>

      <button
        data-testid="sidebar-new-session-btn"
        onClick={() => openNew({})}
        className="mb-6 flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-3 py-2.5 text-sm font-medium text-white shadow-lg shadow-indigo-950/50 transition-[background-color,transform] hover:bg-indigo-500 active:scale-[0.98]"
      >
        <Plus className="h-4 w-4" /> <span className="hidden lg:inline">New session</span>
        <kbd className="ml-auto hidden rounded bg-indigo-500/60 px-1.5 font-mono text-[10px] lg:inline">N</kbd>
      </button>

      <button
        data-testid="sidebar-search-btn"
        onClick={openSearch}
        className="-mt-3 mb-6 flex items-center justify-center gap-2 rounded-lg border border-[#2E3548] bg-[#12151E] px-3 py-2 text-sm text-slate-400 transition-colors hover:border-slate-600 hover:text-slate-200 lg:justify-start"
      >
        <Search className="h-4 w-4" /> <span className="hidden lg:inline">Search everything</span>
        <kbd className="ml-auto hidden rounded border border-[#2E3548] px-1.5 font-mono text-[10px] text-slate-500 lg:inline">⌘K</kbd>
      </button>

      <MobileSessionsDrawer />

      <div className="mt-6 flex min-h-0 flex-1 flex-col"><FolderSessions /></div>

      <UserBlock onOpenSettings={onOpenSettings} />
    </aside>
  );
}

import { useState } from "react";
import { ChevronRight, Folder, MoreHorizontal, Plus, Pencil, Trash2, Layers } from "lucide-react";
import { toast } from "sonner";
import { Collapsible, CollapsibleContent } from "@/components/ui/collapsible";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { renameFolder, deleteFolder } from "@/lib/actions";
import { fmtTime } from "@/lib/format";
import { PromptDialog } from "@/components/common/PromptDialog";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { SessionRow } from "./SessionRow";
import { FolderSummaryDialog } from "./FolderSummaryDialog";
import { useNewSession } from "@/components/session/NewSessionContext";

export function FolderSection({ folder, folders, sessions, docCounts, open, onToggle, delay }) {
  const { openNew } = useNewSession();
  const [rename, setRename] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [summary, setSummary] = useState(false);
  const dur = sessions.reduce((a, s) => a + (s.duration || 0), 0);
  const key = folder.name.replace(/\s+/g, "-");

  const doRename = async (name) => {
    try {
      await renameFolder(folder.id, name);
      return true;
    } catch (e) {
      toast.error(e.message);
      return false;
    }
  };

  return (
    <Collapsible id={`folder-${folder.id}`} open={open} className="fade-up scroll-mt-6 overflow-hidden rounded-xl border border-[#2E3548] bg-[#12151E]" style={{ animationDelay: `${delay}ms` }} data-testid={`folder-accordion-${key}`}>
      <div className="flex min-w-0 items-center gap-2 px-3 py-3 sm:gap-3 sm:px-4 sm:py-3.5">
        <button onClick={onToggle} className="flex min-w-0 flex-1 items-center gap-2 text-left sm:gap-3" data-testid={`folder-toggle-${key}`} aria-expanded={open}>
          <ChevronRight className={`h-4 w-4 text-slate-500 transition-transform duration-200 ${open ? "rotate-90" : ""}`} />
          <Folder className="h-4 w-4 text-amber-400" />
          <span className="min-w-0 truncate font-display text-sm font-bold uppercase tracking-[0.08em] text-white" data-testid={`folder-name-${key}`}>{folder.name}</span>
          <span className="shrink-0 rounded-full bg-[#1A1E2B] px-2 py-0.5 font-mono text-[10px] text-slate-400" data-testid={`folder-count-${key}`}>{sessions.length}</span>
          <span className="hidden font-mono text-[10px] text-slate-500 sm:inline">{fmtTime(dur)}</span>
        </button>
        <button onClick={() => setSummary(true)} className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-md text-xs text-slate-400 transition-colors hover:bg-[#24293A] hover:text-amber-300 sm:flex sm:w-auto sm:gap-1.5 sm:px-2" title="Combined summary of this folder" data-testid={`folder-summary-btn-${key}`}>
          <Layers className="h-4 w-4" /><span className="hidden md:inline">Folder summary</span>
        </button>
        <button onClick={() => openNew({ folderId: folder.id })} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-[#24293A] hover:text-white" title="New session here" data-testid={`folder-add-session-${key}`}>
          <Plus className="h-4 w-4" />
        </button>
        <DropdownMenu>
          <DropdownMenuTrigger className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-[#24293A] hover:text-white" data-testid={`folder-menu-${key}`}>
            <MoreHorizontal className="h-4 w-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => setSummary(true)} data-testid={`folder-menu-summary-${key}`}><Layers className="mr-2 h-3.5 w-3.5" />Folder summary</DropdownMenuItem>
            <DropdownMenuItem onClick={() => setRename(true)} data-testid={`folder-rename-${key}`}><Pencil className="mr-2 h-3.5 w-3.5" />Rename</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => setConfirm(true)} className="text-rose-400" data-testid={`folder-delete-${key}`}><Trash2 className="mr-2 h-3.5 w-3.5" />Delete folder</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <CollapsibleContent>
        <div className="border-t border-[#1f2433]" data-testid={`folder-sessions-${key}`}>
          {sessions.map((s) => <SessionRow key={s.id} session={s} folders={folders} docs={docCounts[s.id] || 0} />)}
          {!sessions.length && (
            <button onClick={() => openNew({ folderId: folder.id })} className="w-full px-12 py-5 text-left text-sm text-slate-500 hover:text-slate-300">
              No sessions yet — <span className="text-indigo-400">start one in {folder.name}</span>
            </button>
          )}
        </div>
      </CollapsibleContent>
      <FolderSummaryDialog folder={folder} open={summary} onOpenChange={setSummary} />
      <PromptDialog open={rename} onOpenChange={setRename} title="Rename folder" initial={folder.name} uppercase onSubmit={doRename} testId="rename-folder-dialog" />
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={`Delete ${folder.name}?`}
        description={`This permanently removes the folder and its ${sessions.length} session(s), audio and documents from this device.`}
        onConfirm={() => deleteFolder(folder.id).then(() => toast.success("Folder deleted"))}
      />
    </Collapsible>
  );
}

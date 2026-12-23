import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { MoreHorizontal, Pencil, FolderInput, Trash2, FileText } from "lucide-react";
import { toast } from "sonner";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { updateSession, deleteSession } from "@/lib/actions";
import { fmtTime, fmtDate } from "@/lib/format";
import { SourceIcon, StatusPill } from "@/components/common/Bits";
import { PromptDialog } from "@/components/common/PromptDialog";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";

export function SessionRow({ session: s, folders, docs }) {
  const navigate = useNavigate();
  const [rename, setRename] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const stop = (e) => e.stopPropagation();

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => navigate(`/app/session/${s.id}`)}
      onKeyDown={(e) => e.key === "Enter" && navigate(`/app/session/${s.id}`)}
      className="group flex min-w-0 items-center gap-2 border-b border-[#1a1e2b] py-3 pl-4 pr-2 transition-colors last:border-0 hover:bg-[#1A1E2B] sm:gap-4 sm:pl-12 sm:pr-4"
      data-testid={`session-row-${s.id}`}
    >
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#1A1E2B] text-slate-400 group-hover:bg-[#24293A]">
        <SourceIcon source={s.source} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium text-slate-100" data-testid={`session-title-${s.id}`}>{s.title}</div>
        <div className="mt-0.5 flex items-center gap-3 font-mono text-[11px] text-slate-500">
          <span className="hidden sm:inline">{fmtDate(s.createdAt)}</span>
          <span>{fmtTime(s.duration)}</span>
          {docs > 0 && <span className="flex items-center gap-1 text-indigo-300"><FileText className="h-3 w-3" />{docs}</span>}
        </div>
      </div>
      <StatusPill status={s.status} testId={`session-status-${s.id}`} />
      <div onClick={stop}>
        <DropdownMenu>
          <DropdownMenuTrigger className="rounded-md p-1.5 text-slate-500 hover:bg-[#2E3548] hover:text-white" data-testid={`session-menu-${s.id}`}>
            <MoreHorizontal className="h-4 w-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => setRename(true)} data-testid={`session-rename-${s.id}`}><Pencil className="mr-2 h-3.5 w-3.5" />Rename</DropdownMenuItem>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger data-testid={`session-move-${s.id}`}><FolderInput className="mr-2 h-3.5 w-3.5" />Move to</DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                {folders.filter((f) => f.id !== s.folderId).map((f) => (
                  <DropdownMenuItem key={f.id} onClick={() => updateSession(s.id, { folderId: f.id }).then(() => toast.success(`Moved to ${f.name}`))}>{f.name}</DropdownMenuItem>
                ))}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-rose-400" onClick={() => setConfirm(true)} data-testid={`session-delete-${s.id}`}><Trash2 className="mr-2 h-3.5 w-3.5" />Delete</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <PromptDialog open={rename} onOpenChange={setRename} title="Rename session" initial={s.title} onSubmit={(v) => updateSession(s.id, { title: v.trim() }).then(() => true)} testId="rename-session-dialog" />
        <ConfirmDialog open={confirm} onOpenChange={setConfirm} title="Delete session?" description="Audio, transcript, chat and documents for this session will be removed from this device." onConfirm={() => deleteSession(s.id).then(() => toast.success("Session deleted"))} />
      </div>
    </div>
  );
}

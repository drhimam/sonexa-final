import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { FileText, ChevronRight, MoreHorizontal, Pencil } from "lucide-react";
import { toast } from "sonner";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { PromptDialog } from "@/components/common/PromptDialog";
import { DocViewer } from "@/components/docs/DocViewer";
import { db, now } from "@/lib/db";
import { fmtDate } from "@/lib/format";

export function SavedDocs({ sessionId, selectedDocId, setSelectedDocId, onOpen }) {
  const docs = useLiveQuery(() => db.documents.where("sessionId").equals(sessionId).reverse().sortBy("createdAt"), [sessionId], []);
  const selectedDoc = useLiveQuery(async () => {
    const doc = selectedDocId ? await db.documents.get(selectedDocId) : null;
    return doc?.sessionId === sessionId ? doc : null;
  }, [selectedDocId, sessionId]);
  const [renameDoc, setRenameDoc] = useState(null);
  const rename = async (value) => {
    try {
      await db.documents.update(renameDoc.id, { title: value.trim(), updatedAt: now() });
      toast.success("Document renamed");
      return true;
    } catch (e) {
      toast.error(`Could not rename document: ${e.message}`);
      return false;
    }
  };

  if (!docs.length) return <p className="p-10 text-center text-sm text-slate-500" data-testid="saved-docs-empty">No saved documents yet.</p>;
  return (
    <>
      {selectedDoc && (
        <div className="p-4" data-testid="saved-doc-viewer">
          <DocViewer key={selectedDoc.id} doc={selectedDoc} onBack={() => setSelectedDocId(null)} backLabel="Back to saved docs" onDeleted={() => setSelectedDocId(null)} />
        </div>
      )}
      {!selectedDocId && (
        <div className="divide-y divide-[#1f2433]" data-testid="saved-docs-list">
          {docs.map((d) => (
            <div key={d.id} className="flex items-center gap-2 pr-2 transition-colors hover:bg-[#1A1E2B]" data-testid={`saved-doc-row-${d.id}`}>
              <button onClick={() => { setSelectedDocId(d.id); onOpen?.(d.id); }} className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left" data-testid={`saved-doc-${d.id}`}>
                <FileText className="h-4 w-4 shrink-0 text-indigo-300" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm text-slate-100">{d.title || d.templateName}</div>
                  <div className="truncate font-mono text-[10px] text-slate-500">{d.templateName} · {fmtDate(d.updatedAt || d.createdAt)} · {d.content.slice(0, 80).replace(/[#*\n]/g, " ")}</div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-600" />
              </button>
              <DropdownMenu>
                <DropdownMenuTrigger className="rounded-md p-1.5 text-slate-500 hover:bg-[#2E3548] hover:text-white" aria-label={`Actions for ${d.title || d.templateName}`} title="Document actions" data-testid={`saved-doc-menu-${d.id}`}>
                  <MoreHorizontal className="h-4 w-4" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={() => setRenameDoc(d)} data-testid={`saved-doc-rename-${d.id}`}><Pencil className="mr-2 h-3.5 w-3.5" />Rename</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          ))}
        </div>
      )}
      <PromptDialog
        open={Boolean(renameDoc)}
        onOpenChange={(open) => { if (!open) setRenameDoc(null); }}
        title="Rename saved document"
        initial={renameDoc?.title || ""}
        onSubmit={rename}
        testId="rename-saved-doc-dialog"
      />
    </>
  );
}

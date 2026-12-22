import { useLiveQuery } from "dexie-react-hooks";
import { FileText, ChevronRight } from "lucide-react";
import { db } from "@/lib/db";
import { fmtDate } from "@/lib/format";

export function SavedDocs({ sessionId, onOpen }) {
  const docs = useLiveQuery(() => db.documents.where("sessionId").equals(sessionId).reverse().sortBy("createdAt"), [sessionId], []);
  if (!docs.length) return <p className="p-10 text-center text-sm text-slate-500" data-testid="saved-docs-empty">No saved documents yet.</p>;
  return (
    <div className="divide-y divide-[#1f2433]" data-testid="saved-docs-list">
      {docs.map((d) => (
        <button key={d.id} onClick={() => onOpen(d.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-[#1A1E2B]" data-testid={`saved-doc-${d.id}`}>
          <FileText className="h-4 w-4 text-indigo-300" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm text-slate-100">{d.templateName}</div>
            <div className="truncate font-mono text-[10px] text-slate-500">{fmtDate(d.createdAt)} · {d.content.slice(0, 80).replace(/[#*\n]/g, " ")}</div>
          </div>
          <ChevronRight className="h-4 w-4 text-slate-600" />
        </button>
      ))}
    </div>
  );
}

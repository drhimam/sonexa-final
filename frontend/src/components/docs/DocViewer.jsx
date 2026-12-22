import { useState } from "react";
import { Copy, Download, Pencil, Check, Trash2 } from "lucide-react";
import { toast } from "sonner";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { db, now } from "@/lib/db";
import { fmtDate, downloadFile, slug } from "@/lib/format";

const plain = (md) => md.replace(/[#*_`>|]/g, "").replace(/\n{3,}/g, "\n\n");

export function DocViewer({ doc, onDeleted }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(doc.content);

  const save = async () => {
    await db.documents.update(doc.id, { content: draft, updatedAt: now() });
    setEditing(false);
    toast.success("Document saved");
  };

  return (
    <div className="rounded-lg border border-[#1f2433] bg-[#0B0D12]" data-testid="doc-viewer">
      <div className="flex items-center gap-2 border-b border-[#1f2433] px-4 py-2.5">
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold text-white" data-testid="doc-viewer-title">{doc.title}</div>
          <div className="font-mono text-[10px] text-slate-500">{doc.templateName} · {fmtDate(doc.updatedAt || doc.createdAt)}</div>
        </div>
        {editing ? (
          <Button size="sm" onClick={() => save()} data-testid="doc-save-btn"><Check className="mr-1 h-3.5 w-3.5" />Save</Button>
        ) : (
          <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => { setDraft(doc.content); setEditing(true); }} title="Edit" data-testid="doc-edit-btn"><Pencil className="h-4 w-4" /></Button>
        )}
        <Button size="icon" variant="ghost" className="h-8 w-8" title="Copy" onClick={() => navigator.clipboard.writeText(doc.content).then(() => toast.success("Copied as Markdown"))} data-testid="doc-copy-btn"><Copy className="h-4 w-4" /></Button>
        <DropdownMenu>
          <DropdownMenuTrigger className="rounded-md p-2 text-slate-300 hover:bg-[#24293A]" data-testid="doc-export-menu"><Download className="h-4 w-4" /></DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => downloadFile(`${slug(doc.title)}.md`, doc.content, "text/markdown")} data-testid="doc-export-md">Markdown (.md)</DropdownMenuItem>
            <DropdownMenuItem onClick={() => downloadFile(`${slug(doc.title)}.txt`, plain(doc.content))} data-testid="doc-export-txt">Plain text (.txt)</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button size="icon" variant="ghost" className="h-8 w-8" title="Delete" onClick={() => db.documents.delete(doc.id).then(() => { toast.success("Document deleted"); onDeleted?.(); })} data-testid="doc-delete-btn"><Trash2 className="h-4 w-4 text-slate-500" /></Button>
      </div>
      {editing ? (
        <textarea value={draft} onChange={(e) => setDraft(e.target.value)} className="h-[520px] w-full resize-none bg-transparent p-5 font-mono text-xs leading-relaxed text-slate-200 outline-none" data-testid="doc-edit-textarea" />
      ) : (
        <div className="doc-md max-h-[560px] overflow-y-auto p-5 scroll-thin" data-testid="doc-viewer-content">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{doc.content}</ReactMarkdown>
        </div>
      )}
    </div>
  );
}

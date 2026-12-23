import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Copy, Download, Pencil, Check, Trash2, Maximize2, Minimize2, Share2, ChevronLeft } from "lucide-react";
import { toast } from "sonner";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { db, now } from "@/lib/db";
import { fmtDate, downloadFile, markdownToText, slug } from "@/lib/format";
import { buildDocumentPrintHtml } from "@/lib/print";

export function DocViewer({ doc, onDeleted, onBack, backLabel = "Back to documents" }) {
  const [editing, setEditing] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [draft, setDraft] = useState(doc.content);
  const contentRef = useRef(null);

  const save = async () => {
    await db.documents.update(doc.id, { content: draft, updatedAt: now() });
    setEditing(false);
    toast.success("Document saved");
  };

  const share = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title: doc.title || doc.templateName, text: doc.content });
      } else {
        await navigator.clipboard.writeText(doc.content);
        toast.success("Sharing is unavailable here; Markdown copied to clipboard");
      }
    } catch (error) {
      if (error.name !== "AbortError") toast.error(`Could not share document: ${error.message}`);
    }
  };

  const downloadPdf = () => {
    if (!contentRef.current) {
      toast.error("Document content is not available for printing.");
      return;
    }
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      toast.error("Allow pop-ups to open the printable document.");
      return;
    }
    printWindow.opener = null;
    const content = contentRef.current.cloneNode(true);
    content.querySelector(".doc-print-title")?.remove();
    let printStarted = false;
    const print = () => {
      if (printWindow.closed) return;
      printWindow.focus();
      printWindow.print();
    };
    const printWhenReady = () => {
      if (printStarted) return;
      printStarted = true;
      print();
    };
    printWindow.addEventListener("load", printWhenReady, { once: true });
    try {
      printWindow.document.open();
      printWindow.document.write(buildDocumentPrintHtml(doc.title || doc.templateName, content.innerHTML));
      printWindow.document.close();
      printWindow.document.getElementById("print-document").addEventListener("click", print);
      window.setTimeout(printWhenReady, 250);
    } catch (error) {
      printWindow.close();
      toast.error(`Could not open the printable document: ${error.message}`);
    }
  };

  const viewer = (
    <div className={focusMode ? "fixed inset-0 z-[9999] overflow-y-auto bg-[#0B0D12] p-3 sm:p-8" : ""} data-testid="doc-focus-shell">
      <div className={`rounded-lg border border-[#1f2433] bg-[#0B0D12] ${focusMode ? "mx-auto min-h-full max-w-5xl" : ""}`} data-testid="doc-viewer">
        <div className="flex flex-wrap items-center gap-1 border-b border-[#1f2433] px-3 py-2.5 sm:flex-nowrap sm:gap-2 sm:px-4" data-testid="doc-viewer-toolbar">
          {onBack && (
            <Button
              variant="ghost"
              className="h-8 shrink-0 gap-1 px-2 text-xs"
              onClick={onBack}
              aria-label={backLabel}
              title={backLabel}
              data-testid="doc-viewer-back-btn"
            >
              <ChevronLeft className="h-4 w-4" />
              <span>{backLabel}</span>
            </Button>
          )}
          <div className="min-w-0 basis-full flex-1 sm:basis-auto">
            <div className="truncate text-sm font-semibold text-white" data-testid="doc-viewer-title">{doc.title}</div>
            <div className="font-mono text-[10px] text-slate-500">{doc.templateName} · {fmtDate(doc.updatedAt || doc.createdAt)}</div>
          </div>
          {editing ? (
            <Button size="sm" onClick={() => save()} data-testid="doc-save-btn"><Check className="mr-1 h-3.5 w-3.5" />Save</Button>
          ) : (
            <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => { setDraft(doc.content); setEditing(true); }} title="Edit" data-testid="doc-edit-btn"><Pencil className="h-4 w-4" /></Button>
          )}
          <Button size="icon" variant="ghost" className="h-8 w-8" title="Copy" aria-label="Copy document" onClick={() => navigator.clipboard.writeText(doc.content).then(() => toast.success("Copied as Markdown"))} data-testid="doc-copy-btn"><Copy className="h-4 w-4" /></Button>
          <Button size="icon" variant="ghost" className="h-8 w-8" title="Share" aria-label="Share document" onClick={share} disabled={editing} data-testid="doc-share-btn"><Share2 className="h-4 w-4" /></Button>
          <Button size="icon" variant="ghost" className="h-8 w-8" title={focusMode ? "Exit focus mode" : "Focus mode"} aria-label={focusMode ? "Exit focus mode" : "Focus mode"} onClick={() => setFocusMode((current) => !current)} data-testid="doc-focus-btn">
            {focusMode ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger className="rounded-md p-2 text-slate-300 hover:bg-[#24293A]" aria-label="Download document" title="Download document" data-testid="doc-export-menu"><Download className="h-4 w-4" /></DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => downloadFile(`${slug(doc.title)}.md`, doc.content, "text/markdown")} data-testid="doc-export-md">Markdown (.md)</DropdownMenuItem>
              <DropdownMenuItem onClick={() => downloadFile(`${slug(doc.title)}.txt`, markdownToText(doc.content))} data-testid="doc-export-txt">Plain text (.txt)</DropdownMenuItem>
              <DropdownMenuItem onClick={downloadPdf} disabled={editing} data-testid="doc-export-pdf">PDF (.pdf)</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button size="icon" variant="ghost" className="h-8 w-8" title="Delete" onClick={() => db.documents.delete(doc.id).then(() => { toast.success("Document deleted"); onDeleted?.(); })} data-testid="doc-delete-btn"><Trash2 className="h-4 w-4 text-slate-500" /></Button>
        </div>
        {editing ? (
          <textarea value={draft} onChange={(e) => setDraft(e.target.value)} className="h-[520px] w-full resize-none bg-transparent p-5 font-mono text-xs leading-relaxed text-slate-200 outline-none" data-testid="doc-edit-textarea" />
        ) : (
          <div ref={contentRef} className={`doc-md overflow-y-auto p-5 scroll-thin ${focusMode ? "min-h-[calc(100vh-140px)]" : "max-h-[560px]"}`} data-testid="doc-viewer-content">
            <h1 className="doc-print-title">{doc.title || doc.templateName}</h1>
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{doc.content}</ReactMarkdown>
          </div>
        )}
      </div>
    </div>
  );

  return focusMode ? createPortal(viewer, document.body) : viewer;
}

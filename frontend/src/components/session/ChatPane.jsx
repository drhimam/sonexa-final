import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLiveQuery } from "dexie-react-hooks";
import { Send, Loader2, Eraser, Bot, MoreHorizontal, Copy, BookmarkPlus, Download, FileText } from "lucide-react";
import { toast } from "sonner";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { db, uid, now } from "@/lib/db";
import { chatComplete, isConfigured } from "@/lib/providers";
import { useSettings } from "@/lib/settings";
import { downloadFile, markdownToText, slug, transcriptText } from "@/lib/format";

const SUGGESTIONS = ["What were the key decisions?", "Who owns which next steps?", "Summarise this in 3 bullets", "What questions were left open?"];

export function ChatPane({ session }) {
  const navigate = useNavigate();
  const { settings } = useSettings();
  const messages = useLiveQuery(() => db.messages.where("sessionId").equals(session.id).sortBy("createdAt"), [session.id], []);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(null);
  const endRef = useRef(null);
  const ready = session.segments?.length > 0;

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length, pending]);

  const copyMessage = async (message) => {
    try {
      await navigator.clipboard.writeText(message.content);
      toast.success("Response copied");
    } catch (e) {
      toast.error(`Could not copy response: ${e.message}`);
    }
  };

  const saveMessage = async (message) => {
    try {
      const saved = await db.documents.where("sessionId").equals(session.id).filter((doc) => doc.chatMessageId === message.id).first();
      if (saved) return toast.info("This response is already saved in Saved docs");
      const timestamp = message.createdAt || now();
      await db.documents.add({
        id: uid(),
        sessionId: session.id,
        folderId: session.folderId,
        templateId: "chat-response",
        templateName: "Saved chat response",
        title: `Chat response · ${session.title}`,
        content: message.content,
        chatMessageId: message.id,
        createdAt: timestamp,
        updatedAt: timestamp,
      });
      toast.success("Response saved to Saved docs");
    } catch (e) {
      toast.error(`Could not save response: ${e.message}`);
    }
  };

  const exportMessage = (message, format) => {
    try {
      const ext = format === "markdown" ? "md" : "txt";
      const content = format === "markdown" ? message.content : markdownToText(message.content);
      downloadFile(`${slug(`${session.title}-chat-${message.id}`)}.${ext}`, content, format === "markdown" ? "text/markdown" : "text/plain");
    } catch (e) {
      toast.error(`Could not download response: ${e.message}`);
    }
  };

  const send = async (text) => {
    const content = (text ?? input).trim();
    if (!content || pending !== null) return;
    if (!isConfigured(settings.chat)) {
      toast.error("Set up an AI chat provider first", { action: { label: "Open settings", onClick: () => navigate("/app/settings/providers") } });
      return;
    }
    setInput("");
    const userMsg = { id: uid(), sessionId: session.id, role: "user", content, createdAt: now() };
    await db.messages.add(userMsg);
    setPending("");
    try {
      const history = [...messages, userMsg].slice(-12).map(({ role, content: c }) => ({ role, content: c }));
      const sys = { role: "system", content: `You are Sonexa's assistant. Answer questions using only this transcript. Cite timestamps like [12:34] when useful. Be concise.\n\nTRANSCRIPT "${session.title}":\n${transcriptText(session).slice(0, 100000)}` };
      const reply = await chatComplete(settings.chat, [sys, ...history], setPending);
      await db.messages.add({ id: uid(), sessionId: session.id, role: "assistant", content: reply, createdAt: now() });
    } catch (e) {
      toast.error(e.message);
    } finally {
      setPending(null);
    }
  };

  return (
    <div className="flex h-[min(640px,calc(100dvh-12rem))] min-h-[320px] flex-col sm:h-[640px]" data-testid="chat-pane">
      <div className="flex-1 space-y-4 overflow-y-auto p-4 scroll-thin" data-testid="chat-messages">
        {!messages.length && pending === null && (
          <div className="py-10 text-center">
            <Bot className="mx-auto h-7 w-7 text-indigo-400" />
            <p className="mt-3 text-sm text-slate-400">{ready ? "Ask anything about this conversation." : "Transcribe this session to start chatting."}</p>
            {ready && (
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {SUGGESTIONS.map((s, i) => (
                  <button key={s} onClick={() => send(s)} className="rounded-full border border-[#2E3548] px-3 py-1.5 text-xs text-slate-300 hover:border-indigo-500" data-testid={`chat-suggestion-${i}`}>{s}</button>
                ))}
              </div>
            )}
          </div>
        )}
        {messages.map((m) => (
          <div key={m.id} className={`flex ${m.role === "user" ? "justify-end" : ""}`} data-testid={`chat-message-${m.role}`}>
            <div className="max-w-[85%] min-w-0">
              <div className={`rounded-2xl px-4 py-2.5 text-sm ${m.role === "user" ? "bg-indigo-600 text-white" : "doc-md border border-[#2E3548] bg-[#1A1E2B]"}`}>
                {m.role === "user" ? m.content : <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown>}
              </div>
              {m.role === "assistant" && (
                <div className="mt-1 flex justify-end">
                  <DropdownMenu>
                    <DropdownMenuTrigger className="rounded-md p-1.5 text-slate-400 hover:bg-[#24293A] hover:text-white" aria-label="Response actions" title="Response actions" data-testid={`chat-message-actions-${m.id}`}>
                      <MoreHorizontal className="h-4 w-4" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-10 min-w-0">
                      <DropdownMenuItem className="justify-center px-2" aria-label="Copy response" title="Copy response" onClick={() => copyMessage(m)} data-testid={`chat-copy-${m.id}`}><Copy /></DropdownMenuItem>
                      <DropdownMenuItem className="justify-center px-2" aria-label="Save to Saved docs" title="Save to Saved docs" onClick={() => saveMessage(m)} data-testid={`chat-save-${m.id}`}><BookmarkPlus /></DropdownMenuItem>
                      <DropdownMenuItem className="justify-center px-2" aria-label="Download Markdown" title="Download Markdown (.md)" onClick={() => exportMessage(m, "markdown")} data-testid={`chat-download-md-${m.id}`}><Download /></DropdownMenuItem>
                      <DropdownMenuItem className="justify-center px-2" aria-label="Download text" title="Download text (.txt)" onClick={() => exportMessage(m, "text")} data-testid={`chat-download-txt-${m.id}`}><FileText /></DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              )}
            </div>
          </div>
        ))}
        {pending !== null && (
          <div className="flex" data-testid="chat-pending">
            <div className="doc-md max-w-[85%] rounded-2xl border border-[#2E3548] bg-[#1A1E2B] px-4 py-2.5 text-sm">
              {pending ? <ReactMarkdown remarkPlugins={[remarkGfm]}>{pending}</ReactMarkdown> : <Loader2 className="h-4 w-4 animate-spin text-slate-400" />}
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>
      <div className="flex min-w-0 items-end gap-2 border-t border-[#1f2433] p-2 sm:p-3">
        {messages.length > 0 && (
          <Button size="icon" variant="ghost" title="Clear chat" onClick={() => db.messages.where("sessionId").equals(session.id).delete()} data-testid="chat-clear-btn"><Eraser className="h-4 w-4" /></Button>
        )}
        <Textarea
          value={input}
          disabled={!ready}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && (e.preventDefault(), send())}
          placeholder={ready ? "Ask about this transcript… (Enter to send)" : "Transcript required"}
          className="min-h-[44px] min-w-0 flex-1 resize-none text-sm"
          rows={1}
          data-testid="chat-input"
        />
        <Button size="icon" onClick={() => send()} disabled={!ready || !input.trim() || pending !== null} className="h-11 w-11 shrink-0" data-testid="chat-send-btn"><Send className="h-4 w-4" /></Button>
      </div>
    </div>
  );
}

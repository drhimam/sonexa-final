import { db } from "./db";
import { BUILTIN_TEMPLATES } from "./templates";

export const SCOPES = [
  { id: "all", label: "All" },
  { id: "sessions", label: "Sessions & folders" },
  { id: "transcripts", label: "Transcripts" },
  { id: "documents", label: "Documents" },
];

const MAX_SESSIONS = 25;
const HITS_PER_SESSION = 3;

export const parseTerms = (q) => [...new Set(q.toLowerCase().split(/\s+/).filter((t) => t.length > 0))];
const hasAll = (text, terms) => {
  const l = (text || "").toLowerCase();
  return terms.every((t) => l.includes(t));
};

export function snippet(text = "", terms, len = 160) {
  const l = text.toLowerCase();
  const found = terms.map((t) => l.indexOf(t)).filter((i) => i >= 0);
  const idx = found.length ? Math.min(...found) : 0;
  const start = Math.max(0, idx - 50);
  const out = text.slice(start, start + len).replace(/\s+/g, " ").replace(/[#*_`>|]/g, "");
  return `${start > 0 ? "…" : ""}${out}${start + len < text.length ? "…" : ""}`;
}

function transcriptHits(s, terms) {
  const segs = s.segments || [];
  let hits = segs.filter((g) => hasAll(g.text, terms));
  if (!hits.length && hasAll(s.text, terms)) hits = segs.filter((g) => g.text.toLowerCase().includes(terms[0]));
  return { hits: hits.slice(0, HITS_PER_SESSION), total: hits.length };
}

export async function searchAll(query, { scope = "all", folderId = "" } = {}) {
  const terms = parseTerms(query);
  const empty = { terms, folders: [], sessions: [], transcripts: [], documents: [] };
  if (!terms.length) return empty;
  const [folders, allSessions, allDocs] = await Promise.all([db.folders.toArray(), db.sessions.toArray(), db.documents.toArray()]);
  const fname = Object.fromEntries(folders.map((f) => [f.id, f.name]));
  const inFolder = (x) => !folderId || x.folderId === folderId;
  const sessions = allSessions.filter(inFolder).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const want = (k) => scope === "all" || scope === k;
  const res = { ...empty };

  if (want("sessions")) {
    res.folders = folders.filter((f) => (!folderId || f.id === folderId) && hasAll(f.name, terms)).map((f) => ({ ...f, count: allSessions.filter((s) => s.folderId === f.id).length }));
    res.sessions = sessions.filter((s) => hasAll(`${s.title} ${s.youtube?.channel || ""}`, terms)).slice(0, MAX_SESSIONS).map((s) => ({ session: s, folder: fname[s.folderId] }));
  }
  if (want("transcripts")) {
    for (const s of sessions) {
      if (res.transcripts.length >= MAX_SESSIONS) break;
      const { hits, total } = transcriptHits(s, terms);
      const enhanced = s.enhanced?.content && hasAll(s.enhanced.content, terms) ? snippet(s.enhanced.content, terms) : "";
      if (hits.length || enhanced) res.transcripts.push({ session: s, folder: fname[s.folderId], hits, total, enhanced });
    }
  }
  if (want("documents")) {
    const sname = Object.fromEntries(allSessions.map((s) => [s.id, s.title]));
    const tname = Object.fromEntries(BUILTIN_TEMPLATES.map((t) => [t.id, t.name]));
    res.documents = allDocs
      .filter((d) => inFolder(d) && hasAll(`${d.title} ${d.content}`, terms))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 30)
      .map((d) => ({ doc: d, folder: fname[d.folderId], session: d.scope === "folder" ? "" : sname[d.sessionId], kind: d.templateName || tname[d.templateId] || "Document", text: snippet(d.content, terms) }));
  }
  return res;
}

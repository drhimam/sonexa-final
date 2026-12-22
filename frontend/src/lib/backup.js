import { db, now } from "./db";

const toDataUrl = (blob) =>
  new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(fr.result);
    fr.onerror = rej;
    fr.readAsDataURL(blob);
  });

export async function buildBackup({ includeAudio = true, settings } = {}) {
  const [folders, sessions, documents, messages, templates] = await Promise.all(
    ["folders", "sessions", "documents", "messages", "templates"].map((t) => db[t].toArray())
  );
  const audio = [];
  if (includeAudio) {
    for (const a of await db.audio.toArray()) audio.push({ sessionId: a.sessionId, mime: a.mime, name: a.name, size: a.size, peaks: a.peaks, data: await toDataUrl(a.blob) });
  }
  return JSON.stringify({ app: "sonexa", version: 1, exportedAt: now(), includeAudio, settings, folders, sessions, documents, messages, templates, audio });
}

export async function restoreBackup(text) {
  let d;
  try {
    d = JSON.parse(text);
  } catch {
    throw new Error("This file is not a valid Sonexa backup (invalid JSON).");
  }
  if (!d || d.app !== "sonexa") throw new Error("This is not a Sonexa backup file");
  const existing = Object.fromEntries((await db.folders.toArray()).map((f) => [f.name, f.id]));
  const remap = {};
  const folders = (d.folders || []).filter((f) => {
    const id = existing[f.name];
    if (id && id !== f.id) remap[f.id] = id;
    return !id || id === f.id;
  });
  const fix = (x) => (remap[x.folderId] ? { ...x, folderId: remap[x.folderId] } : x);
  d.sessions = (d.sessions || []).map(fix);
  d.documents = (d.documents || []).map(fix);
  d.folders = folders;
  const audio = await Promise.all(
    (d.audio || []).map(async (a) => ({ sessionId: a.sessionId, mime: a.mime, name: a.name, size: a.size, peaks: a.peaks, blob: await (await fetch(a.data)).blob() }))
  );
  await db.transaction("rw", db.folders, db.sessions, db.documents, db.messages, db.templates, db.audio, async () => {
    await db.folders.bulkPut(d.folders || []);
    await db.sessions.bulkPut(d.sessions || []);
    await db.documents.bulkPut(d.documents || []);
    await db.messages.bulkPut(d.messages || []);
    await db.templates.bulkPut(d.templates || []);
    if (audio.length) await db.audio.bulkPut(audio);
  });
  return {
    folders: d.folders?.length || 0,
    sessions: d.sessions?.length || 0,
    documents: d.documents?.length || 0,
    messages: d.messages?.length || 0,
    templates: d.templates?.length || 0,
    audio: audio.length,
    settings: d.settings && typeof d.settings === "object" ? d.settings : null,
  };
}

export async function clearAll() {
  await Promise.all(["folders", "sessions", "audio", "documents", "messages", "templates"].map((t) => db[t].clear()));
}

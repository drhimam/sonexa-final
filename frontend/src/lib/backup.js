import { db, now } from "./db";

const BACKUP_COLLECTIONS = {
  folders: "id",
  sessions: "id",
  documents: "id",
  messages: "id",
  templates: "id",
  audio: "sessionId",
};

const toDataUrl = (blob) =>
  new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(fr.result);
    fr.onerror = rej;
    fr.readAsDataURL(blob);
  });

function parseBackup(text) {
  let backup;
  try {
    backup = JSON.parse(text);
  } catch {
    throw new Error("This file is not a valid Sonexa backup (invalid JSON).");
  }
  if (!backup || backup.app !== "sonexa") throw new Error("This is not a Sonexa backup file");
  return backup;
}

function recordTimestamp(record) {
  const timestamp = Date.parse(record.updatedAt || record.createdAt || "");
  return Number.isFinite(timestamp) ? timestamp : 0;
}

function mergeRecords(existing = [], incoming = [], key) {
  const records = new Map(existing.map((record) => [record[key], record]));
  incoming.forEach((record) => {
    const id = record[key];
    const previous = records.get(id);
    if (!previous || recordTimestamp(record) >= recordTimestamp(previous)) records.set(id, record);
  });
  return [...records.values()];
}

export function mergeBackupSnapshots(existingText, incomingText) {
  const incoming = parseBackup(incomingText);
  if (existingText === null || existingText === undefined) return JSON.stringify(incoming);

  const existing = parseBackup(existingText);
  const merged = { ...existing, ...incoming };
  Object.entries(BACKUP_COLLECTIONS).forEach(([collection, key]) => {
    merged[collection] = mergeRecords(existing[collection], incoming[collection], key);
  });
  merged.settings = { ...(existing.settings || {}), ...(incoming.settings || {}) };
  ["transcription", "youtube", "chat"].forEach((provider) => {
    if (existing.settings?.[provider] || incoming.settings?.[provider]) {
      merged.settings[provider] = {
        ...(existing.settings?.[provider] || {}),
        ...(incoming.settings?.[provider] || {}),
      };
    }
  });
  merged.includeAudio = Boolean(existing.includeAudio || incoming.includeAudio || merged.audio.length);
  return JSON.stringify(merged);
}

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
  const d = parseBackup(text);
  const existingData = Object.fromEntries(
    await Promise.all(Object.keys(BACKUP_COLLECTIONS).map(async (collection) => [collection, await db[collection].toArray()]))
  );
  const existingFolders = Object.fromEntries(existingData.folders.map((folder) => [folder.name, folder.id]));
  const remap = {};
  const folders = (d.folders || []).filter((f) => {
    const id = existingFolders[f.name];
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
  const records = Object.fromEntries(
    Object.entries(BACKUP_COLLECTIONS).map(([collection, key]) => [
      collection,
      mergeRecords(existingData[collection], collection === "audio" ? audio : d[collection] || [], key),
    ])
  );
  await db.transaction("rw", db.folders, db.sessions, db.documents, db.messages, db.templates, db.audio, async () => {
    await db.folders.bulkPut(records.folders);
    await db.sessions.bulkPut(records.sessions);
    await db.documents.bulkPut(records.documents);
    await db.messages.bulkPut(records.messages);
    await db.templates.bulkPut(records.templates);
    if (records.audio.length) await db.audio.bulkPut(records.audio);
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

import Dexie from "dexie";

export const db = new Dexie("sonexa");
db.version(1).stores({
  folders: "id, name, createdAt",
  sessions: "id, folderId, createdAt, updatedAt, status",
  audio: "sessionId",
  documents: "id, sessionId, createdAt",
  messages: "id, sessionId, createdAt",
  templates: "id, createdAt",
});

export const TABLES = ["folders", "sessions", "audio", "documents", "messages", "templates"];
export const uid = () => crypto.randomUUID();
export const now = () => new Date().toISOString();
export const normFolder = (s) => (s || "").toUpperCase().replace(/\s+/g, " ").trim();

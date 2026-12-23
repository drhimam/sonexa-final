import Dexie from "dexie";

const LEGACY_DATABASE_NAME = "sonexa";
const GUEST_DATABASE_NAME = "sonexa-guest";
const ACCOUNT_DATABASE_PREFIX = "sonexa-account-";

function createDatabase(name) {
  const database = new Dexie(name);
  database.version(1).stores({
    folders: "id, name, createdAt",
    sessions: "id, folderId, createdAt, updatedAt, status",
    audio: "sessionId",
    documents: "id, sessionId, createdAt",
    messages: "id, sessionId, createdAt",
    templates: "id, createdAt",
  });
  return database;
}

export function accountDatabaseName(accountId) {
  return accountId ? `${ACCOUNT_DATABASE_PREFIX}${accountId}` : GUEST_DATABASE_NAME;
}

export let db = createDatabase(GUEST_DATABASE_NAME);
let activeAccountId = null;
let switchQueue = Promise.resolve();

export function switchAccountDatabase(accountId) {
  const nextAccountId = accountId || null;
  const nextName = accountDatabaseName(nextAccountId);
  const switching = switchQueue.catch(() => {}).then(async () => {
    if (activeAccountId === nextAccountId && db.name === nextName) {
      await db.open();
      return;
    }

    db.close();
    db = createDatabase(nextName);
    activeAccountId = nextAccountId;
    await db.open();
  });
  switchQueue = switching;
  return switching;
}

export function hasLegacySharedDatabase() {
  return Dexie.exists(LEGACY_DATABASE_NAME);
}

export const TABLES = ["folders", "sessions", "audio", "documents", "messages", "templates"];
export const uid = () => crypto.randomUUID();
export const now = () => new Date().toISOString();
export const normFolder = (s) => (s || "").toUpperCase().replace(/\s+/g, " ").trim();

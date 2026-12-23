jest.mock("./db", () => ({
  db: {
    folders: { toArray: jest.fn(), bulkPut: jest.fn() },
    sessions: { toArray: jest.fn(), bulkPut: jest.fn() },
    documents: { toArray: jest.fn(), bulkPut: jest.fn() },
    messages: { toArray: jest.fn(), bulkPut: jest.fn() },
    templates: { toArray: jest.fn(), bulkPut: jest.fn() },
    audio: { toArray: jest.fn(), bulkPut: jest.fn() },
    transaction: jest.fn(),
  },
  now: () => "2026-12-22T00:00:00.000Z",
}));

import { db } from "./db";
import { buildBackup, mergeBackupSnapshots, restoreBackup } from "./backup";

const tables = ["folders", "sessions", "documents", "messages", "templates", "audio"];

beforeEach(() => {
  tables.forEach((table) => {
    db[table].toArray?.mockResolvedValue([]);
    db[table].bulkPut?.mockReset();
  });
  db.transaction.mockImplementation(async (...args) => args[args.length - 1]());
});

test("exports settings and media in a complete local backup", async () => {
  const media = new Blob(["audio data"], { type: "audio/webm" });
  const settings = { transcription: { apiKey: "local-key" } };
  db.audio.toArray.mockResolvedValue([{ sessionId: "session-1", blob: media, mime: media.type, name: "meeting.webm", size: media.size, peaks: [0.5] }]);

  const backup = JSON.parse(await buildBackup({ includeAudio: true, settings }));

  expect(backup.settings).toEqual(settings);
  expect(backup.includeAudio).toBe(true);
  expect(backup.audio).toHaveLength(1);
  expect(backup.audio[0].data).toMatch(/^data:audio\/webm;base64,/);
});

test("restores database records, media, and saved settings", async () => {
  const previousFetch = global.fetch;
  global.fetch = jest.fn().mockResolvedValue({ blob: () => Promise.resolve(new Blob(["audio data"], { type: "audio/webm" })) });
  const backup = {
    app: "sonexa",
    version: 1,
    settings: { transcription: { apiKey: "local-key" } },
    folders: [{ id: "folder-1", name: "MEETINGS" }],
    sessions: [{ id: "session-1", folderId: "folder-1" }],
    documents: [{ id: "document-1", sessionId: "session-1" }],
    messages: [{ id: "message-1", sessionId: "session-1" }],
    templates: [{ id: "template-1" }],
    audio: [{ sessionId: "session-1", mime: "audio/webm", name: "meeting.webm", size: 10, peaks: [], data: "data:audio/webm;base64,YXVkaW8=" }],
  };

  try {
    const result = await restoreBackup(JSON.stringify(backup));

    expect(db.sessions.bulkPut).toHaveBeenCalledWith(backup.sessions);
    expect(db.documents.bulkPut).toHaveBeenCalledWith(backup.documents);
    expect(db.messages.bulkPut).toHaveBeenCalledWith(backup.messages);
    expect(db.templates.bulkPut).toHaveBeenCalledWith(backup.templates);
    expect(db.audio.bulkPut).toHaveBeenCalledWith([expect.objectContaining({ sessionId: "session-1", blob: expect.any(Blob) })]);
    expect(result).toMatchObject({ folders: 1, sessions: 1, documents: 1, messages: 1, templates: 1, audio: 1, settings: backup.settings });
  } finally {
    global.fetch = previousFetch;
  }
});

test("merges backup snapshots without dropping older records or replacing newer versions", () => {
  const previous = {
    app: "sonexa",
    version: 1,
    sessions: [
      { id: "keep", title: "Earlier session", updatedAt: "2026-12-21T00:00:00.000Z" },
      { id: "update", title: "Newer saved version", updatedAt: "2026-12-22T00:00:00.000Z" },
    ],
  };
  const incoming = {
    app: "sonexa",
    version: 1,
    sessions: [
      { id: "update", title: "Older local version", updatedAt: "2026-12-20T00:00:00.000Z" },
      { id: "add", title: "New session", updatedAt: "2026-12-23T00:00:00.000Z" },
    ],
  };

  const merged = JSON.parse(mergeBackupSnapshots(JSON.stringify(previous), JSON.stringify(incoming)));

  expect(merged.sessions).toEqual([
    previous.sessions[0],
    previous.sessions[1],
    incoming.sessions[1],
  ]);
});

test("restore merges into local data and does not replace a newer local record", async () => {
  db.sessions.toArray.mockResolvedValue([
    { id: "session-1", title: "Newer local session", updatedAt: "2026-12-23T00:00:00.000Z" },
    { id: "session-local-only", title: "Unrelated local session", updatedAt: "2026-12-19T00:00:00.000Z" },
  ]);
  const backup = {
    app: "sonexa",
    version: 1,
    sessions: [
      { id: "session-1", title: "Older backup session", updatedAt: "2026-12-22T00:00:00.000Z" },
      { id: "session-2", title: "Session from backup", updatedAt: "2026-12-21T00:00:00.000Z" },
    ],
  };

  await restoreBackup(JSON.stringify(backup));

  expect(db.sessions.bulkPut).toHaveBeenCalledWith([
    { id: "session-1", title: "Newer local session", updatedAt: "2026-12-23T00:00:00.000Z" },
    { id: "session-local-only", title: "Unrelated local session", updatedAt: "2026-12-19T00:00:00.000Z" },
    backup.sessions[1],
  ]);
});

test("rejects malformed backup JSON with a useful error", async () => {
  await expect(restoreBackup("{")).rejects.toThrow("invalid JSON");
});

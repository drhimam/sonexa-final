import {
  GOOGLE_DRIVE_CONFIG,
  disconnectDrive,
  driveDownload,
  driveDownloadIfExists,
  driveDownloadFile,
  driveUpload,
  getDriveToken,
  googleDriveBackupIdKey,
  googleDriveBackupScope,
  googleDriveClientId,
  stripProviderApiKeys,
  oneDriveDownloadIfExists,
  webdavDownloadIfExists,
} from "./cloud";

const response = (status, data = {}) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => data,
  text: async () => JSON.stringify(data),
});

const originalFetch = global.fetch;
const originalSetTimeout = global.setTimeout;
const originalGoogle = window.google;
const originalGapi = window.gapi;

beforeEach(() => {
  localStorage.clear();
  disconnectDrive();
});

afterEach(() => {
  disconnectDrive();
  global.fetch = originalFetch;
  global.setTimeout = originalSetTimeout;
  window.google = originalGoogle;
  window.gapi = originalGapi;
  GOOGLE_DRIVE_CONFIG.storageMode = "drive";
});

test("uses the built-in Google client and visible Drive backup defaults", () => {
  expect(googleDriveClientId("")).toBe("404421285143-kf97s39elk4icrqeb80t37h2vbmc53nf.apps.googleusercontent.com");
  expect(googleDriveClientId("custom.apps.googleusercontent.com")).toBe("custom.apps.googleusercontent.com");
  expect(GOOGLE_DRIVE_CONFIG.backupFileName).toBe("sonexa-backup.json");
  expect(googleDriveBackupScope()).toBe("https://www.googleapis.com/auth/drive.file");
});

test("strips provider keys from a cloud backup copy without mutating its input", () => {
  const input = JSON.stringify({
    settings: {
      transcription: { apiKey: "deepgram-secret", model: "nova-3" },
      youtube: { apiKey: "supadata-secret" },
      chat: { apiKey: "openai-secret" },
    },
  });

  const sanitized = JSON.parse(stripProviderApiKeys(input));

  expect(sanitized.settings.transcription).toEqual({ model: "nova-3" });
  expect(sanitized.settings.youtube).toEqual({});
  expect(sanitized.settings.chat).toEqual({});
  expect(JSON.parse(input).settings.transcription.apiKey).toBe("deepgram-secret");
});

test("caches the backup file ID and updates it without listing Drive files", async () => {
  localStorage.setItem(googleDriveBackupIdKey(), "cached-file-id");
  global.fetch = jest.fn().mockResolvedValue(response(200));

  await driveUpload("access-token", "{}");

  expect(global.fetch).toHaveBeenCalledTimes(1);
  expect(global.fetch.mock.calls[0][0]).toContain("/files/cached-file-id?uploadType=multipart");
});

test("creates a visible Drive backup without app-data query parameters or parent", async () => {
  global.fetch = jest.fn().mockResolvedValueOnce(response(200, { files: [] })).mockResolvedValueOnce(response(200, { id: "visible-file-id" }));

  await driveUpload("access-token", "{}");

  const listUrl = new URL(global.fetch.mock.calls[0][0]);
  expect(listUrl.searchParams.get("spaces")).toBeNull();
  expect(listUrl.searchParams.get("q")).not.toContain("appDataFolder");
  expect(global.fetch.mock.calls[1][1].body).toContain('"name":"sonexa-backup.json","mimeType":"application/json"');
  expect(global.fetch.mock.calls[1][1].body).not.toContain('"parents"');
  expect(localStorage.getItem(googleDriveBackupIdKey())).toBe("visible-file-id");
});

test("optional cloud downloads report a missing backup without hiding other errors", async () => {
  global.fetch = jest.fn()
    .mockResolvedValueOnce(response(200, { files: [] }))
    .mockResolvedValueOnce(response(404))
    .mockResolvedValueOnce(response(404));

  await expect(driveDownloadIfExists("access-token")).resolves.toBeNull();
  await expect(oneDriveDownloadIfExists("access-token")).resolves.toBeNull();
  await expect(webdavDownloadIfExists({ url: "https://cloud.example.com", username: "user", password: "pass", direct: true })).resolves.toBeNull();

  global.fetch = jest.fn().mockResolvedValue(response(200, { files: [] }));
  await expect(driveDownload("access-token")).rejects.toThrow("No Sonexa backup found");
});

test("opens the Google media picker without requiring a custom API key", async () => {
  const builder = {
    addView: jest.fn(() => builder),
    setOAuthToken: jest.fn(() => builder),
    setOrigin: jest.fn(() => builder),
    setDeveloperKey: jest.fn(() => builder),
    setAppId: jest.fn(() => builder),
    setCallback: jest.fn((callback) => { builder.callback = callback; return builder; }),
    build: jest.fn(() => ({ setVisible: () => builder.callback({ action: "cancel" }) })),
  };
  const initTokenClient = jest.fn((config) => ({
    requestAccessToken: () => config.callback({ access_token: "picker-token", expires_in: 3600 }),
  }));
  window.google = {
    accounts: { oauth2: { initTokenClient, revoke: jest.fn() } },
    picker: {
      PickerBuilder: jest.fn(() => builder),
      DocsView: function () { this.setMimeTypes = jest.fn(() => this); },
      Action: { PICKED: "picked", CANCEL: "cancel" },
    },
  };
  window.gapi = { load: (name, { callback }) => callback() };
  const { pickDriveFile } = await import("./cloud");

  await expect(pickDriveFile("", "")).resolves.toBeNull();

  expect(initTokenClient.mock.calls[0][0].scope).toBe("https://www.googleapis.com/auth/drive.file");
  expect(builder.setDeveloperKey).not.toHaveBeenCalled();
});

test("uses app-data scope, search space, and parent only in app-data mode", async () => {
  GOOGLE_DRIVE_CONFIG.storageMode = "appData";
  global.fetch = jest.fn().mockResolvedValueOnce(response(200, { files: [] })).mockResolvedValueOnce(response(200, { id: "appdata-file-id" }));

  await driveUpload("access-token", "{}");

  expect(googleDriveBackupScope()).toBe("https://www.googleapis.com/auth/drive.appdata");
  const listUrl = new URL(global.fetch.mock.calls[0][0]);
  expect(listUrl.searchParams.get("spaces")).toBe("appData");
  expect(listUrl.searchParams.get("q")).toContain("'appDataFolder' in parents");
  expect(global.fetch.mock.calls[1][1].body).toContain('"parents":["appDataFolder"]');
});

test("retries rate limits and server errors, then downloads via the media endpoint", async () => {
  global.setTimeout = (callback) => {
    callback();
    return 0;
  };
  global.fetch = jest.fn()
    .mockResolvedValueOnce(response(429, { error: "rate limit" }))
    .mockResolvedValueOnce(response(503, { error: "temporary" }))
    .mockResolvedValueOnce(response(200, { files: [{ id: "found-file-id" }] }))
    .mockResolvedValueOnce({ ...response(200), text: async () => "backup-json" });

  await expect(driveDownload("access-token")).resolves.toBe("backup-json");

  expect(global.fetch).toHaveBeenCalledTimes(4);
  expect(global.fetch.mock.calls[3][0]).toContain("/files/found-file-id?alt=media");
});

test("clears an unauthorized access token so the next request obtains a fresh one", async () => {
  let tokenNumber = 0;
  const initTokenClient = jest.fn((config) => ({
    requestAccessToken: () => config.callback({ access_token: `token-${++tokenNumber}`, expires_in: 3600 }),
  }));
  window.google = { accounts: { oauth2: { initTokenClient, revoke: jest.fn() } } };
  const token = await getDriveToken("", "https://www.googleapis.com/auth/drive.file");
  global.fetch = jest.fn().mockResolvedValue(response(401, { error: "unauthorized" }));

  await expect(driveDownloadFile(token, "file-id")).rejects.toThrow("Google Drive 401");
  await getDriveToken("", "https://www.googleapis.com/auth/drive.file");

  expect(initTokenClient).toHaveBeenCalledTimes(2);
});

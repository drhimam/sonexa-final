import { PublicClientApplication } from "@azure/msal-browser";
import { RELAY } from "./providers";

const BACKUP = "sonexa-backup.json";
const GOOGLE_OAUTH_CLIENT_ID = "404421285143-kf97s39elk4icrqeb80t37h2vbmc53nf.apps.googleusercontent.com";
const DRIVE_FILE_SCOPE = "https://www.googleapis.com/auth/drive.file";
const DRIVE_APPDATA_SCOPE = "https://www.googleapis.com/auth/drive.appdata";
const MAX_DRIVE_RETRIES = 4;

export const GOOGLE_DRIVE_CONFIG = {
  clientId: process.env.REACT_APP_GOOGLE_CLIENT_ID || GOOGLE_OAUTH_CLIENT_ID,
  backupFileName: "sonexa-backup.json",
  storageKeyPrefix: "sonexa",
  storageMode: "drive",
};

export const googleDriveClientId = (clientId) => (typeof clientId === "string" && clientId.trim()) || GOOGLE_DRIVE_CONFIG.clientId;
export const googleDriveBackupScope = () => (GOOGLE_DRIVE_CONFIG.storageMode === "appData" ? DRIVE_APPDATA_SCOPE : DRIVE_FILE_SCOPE);
export const googleDriveBackupIdKey = () => `${GOOGLE_DRIVE_CONFIG.storageKeyPrefix}.googleDrive.backupFileId.${GOOGLE_DRIVE_CONFIG.storageMode}`;

export function stripProviderApiKeys(json) {
  const backup = JSON.parse(json);
  if (backup.settings) {
    backup.settings = { ...backup.settings };
    ["transcription", "youtube", "chat"].forEach((provider) => {
      if (!backup.settings[provider]) return;
      backup.settings[provider] = { ...backup.settings[provider] };
      delete backup.settings[provider].apiKey;
    });
  }
  return JSON.stringify(backup);
}

/* ---------- Google Drive (browser-only token flow) ---------- */
let gisPromise = null;
export function loadGis() {
  if (!gisPromise)
    gisPromise = new Promise((res, rej) => {
      if (window.google?.accounts?.oauth2) return res();
      const s = document.createElement("script");
      s.src = "https://accounts.google.com/gsi/client";
      s.async = true;
      s.onload = () => res();
      s.onerror = () => {
        gisPromise = null;
        rej(new Error("Could not load Google sign-in"));
      };
      document.head.appendChild(s);
    });
  return gisPromise;
}

const gTokens = new Map();
export async function getDriveToken(clientId, scope = DRIVE_FILE_SCOPE) {
  const resolvedClientId = googleDriveClientId(clientId);
  await loadGis();
  const cacheKey = `${resolvedClientId}:${scope}`;
  const cached = gTokens.get(cacheKey);
  if (cached && cached.exp > Date.now() + 60000) return cached.token;
  if (cached) gTokens.delete(cacheKey);
  const oauth = window.google?.accounts?.oauth2;
  if (!oauth) throw new Error("Could not initialize Google sign-in");
  return new Promise((resolve, reject) => {
    const tc = oauth.initTokenClient({
      client_id: resolvedClientId,
      scope,
      callback: (r) => {
        if (r.error) {
          gTokens.delete(cacheKey);
          return reject(new Error(r.error_description || r.error));
        }
        gTokens.set(cacheKey, { token: r.access_token, exp: Date.now() + r.expires_in * 1000 });
        resolve(r.access_token);
      },
      error_callback: (e) => {
        gTokens.delete(cacheKey);
        reject(new Error(e?.message || "Google sign-in was closed"));
      },
    });
    tc.requestAccessToken({ prompt: "" });
  });
}

let pickerPromise = null;
export function loadDrivePicker() {
  if (!pickerPromise)
    pickerPromise = new Promise((resolve, reject) => {
      const loaded = () => {
        if (!window.gapi?.load) return reject(new Error("Could not load Google Drive Picker"));
        window.gapi.load("picker", { callback: resolve });
      };
      if (window.gapi?.load) return loaded();
      const s = document.createElement("script");
      s.src = "https://apis.google.com/js/api.js";
      s.async = true;
      s.onload = loaded;
      s.onerror = () => {
        pickerPromise = null;
        reject(new Error("Could not load Google Drive Picker"));
      };
      document.head.appendChild(s);
    });
  return pickerPromise;
}

export async function pickDriveFile(clientId, apiKey) {
  await loadGis();
  await loadDrivePicker();
  const resolvedClientId = googleDriveClientId(clientId);
  const token = await getDriveToken(resolvedClientId, DRIVE_FILE_SCOPE);
  return new Promise((resolve, reject) => {
    const builder = new window.google.picker.PickerBuilder()
      .addView(new window.google.picker.DocsView().setMimeTypes("audio/*,video/*"))
      .setOAuthToken(token)
      .setOrigin(window.location.origin);
    if (apiKey?.trim()) builder.setDeveloperKey(apiKey.trim());
    const projectNumber = resolvedClientId.split("-")[0];
    if (/^\d+$/.test(projectNumber)) builder.setAppId(projectNumber);
    const picker = builder.setCallback((data) => {
        const action = window.google.picker.Action;
        if (data.action === action.PICKED) resolve(data.docs[0]);
        else if (data.action === action.CANCEL) resolve(null);
        else reject(new Error("Google Drive could not open the file picker"));
      })
      .build();
    picker.setVisible(true);
  });
}

export async function driveDownloadFile(token, fileId) {
  return (await gfetch(token, `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`)).blob();
}

export function disconnectDrive() {
  const tokens = [...gTokens.values()].map(({ token }) => token);
  gTokens.clear();
  tokens.forEach((token) => window.google?.accounts?.oauth2?.revoke(token));
}

async function gfetch(token, url, init = {}) {
  for (let attempt = 0; ; attempt++) {
    const r = await fetch(url, { ...init, headers: { Authorization: `Bearer ${token}`, ...(init.headers || {}) } });
    if (r.status === 401) {
      for (const [key, cached] of gTokens) if (cached.token === token) gTokens.delete(key);
    }
    if (r.ok) return r;
    if ((r.status === 429 || (r.status >= 500 && r.status < 600)) && attempt < MAX_DRIVE_RETRIES) {
      const delay = 250 * 2 ** attempt + Math.floor(Math.random() * 250);
      await new Promise((resolve) => setTimeout(resolve, delay));
      continue;
    }
    const error = new Error(`Google Drive ${r.status}: ${(await r.text()).slice(0, 200)}`);
    error.status = r.status;
    throw error;
  }
}

async function findDriveFile(token) {
  const appData = GOOGLE_DRIVE_CONFIG.storageMode === "appData";
  const name = GOOGLE_DRIVE_CONFIG.backupFileName.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  const query = [`name='${name}'`, "trashed=false"];
  const params = new URLSearchParams({
    q: appData ? `${query.join(" and ")} and 'appDataFolder' in parents` : query.join(" and "),
    fields: "files(id,modifiedTime)",
    orderBy: "modifiedTime desc",
  });
  if (appData) params.set("spaces", "appData");
  const r = await gfetch(token, `https://www.googleapis.com/drive/v3/files?${params}`);
  return (await r.json()).files?.[0];
}

async function uploadDriveFile(token, fileId, json) {
  const boundary = `sonexa${Date.now()}${Math.random().toString(36).slice(2)}`;
  const appData = GOOGLE_DRIVE_CONFIG.storageMode === "appData";
  const metadata = fileId
    ? {}
    : { name: GOOGLE_DRIVE_CONFIG.backupFileName, mimeType: "application/json", ...(appData ? { parents: ["appDataFolder"] } : {}) };
  const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${json}\r\n--${boundary}--`;
  const url = fileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(fileId)}?uploadType=multipart`
    : "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart";
  const r = await gfetch(token, url, { method: fileId ? "PATCH" : "POST", headers: { "Content-Type": `multipart/related; boundary=${boundary}` }, body });
  return fileId || (await r.json()).id;
}

export async function driveUpload(token, json) {
  const cacheKey = googleDriveBackupIdKey();
  let fileId = localStorage.getItem(cacheKey);
  if (fileId) {
    try {
      await uploadDriveFile(token, fileId, json);
      return fileId;
    } catch (e) {
      if (e.status !== 404) throw e;
      localStorage.removeItem(cacheKey);
    }
  }
  const existing = await findDriveFile(token);
  if (existing) {
    try {
      await uploadDriveFile(token, existing.id, json);
      localStorage.setItem(cacheKey, existing.id);
      return existing.id;
    } catch (e) {
      if (e.status !== 404) throw e;
    }
  }
  fileId = await uploadDriveFile(token, "", json);
  if (!fileId) throw new Error("Google Drive did not return the backup file ID");
  localStorage.setItem(cacheKey, fileId);
  return fileId;
}

export async function driveDownloadIfExists(token) {
  const cacheKey = googleDriveBackupIdKey();
  let fileId = localStorage.getItem(cacheKey);
  if (!fileId) {
    const existing = await findDriveFile(token);
    if (!existing) return null;
    fileId = existing.id;
    localStorage.setItem(cacheKey, fileId);
  }
  try {
    return await (await gfetch(token, `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`)).text();
  } catch (e) {
    if (e.status !== 404) throw e;
    localStorage.removeItem(cacheKey);
    const existing = await findDriveFile(token);
    if (!existing) return null;
    localStorage.setItem(cacheKey, existing.id);
    return (await gfetch(token, `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(existing.id)}?alt=media`)).text();
  }
}

export async function driveDownload(token) {
  const backup = await driveDownloadIfExists(token);
  if (!backup) throw new Error("No Sonexa backup found in Google Drive yet");
  return backup;
}

/* ---------- Microsoft OneDrive (MSAL popup, app folder) ---------- */
const MS_SCOPES = ["Files.ReadWrite.AppFolder", "Files.Read"];
const msal = {};
export const validMsId = (id) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test((id || "").trim());

export function prepareMsal(clientId) {
  if (!validMsId(clientId)) return null;
  if (!msal[clientId]) {
    const app = new PublicClientApplication({
      auth: { clientId, authority: "https://login.microsoftonline.com/common", redirectUri: `${window.location.origin}/auth/redirect` },
      cache: { cacheLocation: "localStorage" },
    });
    msal[clientId] = { app, ready: app.initialize().then(() => (msal[clientId].isReady = true)) };
  }
  return msal[clientId];
}

export async function oneDriveToken(clientId) {
  const m = prepareMsal(clientId);
  if (!m) throw new Error("Enter a valid Microsoft Application (client) ID");
  if (!m.isReady) await m.ready;
  let account = m.app.getAllAccounts()[0];
  if (!account) {
    const res = await m.app.loginPopup({ scopes: ["openid", "profile", ...MS_SCOPES], prompt: "select_account" });
    account = res.account;
  }
  m.app.setActiveAccount(account);
  try {
    return { token: (await m.app.acquireTokenSilent({ account, scopes: MS_SCOPES })).accessToken, account: account.username };
  } catch {
    return { token: (await m.app.acquireTokenPopup({ scopes: MS_SCOPES })).accessToken, account: account.username };
  }
}

export async function oneDriveLogout(clientId) {
  const m = prepareMsal(clientId);
  if (m?.isReady) await m.app.clearCache?.();
}

export async function oneDriveList(token, folderId = "root") {
  const folderPath = folderId === "root" ? "root" : `items/${encodeURIComponent(folderId)}`;
  const r = await fetch(`https://graph.microsoft.com/v1.0/me/drive/${folderPath}/children?$select=id,name,file,folder,size&$top=100`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!r.ok) throw new Error(`OneDrive ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return (await r.json()).value || [];
}

export async function oneDriveDownloadFile(token, fileId) {
  const r = await fetch(`https://graph.microsoft.com/v1.0/me/drive/items/${encodeURIComponent(fileId)}/content`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!r.ok) throw new Error(`OneDrive download failed (${r.status})`);
  return r.blob();
}

const GRAPH = "https://graph.microsoft.com/v1.0/me/drive/special/approot:";
export async function oneDriveUpload(token, json) {
  const r = await fetch(`${GRAPH}/${BACKUP}:/content`, { method: "PUT", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: json });
  if (!r.ok) throw new Error(`OneDrive ${r.status}: ${(await r.text()).slice(0, 200)}`);
}

export async function oneDriveDownloadIfExists(token) {
  const meta = await fetch(`${GRAPH}/${BACKUP}`, { headers: { Authorization: `Bearer ${token}` } });
  if (meta.status === 404) return null;
  if (!meta.ok) throw new Error(`OneDrive ${meta.status}`);
  const url = (await meta.json())["@microsoft.graph.downloadUrl"];
  const response = await fetch(url);
  if (!response.ok) throw new Error(`OneDrive download failed (${response.status})`);
  return response.text();
}

export async function oneDriveDownload(token) {
  const backup = await oneDriveDownloadIfExists(token);
  if (!backup) throw new Error("No Sonexa backup found in OneDrive yet");
  return backup;
}

/* ---------- WebDAV (via stateless relay, or direct) ---------- */
function dav(cfg, method, path, body, extra = {}) {
  const url = cfg.url.replace(/\/+$/, "") + path;
  const auth = "Basic " + btoa(unescape(encodeURIComponent(`${cfg.username}:${cfg.password}`)));
  if (cfg.direct) return fetch(url, { method, body, headers: { Authorization: auth, ...extra } });
  return fetch(`${RELAY}?target=${encodeURIComponent(url)}`, { method: "POST", body, headers: { "X-Relay-Method": method, "X-Relay-Authorization": auth, ...extra } });
}

export async function webdavTest(cfg) {
  if (!/^https?:\/\//.test(cfg.url || "")) throw new Error("Enter a valid WebDAV URL (https://…)");
  const r = await dav(cfg, "PROPFIND", "/", null, { Depth: "0" });
  if (r.status === 401 || r.status === 403) throw new Error("WebDAV rejected the username or password");
  if (!(r.ok || r.status === 207)) {
    const detail = !cfg.direct && r.status === 400 ? (await r.json().catch(() => ({}))).detail : "";
    throw new Error(detail || `WebDAV responded ${r.status}`);
  }
}

export async function webdavUpload(cfg, json) {
  await dav(cfg, "MKCOL", "/Sonexa/");
  const r = await dav(cfg, "PUT", `/Sonexa/${BACKUP}`, json, { "Content-Type": "application/json" });
  if (!r.ok) throw new Error(`WebDAV upload failed (${r.status})`);
}

export async function webdavDownloadIfExists(cfg) {
  const r = await dav(cfg, "GET", `/Sonexa/${BACKUP}`);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`WebDAV download failed (${r.status})`);
  return r.text();
}

export async function webdavDownload(cfg) {
  const backup = await webdavDownloadIfExists(cfg);
  if (!backup) throw new Error("No Sonexa backup found on this WebDAV server yet");
  return backup;
}

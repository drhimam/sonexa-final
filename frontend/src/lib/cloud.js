import { PublicClientApplication } from "@azure/msal-browser";
import { RELAY } from "./providers";

const BACKUP = "sonexa-backup.json";

/* ---------- Google Drive (browser-only token flow, drive.file scope) ---------- */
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

let gTok = null;
export function getDriveToken(clientId) {
  if (gTok && gTok.clientId === clientId && gTok.exp > Date.now() + 60000) return Promise.resolve(gTok.token);
  if (!window.google?.accounts?.oauth2) return Promise.reject(new Error("Google sign-in is still loading, try again in a moment."));
  return new Promise((resolve, reject) => {
    const tc = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: "https://www.googleapis.com/auth/drive.file",
      callback: (r) => {
        if (r.error) return reject(new Error(r.error_description || r.error));
        gTok = { token: r.access_token, exp: Date.now() + r.expires_in * 1000, clientId };
        resolve(r.access_token);
      },
      error_callback: (e) => reject(new Error(e?.message || "Google sign-in was closed")),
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
  if (!apiKey?.trim()) throw new Error("Add your Google Picker API key in Cloud Sync settings first");
  await loadGis();
  await loadDrivePicker();
  const token = await getDriveToken(clientId);
  return new Promise((resolve, reject) => {
    const picker = new window.google.picker.PickerBuilder()
      .addView(new window.google.picker.DocsView().setMimeTypes("audio/*,video/*"))
      .setOAuthToken(token)
      .setDeveloperKey(apiKey.trim())
      .setOrigin(window.location.origin)
      .setCallback((data) => {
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
  if (gTok) window.google?.accounts?.oauth2?.revoke(gTok.token);
  gTok = null;
}

async function gfetch(token, url, init = {}) {
  const r = await fetch(url, { ...init, headers: { Authorization: `Bearer ${token}`, ...(init.headers || {}) } });
  if (!r.ok) throw new Error(`Google Drive ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return r;
}

async function findDriveFile(token) {
  const q = encodeURIComponent(`name='${BACKUP}' and trashed=false`);
  const r = await gfetch(token, `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,modifiedTime)&orderBy=modifiedTime desc`);
  return (await r.json()).files?.[0];
}

export async function driveUpload(token, json) {
  const existing = await findDriveFile(token);
  const b = `sonexa${Date.now()}`;
  const meta = existing ? {} : { name: BACKUP, mimeType: "application/json" };
  const body = `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${b}\r\nContent-Type: application/json\r\n\r\n${json}\r\n--${b}--`;
  const url = existing ? `https://www.googleapis.com/upload/drive/v3/files/${existing.id}?uploadType=multipart` : "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart";
  await gfetch(token, url, { method: existing ? "PATCH" : "POST", headers: { "Content-Type": `multipart/related; boundary=${b}` }, body });
}

export async function driveDownload(token) {
  const f = await findDriveFile(token);
  if (!f) throw new Error("No Sonexa backup found in Google Drive yet");
  return (await gfetch(token, `https://www.googleapis.com/drive/v3/files/${f.id}?alt=media`)).text();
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

export async function oneDriveDownload(token) {
  const meta = await fetch(`${GRAPH}/${BACKUP}`, { headers: { Authorization: `Bearer ${token}` } });
  if (meta.status === 404) throw new Error("No Sonexa backup found in OneDrive yet");
  if (!meta.ok) throw new Error(`OneDrive ${meta.status}`);
  const url = (await meta.json())["@microsoft.graph.downloadUrl"];
  return (await fetch(url)).text();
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

export async function webdavDownload(cfg) {
  const r = await dav(cfg, "GET", `/Sonexa/${BACKUP}`);
  if (r.status === 404) throw new Error("No Sonexa backup found on this WebDAV server yet");
  if (!r.ok) throw new Error(`WebDAV download failed (${r.status})`);
  return r.text();
}

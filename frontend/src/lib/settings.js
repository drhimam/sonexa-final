import { createContext, createElement, useCallback, useContext, useState } from "react";

const KEY = "sonexa.settings.v1";

export const DEFAULTS = {
  transcription: { preset: "openai", baseUrl: "https://api.openai.com/v1", apiKey: "", model: "whisper-1", useRelay: false, language: "auto" },
  youtube: { provider: "supadata", apiKey: "", lang: "", mode: "auto" },
  chat: { preset: "openai", baseUrl: "https://api.openai.com/v1", apiKey: "", model: "gpt-4o-mini", useRelay: false, temperature: 0.3 },
  cloud: {
    includeAudio: false,
    includeProviderApiKeys: false,
    gdrive: { enabled: false, clientId: process.env.REACT_APP_GOOGLE_CLIENT_ID || "", apiKey: "", lastSync: null },
    onedrive: { enabled: false, clientId: process.env.REACT_APP_MS_CLIENT_ID || "", lastSync: null, account: "" },
    webdav: { enabled: false, url: "", username: "", password: "", direct: false, lastSync: null },
  },
  profile: { name: "", email: "", company: "", role: "", timezone: Intl.DateTimeFormat().resolvedOptions().timeZone },
  billing: { plan: "free" },
  prefs: {
    autoTranscribe: true,
    autoGenerate: false,
    defaultTemplate: "brief",
    playbackRate: 1,
    confirmDelete: true,
    showTimestamps: true,
    autoScroll: true,
    defaultFolderId: "",
  },
};

const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);
const merge = (a, b) => {
  const o = { ...a };
  for (const k in b || {}) o[k] = isObj(a[k]) && isObj(b[k]) ? merge(a[k], b[k]) : b[k];
  return o;
};

export function loadSettings() {
  try {
    return merge(DEFAULTS, JSON.parse(localStorage.getItem(KEY) || "{}"));
  } catch {
    return DEFAULTS;
  }
}

const Ctx = createContext(null);

export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(loadSettings);
  const replace = useCallback((value) => {
    const next = merge(DEFAULTS, isObj(value) ? value : {});
    localStorage.setItem(KEY, JSON.stringify(next));
    setSettings(next);
  }, []);
  const update = useCallback((path, patch) => {
    setSettings((prev) => {
      const next = structuredClone(prev);
      let o = next;
      path.split(".").forEach((k) => (o = o[k]));
      Object.assign(o, patch);
      localStorage.setItem(KEY, JSON.stringify(next));
      return next;
    });
  }, []);
  return createElement(Ctx.Provider, { value: { settings, update, replace } }, children);
}

export const useSettings = () => useContext(Ctx);

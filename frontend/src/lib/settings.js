import { createContext, createElement, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useAuth } from "./AuthContext";
import { providerVaultRequest } from "./auth";
import { decryptProviderVault, encryptProviderVault, encryptWithVaultKey } from "./providerVault";
import { localSettingsPayload, PROVIDER_SETTING_KEYS } from "./settingsStorage";

const KEY = "sonexa.settings.v1";
const PROVIDER_KEYS = PROVIDER_SETTING_KEYS;
const IDLE_LOCK_MS = 15 * 60 * 1000;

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

const isObj = (value) => value && typeof value === "object" && !Array.isArray(value);
const merge = (base, value) => {
  const result = { ...base };
  for (const key in value || {}) {
    result[key] = isObj(base[key]) && isObj(value[key]) ? merge(base[key], value[key]) : value[key];
  }
  return result;
};

function providerSettingsFrom(value) {
  return Object.fromEntries(PROVIDER_KEYS.map((key) => [
    key,
    merge(DEFAULTS[key], isObj(value?.[key]) ? value[key] : {}),
  ]));
}

function hasProviderSettings(value) {
  return PROVIDER_KEYS.some((key) => JSON.stringify(value?.[key]) !== JSON.stringify(DEFAULTS[key]));
}

function readInitialSettings() {
  let stored = {};
  try {
    stored = JSON.parse(localStorage.getItem(KEY) || "{}");
  } catch {
    stored = {};
  }
  const merged = merge(DEFAULTS, isObj(stored) ? stored : {});
  const legacyProviders = hasProviderSettings(merged) ? providerSettingsFrom(merged) : null;
  return {
    settings: { ...merged, ...providerSettingsFrom(DEFAULTS) },
    legacyProviders,
  };
}

const Ctx = createContext(null);

export function SettingsProvider({ children }) {
  const { status: authStatus, user, passwordRoot, verifyAccountPassword } = useAuth();
  const [initial] = useState(readInitialSettings);
  const [settings, setSettings] = useState(initial.settings);
  const [legacyProviders, setLegacyProviders] = useState(initial.legacyProviders);
  const [vaultStatus, setVaultStatus] = useState("signed-out");
  const [vaultRecord, setVaultRecord] = useState(null);
  const [vaultKey, setVaultKey] = useState(null);
  const [vaultSalt, setVaultSalt] = useState("");
  const [vaultError, setVaultError] = useState("");
  const [saveStatus, setSaveStatus] = useState("idle");
  const [saveError, setSaveError] = useState("");
  const activeUserId = useRef(null);
  const lastSavedProviders = useRef("");
  const saveQueue = useRef(Promise.resolve());
  const lastActivity = useRef(Date.now());
  const loadedUserId = useRef(null);

  useEffect(() => {
    try {
      const local = localSettingsPayload(settings);
      if (legacyProviders) Object.assign(local, legacyProviders);
      localStorage.setItem(KEY, JSON.stringify(local));
    } catch (error) {
      setVaultError(`Browser settings could not be saved: ${error.message}`);
    }
  }, [legacyProviders, settings]);

  useEffect(() => {
    if (!user) {
      activeUserId.current = null;
      loadedUserId.current = null;
      setVaultStatus("signed-out");
      setVaultRecord(null);
      setVaultKey(null);
      setVaultSalt("");
      setVaultError("");
      setSaveStatus("idle");
      setSaveError("");
      lastSavedProviders.current = "";
      setSettings((current) => ({ ...current, ...providerSettingsFrom(DEFAULTS) }));
      return;
    }
    if (authStatus !== "signed-in" || loadedUserId.current === user.id) return undefined;

    if (activeUserId.current !== user.id) loadedUserId.current = null;
    activeUserId.current = user.id;
    setVaultStatus("loading");
    setVaultRecord(null);
    setVaultKey(null);
    setVaultSalt("");
    setVaultError("");
    setSaveStatus("idle");
    setSaveError("");
    lastSavedProviders.current = "";
    setSettings((current) => ({ ...current, ...providerSettingsFrom(DEFAULTS) }));

    let cancelled = false;
    providerVaultRequest("GET").then(({ vault }) => {
      if (cancelled) return;
      loadedUserId.current = user.id;
      setVaultRecord(vault);
      setVaultSalt(vault?.salt || "");
      setVaultStatus(vault ? "locked" : "setup");
    }).catch((error) => {
      if (cancelled) return;
      setVaultError(error.message);
      setVaultStatus("error");
    });
    return () => {
      cancelled = true;
    };
  }, [authStatus, user]);

  const saveProviderSnapshot = useCallback((snapshot, key, salt, accountId) => {
    const snapshotJson = JSON.stringify(snapshot);
    const save = saveQueue.current.catch(() => {}).then(async () => {
      if (snapshotJson === lastSavedProviders.current) return;
      if (activeUserId.current === accountId) {
        setSaveStatus("saving");
        setSaveError("");
      }
      const record = await encryptWithVaultKey(snapshot, key, salt);
      await providerVaultRequest("PUT", record);
      lastSavedProviders.current = snapshotJson;
      if (activeUserId.current === accountId) {
        setVaultRecord(record);
        setSaveStatus("saved");
      }
    }).catch((error) => {
      if (activeUserId.current === accountId) {
        setSaveStatus("error");
        setSaveError(error.message);
      }
      throw error;
    });
    saveQueue.current = save;
    return save;
  }, []);

  const providerSnapshot = providerSettingsFrom(settings);
  const providerSnapshotJson = JSON.stringify(providerSnapshot);
  useEffect(() => {
    if (vaultStatus !== "unlocked" || !vaultKey || !vaultSalt || !user) return undefined;
    if (providerSnapshotJson === lastSavedProviders.current) return undefined;
    const snapshot = JSON.parse(providerSnapshotJson);
    const key = vaultKey;
    const salt = vaultSalt;
    const accountId = user.id;
    const timer = setTimeout(() => {
      saveProviderSnapshot(snapshot, key, salt, accountId).catch(() => {});
    }, 500);
    return () => clearTimeout(timer);
  }, [providerSnapshotJson, saveProviderSnapshot, user, vaultKey, vaultSalt, vaultStatus]);

  const getPasswordRoot = useCallback(async (password) => {
    if (passwordRoot?.accountId === user?.id) return passwordRoot.bytes;
    if (!password) throw new Error("Enter your account password to continue.");
    return verifyAccountPassword(password);
  }, [passwordRoot, user, verifyAccountPassword]);

  const createVault = useCallback(async ({ pin, password, importLegacy }) => {
    if (vaultStatus !== "setup") throw new Error("Provider settings are already set up.");
    if (!/^\d{4,6}$/.test(pin)) throw new Error("Choose a PIN with 4 to 6 digits.");
    setVaultError("");
    const root = await getPasswordRoot(password);
    const providers = importLegacy && legacyProviders
      ? providerSettingsFrom(legacyProviders)
      : providerSettingsFrom(settings);
    const { record, key } = await encryptProviderVault(providers, root, pin);
    await providerVaultRequest("PUT", record);
    lastSavedProviders.current = JSON.stringify(providers);
    setSettings((current) => ({ ...current, ...providers }));
    setLegacyProviders(null);
    setVaultRecord(record);
    setVaultSalt(record.salt);
    setVaultKey(key);
    setVaultStatus("unlocked");
    setSaveStatus("saved");
    setSaveError("");
  }, [getPasswordRoot, legacyProviders, settings, vaultStatus]);

  const unlockVault = useCallback(async ({ pin, password }) => {
    if (vaultStatus !== "locked" || !vaultRecord) throw new Error("There is no encrypted provider vault to unlock.");
    if (!/^\d{4,6}$/.test(pin)) throw new Error("Enter your 4 to 6 digit PIN.");
    setVaultError("");
    const root = await getPasswordRoot(password);
    const { key, value } = await decryptProviderVault(vaultRecord, root, pin);
    const providers = providerSettingsFrom(value);
    lastSavedProviders.current = JSON.stringify(providers);
    setSettings((current) => ({ ...current, ...providers }));
    setVaultKey(key);
    setVaultSalt(vaultRecord.salt);
    setVaultStatus("unlocked");
    setSaveStatus("saved");
    setSaveError("");
  }, [getPasswordRoot, vaultRecord, vaultStatus]);

  const resetVault = useCallback(async () => {
    await providerVaultRequest("DELETE");
    setVaultRecord(null);
    setVaultKey(null);
    setVaultSalt("");
    setVaultStatus("setup");
    setVaultError("");
    setSaveStatus("idle");
    setSaveError("");
    lastSavedProviders.current = "";
    setSettings((current) => ({ ...current, ...providerSettingsFrom(DEFAULTS) }));
  }, []);

  const importLegacyProviderSettings = useCallback(async () => {
    if (vaultStatus !== "unlocked" || !legacyProviders || !vaultKey || !vaultSalt || !user) {
      throw new Error("Unlock the provider vault before importing old browser settings.");
    }
    const providers = providerSettingsFrom(legacyProviders);
    await saveProviderSnapshot(providers, vaultKey, vaultSalt, user.id);
    lastSavedProviders.current = JSON.stringify(providers);
    setSettings((current) => ({ ...current, ...providers }));
    setLegacyProviders(null);
  }, [legacyProviders, saveProviderSnapshot, user, vaultKey, vaultSalt, vaultStatus]);

  const discardLegacyProviderSettings = useCallback(() => {
    setLegacyProviders(null);
  }, []);

  const reloadVault = useCallback(async () => {
    setVaultStatus("loading");
    setVaultError("");
    try {
      const { vault } = await providerVaultRequest("GET");
      setVaultRecord(vault);
      setVaultSalt(vault?.salt || "");
      setVaultStatus(vault ? "locked" : "setup");
    } catch (error) {
      setVaultError(error.message);
      setVaultStatus("error");
    }
  }, []);

  const flushProviderSettings = useCallback(async () => {
    if (vaultStatus !== "unlocked" || !vaultKey || !vaultSalt || !user) return;
    await saveProviderSnapshot(providerSettingsFrom(settings), vaultKey, vaultSalt, user.id);
  }, [saveProviderSnapshot, settings, user, vaultKey, vaultSalt, vaultStatus]);

  const applyLock = useCallback(() => {
    setVaultKey(null);
    setSettings((current) => ({ ...current, ...providerSettingsFrom(DEFAULTS) }));
    setVaultStatus("locked");
  }, []);

  const lockVault = useCallback(async () => {
    if (vaultStatus !== "unlocked") return;
    await flushProviderSettings();
    applyLock();
  }, [applyLock, flushProviderSettings, vaultStatus]);

  useEffect(() => {
    if (vaultStatus !== "unlocked") return undefined;
    lastActivity.current = Date.now();
    const markActivity = () => {
      lastActivity.current = Date.now();
    };
    const activityEvents = ["pointerdown", "keydown", "touchstart", "scroll"];
    activityEvents.forEach((event) => window.addEventListener(event, markActivity, { passive: true }));
    const lockAfterIdle = () => {
      if (Date.now() - lastActivity.current < IDLE_LOCK_MS) return;
      lastActivity.current = Date.now();
      lockVault().catch((error) => {
        setSaveStatus("error");
        setSaveError(`The vault was locked after inactivity, but the latest changes could not be saved: ${error.message}`);
        applyLock();
      });
    };
    const timer = setInterval(lockAfterIdle, 30000);
    document.addEventListener("visibilitychange", lockAfterIdle);
    return () => {
      activityEvents.forEach((event) => window.removeEventListener(event, markActivity));
      document.removeEventListener("visibilitychange", lockAfterIdle);
      clearInterval(timer);
    };
  }, [applyLock, lockVault, vaultStatus]);

  const replace = useCallback((value) => {
    const incoming = merge(DEFAULTS, isObj(value) ? value : {});
    const canReplaceProviders = vaultStatus === "unlocked";
    const providers = canReplaceProviders
      ? providerSettingsFrom(incoming)
      : providerSettingsFrom(settings);
    setSettings({ ...incoming, ...providers });
    return !canReplaceProviders && hasProviderSettings(incoming);
  }, [settings, vaultStatus]);

  const update = useCallback((path, patch) => {
    const rootKey = path.split(".")[0];
    if (PROVIDER_KEYS.includes(rootKey) && vaultStatus !== "unlocked") return false;
    setSettings((previous) => {
      const next = structuredClone(previous);
      let target = next;
      path.split(".").forEach((key) => {
        target = target[key];
      });
      Object.assign(target, patch);
      return next;
    });
    return true;
  }, [vaultStatus]);

  return createElement(Ctx.Provider, {
    value: {
      settings,
      update,
      replace,
      providerVault: {
        status: vaultStatus,
        hasLegacySettings: Boolean(legacyProviders),
        needsAccountPassword: passwordRoot?.accountId !== user?.id,
        error: vaultError,
        saveStatus,
        saveError,
        create: createVault,
        unlock: unlockVault,
        reset: resetVault,
        reload: reloadVault,
        lock: lockVault,
        importLegacy: importLegacyProviderSettings,
        discardLegacy: discardLegacyProviderSettings,
      },
    },
  }, children);
}

export const useSettings = () => useContext(Ctx);

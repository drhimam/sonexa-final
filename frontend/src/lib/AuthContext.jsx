import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { authRequest, currentAccount } from "./auth";
import { deriveAccountPasswordRoot } from "./providerVault";

const AuthContext = createContext(null);
const AUTH_CHANNEL_NAME = "sonexa-auth-session";
const AUTH_STORAGE_KEY = "sonexa.auth.session-change";

function publishSessionChange() {
  if (typeof BroadcastChannel !== "undefined") {
    try {
      const channel = new BroadcastChannel(AUTH_CHANNEL_NAME);
      channel.postMessage("changed");
      channel.close();
      return;
    } catch (error) {
      console.error("Could not broadcast the account change:", error);
    }
  }
  try {
    localStorage.setItem(AUTH_STORAGE_KEY, `${Date.now()}-${crypto.randomUUID()}`);
  } catch (error) {
    console.error("Could not notify other tabs about the account change:", error);
  }
}

export function AuthProvider({ children }) {
  const { pathname } = useLocation();
  const [status, setStatus] = useState("loading");
  const [user, setUser] = useState(null);
  const [error, setError] = useState("");
  const [passwordRoot, setPasswordRoot] = useState(null);

  const clearPasswordRoot = useCallback(() => {
    setPasswordRoot((current) => {
      current?.bytes.fill(0);
      return null;
    });
  }, []);

  const rememberPassword = useCallback(async (password, email, accountId) => {
    const bytes = await deriveAccountPasswordRoot(password, email);
    setPasswordRoot((current) => {
      current?.bytes.fill(0);
      return { accountId, bytes };
    });
    return bytes;
  }, []);

  const refresh = useCallback(async (options = {}) => {
    if (options?.preserveStatus !== true) setStatus("loading");
    setError("");
    try {
      const result = await currentAccount();
      setPasswordRoot((current) => {
        if (current && current.accountId !== result.user.id) {
          current.bytes.fill(0);
          return null;
        }
        return current;
      });
      setUser(result.user);
      setStatus("signed-in");
      return result.user;
    } catch (e) {
      clearPasswordRoot();
      setUser(null);
      if (e.status === 401) {
        setStatus("signed-out");
        return null;
      }
      setError(e.message);
      setStatus("error");
      return null;
    }
  }, [clearPasswordRoot]);

  const signOut = useCallback(async () => {
    await authRequest("signout");
    publishSessionChange();
    clearPasswordRoot();
    setUser(null);
    setError("");
    setStatus("signed-out");
  }, [clearPasswordRoot]);

  const verifyAccountPassword = useCallback(async (password) => {
    if (!user) throw new Error("Sign in to continue.");
    const result = await authRequest("signin", { email: user.email, password });
    if (result.user.id !== user.id) throw new Error("The account password could not be verified.");
    return rememberPassword(password, user.email, user.id);
  }, [rememberPassword, user]);

  useEffect(() => {
    if (pathname === "/app" || pathname.startsWith("/app/")) refresh();
  }, [pathname, refresh]);

  useEffect(() => {
    if (pathname !== "/app" && !pathname.startsWith("/app/")) return undefined;
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") refresh({ preserveStatus: true });
    };
    const onStorage = (event) => {
      if (event.key === AUTH_STORAGE_KEY) refresh();
    };
    let channel;
    if (typeof BroadcastChannel !== "undefined") {
      channel = new BroadcastChannel(AUTH_CHANNEL_NAME);
      channel.addEventListener("message", refresh);
    }
    window.addEventListener("focus", refreshWhenVisible);
    window.addEventListener("storage", onStorage);
    return () => {
      channel?.removeEventListener("message", refresh);
      channel?.close();
      window.removeEventListener("focus", refreshWhenVisible);
      window.removeEventListener("storage", onStorage);
    };
  }, [pathname, refresh]);

  return (
    <AuthContext.Provider value={{
      status,
      user,
      error,
      refresh,
      signOut,
      passwordRoot,
      rememberPassword,
      sessionChanged: publishSessionChange,
      verifyAccountPassword,
      clearPasswordRoot,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}

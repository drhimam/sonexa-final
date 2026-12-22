import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { authRequest, currentAccount } from "./auth";
import { deriveAccountPasswordRoot } from "./providerVault";

const AuthContext = createContext(null);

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

  const refresh = useCallback(async () => {
    setStatus("loading");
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

  return (
    <AuthContext.Provider value={{
      status,
      user,
      error,
      refresh,
      signOut,
      passwordRoot,
      rememberPassword,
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

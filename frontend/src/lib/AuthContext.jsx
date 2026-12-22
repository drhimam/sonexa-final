import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { authRequest, currentAccount } from "./auth";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const { pathname } = useLocation();
  const [status, setStatus] = useState("loading");
  const [user, setUser] = useState(null);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setStatus("loading");
    setError("");
    try {
      const result = await currentAccount();
      setUser(result.user);
      setStatus("signed-in");
      return result.user;
    } catch (e) {
      setUser(null);
      if (e.status === 401) {
        setStatus("signed-out");
        return null;
      }
      setError(e.message);
      setStatus("error");
      return null;
    }
  }, []);

  const signOut = useCallback(async () => {
    await authRequest("signout");
    setUser(null);
    setError("");
    setStatus("signed-out");
  }, []);

  useEffect(() => {
    if (pathname === "/app" || pathname.startsWith("/app/")) refresh();
  }, [pathname, refresh]);

  return (
    <AuthContext.Provider value={{ status, user, error, refresh, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}

import { createContext, useContext, useEffect, useState } from "react";
import { useAuth } from "./AuthContext";
import { hasLegacySharedDatabase, switchAccountDatabase } from "./db";

const AccountDatabaseContext = createContext(null);

export function AccountDatabaseProvider({ children }) {
  const { status: authStatus, user } = useAuth();
  const [database, setDatabase] = useState({ status: "ready", accountId: null, legacyDataFound: false, error: "" });
  const accountId = authStatus === "signed-in" ? user?.id : authStatus === "signed-out" ? null : undefined;

  useEffect(() => {
    if (accountId === undefined) return undefined;

    let cancelled = false;
    setDatabase((current) => ({ ...current, status: "loading", error: "" }));
    Promise.all([
      switchAccountDatabase(accountId),
      accountId ? hasLegacySharedDatabase() : Promise.resolve(false),
    ]).then(([, legacyDataFound]) => {
      if (!cancelled) setDatabase({ status: "ready", accountId, legacyDataFound, error: "" });
    }).catch((error) => {
      if (!cancelled) setDatabase({ status: "error", accountId, legacyDataFound: false, error: error.message });
    });

    return () => {
      cancelled = true;
    };
  }, [accountId]);

  return (
    <AccountDatabaseContext.Provider value={database}>
      {children}
    </AccountDatabaseContext.Provider>
  );
}

export function useAccountDatabase() {
  const context = useContext(AccountDatabaseContext);
  if (!context) throw new Error("useAccountDatabase must be used within AccountDatabaseProvider");
  return context;
}

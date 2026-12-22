import { createContext, useCallback, useContext, useState } from "react";
import { NewSessionDialog } from "./NewSessionDialog";

const Ctx = createContext(null);

export function NewSessionProvider({ children }) {
  const [state, setState] = useState({ open: false, source: "mic", folderId: "" });
  const openNew = useCallback((opts = {}) => setState({ open: true, source: opts.source || "mic", folderId: opts.folderId || "" }), []);
  return (
    <Ctx.Provider value={{ openNew }}>
      {children}
      <NewSessionDialog {...state} onOpenChange={(open) => setState((s) => ({ ...s, open }))} />
    </Ctx.Provider>
  );
}

export const useNewSession = () => useContext(Ctx);

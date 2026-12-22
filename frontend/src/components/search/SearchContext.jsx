import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { GlobalSearch } from "./GlobalSearch";

const Ctx = createContext({ openSearch: () => {} });

const isTyping = (e) => ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName) || e.target.isContentEditable;

export function SearchProvider({ children }) {
  const [open, setOpen] = useState(false);
  const openSearch = useCallback(() => setOpen(true), []);

  useEffect(() => {
    const h = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      } else if (e.key === "/" && !isTyping(e) && !e.metaKey && !e.ctrlKey && !document.querySelector('[role="dialog"]')) {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  return (
    <Ctx.Provider value={{ openSearch }}>
      {children}
      <GlobalSearch open={open} onOpenChange={setOpen} />
    </Ctx.Provider>
  );
}

export const useSearch = () => useContext(Ctx);

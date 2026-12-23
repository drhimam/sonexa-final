import { useEffect } from "react";
import { Outlet } from "react-router-dom";
import { Sidebar } from "./Sidebar";
import { NewSessionProvider, useNewSession } from "@/components/session/NewSessionContext";
import { SearchProvider } from "@/components/search/SearchContext";
import { useSettings } from "@/lib/settings";
import { QuickAccessBar } from "./QuickAccessBar";

const isTyping = (e) => ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName) || e.target.isContentEditable;

function Shortcuts() {
  const { openNew } = useNewSession();
  useEffect(() => {
    const h = (e) => {
      if (isTyping(e) || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('[role="dialog"]')) return;
      if (e.key === "n") {
        e.preventDefault();
        openNew({});
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [openNew]);
  return null;
}

export default function AppShell() {
  const { settings } = useSettings();
  const theme = ["dark", "light", "abyss"].includes(settings.prefs.theme) ? settings.prefs.theme : "dark";

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    return () => {
      if (document.documentElement.dataset.theme === theme) delete document.documentElement.dataset.theme;
    };
  }, [theme]);

  return (
    <NewSessionProvider>
      <SearchProvider>
      <Shortcuts />
      <div className="grain relative flex h-screen overflow-hidden bg-[#0B0D12] text-slate-200">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <QuickAccessBar />
          <main className="relative z-10 min-h-0 flex-1 overflow-y-auto scroll-thin" data-testid="main-content">
            <Outlet />
          </main>
        </div>
      </div>
      </SearchProvider>
    </NewSessionProvider>
  );
}

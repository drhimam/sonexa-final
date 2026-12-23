import { useEffect, useState } from "react";
import { Outlet } from "react-router-dom";
import { Sidebar } from "./Sidebar";
import { NewSessionProvider, useNewSession } from "@/components/session/NewSessionContext";
import { SearchProvider } from "@/components/search/SearchContext";
import { useSettings } from "@/lib/settings";
import { QuickAccessBar } from "./QuickAccessBar";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SettingsPopupContent } from "@/pages/SettingsPage";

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
  const [settingsPopupTab, setSettingsPopupTab] = useState("");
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
      <>
        <div className="grain relative flex h-dvh min-h-0 overflow-hidden bg-[#0B0D12] text-slate-200">
          <Sidebar onOpenSettings={setSettingsPopupTab} />
          <div className="flex min-w-0 flex-1 flex-col">
            <QuickAccessBar />
            <main className="relative z-10 min-h-0 flex-1 overflow-y-auto scroll-thin" data-testid="main-content">
              <Outlet />
            </main>
          </div>
        </div>
        <Dialog open={Boolean(settingsPopupTab)} onOpenChange={(open) => !open && setSettingsPopupTab("")}>
          {settingsPopupTab && (
            <DialogContent className="max-h-[90vh] max-w-6xl overflow-y-auto border-[#2E3548] bg-[#0B0D12] p-4 sm:p-6" data-testid="sidebar-settings-dialog">
              <DialogHeader className="pr-8">
                <DialogTitle className="font-display">Settings</DialogTitle>
                <DialogDescription>Manage your profile, providers, storage, and workspace preferences without leaving this page.</DialogDescription>
              </DialogHeader>
              <SettingsPopupContent initialTab={settingsPopupTab} />
            </DialogContent>
          )}
        </Dialog>
      </>
      </SearchProvider>
    </NewSessionProvider>
  );
}

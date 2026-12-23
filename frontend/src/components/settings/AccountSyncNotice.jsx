import { Loader2, RefreshCw, CloudCheck } from "lucide-react";
import { Button } from "@/components/ui/button";

export function AccountSyncNotice({ accountSync, blocking = false }) {
  if (accountSync.status === "loading") {
    return (
      <div className="flex items-start gap-2 rounded-lg border border-[#2E3548] bg-[#12151E] px-4 py-3 text-xs text-slate-400" role="status" data-testid="account-settings-sync-loading">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading your preferences and profile…
      </div>
    );
  }

  if (accountSync.status === "error") {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200" role="alert" data-testid="account-settings-sync-error">
        <span className="min-w-0 break-words">{accountSync.error || "Your account preferences could not be loaded."}</span>
        <Button variant="secondary" size="sm" onClick={accountSync.reload}>
          <RefreshCw className="mr-2 h-3.5 w-3.5" />Retry
        </Button>
      </div>
    );
  }

  if (accountSync.saveStatus === "error") {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200" role="alert" data-testid="account-settings-save-error">
        <span className="min-w-0 break-words">{accountSync.saveError || "Your changes could not be synced."}</span>
        <Button variant="secondary" size="sm" onClick={() => accountSync.retry().catch(() => {})}>
          <RefreshCw className="mr-2 h-3.5 w-3.5" />Retry
        </Button>
      </div>
    );
  }

  if (blocking) return null;
  return (
    <div className="flex items-start gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-4 py-3 text-xs text-slate-400" role="status" data-testid="account-settings-sync-status">
      {accountSync.saveStatus === "saving"
        ? <Loader2 className="h-4 w-4 animate-spin text-indigo-300" />
        : <CloudCheck className="h-4 w-4 text-emerald-400" />}
      {accountSync.saveStatus === "saving"
        ? "Syncing preferences and profile…"
        : "Preferences and profile sync to your account and follow you across devices."}
      {accountSync.saveStatus === "saved" && <span className="sr-only">Saved</span>}
    </div>
  );
}

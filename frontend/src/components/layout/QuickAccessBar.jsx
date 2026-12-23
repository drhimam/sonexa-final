import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  CloudDownload,
  CloudUpload,
  Cpu,
  Database,
  Download,
  Loader2,
  Moon,
  Palette,
  Sun,
  Waves,
} from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { CloudSettings } from "@/components/settings/CloudSettings";
import { ProvidersSettings } from "@/components/settings/ProvidersSettings";
import { StorageSettings } from "@/components/settings/StorageSettings";
import { useSettings } from "@/lib/settings";
import { backupGoogleDrive, restoreGoogleDrive } from "@/lib/cloudBackup";
import { clearInstallPrompt, getInstallPrompt, subscribeToInstallPrompt } from "@/lib/pwa";

const SETUP_PANELS = {
  cloud: {
    title: "Cloud storage setup",
    description: "Connect a storage provider or manage your backup settings.",
    Component: CloudSettings,
  },
  storage: {
    title: "Local storage",
    description: "Review browser storage, protect local data, and import or export a backup.",
    Component: StorageSettings,
  },
  providers: {
    title: "AI & transcription setup",
    description: "Configure your encrypted AI, transcription, and YouTube provider settings.",
    Component: ProvidersSettings,
  },
};

const THEMES = [
  { id: "dark", label: "Dark", Icon: Moon },
  { id: "light", label: "Light", Icon: Sun },
  { id: "abyss", label: "Abyss", Icon: Waves },
];

function QuickButton({ label, children, onClick, testId, className = "" }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={label}
          title={label}
          onClick={onClick}
          data-testid={testId}
          className={`relative flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-[#12151E] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${className}`}
        >
          {children}
        </button>
      </TooltipTrigger>
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  );
}

export function QuickAccessBar() {
  const { settings, update, replace } = useSettings();
  const [activePanel, setActivePanel] = useState("");
  const [driveStatus, setDriveStatus] = useState("idle");
  const [installPrompt, setInstallPrompt] = useState(() => getInstallPrompt());
  const [installHelpOpen, setInstallHelpOpen] = useState(false);
  const [isInstalled, setIsInstalled] = useState(() => (
    (typeof window.matchMedia === "function" && window.matchMedia("(display-mode: standalone)").matches)
    || window.navigator.standalone === true
  ));
  const statusTimer = useRef(null);
  const selectedTheme = THEMES.find((theme) => theme.id === settings.prefs.theme) || THEMES[0];

  useEffect(() => () => clearTimeout(statusTimer.current), []);
  useEffect(() => subscribeToInstallPrompt(setInstallPrompt), []);
  useEffect(() => {
    const onInstalled = () => {
      setIsInstalled(true);
      setInstallHelpOpen(false);
      toast.success("Sonexa was installed");
    };
    window.addEventListener("appinstalled", onInstalled);
    return () => window.removeEventListener("appinstalled", onInstalled);
  }, []);

  const runDriveAction = async (status, action) => {
    if (driveStatus === "backing-up" || driveStatus === "restoring") return;
    clearTimeout(statusTimer.current);
    setDriveStatus(status);
    try {
      await action();
      setDriveStatus("complete");
    } catch (error) {
      setDriveStatus("error");
      toast.error(error.message);
    } finally {
      statusTimer.current = setTimeout(() => setDriveStatus("idle"), 5000);
    }
  };

  const backupDrive = () => runDriveAction("backing-up", async () => {
    const lastSync = await backupGoogleDrive(settings);
    update("cloud.gdrive", { lastSync });
    toast.success("Backed up to Google Drive");
  });

  const restoreDrive = () => runDriveAction("restoring", async () => {
    const result = await restoreGoogleDrive(settings, replace);
    if (result.providerSettingsSkipped) {
      toast.warning("Provider settings were not restored because the encrypted vault is locked. Unlock it first, then restore again.");
    }
    toast.success(`Restored ${result.sessions} sessions, ${result.documents} documents and ${result.audio} media files`);
  });

  const installApp = async () => {
    if (isInstalled) {
      setInstallHelpOpen(true);
      return;
    }
    if (!installPrompt) {
      setInstallHelpOpen(true);
      return;
    }

    try {
      await installPrompt.prompt();
      const { outcome } = await installPrompt.userChoice;
      if (outcome === "accepted") toast.success("Sonexa is installing");
    } catch (error) {
      console.error("Sonexa installation prompt failed:", error);
      toast.error("Unable to open the install prompt. Use your browser menu to install Sonexa.");
    } finally {
      clearInstallPrompt();
    }
  };

  const panel = SETUP_PANELS[activePanel];
  const SetupComponent = panel?.Component;
  const driveButtonLabel = !settings.cloud.gdrive.enabled
    ? "Connect Google Drive"
    : ({
      "backing-up": "Backing up to Google Drive",
      restoring: "Restoring from Google Drive",
      complete: "Google Drive action complete",
      error: "Google Drive action failed",
    }[driveStatus] || "Google Drive actions");
  const isDriveBusy = driveStatus === "backing-up" || driveStatus === "restoring";

  return (
    <TooltipProvider delayDuration={300}>
      <>
        <header className="sticky top-0 z-30 flex h-12 shrink-0 items-center justify-between border-b border-border bg-background/95 px-3 backdrop-blur-md sm:px-5" data-testid="quick-access-bar">
          <span className="hidden font-mono text-[10px] uppercase tracking-[0.18em] text-slate-600 sm:inline">Quick access</span>
          <div className="ml-auto flex items-center gap-0.5 sm:gap-1" role="toolbar" aria-label="Workspace quick access">
            {!settings.cloud.gdrive.enabled ? (
              <QuickButton
                label={driveButtonLabel}
                onClick={() => setActivePanel("cloud")}
                testId="quick-drive-button"
              >
                <CloudUpload className="h-4 w-4" />
                <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-amber-400" />
              </QuickButton>
            ) : (
              <DropdownMenu>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        aria-label={driveButtonLabel}
                        title={driveButtonLabel}
                        data-testid="quick-drive-button"
                        className={`relative flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-[#12151E] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${driveStatus === "error" ? "text-rose-400" : ""}`}
                      >
                        {isDriveBusy
                          ? <Loader2 className="h-4 w-4 animate-spin text-indigo-300" />
                          : driveStatus === "complete"
                            ? <Check className="h-4 w-4 text-emerald-400" />
                            : driveStatus === "error"
                              ? <AlertCircle className="h-4 w-4" />
                              : <CloudUpload className="h-4 w-4" />}
                      </button>
                    </DropdownMenuTrigger>
                  </TooltipTrigger>
                  <TooltipContent side="bottom">{driveButtonLabel}</TooltipContent>
                </Tooltip>
                <DropdownMenuContent align="end" className="border-[#2E3548] bg-[#12151E] text-slate-200">
                  <DropdownMenuItem onSelect={backupDrive} disabled={isDriveBusy} data-testid="quick-drive-backup">
                    <CloudUpload className="mr-2 h-4 w-4" />Back up to Google Drive
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={restoreDrive} disabled={isDriveBusy} data-testid="quick-drive-restore">
                    <CloudDownload className="mr-2 h-4 w-4" />Restore from Google Drive
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            <QuickButton label="Set up local storage" onClick={() => setActivePanel("storage")} testId="quick-storage-button">
              <Database className="h-4 w-4" />
            </QuickButton>
            <QuickButton label="Set up AI and transcription" onClick={() => setActivePanel("providers")} testId="quick-providers-button">
              <Cpu className="h-4 w-4" />
            </QuickButton>

            <DropdownMenu>
              <Tooltip>
                <TooltipTrigger asChild>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      aria-label={`Theme: ${selectedTheme.label}`}
                      title={`Theme: ${selectedTheme.label}`}
                      data-testid="quick-theme-button"
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-[#12151E] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                    >
                      <Palette className="h-4 w-4" />
                    </button>
                  </DropdownMenuTrigger>
                </TooltipTrigger>
                <TooltipContent side="bottom">Choose theme</TooltipContent>
              </Tooltip>
              <DropdownMenuContent align="end" className="border-[#2E3548] bg-[#12151E] text-slate-200">
                {THEMES.map(({ id, label, Icon }) => (
                  <DropdownMenuItem key={id} onSelect={() => update("prefs", { theme: id })} data-testid={`quick-theme-${id}`}>
                    <Icon className="mr-2 h-4 w-4" />{label}
                    {settings.prefs.theme === id && <Check className="ml-auto h-4 w-4 text-emerald-400" />}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            <QuickButton
              label={isInstalled ? "Sonexa is installed" : "Install Sonexa"}
              onClick={installApp}
              testId="quick-install-button"
              className={isInstalled ? "text-emerald-400" : ""}
            >
              {isInstalled ? <Check className="h-4 w-4" /> : <Download className="h-4 w-4" />}
            </QuickButton>
            <span className="sr-only" role="status" aria-live="polite">
              {driveStatus === "backing-up" ? "Backing up to Google Drive" : driveStatus === "complete" ? "Google Drive backup complete" : driveStatus === "error" ? "Google Drive backup failed" : ""}
            </span>
          </div>
        </header>

        <Dialog open={Boolean(panel)} onOpenChange={(open) => !open && setActivePanel("")}>
          {panel && (
            <DialogContent className="max-h-[88vh] max-w-5xl overflow-y-auto border-[#2E3548] bg-[#0B0D12] p-4 sm:p-6" data-testid={`quick-setup-dialog-${activePanel}`}>
              <DialogHeader className="pr-8">
                <DialogTitle className="font-display">{panel.title}</DialogTitle>
                <DialogDescription>{panel.description}</DialogDescription>
              </DialogHeader>
              <div className="space-y-5">
                <SetupComponent />
              </div>
            </DialogContent>
          )}
        </Dialog>

        <Dialog open={installHelpOpen} onOpenChange={setInstallHelpOpen}>
          <DialogContent className="max-w-md border-[#2E3548] bg-[#0B0D12] p-4 sm:p-6" data-testid="install-help-dialog">
            <DialogHeader className="pr-8">
              <DialogTitle className="font-display">{isInstalled ? "Sonexa is installed" : "Install Sonexa on desktop"}</DialogTitle>
              <DialogDescription>
                {isInstalled
                  ? "You can open Sonexa from your desktop or applications list."
                  : "Install Sonexa from your browser to open it in its own desktop window."}
              </DialogDescription>
            </DialogHeader>
            {!isInstalled && (
              <div className="space-y-3 text-sm text-slate-300">
                <p>In Chrome or Edge, open the browser menu and choose <strong>Install Sonexa</strong> or <strong>Install this site as an app</strong>.</p>
                <p>In Safari on macOS, choose <strong>File → Add to Dock</strong>.</p>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </>
    </TooltipProvider>
  );
}

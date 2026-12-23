import { useEffect, useState } from "react";
import { CloudUpload, CloudDownload, Loader2, ChevronDown, Server } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useSettings } from "@/lib/settings";
import { buildBackup } from "@/lib/backup";
import { fmtDate } from "@/lib/format";
import * as cloud from "@/lib/cloud";
import { backupGoogleDrive, mergeCloudBackupSnapshots, restoreCloudBackup, restoreGoogleDrive } from "@/lib/cloudBackup";
import { Panel, Field, Row } from "./Panel";

const Logo = ({ c, children }) => <div className={`flex h-10 w-10 items-center justify-center rounded-lg font-display text-sm font-extrabold ${c}`}>{children}</div>;

function CloudCard({ id, name, logo, blurb, cfg, onToggle, onBackup, onRestore, children, help }) {
  const [busy, setBusy] = useState("");
  const run = (kind, fn) => async () => {
    setBusy(kind);
    try {
      await fn();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy("");
    }
  };
  return (
    <div className={`min-w-0 rounded-xl border bg-[#12151E] p-4 transition-colors sm:p-6 ${cfg.enabled ? "border-emerald-500/30" : "border-[#2E3548]"}`} data-testid={`cloud-card-${id}`}>
      <div className="flex min-w-0 items-center gap-3 sm:gap-4">
        {logo}
        <div className="min-w-0 flex-1">
          <div className="font-display text-base font-semibold text-white">{name}</div>
          <div className="break-words text-xs text-slate-400" data-testid={`cloud-status-${id}`}>
            {cfg.enabled ? <span className="text-emerald-400">Connected{cfg.account ? ` · ${cfg.account}` : ""}</span> : blurb}
            {cfg.lastSync && <span className="ml-2 font-mono text-[10px] text-slate-500">Last backup {fmtDate(cfg.lastSync)}</span>}
          </div>
        </div>
        {busy === "toggle" && <Loader2 className="h-4 w-4 animate-spin text-slate-400" />}
        <Switch checked={cfg.enabled} onCheckedChange={(v) => run("toggle", () => onToggle(v))()} data-testid={`cloud-toggle-${id}`} />
      </div>
      <div className="mt-5 grid min-w-0 gap-4 md:grid-cols-2">{children}</div>
      {cfg.enabled && (
        <div className="mt-5 flex flex-wrap gap-2">
          <Button onClick={run("backup", onBackup)} disabled={!!busy} className="bg-indigo-600 hover:bg-indigo-500" data-testid={`cloud-backup-${id}`}>
            {busy === "backup" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CloudUpload className="mr-2 h-4 w-4" />}Back up now
          </Button>
          <Button variant="secondary" onClick={run("restore", onRestore)} disabled={!!busy} data-testid={`cloud-restore-${id}`}>
            {busy === "restore" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CloudDownload className="mr-2 h-4 w-4" />}Restore
          </Button>
        </div>
      )}
      {help && (
        <Collapsible className="mt-4">
          <CollapsibleTrigger className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-300" data-testid={`cloud-help-${id}`}><ChevronDown className="h-3.5 w-3.5" />Setup guide</CollapsibleTrigger>
          <CollapsibleContent className="mt-2 break-words rounded-lg border border-[#1f2433] bg-[#0B0D12] p-3 text-xs leading-relaxed text-slate-400 sm:p-4">{help}</CollapsibleContent>
        </Collapsible>
      )}
    </div>
  );
}

const Code = ({ children }) => <code className="rounded bg-[#1A1E2B] px-1.5 py-0.5 font-mono text-[11px] text-indigo-200">{children}</code>;

export function CloudSettings() {
  const { settings, update, replace } = useSettings();
  const c = settings.cloud;
  const origin = window.location.origin;
  const backupJson = async () => {
    const json = await buildBackup({ includeAudio: c.includeAudio, settings });
    return c.includeProviderApiKeys ? json : cloud.stripProviderApiKeys(json);
  };
  const done = (key, msg) => {
    update(`cloud.${key}`, { lastSync: new Date().toISOString() });
    toast.success(msg);
  };
  const reportRestore = (result) => {
    if (result.providerSettingsSkipped) toast.warning("Provider settings were not restored because the encrypted vault is locked. Unlock it first, then restore again.");
    toast.success(`Restored ${result.sessions} sessions, ${result.documents} documents and ${result.audio} media files`);
  };
  const restored = async (text) => reportRestore(await restoreCloudBackup(text, settings, replace));

  useEffect(() => {
    cloud.prepareMsal(c.onedrive.clientId);
  }, [c.onedrive.clientId]);

  const gd = {
    toggle: async (v) => {
      if (!v) return cloud.disconnectDrive(), update("cloud.gdrive", { enabled: false });
      await cloud.getDriveToken(c.gdrive.clientId, cloud.googleDriveBackupScope());
      update("cloud.gdrive", { enabled: true });
      toast.success("Google Drive connected");
    },
    backup: async () => {
      const lastSync = await backupGoogleDrive(settings);
      update("cloud.gdrive", { lastSync });
      toast.success("Backed up to Google Drive");
    },
    restore: async () => reportRestore(await restoreGoogleDrive(settings, replace)),
  };

  const od = {
    toggle: async (v) => {
      if (!v) return cloud.oneDriveLogout(c.onedrive.clientId), update("cloud.onedrive", { enabled: false, account: "" });
      const { account } = await cloud.oneDriveToken(c.onedrive.clientId.trim());
      update("cloud.onedrive", { enabled: true, account });
      toast.success("OneDrive connected");
    },
    backup: async () => {
      const { token } = await cloud.oneDriveToken(c.onedrive.clientId.trim());
      const existing = await cloud.oneDriveDownloadIfExists(token);
      const incoming = await backupJson();
      await cloud.oneDriveUpload(token, mergeCloudBackupSnapshots(existing, incoming, c.includeProviderApiKeys));
      done("onedrive", "Backed up to OneDrive");
    },
    restore: async () => restored(await cloud.oneDriveDownload((await cloud.oneDriveToken(c.onedrive.clientId.trim())).token)),
  };

  const wd = {
    toggle: async (v) => {
      if (!v) return update("cloud.webdav", { enabled: false });
      await cloud.webdavTest(c.webdav);
      update("cloud.webdav", { enabled: true });
      toast.success("WebDAV connected");
    },
    backup: async () => {
      const existing = await cloud.webdavDownloadIfExists(c.webdav);
      const incoming = await backupJson();
      await cloud.webdavUpload(c.webdav, mergeCloudBackupSnapshots(existing, incoming, c.includeProviderApiKeys));
      done("webdav", "Backed up to WebDAV");
    },
    restore: async () => restored(await cloud.webdavDownload(c.webdav)),
  };

  return (
    <>
      <Panel title="Cloud Integration Manager" description="Optional. Backups merge with existing cloud data, and restore adds records to your workspace without deleting unrelated records. Connection setup syncs with your Sonexa account across browsers. Google and Microsoft authorization may be requested on a new browser; WebDAV passwords and Google Picker API keys stay on this browser. Backups go directly to storage you own. Audio and saved provider API keys are excluded by default. Sonexa never receives your files." testId="cloud-manager-panel">
        <Row title="Include audio in cloud backups" hint="Off keeps backups small (transcripts, docs, chats only).">
          <Switch checked={c.includeAudio} onCheckedChange={(v) => update("cloud", { includeAudio: v })} data-testid="cloud-include-audio-switch" />
        </Row>
        <Row title="Include saved provider API keys" hint="Off removes transcription, YouTube, and chat API keys from cloud backup copies.">
          <Switch checked={c.includeProviderApiKeys} onCheckedChange={(v) => update("cloud", { includeProviderApiKeys: v })} data-testid="cloud-include-api-keys-switch" />
        </Row>
      </Panel>

      <CloudCard
        id="gdrive" name="Google Drive" cfg={c.gdrive} blurb="Back up to a Sonexa file in your Drive"
        logo={<Logo c="bg-gradient-to-br from-emerald-500 via-amber-400 to-blue-500 text-white">G</Logo>}
        onToggle={gd.toggle} onBackup={gd.backup} onRestore={gd.restore}
        help={<ol className="list-decimal space-y-1 pl-4"><li>On <b>sonexa.app</b>, Google Drive backup works out of the box with Sonexa's built-in OAuth client.</li><li>Custom credentials are only needed when self-hosting or using your own Google Cloud project.</li><li>For a custom project, enable the Google Drive API and Google Picker API, create a web OAuth client and (optionally) an API key, then authorize your app origin: <Code>{origin}</Code>.</li><li>Enter custom values under <b>Advanced: Use custom Google Cloud project</b>. Sonexa requests only the non-sensitive <Code>drive.file</Code> permission.</li></ol>}
      >
        <Collapsible className="col-span-full">
          <CollapsibleTrigger className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-300" data-testid="gdrive-advanced-trigger">
            <ChevronDown className="h-3.5 w-3.5" />Advanced: Use custom Google Cloud project
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-3 grid min-w-0 gap-4 rounded-lg border border-[#1f2433] bg-[#0B0D12] p-3 sm:p-4 md:grid-cols-2">
            <Field label="OAuth Client ID (optional)">
              <Input value={c.gdrive.clientId} onChange={(e) => update("cloud.gdrive", { clientId: e.target.value })} placeholder="Built-in client used when blank" data-testid="gdrive-client-id-input" />
            </Field>
            <Field label="Google Picker API Key (optional)">
              <Input value={c.gdrive.apiKey || ""} onChange={(e) => update("cloud.gdrive", { apiKey: e.target.value })} placeholder="Only for your custom project" data-testid="gdrive-api-key-input" />
            </Field>
          </CollapsibleContent>
        </Collapsible>
      </CloudCard>

      <CloudCard
        id="onedrive" name="Microsoft OneDrive" cfg={c.onedrive} blurb="Back up to the Sonexa app folder in OneDrive"
        logo={<Logo c="bg-[#0364B8] text-white">O</Logo>}
        onToggle={od.toggle} onBackup={od.backup} onRestore={od.restore}
        help={<ol className="list-decimal space-y-1 pl-4"><li>Microsoft Entra → App registrations → New registration (personal Microsoft accounts).</li><li>Authentication → add a <b>Single-page application</b> redirect URI: <Code>{origin}/auth/redirect</Code></li><li>API permissions → Microsoft Graph → Delegated → <b>Files.Read</b> and <b>Files.ReadWrite.AppFolder</b>.</li><li>Paste the Application (client) ID here. If already connected, reconnect to approve the added file access.</li></ol>}
      >
        <Field label="Application (client) ID"><Input value={c.onedrive.clientId} onChange={(e) => update("cloud.onedrive", { clientId: e.target.value })} placeholder="00000000-0000-0000-0000-000000000000" data-testid="onedrive-client-id-input" /></Field>
      </CloudCard>

      <CloudCard
        id="webdav" name="Custom WebDAV" cfg={c.webdav} blurb="Nextcloud, ownCloud, Synology, Box and more"
        logo={<Logo c="bg-[#24293A] text-cyan-300"><Server className="h-5 w-5" /></Logo>}
        onToggle={wd.toggle} onBackup={wd.backup} onRestore={wd.restore}
        help={<p>Backups are written to <Code>/Sonexa/sonexa-backup.json</Code>. Public servers are reached through the stateless relay (nothing stored). For a NAS on your local network, enable “Connect directly” and allow CORS for <Code>{origin}</Code> on the server.</p>}
      >
        <Field label="Server URL"><Input value={c.webdav.url} onChange={(e) => update("cloud.webdav", { url: e.target.value })} placeholder="https://cloud.example.com/remote.php/dav/files/me" data-testid="webdav-url-input" /></Field>
        <Field label="Username"><Input value={c.webdav.username} onChange={(e) => update("cloud.webdav", { username: e.target.value })} autoComplete="off" data-testid="webdav-username-input" /></Field>
        <Field label="Password / app password"><Input type="password" value={c.webdav.password} onChange={(e) => update("cloud.webdav", { password: e.target.value })} autoComplete="new-password" data-testid="webdav-password-input" /></Field>
        <div className="flex min-w-0 items-center justify-between gap-3 rounded-lg border border-[#1f2433] px-3 py-2.5">
          <span className="text-xs text-slate-400">Connect directly (local network)</span>
          <Switch checked={c.webdav.direct} onCheckedChange={(v) => update("cloud.webdav", { direct: v })} data-testid="webdav-direct-switch" />
        </div>
      </CloudCard>
    </>
  );
}

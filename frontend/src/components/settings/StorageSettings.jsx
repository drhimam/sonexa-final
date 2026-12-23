import { useCallback, useEffect, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Download, Upload, Lock, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { db } from "@/lib/db";
import { buildBackup, restoreBackup, clearAll } from "@/lib/backup";
import { useSettings } from "@/lib/settings";
import { fmtBytes, downloadFile } from "@/lib/format";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { Panel, Row } from "./Panel";

function Metric({ label, value, testId }) {
  return (
    <div className="rounded-lg border border-[#1f2433] bg-[#0B0D12] p-4" data-testid={testId}>
      <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500">{label}</div>
      <div className="mt-1 break-words font-display text-xl font-bold text-white">{value}</div>
    </div>
  );
}

export function StorageSettings() {
  const { settings, replace } = useSettings();
  const [est, setEst] = useState(null);
  const [persisted, setPersisted] = useState(null);
  const [withAudio, setWithAudio] = useState(true);
  const [busy, setBusy] = useState(false);
  const [restoreStatus, setRestoreStatus] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const fileRef = useRef(null);
  const stats = useLiveQuery(async () => {
    const sessions = await db.sessions.toArray();
    return {
      folders: await db.folders.count(),
      sessions: sessions.length,
      documents: await db.documents.count(),
      messages: await db.messages.count(),
      templates: await db.templates.count(),
      audioBytes: sessions.reduce((a, s) => a + (s.size || 0), 0),
    };
  }, [], null);

  const refresh = useCallback(() => {
    navigator.storage?.estimate?.().then(setEst);
    navigator.storage?.persisted?.().then(setPersisted);
  }, []);
  useEffect(refresh, [refresh, stats]);

  const pct = est?.quota ? (est.usage / est.quota) * 100 : 0;

  const exportDb = async () => {
    setBusy(true);
    try {
      const json = await buildBackup({ includeAudio: withAudio, settings });
      const timestamp = new Date().toISOString().replace("T", "_").replace(/[:.]/g, "-");
      downloadFile(`sonexa-backup-${timestamp}.json`, json, "application/json");
      toast.success(`Backup exported (${fmtBytes(json.length)})`);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const importDb = async (file) => {
    setBusy(true);
    setRestoreStatus({ kind: "loading", message: `Reading ${file.name}…` });
    try {
      const r = await restoreBackup(await file.text());
      const providerSettingsSkipped = r.settings ? replace(r.settings) : false;
      const message = `Restored ${r.folders} folders, ${r.sessions} sessions, ${r.documents} documents, ${r.messages} messages, ${r.templates} templates and ${r.audio} media files to this account.`;
      const hasData = r.folders + r.sessions + r.documents + r.messages + r.templates + r.audio > 0;
      setRestoreStatus({ kind: hasData ? "success" : "warning", message });
      if (hasData) toast.success(message);
      else toast.warning("The backup was read, but it contains no workspace records.");
      if (providerSettingsSkipped) toast.warning("Provider settings were not restored because the encrypted vault is locked. Unlock it first, then restore again.");
    } catch (e) {
      setRestoreStatus({ kind: "error", message: `Restore failed: ${e.message}` });
      toast.error(e.message);
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const persist = async () => {
    const ok = await navigator.storage?.persist?.();
    setPersisted(ok);
    ok ? toast.success("Storage is now persistent") : toast.error("Your browser declined persistent storage");
  };

  return (
    <>
      <Panel title="Local-first storage" description="Everything lives in this browser's private database (IndexedDB). Nothing is uploaded to Sonexa." testId="storage-usage-panel">
        <div className="flex min-w-0 items-end justify-between gap-3">
          <div>
            <div className="font-display text-3xl font-extrabold text-white" data-testid="storage-usage-value">{est ? fmtBytes(est.usage) : "…"}</div>
            <div className="break-words font-mono text-xs text-slate-500">of {est ? fmtBytes(est.quota) : "…"} available to Sonexa</div>
          </div>
          <div className="font-mono text-xs text-emerald-400">{pct.toFixed(2)}%</div>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#24293A]">
          <div className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-cyan-500" style={{ width: `${Math.max(1, Math.min(pct, 100))}%` }} data-testid="storage-usage-bar" />
        </div>
        <div className="mt-5 grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-3">
          <Metric label="Audio" value={fmtBytes(stats?.audioBytes)} testId="metric-audio" />
          <Metric label="Sessions" value={stats?.sessions ?? "…"} testId="metric-sessions" />
          <Metric label="Folders" value={stats?.folders ?? "…"} testId="metric-folders" />
          <Metric label="Documents" value={stats?.documents ?? "…"} testId="metric-documents" />
          <Metric label="Chat messages" value={stats?.messages ?? "…"} testId="metric-messages" />
          <Metric label="Custom templates" value={stats?.templates ?? "…"} testId="metric-templates" />
        </div>
        <div className="mt-5">
          <Row title="Persistent storage" hint="Ask the browser never to evict Sonexa data when disk space runs low.">
            {persisted ? <span className="flex items-center gap-1.5 text-xs text-emerald-400" data-testid="persist-status"><Lock className="h-3.5 w-3.5" />Protected</span> : <Button size="sm" variant="secondary" onClick={persist} data-testid="request-persist-btn">Protect data</Button>}
          </Row>
        </div>
      </Panel>

      <Panel title="Local export & import" description="Export or restore your Sonexa data, including recordings, imported media, transcripts, documents, chats, templates and settings. Restored data is added to the currently signed-in account." testId="backup-panel">
        <Row title="Include recordings and imported media" hint="Turn this on for a complete backup. Media makes the export file larger.">
          <Switch checked={withAudio} onCheckedChange={setWithAudio} data-testid="backup-include-audio-switch" />
        </Row>
        <p className="mt-3 text-xs text-amber-200/80">Backup files include saved settings and API keys. Keep exported files private.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button onClick={exportDb} disabled={busy} className="bg-indigo-600 hover:bg-indigo-500" data-testid="export-db-backup-btn">
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}{withAudio ? "Export complete backup" : "Export backup without media"}
          </Button>
          <Button asChild variant="secondary" className={busy ? "pointer-events-none opacity-50" : ""} data-testid="import-db-backup-btn">
            <label htmlFor="import-db-backup-input" aria-disabled={busy}>
              {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}Restore from backup file
            </label>
          </Button>
          <input id="import-db-backup-input" ref={fileRef} type="file" accept="application/json,.json" className="sr-only" disabled={busy} onChange={(e) => e.target.files?.[0] && importDb(e.target.files[0])} data-testid="import-db-backup-input" />
        </div>
        {restoreStatus && (
          <p
            role="status"
            aria-live="polite"
            className={`mt-3 text-sm ${restoreStatus.kind === "error" ? "text-rose-300" : restoreStatus.kind === "warning" ? "text-amber-200" : restoreStatus.kind === "success" ? "text-emerald-300" : "text-slate-400"}`}
            data-testid="restore-status"
          >
            {restoreStatus.message}
          </p>
        )}
      </Panel>

      <Panel title="Danger zone" description="Erase every folder, session, recording and document from this browser. Your settings are kept." testId="danger-zone-panel" right={<Button variant="destructive" onClick={() => setConfirm(true)} data-testid="clear-all-data-btn"><Trash2 className="mr-2 h-4 w-4" />Erase local data</Button>} />
      <ConfirmDialog open={confirm} onOpenChange={setConfirm} title="Erase all local data?" description="This cannot be undone. Export a backup first if you might need it." confirmLabel="Erase everything" onConfirm={() => clearAll().then(() => toast.success("Local data erased"))} />
    </>
  );
}

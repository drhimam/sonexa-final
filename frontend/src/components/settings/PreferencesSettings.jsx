import { useLiveQuery } from "dexie-react-hooks";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { db } from "@/lib/db";
import { BUILTIN_TEMPLATES } from "@/lib/templates";
import { useSettings } from "@/lib/settings";
import { Panel, Row } from "./Panel";
import { AccountSyncNotice } from "./AccountSyncNotice";

const SHORTCUTS = [["N", "New session"], ["Space", "Play / pause audio in a session"], ["Enter", "Send chat message"], ["Shift + Enter", "New line in chat"]];

export function PreferencesSettings() {
  const { settings, update, accountSync } = useSettings();
  const p = settings.prefs;
  const set = (k) => (v) => update("prefs", { [k]: v });
  const folders = useLiveQuery(() => db.folders.orderBy("name").toArray(), [], []);
  const custom = useLiveQuery(() => db.templates.toArray(), [], []);

  if (accountSync.status !== "ready") return <AccountSyncNotice accountSync={accountSync} blocking />;

  return (
    <>
      <AccountSyncNotice accountSync={accountSync} />
      <Panel title="Appearance" description="Choose the theme used across your workspace." testId="prefs-appearance-panel">
        <Row title="Page theme" hint="Your choice is saved to your account and applies when you sign in on another device.">
          <Select value={p.theme || "dark"} onValueChange={set("theme")}>
            <SelectTrigger className="w-40 max-w-full" data-testid="pref-theme-select"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="dark">Dark</SelectItem>
              <SelectItem value="light">Light</SelectItem>
              <SelectItem value="abyss">Abyss</SelectItem>
            </SelectContent>
          </Select>
        </Row>
      </Panel>
      <Panel title="Workflow" description="Automate the busywork after every recording." testId="prefs-workflow-panel">
        <Row title="Auto-transcribe" hint="Start transcription as soon as a recording, upload or link is saved.">
          <Switch checked={p.autoTranscribe} onCheckedChange={set("autoTranscribe")} data-testid="pref-auto-transcribe-switch" />
        </Row>
        <Row title="Auto-generate document" hint="Create your default document right after transcription.">
          <Switch checked={p.autoGenerate} onCheckedChange={set("autoGenerate")} data-testid="pref-auto-generate-switch" />
        </Row>
        <Row title="Default document template" hint="Custom template definitions remain on this device.">
          <Select value={([...BUILTIN_TEMPLATES, ...custom].some((t) => t.id === p.defaultTemplate) ? p.defaultTemplate : "brief")} onValueChange={set("defaultTemplate")}>
            <SelectTrigger className="w-52 max-w-full" data-testid="pref-default-template-select"><SelectValue /></SelectTrigger>
            <SelectContent>{[...BUILTIN_TEMPLATES, ...custom].map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent>
          </Select>
        </Row>
        <Row title="Default folder for new sessions">
          <Select value={p.defaultFolderId || "none"} onValueChange={(v) => update("prefs", { defaultFolderId: v === "none" ? "" : v })}>
            <SelectTrigger className="w-52 max-w-full" data-testid="pref-default-folder-select"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Ask every time</SelectItem>
              {folders.map((f) => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </Row>
      </Panel>

      <Panel title="Playback & transcript" testId="prefs-playback-panel">
        <Row title="Default playback speed">
          <Select value={String(p.playbackRate)} onValueChange={(v) => update("prefs", { playbackRate: Number(v) })}>
            <SelectTrigger className="w-32 max-w-full" data-testid="pref-playback-rate-select"><SelectValue /></SelectTrigger>
            <SelectContent>{[0.75, 1, 1.25, 1.5, 2].map((r) => <SelectItem key={r} value={String(r)}>{r}x</SelectItem>)}</SelectContent>
          </Select>
        </Row>
        <Row title="Show timestamps" hint="Display and copy transcripts with [mm:ss] markers.">
          <Switch checked={p.showTimestamps} onCheckedChange={set("showTimestamps")} data-testid="pref-show-timestamps-switch" />
        </Row>
        <Row title="Follow playback" hint="Auto-scroll the transcript to the line being played.">
          <Switch checked={p.autoScroll} onCheckedChange={set("autoScroll")} data-testid="pref-auto-scroll-switch" />
        </Row>
      </Panel>

      <Panel title="Keyboard shortcuts" testId="prefs-shortcuts-panel">
        <div className="grid gap-2 sm:grid-cols-2">
          {SHORTCUTS.map(([k, d]) => (
            <div key={k} className="flex items-center justify-between rounded-lg border border-[#1f2433] px-3 py-2 text-sm text-slate-300">
              <span className="min-w-0">{d}</span><kbd className="shrink-0 rounded bg-[#1A1E2B] px-2 py-0.5 font-mono text-[11px] text-slate-200">{k}</kbd>
            </div>
          ))}
        </div>
      </Panel>
    </>
  );
}

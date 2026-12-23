import { useState } from "react";
import { Eye, EyeOff, Loader2, PlugZap, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { useSettings } from "@/lib/settings";
import { TRANSCRIPTION_PRESETS, CHAT_PRESETS, testProvider, isConfigured, isRelayConfigured } from "@/lib/providers";
import { Panel, Field } from "./Panel";
import { YoutubeSettings } from "./YoutubeSettings";
import ProviderVaultGate from "./ProviderVaultGate";

const LANGS = [["auto", "Auto-detect"], ["en", "English"], ["es", "Spanish"], ["fr", "French"], ["de", "German"], ["pt", "Portuguese"], ["it", "Italian"], ["nl", "Dutch"], ["hi", "Hindi"], ["bn", "Bengali"], ["ar", "Arabic"], ["ja", "Japanese"], ["zh", "Chinese"]];

function ProviderCard({ kind, title, description, presets }) {
  const { settings, update } = useSettings();
  const cfg = settings[kind];
  const [show, setShow] = useState(false);
  const [testing, setTesting] = useState(false);
  const preset = presets.find((p) => p.id === cfg.preset);
  const set = (patch) => update(kind, patch);

  const pickPreset = (id) => {
    const p = presets.find((x) => x.id === id);
    const switchingDeepgram = (id === "deepgram") !== (cfg.preset === "deepgram");
    set({
      preset: id,
      baseUrl: p.baseUrl || cfg.baseUrl,
      model: p.model || cfg.model,
      useRelay: p.local || id === "deepgram" ? false : cfg.useRelay,
      ...(switchingDeepgram ? { apiKey: "" } : {}),
    });
  };

  const test = async () => {
    setTesting(true);
    try {
      const models = await testProvider(cfg);
      if (cfg.preset === "deepgram") toast.success("Connected to Deepgram. API key is valid.");
      else toast.success(`Connected — ${models.length} model(s) available${models.length && !models.includes(cfg.model) ? `. Note: "${cfg.model}" wasn't listed.` : ""}`);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setTesting(false);
    }
  };

  return (
    <Panel
      title={title}
      description={description}
      testId={`provider-card-${kind}`}
      right={<span className={`rounded-full px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider ${isConfigured(cfg) ? "bg-emerald-500/10 text-emerald-400" : "bg-amber-500/10 text-amber-400"}`} data-testid={`${kind}-provider-status`}>{isConfigured(cfg) ? "Configured" : "Not set"}</span>}
    >
      <div className="grid min-w-0 gap-4 md:grid-cols-2">
        <Field label="Provider">
          <Select value={cfg.preset} onValueChange={pickPreset}>
            <SelectTrigger data-testid={`${kind}-preset-select`}><SelectValue /></SelectTrigger>
            <SelectContent>{presets.map((p) => <SelectItem key={p.id} value={p.id}>{p.label}</SelectItem>)}</SelectContent>
          </Select>
        </Field>
        <Field label="Model">
          <Input value={cfg.model} onChange={(e) => set({ model: e.target.value })} placeholder="model id" data-testid={`${kind}-model-input`} />
        </Field>
        <Field label="Base URL" hint={preset?.id === "deepgram" ? "Deepgram's speech-to-text API endpoint" : "Any OpenAI-compatible endpoint, ending in /v1"}>
          <Input value={cfg.baseUrl} onChange={(e) => set({ baseUrl: e.target.value })} placeholder="https://api.example.com/v1" data-testid={`${kind}-baseurl-input`} />
        </Field>
        <Field label="API key" hint={preset?.local ? "Usually not needed for local servers" : "Encrypted and synced to your account"}>
          <div className="relative">
            <Input type={show ? "text" : "password"} value={cfg.apiKey} onChange={(e) => set({ apiKey: e.target.value })} placeholder={preset?.id === "deepgram" ? "Deepgram API key" : "sk-…"} className="pr-10" data-testid={`${kind}-apikey-input`} />
            <button type="button" onClick={() => setShow(!show)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300" data-testid={`${kind}-apikey-toggle`}>{show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
          </div>
        </Field>
        {kind === "transcription" && (
          <Field label="Default language">
            <Select value={cfg.language} onValueChange={(v) => set({ language: v })}>
              <SelectTrigger data-testid="transcription-language-select"><SelectValue /></SelectTrigger>
              <SelectContent>{LANGS.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
            </Select>
          </Field>
        )}
        {kind === "chat" && (
          <Field label={`Creativity (${cfg.temperature})`}>
            <input type="range" min="0" max="1" step="0.1" value={cfg.temperature} onChange={(e) => set({ temperature: Number(e.target.value) })} className="w-full accent-indigo-500" data-testid="chat-temperature-input" />
          </Field>
        )}
      </div>
      {kind === "transcription" && cfg.preset === "deepgram" && (
        <div className="mt-5 rounded-lg border border-cyan-500/20 bg-cyan-500/5 p-4 text-xs leading-relaxed text-slate-300" data-testid="deepgram-setup-guide">
          <h4 className="text-sm font-semibold text-white">Set up Deepgram</h4>
          <ol className="mt-3 list-decimal space-y-2 pl-5">
            <li><a href="https://console.deepgram.com/" target="_blank" rel="noreferrer" className="text-cyan-300 underline underline-offset-2">Open the Deepgram Console</a>, then sign in or create an account. Deepgram creates your first project during sign-up.</li>
            <li>In the Console, select your project, open <strong>Settings → API Keys</strong>, and choose <strong>Create a New API Key</strong>.</li>
            <li>Name the key (for example, <strong>Sonexa transcription</strong>) and choose a role that allows speech-to-text and project read access. Set an expiration that works for you, then create the key.</li>
            <li>Copy and save the key secret immediately; Deepgram will not show it again.</li>
            <li>Return here, paste the key, leave <strong>Model</strong> as <code className="rounded bg-[#1A1E2B] px-1">nova-3</code>, choose a default language or leave it on <strong>Auto-detect</strong>, then select <strong>Test connection</strong>.</li>
            <li>Record or attach audio in a session and select <strong>Transcribe now</strong>. Sonexa sends the audio to Deepgram and saves the returned transcript on this device.</li>
          </ol>
          <p className="mt-3 text-slate-400">
            The key is encrypted in your provider vault; only the browser uses its decrypted value. Avoid unlocking on shared devices. See Deepgram's{" "}
            <a href="https://developers.deepgram.com/docs/create-additional-api-keys" target="_blank" rel="noreferrer" className="text-cyan-300 underline underline-offset-2">API key guide</a>
            {" "}and{" "}
            <a href="https://developers.deepgram.com/docs/pre-recorded-audio" target="_blank" rel="noreferrer" className="text-cyan-300 underline underline-offset-2">audio transcription guide</a>.
          </p>
          <p className="mt-2 text-slate-400">Test connection sends one second of silent audio to Deepgram and may count toward your account usage.</p>
        </div>
      )}
      {kind === "transcription" && cfg.preset === "deepgram" ? (
        <div className="mt-5 flex gap-4 rounded-lg border border-[#1f2433] bg-[#0B0D12] p-4 text-xs text-slate-400">
          <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-400" />
          <div className="min-w-0 break-words"><div className="text-sm text-slate-200">Direct connection</div>Deepgram accepts browser requests, so the privacy relay is not used. Your audio and key are sent directly from this browser to Deepgram.</div>
        </div>
      ) : (
        <div className="mt-5 flex flex-col gap-4 rounded-lg border border-[#1f2433] bg-[#0B0D12] p-4 sm:flex-row sm:items-center">
          <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-400" />
          <div className="min-w-0 flex-1 text-xs text-slate-400">
            <div className="text-sm text-slate-200">Use privacy relay</div>
            Requests go straight from your browser to the provider. Turn this on only if the provider blocks browser calls — Sonexa forwards them without storing or logging anything. Not available for local servers.
            {!isRelayConfigured && !preset?.local && <p className="mt-1 text-amber-300">The relay is not configured in this deployment. Turn it off or deploy an API backend and set REACT_APP_BACKEND_URL.</p>}
          </div>
          <Switch checked={cfg.useRelay} disabled={preset?.local || (!isRelayConfigured && !cfg.useRelay)} onCheckedChange={(v) => set({ useRelay: v })} data-testid={`${kind}-relay-switch`} />
        </div>
      )}
      <div className="mt-4 flex justify-end">
        <Button variant="secondary" onClick={test} disabled={testing || !cfg.baseUrl} data-testid={`${kind}-test-btn`}>
          {testing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <PlugZap className="mr-2 h-4 w-4" />}Test connection
        </Button>
      </div>
    </Panel>
  );
}

export function ProvidersSettings() {
  const { providerVault } = useSettings();
  const [confirmLegacyImport, setConfirmLegacyImport] = useState(false);
  const [confirmLegacyDiscard, setConfirmLegacyDiscard] = useState(false);
  if (providerVault.status !== "unlocked") return <ProviderVaultGate />;
  return (
    <>
      <Panel title="Encrypted provider settings" testId="provider-vault-unlocked">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-400" />
          <div className="min-w-0 flex-1 text-xs text-slate-400">
            <div className="text-sm text-slate-200">
              {providerVault.saveStatus === "saving" ? "Saving encrypted settings…" : "Vault unlocked"}
            </div>
            {providerVault.saveError
              ? <p className="mt-1 text-rose-300" role="alert">{providerVault.saveError}</p>
              : <p className="mt-1">Changes are encrypted and synced to your account. The vault locks after 15 minutes of inactivity.</p>}
          </div>
          <Button
            variant="secondary"
            onClick={() => providerVault.lock().catch((error) => toast.error(error.message))}
            data-testid="provider-vault-lock"
          >
            Lock now
          </Button>
        </div>
      </Panel>
      {providerVault.hasLegacySettings && (
        <Panel title="Older provider settings found" testId="provider-vault-legacy-settings">
          <p className="text-sm leading-relaxed text-slate-400">
            This browser still has provider settings from before account encryption. They have not been merged into this account. Importing will replace the current provider settings in your encrypted vault.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setConfirmLegacyImport(true)} data-testid="provider-vault-import-legacy">
              Import and encrypt
            </Button>
            <Button variant="ghost" className="text-rose-300 hover:text-rose-200" onClick={() => setConfirmLegacyDiscard(true)} data-testid="provider-vault-discard-legacy">
              Discard old settings
            </Button>
          </div>
        </Panel>
      )}
      <ProviderCard kind="transcription" title="Transcription provider" description="Speech-to-text with Deepgram, OpenAI Whisper, Groq Whisper, or a local Whisper server (e.g. Speaches / faster-whisper)." presets={TRANSCRIPTION_PRESETS} />
      <YoutubeSettings />
      <ProviderCard kind="chat" title="AI chat & document provider" description="Generates briefs, action items, posts and powers chat. Works with OpenAI, OpenRouter, Groq, Ollama or LM Studio." presets={CHAT_PRESETS} />
      <ConfirmDialog
        open={confirmLegacyImport}
        onOpenChange={setConfirmLegacyImport}
        title="Replace provider settings with this browser's copy?"
        description="This will encrypt and save the older browser settings, replacing the provider settings currently saved to your account."
        confirmLabel="Import settings"
        onConfirm={async () => {
          try {
            await providerVault.importLegacy();
            toast.success("Older provider settings encrypted and imported");
            setConfirmLegacyImport(false);
          } catch (error) {
            toast.error(error.message);
          }
        }}
      />
      <ConfirmDialog
        open={confirmLegacyDiscard}
        onOpenChange={setConfirmLegacyDiscard}
        title="Discard older browser settings?"
        description="This permanently removes the old provider settings from browser storage. It does not change the encrypted settings saved to your account."
        confirmLabel="Discard settings"
        onConfirm={() => {
          providerVault.discardLegacy();
          setConfirmLegacyDiscard(false);
          toast.success("Older browser settings removed");
        }}
      />
    </>
  );
}

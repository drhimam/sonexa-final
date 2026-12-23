import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { Eye, EyeOff, Loader2, PlugZap, ExternalLink, Youtube } from "lucide-react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useSettings } from "@/lib/settings";
import { YT_MODES, TEST_VIDEO, SUPADATA_DASHBOARD, ytConfigured, ytMetadata } from "@/lib/youtube";
import { Panel, Field } from "./Panel";

export function YoutubeSettings() {
  const { settings, update } = useSettings();
  const cfg = settings.youtube;
  const set = (patch) => update("youtube", patch);
  const [show, setShow] = useState(false);
  const [testing, setTesting] = useState(false);
  const ref = useRef(null);
  const { hash } = useLocation();

  useEffect(() => {
    if (hash === "#youtube") ref.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [hash]);

  const test = async () => {
    setTesting(true);
    try {
      await ytMetadata(cfg, TEST_VIDEO);
      toast.success("Key works");
    } catch (e) {
      toast.error(e.message);
    } finally {
      setTesting(false);
    }
  };

  const mode = YT_MODES.find((m) => m.id === cfg.mode) || YT_MODES[0];
  return (
    <div ref={ref} id="youtube" className="scroll-mt-6">
      <Panel
        title="YouTube transcripts"
        description="Paste a YouTube link in New session and get a timestamped transcript, using your own Supadata key."
        testId="provider-card-youtube"
        right={<span className={`rounded-full px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider ${ytConfigured(cfg) ? "bg-emerald-500/10 text-emerald-400" : "bg-amber-500/10 text-amber-400"}`} data-testid="youtube-provider-status">{ytConfigured(cfg) ? "Connected" : "Not set"}</span>}
      >
        <div className="grid min-w-0 gap-4 md:grid-cols-2">
          <Field label="Supadata API key" hint="Encrypted and synced to your account. Cloud backups exclude it by default.">
            <div className="relative">
              <Input type={show ? "text" : "password"} value={cfg.apiKey} onChange={(e) => set({ apiKey: e.target.value.trim() })} placeholder="sd_…" className="pr-10" data-testid="youtube-apikey-input" />
              <button type="button" onClick={() => setShow(!show)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300" data-testid="youtube-apikey-toggle">{show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
            </div>
          </Field>
          <Field label="Preferred language" hint="Optional 2-letter code, e.g. en, es, de. Empty = video's default.">
            <Input value={cfg.lang} maxLength={10} onChange={(e) => set({ lang: e.target.value.trim().toLowerCase() })} placeholder="en" data-testid="youtube-lang-input" />
          </Field>
          <div className="md:col-span-2">
            <Field label="Transcript mode" hint={mode.hint}>
              <Select value={mode.id} onValueChange={(v) => set({ mode: v })}>
                <SelectTrigger data-testid="youtube-mode-select"><SelectValue /></SelectTrigger>
                <SelectContent>{YT_MODES.map((m) => <SelectItem key={m.id} value={m.id} data-testid={`youtube-mode-${m.id}`}>{m.label}</SelectItem>)}</SelectContent>
              </Select>
            </Field>
          </div>
        </div>
        <div className="mt-5 flex flex-col gap-3 rounded-lg border border-[#1f2433] bg-[#0B0D12] p-4 text-xs text-slate-400 sm:flex-row sm:items-center" data-testid="youtube-key-guide">
          <Youtube className="h-5 w-5 shrink-0 text-rose-400" />
          <div className="min-w-0 flex-1 break-words">
            <div className="text-sm text-slate-200">Get a free key</div>
            Sign up at Supadata and copy the key from your dashboard. The free plan gives about 100 caption transcripts a month, with no card needed. Your key and the link pass through Sonexa only to reach Supadata, and nothing is stored.
          </div>
          <a href={SUPADATA_DASHBOARD} target="_blank" rel="noreferrer" className="inline-flex max-w-full shrink-0 items-center gap-1 text-indigo-300 hover:text-indigo-200" data-testid="supadata-dashboard-link">Open dashboard <ExternalLink className="h-3.5 w-3.5" /></a>
        </div>
        <div className="mt-4 flex justify-end">
          <Button variant="secondary" onClick={test} disabled={testing || !ytConfigured(cfg)} data-testid="youtube-test-btn">
            {testing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <PlugZap className="mr-2 h-4 w-4" />}Test key
          </Button>
        </div>
      </Panel>
    </div>
  );
}

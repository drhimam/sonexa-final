import { useState } from "react";
import { Mic, MonitorSpeaker, Pause, Play, Square, X, Info } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useRecorder } from "@/lib/useRecorder";
import { fmtTime } from "@/lib/format";

const MODES = [
  { id: "mic", label: "Microphone", icon: Mic },
  { id: "system", label: "System audio + mic", icon: MonitorSpeaker },
];

function LevelBars({ level, active }) {
  return (
    <div className="flex h-16 items-center gap-[3px]" data-testid="recorder-level-meter">
      {Array.from({ length: 48 }).map((_, i) => {
        const wave = Math.sin(i * 0.55 + Date.now() / 180) * 0.5 + 0.5;
        const h = active ? 6 + level * 58 * (0.35 + 0.65 * wave) : 6;
        return <span key={i} className={`w-[4px] rounded-full transition-[height] duration-75 ${active ? "bg-rose-400" : "bg-[#2E3548]"}`} style={{ height: h }} />;
      })}
    </div>
  );
}

export function Recorder({ defaultMode, onRecorded }) {
  const rec = useRecorder();
  const [mode, setMode] = useState(defaultMode === "system" ? "system" : "mic");
  const [saving, setSaving] = useState(false);
  const active = rec.state !== "idle";

  const finish = async () => {
    setSaving(true);
    const blob = await rec.stop();
    if (blob?.size) await onRecorded(blob);
    setSaving(false);
  };

  const start = async () => {
    try {
      await rec.start(mode, () => finish());
    } catch (e) {
      toast.error(e.name === "NotAllowedError" ? "Permission denied. Allow microphone/screen access in your browser." : e.message);
    }
  };

  return (
    <div className="rounded-xl border border-[#2E3548] bg-[#12151E] p-6" data-testid="recorder-panel">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-center">
        <div className="flex items-center gap-5">
          {!active ? (
            <button onClick={start} className="flex h-16 w-16 items-center justify-center rounded-full bg-rose-500 text-white shadow-lg shadow-rose-950/50 transition-transform hover:scale-105 active:scale-95" data-testid="start-recording-btn" title="Start recording">
              <span className="h-5 w-5 rounded-full bg-white" />
            </button>
          ) : (
            <button onClick={finish} disabled={saving} className="rec-pulse flex h-16 w-16 items-center justify-center rounded-full bg-rose-500 text-white" data-testid="stop-recording-btn" title="Stop and save">
              <Square className="h-5 w-5 fill-white" />
            </button>
          )}
          <div>
            <div className="font-mono text-3xl font-semibold tabular-nums text-white" data-testid="recorder-timer">{fmtTime(rec.elapsed)}</div>
            <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-slate-500" data-testid="recorder-state">{saving ? "Saving…" : rec.state === "idle" ? "Ready" : rec.state}</div>
          </div>
        </div>

        <div className="flex-1 overflow-hidden"><LevelBars level={rec.level} active={rec.state === "recording"} /></div>

        <div className="flex flex-wrap items-center gap-2">
          {!active &&
            MODES.map(({ id, label, icon: Icon }) => (
              <button key={id} onClick={() => setMode(id)} data-testid={`recorder-mode-${id}`} className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs transition-colors ${mode === id ? "border-indigo-500 bg-indigo-500/10 text-indigo-200" : "border-[#2E3548] text-slate-400 hover:text-slate-200"}`}>
                <Icon className="h-3.5 w-3.5" /> {label}
              </button>
            ))}
          {active && (
            <>
              {rec.state === "recording" ? (
                <Button variant="secondary" onClick={rec.pause} data-testid="pause-recording-btn"><Pause className="mr-1.5 h-4 w-4" />Pause</Button>
              ) : (
                <Button variant="secondary" onClick={rec.resume} data-testid="resume-recording-btn"><Play className="mr-1.5 h-4 w-4" />Resume</Button>
              )}
              <Button variant="ghost" onClick={rec.discard} data-testid="discard-recording-btn"><X className="mr-1.5 h-4 w-4" />Discard</Button>
            </>
          )}
        </div>
      </div>
      {mode === "system" && !active && (
        <p className="mt-4 flex items-start gap-2 text-xs text-slate-400">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-400" />
          For Zoom, Teams or Meet: choose the meeting window, tab or entire screen and turn on “Share audio”. Your mic is mixed in automatically. Only audio is recorded.
        </p>
      )}
    </div>
  );
}

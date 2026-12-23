import { useEffect, useState } from "react";
import { Play, Pause, RotateCcw, RotateCw, Download } from "lucide-react";
import { db } from "@/lib/db";
import { analyzeAudio } from "@/lib/audio";
import { fmtTime, downloadFile, slug } from "@/lib/format";

const RATES = [0.75, 1, 1.25, 1.5, 2];

export function AudioTimeline({ audioRef, audio, session, time, seek, src }) {
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(1);
  const [peaks, setPeaks] = useState(audio.peaks);
  const duration = session.duration || audioRef.current?.duration || 0;
  const progress = duration ? Math.min(1, time / duration) : 0;

  useEffect(() => {
    if (audio.peaks) return setPeaks(audio.peaks);
    analyzeAudio(audio.blob).then((r) => {
      setPeaks(r.peaks);
      db.audio.update(audio.sessionId, { peaks: r.peaks });
    }).catch(() => setPeaks(Array.from({ length: 160 }, () => 0.15)));
  }, [audio]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    const on = () => setPlaying(true);
    const off = () => setPlaying(false);
    el.addEventListener("play", on);
    el.addEventListener("pause", off);
    el.addEventListener("ended", off);
    setRate(el.playbackRate || 1);
    return () => ["play", "pause", "ended"].forEach((ev, i) => el.removeEventListener(ev, [on, off, off][i]));
  }, [audioRef, src]);

  const el = () => audioRef.current;
  const toggle = () => (el().paused ? el().play() : el().pause());
  const skip = (d) => (el().currentTime = Math.max(0, Math.min(duration, el().currentTime + d)));
  const changeRate = () => {
    const next = RATES[(RATES.indexOf(rate) + 1) % RATES.length];
    el().playbackRate = next;
    setRate(next);
  };
  const onBarClick = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    seek(((e.clientX - r.left) / r.width) * duration);
  };

  return (
    <div className="rounded-xl border border-[#2E3548] bg-[#12151E] p-4" data-testid="audio-timeline">
      <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap sm:gap-4">
        <button onClick={toggle} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-white transition-[background-color,transform] hover:bg-indigo-500 active:scale-95" data-testid="audio-play-toggle">
          {playing ? <Pause className="h-5 w-5" /> : <Play className="ml-0.5 h-5 w-5" />}
        </button>
        <button onClick={() => skip(-10)} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-[#1A1E2B] hover:text-white" data-testid="audio-skip-back" title="Back 10s"><RotateCcw className="h-4 w-4" /></button>
        <button onClick={() => skip(10)} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-[#1A1E2B] hover:text-white" data-testid="audio-skip-forward" title="Forward 10s"><RotateCw className="h-4 w-4" /></button>

        <div className="relative order-last h-12 w-full flex-none cursor-pointer sm:order-none sm:h-14 sm:min-w-0 sm:flex-1" onClick={onBarClick} data-testid="audio-waveform">
          <div className="absolute inset-0 flex items-center gap-[2px]">
            {(peaks || []).map((p, i) => (
              <span key={i} className={`flex-1 rounded-full ${i / (peaks.length || 1) < progress ? "bg-indigo-400" : "bg-[#2E3548]"}`} style={{ height: `${Math.max(8, p * 100)}%` }} />
            ))}
          </div>
          {duration > 0 && (session.segments || []).map((s) => (
            <span key={s.id} className="absolute -bottom-1.5 h-1 w-px bg-amber-400/60" style={{ left: `${(s.start / duration) * 100}%` }} />
          ))}
          <span className="absolute top-0 h-full w-0.5 bg-white/80" style={{ left: `${progress * 100}%` }} />
        </div>

        <div className="hidden font-mono text-xs tabular-nums text-slate-400 sm:block" data-testid="audio-time-display">{fmtTime(time)} / {fmtTime(duration)}</div>
        <button onClick={changeRate} className="h-10 shrink-0 rounded-md border border-[#2E3548] px-2 py-1 font-mono text-[11px] text-slate-300 hover:border-indigo-500" data-testid="audio-rate-btn">{rate}x</button>
        <button onClick={() => downloadFile(audio.name || `${slug(session.title)}.${(audio.mime || "audio/webm").split("/")[1]}`, audio.blob)} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-[#1A1E2B] hover:text-white" title="Download audio" data-testid="audio-download-btn"><Download className="h-4 w-4" /></button>
      </div>
    </div>
  );
}

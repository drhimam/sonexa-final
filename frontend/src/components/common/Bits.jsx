import { Mic, MonitorSpeaker, Upload, Link2, Youtube, Cloud } from "lucide-react";

const ICONS = { mic: Mic, system: MonitorSpeaker, upload: Upload, gdrive: Cloud, onedrive: Cloud, url: Link2, youtube: Youtube };
export const SourceIcon = ({ source, className = "h-4 w-4" }) => {
  const I = ICONS[source] || Mic;
  return <I className={className} />;
};

const STATUS = {
  draft: ["Waiting for audio", "text-slate-400 bg-slate-500/10 border-slate-500/20"],
  audio: ["Ready to transcribe", "text-amber-400 bg-amber-500/10 border-amber-500/20"],
  transcribing: ["Transcribing…", "text-cyan-400 bg-cyan-500/10 border-cyan-500/20"],
  transcribed: ["Transcribed", "text-emerald-400 bg-emerald-500/10 border-emerald-500/20"],
  error: ["Failed", "text-rose-400 bg-rose-500/10 border-rose-500/20"],
};

export function StatusPill({ status, testId }) {
  const [label, cls] = STATUS[status] || STATUS.draft;
  return (
    <span data-testid={testId} className={`inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider ${cls}`}>
      {label}
    </span>
  );
}

export function PageHeader({ eyebrow, title, subtitle, children }) {
  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div>
        {eyebrow && <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-indigo-400">{eyebrow}</div>}
        <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-white md:text-4xl">{title}</h1>
        {subtitle && <p className="mt-2 max-w-2xl text-sm text-slate-400">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

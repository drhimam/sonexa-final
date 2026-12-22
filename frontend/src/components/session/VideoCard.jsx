import { ExternalLink, Youtube } from "lucide-react";
import { fmtTime } from "@/lib/format";
import { ytWatchUrl } from "@/lib/youtube";

export function VideoCard({ session }) {
  const v = session.youtube || {};
  return (
    <div className="flex flex-col gap-4 rounded-xl border border-[#2E3548] bg-[#12151E] p-4 sm:flex-row sm:items-center" data-testid="youtube-video-card">
      {v.thumbnail ? (
        <img src={v.thumbnail} alt="" referrerPolicy="no-referrer" className="aspect-video w-full shrink-0 rounded-lg object-cover sm:w-56" data-testid="youtube-thumbnail" />
      ) : (
        <div className="flex aspect-video w-full shrink-0 items-center justify-center rounded-lg bg-[#1A1E2B] sm:w-56"><Youtube className="h-8 w-8 text-rose-400" /></div>
      )}
      <div className="min-w-0 flex-1">
        <div className="font-display text-base font-semibold text-white" data-testid="youtube-video-title">{v.title || session.title}</div>
        <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[11px] text-slate-500">
          {v.channel && <span data-testid="youtube-video-channel">{v.channel}</span>}
          {v.duration > 0 && <span>{fmtTime(v.duration)}</span>}
          {session.language && <span className="uppercase" data-testid="youtube-video-language">Transcript: {session.language}</span>}
        </div>
        <a href={ytWatchUrl(v.videoId)} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[#2E3548] px-3 py-1.5 text-xs text-slate-200 hover:border-rose-400/60 hover:text-white" data-testid="open-on-youtube-link">
          <Youtube className="h-3.5 w-3.5 text-rose-400" /> Open on YouTube <ExternalLink className="h-3 w-3" />
        </a>
        <p className="mt-2 text-[11px] text-slate-500">Click any timestamp to open the video at that moment.</p>
      </div>
    </div>
  );
}

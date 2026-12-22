const API = `${process.env.REACT_APP_BACKEND_URL}/api/youtube`;
export const TEST_VIDEO = "https://www.youtube.com/watch?v=jNQXAC9IVRw";
export const SUPADATA_DASHBOARD = "https://dash.supadata.ai";

export const YT_MODES = [
  { id: "auto", label: "Captions first, AI if none", hint: "Uses the video's captions; if there are none, Supadata writes one with AI (uses more credits)." },
  { id: "native", label: "Captions only", hint: "Cheapest. Fails clearly if the video has no captions." },
  { id: "generate", label: "Always AI-generated", hint: "Best for videos with poor or no captions. Uses more credits." },
];

export const isYoutube = (u = "") => /^https?:\/\/((www|m|music)\.)?(youtube\.com|youtu\.be)\//i.test(u.trim());

export function youtubeId(url = "") {
  const m = url.match(/(?:youtu\.be\/|[?&]v=|\/(?:shorts|embed|live)\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : "";
}

export const ytConfigured = (cfg) => Boolean(cfg?.apiKey?.trim());
export const ytWatchUrl = (videoId, t = 0) => `https://www.youtube.com/watch?v=${videoId}${t ? `&t=${Math.floor(t)}s` : ""}`;

class YtError extends Error {
  constructor(message, code) {
    super(message);
    this.code = code;
  }
}

function friendly(status, body = {}) {
  const code = body.error || "";
  const details = `${body.details || ""} ${body.message || ""} ${body.detail || ""}`.trim();
  if (status === 401 || code === "unauthorized") return "Your YouTube transcript key was rejected. Check it in Settings.";
  if (/\blive( ?stream)?s?\b/i.test(details)) return "Live streams can't be transcribed.";
  if (status === 402 || code === "upgrade-required" || code === "payment-failed") return "Your Supadata plan doesn't cover this. Check your plan at dash.supadata.ai.";
  if (status === 429 || code === "limit-exceeded")
    return /month|quota|credit|plan|upgrade/i.test(details) ? "Your Supadata credits are used up for this month. Check your plan at dash.supadata.ai." : "Too many requests right now. Wait a minute and try again.";
  if (status === 403 || code === "forbidden") return "This video isn't public, so it can't be transcribed.";
  if (status === 206 || code === "transcript-unavailable") return "This video has no captions. Switch to 'Captions first, AI if none' in Settings.";
  if (status === 404 || code === "not-found") return "Video not found. Check the link.";
  return details ? `Transcript service: ${details}`.slice(0, 300) : `YouTube transcript failed (${status})`;
}

async function call(path, key) {
  const r = await fetch(API + path, { headers: { "x-api-key": key || "" } });
  const body = await r.json().catch(() => ({}));
  if (!r.ok || r.status === 206) throw new YtError(friendly(r.status, body), r.status);
  return { status: r.status, body };
}

export const ytMetadata = (cfg, url) => call(`/metadata?url=${encodeURIComponent(url)}`, cfg.apiKey).then((r) => r.body);

export const MAX_BATCH = 50;

export function parseYoutubeInput(text = "") {
  const videos = [];
  const playlists = [];
  const invalid = [];
  for (const t of text.split(/[\s,]+/).filter(Boolean)) {
    const vid = isYoutube(t) ? youtubeId(t) : "";
    const list = isYoutube(t) ? new URL(t).searchParams.get("list") : null;
    if (vid) videos.push(vid);
    else if (list) playlists.push(list);
    else invalid.push(t);
  }
  return { videos: [...new Set(videos)], playlists: [...new Set(playlists)], invalid };
}

export async function ytPlaylist(cfg, id) {
  const { body } = await call(`/playlist?id=${encodeURIComponent(id)}&limit=${MAX_BATCH}`, cfg.apiKey);
  return [...(body.videoIds || []), ...(body.shortIds || [])];
}

// Free title/thumbnail lookup through YouTube oEmbed (no Supadata credits).
export async function ytOembed(videoId) {
  const target = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(ytWatchUrl(videoId))}`;
  try {
    const r = await fetch(`${process.env.REACT_APP_BACKEND_URL}/api/relay?target=${encodeURIComponent(target)}`, { method: "POST", headers: { "X-Relay-Method": "GET" } });
    if (!r.ok) return null;
    const j = await r.json();
    return { title: j.title, author: { displayName: j.author_name }, media: { thumbnailUrl: j.thumbnail_url } };
  } catch {
    return null;
  }
}

export async function ytStart(cfg, url) {
  const q = new URLSearchParams({ url, mode: cfg.mode || "auto", lang: cfg.lang || "" });
  const { status, body } = await call(`/transcript?${q}`, cfg.apiKey);
  return status === 202 || body.jobId ? { jobId: body.jobId } : { result: body };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function ytPoll(cfg, jobId) {
  for (let i = 0; i < 750; i++) {
    let job;
    try {
      job = (await call(`/transcript/${encodeURIComponent(jobId)}`, cfg.apiKey)).body;
    } catch (e) {
      if (e.code === 404) throw new YtError("The earlier transcript request expired. Press Re-transcribe to start again.", 404);
      throw e;
    }
    if (job.status === "completed") return job.result ?? job;
    if (job.status === "failed") throw new YtError(friendly(0, job.error || {}), 0);
    await sleep(i < 30 ? 2000 : 5000);
  }
  throw new YtError("Still waiting on YouTube. Reopen this session later to keep checking.", 0);
}

export const toSegments = (content = []) =>
  content
    .filter((c) => c.text?.trim())
    .map((c, i) => ({ id: i, start: c.offset / 1000, end: (c.offset + (c.duration || 0)) / 1000, text: c.text.trim() }));

export function videoInfo(url, meta) {
  const videoId = youtubeId(url);
  return {
    url,
    videoId,
    title: meta?.title || "",
    channel: meta?.author?.displayName || meta?.author?.username || "",
    duration: meta?.media?.duration || 0,
    thumbnail: meta?.media?.thumbnailUrl || (videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : ""),
  };
}

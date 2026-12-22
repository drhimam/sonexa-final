const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
export const RELAY = `${BACKEND_URL}/api/relay`;
export const isRelayConfigured = Boolean(BACKEND_URL);

export const TRANSCRIPTION_PRESETS = [
  { id: "deepgram", label: "Deepgram (Nova-3)", baseUrl: "https://api.deepgram.com/v1", model: "nova-3" },
  { id: "openai", label: "OpenAI", baseUrl: "https://api.openai.com/v1", model: "whisper-1" },
  { id: "groq", label: "Groq", baseUrl: "https://api.groq.com/openai/v1", model: "whisper-large-v3-turbo" },
  { id: "local", label: "Local Whisper server", baseUrl: "http://localhost:8000/v1", model: "Systran/faster-whisper-small", local: true },
  { id: "custom", label: "Custom OpenAI-compatible", baseUrl: "", model: "" },
];

export const CHAT_PRESETS = [
  { id: "openai", label: "OpenAI", baseUrl: "https://api.openai.com/v1", model: "gpt-4o-mini" },
  { id: "openrouter", label: "OpenRouter", baseUrl: "https://openrouter.ai/api/v1", model: "openai/gpt-4o-mini" },
  { id: "groq", label: "Groq", baseUrl: "https://api.groq.com/openai/v1", model: "llama-3.3-70b-versatile" },
  { id: "ollama", label: "Ollama (local)", baseUrl: "http://localhost:11434/v1", model: "llama3.1", local: true },
  { id: "lmstudio", label: "LM Studio (local)", baseUrl: "http://localhost:1234/v1", model: "local-model", local: true },
  { id: "custom", label: "Custom OpenAI-compatible", baseUrl: "", model: "" },
];

const LOCAL_HOST = /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\]|192\.168\.|10\.|.*\.local)/i;
export const isConfigured = (cfg) => Boolean(cfg?.baseUrl && cfg?.model && (cfg.apiKey || cfg.preset === "custom" || LOCAL_HOST.test(cfg.baseUrl)));

export function providerFetch(cfg, path, init = {}) {
  const url = cfg.baseUrl.replace(/\/+$/, "") + path;
  const headers = { ...(init.headers || {}) };
  const authorization = `${cfg.preset === "deepgram" ? "Token" : "Bearer"} ${(cfg.apiKey || "").trim()}`;
  if (cfg.useRelay && cfg.preset !== "deepgram") {
    if (!isRelayConfigured) {
      throw new Error("Privacy relay is not configured for this deployment. Turn it off or deploy an API backend and set REACT_APP_BACKEND_URL.");
    }
    if (cfg.apiKey) headers["X-Relay-Authorization"] = authorization;
    headers["X-Relay-Method"] = init.method || "GET";
    return fetch(`${RELAY}?target=${encodeURIComponent(url)}`, { ...init, method: "POST", headers });
  }
  if (cfg.apiKey) headers.Authorization = authorization;
  return fetch(url, { ...init, headers });
}

async function errText(r) {
  if (r.status === 401) return "401: The provider rejected the API key. Check it in Settings → AI & transcription.";
  const t = await r.text().catch(() => "");
  try {
    const j = JSON.parse(t);
    return `${r.status}: ${j.error?.message || j.err_msg || j.detail || j.message || t}`.slice(0, 500);
  } catch {
    return `${r.status}: ${t || r.statusText}`.slice(0, 500);
  }
}

const netHint = (e, cfg) =>
  new Error(
    e instanceof TypeError
      ? `Could not reach ${cfg.baseUrl}. ${cfg.useRelay ? "" : "If this provider blocks browser requests, enable the privacy relay. For local servers, make sure they're running with CORS enabled."}`
      : e.message
  );

export async function testProvider(cfg) {
  try {
    if (cfg.preset === "deepgram") {
      const params = new URLSearchParams({ model: cfg.model, smart_format: "true" });
      const r = await providerFetch(cfg, `/listen?${params}`, {
        method: "POST",
        headers: { "Content-Type": "audio/wav" },
        body: createSilentWav(),
      });
      if (!r.ok) throw new Error(await errText(r));
      await r.json();
      return [];
    }

    const r = await providerFetch(cfg, "/models");
    if (!r.ok) throw new Error(await errText(r));
    const d = await r.json();
    return (d.data || d.models || []).map((m) => m.id || m.name);
  } catch (e) {
    throw netHint(e, cfg);
  }
}

function createSilentWav() {
  const sampleRate = 16000;
  const sampleCount = sampleRate;
  const dataBytes = sampleCount * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);
  const writeText = (offset, value) => {
    for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i));
  };

  writeText(0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  writeText(8, "WAVE");
  writeText(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeText(36, "data");
  view.setUint32(40, dataBytes, true);

  return new Blob([buffer], { type: "audio/wav" });
}

async function transcribeDeepgram(cfg, blob, language) {
  const params = new URLSearchParams({
    model: cfg.model,
    smart_format: "true",
    utterances: "true",
  });
  if (language && language !== "auto") params.set("language", language);
  else params.set("detect_language", "true");

  const r = await providerFetch(cfg, `/listen?${params}`, {
    method: "POST",
    headers: { "Content-Type": blob.type || "application/octet-stream" },
    body: blob,
  });
  if (!r.ok) throw new Error(await errText(r));

  const data = await r.json();
  const channel = data.results?.channels?.[0];
  const alternative = channel?.alternatives?.[0];
  const segments = (data.results?.utterances || [])
    .map((utterance, id) => ({
      id,
      start: Number.isFinite(utterance.start) ? utterance.start : 0,
      end: Number.isFinite(utterance.end) ? utterance.end : 0,
      text: (utterance.transcript || "").trim(),
      speaker: Number.isInteger(utterance.speaker) ? `Speaker ${utterance.speaker + 1}` : "",
    }))
    .filter((segment) => segment.text);
  const text = (alternative?.transcript || segments.map((segment) => segment.text).join(" ")).trim();

  if (!segments.length && text) {
    const words = alternative?.words || [];
    segments.push({
      id: 0,
      start: words[0]?.start || 0,
      end: words[words.length - 1]?.end || data.metadata?.duration || 0,
      text,
      speaker: "",
    });
  }
  if (!text) throw new Error("Deepgram returned no transcript for this audio.");

  return {
    text,
    segments,
    language: channel?.detected_language || data.metadata?.languages?.[0] || language,
  };
}

export async function transcribeAudio(cfg, blob, { language, filename }) {
  if (cfg.preset === "deepgram") {
    try {
      return await transcribeDeepgram(cfg, blob, language);
    } catch (e) {
      throw netHint(e, cfg);
    }
  }

  const send = async (format) => {
    const fd = new FormData();
    fd.append("file", blob, filename);
    fd.append("model", cfg.model);
    fd.append("response_format", format);
    if (format === "verbose_json") fd.append("timestamp_granularities[]", "segment");
    if (language && language !== "auto") fd.append("language", language);
    return providerFetch(cfg, "/audio/transcriptions", { method: "POST", body: fd });
  };
  try {
    let r = await send("verbose_json");
    if (r.status === 400) r = await send("json");
    if (!r.ok) throw new Error(await errText(r));
    const d = await r.json();
    const segments = (d.segments || []).map((s, i) => ({ id: i, start: s.start || 0, end: s.end || 0, text: (s.text || "").trim(), speaker: "" }));
    if (!segments.length && d.text) segments.push({ id: 0, start: 0, end: d.duration || 0, text: d.text.trim(), speaker: "" });
    return { text: d.text || segments.map((s) => s.text).join(" "), segments, language: d.language || language };
  } catch (e) {
    throw netHint(e, cfg);
  }
}

export async function chatComplete(cfg, messages, onToken) {
  let r;
  try {
    r = await providerFetch(cfg, "/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: cfg.model, messages, temperature: Number(cfg.temperature ?? 0.3), stream: true }),
    });
  } catch (e) {
    throw netHint(e, cfg);
  }
  if (!r.ok) throw new Error(await errText(r));
  if (!(r.headers.get("content-type") || "").includes("event-stream")) {
    const d = await r.json();
    const t = d.choices?.[0]?.message?.content || "";
    onToken?.(t);
    return t;
  }
  const reader = r.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  let full = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines = buf.split("\n");
    buf = lines.pop();
    for (const line of lines) {
      const l = line.trim();
      if (!l.startsWith("data:")) continue;
      const p = l.slice(5).trim();
      if (p === "[DONE]") continue;
      try {
        const delta = JSON.parse(p).choices?.[0]?.delta?.content;
        if (delta) {
          full += delta;
          onToken?.(full);
        }
      } catch {
        /* partial chunk */
      }
    }
  }
  return full;
}

export async function fetchMedia(url) {
  const r = await fetch(`${RELAY}?target=${encodeURIComponent(url)}`, { method: "POST", headers: { "X-Relay-Method": "GET" } });
  if (!r.ok) throw new Error(`Could not download media (${r.status})`);
  const blob = await r.blob();
  if (/text\/html/.test(blob.type)) throw new Error("That link is a web page, not a media file. Use a direct audio/video link (.mp3, .mp4, .m4a, .wav, .webm).");
  return blob;
}

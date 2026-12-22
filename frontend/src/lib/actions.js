import { db, uid, now, normFolder } from "./db";
import { analyzeAudio } from "./audio";
import { transcribeAudio, chatComplete } from "./providers";
import { buildDocMessages } from "./templates";
import { transcriptText } from "./format";
import { decodeMono16k, splitPoints, encodeWav, SAMPLE_RATE, SPLIT_BYTES, SPLIT_SECONDS } from "./chunking";
import { ytStart, ytPoll, toSegments, ytOembed, videoInfo, ytWatchUrl } from "./youtube";

const CREDIT_STOP = /credits are used up|plan doesn't cover|rejected/i;

// Creates one draft session per video, then transcribes them two at a time in the background.
export async function importYoutubeBatch(folderId, videoIds, cfg, onProgress) {
  const sessions = [];
  for (const vid of videoIds) {
    const s = await createSession({ folderId, title: `YouTube video ${vid}`, source: "youtube" });
    await updateSession(s.id, { youtube: videoInfo(ytWatchUrl(vid), null) });
    sessions.push({ id: s.id, vid });
  }
  const queue = [...sessions];
  return { sessions, finished: runBatch(queue, cfg, sessions.length, onProgress) };
}

async function runBatch(queue, cfg, total, onProgress) {
  let done = 0;
  let failed = 0;
  let stop = "";
  const worker = async () => {
    while (queue.length) {
      const s = queue.shift();
      const meta = await ytOembed(s.vid);
      if (meta) await updateSession(s.id, { title: meta.title, youtube: videoInfo(ytWatchUrl(s.vid), meta) });
      if (stop) {
        await updateSession(s.id, { status: "error", error: `Skipped: ${stop}` });
        failed++;
        continue;
      }
      try {
        await runYoutubeTranscription(s.id, cfg, { fresh: true });
        done++;
      } catch (e) {
        failed++;
        if (CREDIT_STOP.test(e.message)) stop = e.message;
      }
      onProgress?.({ done, failed, total });
    }
  };
  await Promise.all([worker(), worker()]);
  return { done, failed, stop };
}

const ytActive = new Set();
export const ytIsPolling = (id) => ytActive.has(id);
const JOB_TTL = 55 * 60 * 1000;

export async function runYoutubeTranscription(sessionId, cfg, { fresh = false } = {}) {
  if (ytActive.has(sessionId)) return null;
  ytActive.add(sessionId);
  try {
    const s = await db.sessions.get(sessionId);
    let jobId = !fresh && s.ytJob && Date.now() - s.ytJob.at < JOB_TTL ? s.ytJob.id : null;
    await updateSession(sessionId, { status: "transcribing", error: "", progress: "youtube" });
    let result = null;
    if (!jobId) {
      const r = await ytStart(cfg, s.youtube.url);
      if (r.jobId) {
        jobId = r.jobId;
        await updateSession(sessionId, { ytJob: { id: jobId, at: Date.now() } });
      } else result = r.result;
    }
    if (!result) result = await ytPoll(cfg, jobId);
    const segments = toSegments(result.content);
    if (!segments.length) throw new Error("No speech was found in this video.");
    const duration = s.duration || segments[segments.length - 1].end;
    await updateSession(sessionId, { status: "transcribed", segments, text: segments.map((x) => x.text).join(" "), language: result.lang || "", duration, progress: "", ytJob: null });
    return { segments };
  } catch (e) {
    await updateSession(sessionId, { status: "error", error: e.message, progress: "", ...(e.code === 404 ? { ytJob: null } : {}) });
    throw e;
  } finally {
    ytActive.delete(sessionId);
  }
}

export async function createFolder(name) {
  const n = normFolder(name);
  if (!n) throw new Error("Folder name is required");
  if (await db.folders.where("name").equals(n).first()) throw new Error(`Folder ${n} already exists`);
  const f = { id: uid(), name: n, createdAt: now() };
  await db.folders.add(f);
  return f;
}

export async function renameFolder(id, name) {
  const n = normFolder(name);
  if (!n) throw new Error("Folder name is required");
  const clash = await db.folders.where("name").equals(n).first();
  if (clash && clash.id !== id) throw new Error(`Folder ${n} already exists`);
  await db.folders.update(id, { name: n });
}

async function wipeSessions(ids) {
  await db.transaction("rw", db.sessions, db.audio, db.documents, db.messages, async () => {
    await db.sessions.bulkDelete(ids);
    await db.audio.bulkDelete(ids);
    await db.documents.where("sessionId").anyOf(ids).delete();
    await db.messages.where("sessionId").anyOf(ids).delete();
  });
}

export async function deleteFolder(id) {
  const ids = (await db.sessions.where("folderId").equals(id).toArray()).map((s) => s.id);
  await wipeSessions(ids);
  await db.documents.where("sessionId").equals(folderDocKey(id)).delete();
  await db.folders.delete(id);
}

export const folderDocKey = (folderId) => `folder:${folderId}`;
const DIRECT_LIMIT = 60000;
const DIGEST_PROMPT =
  "Condense this transcript into dense, factual notes that will later be merged with other sessions: key points, decisions, action items with owners and dates, numbers, names, definitions and notable quotes with their [mm:ss] timestamps. Keep every substantive fact and drop filler. Markdown bullets only.";
const FOLDER_SYSTEM =
  "You are Sonexa, an assistant that turns transcripts into polished, structured business documents. The material comes from several sessions in one folder: synthesise across them into ONE document, merge duplicates, note where sessions agree or differ, and cite sessions by title where useful. Output clean GitHub-flavoured Markdown only. Never invent facts.";

const hash = (str) => {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
};

export async function generateFolderDocument(folder, sessions, template, cfg, { extra, onToken, onStage, cancelled = () => false }) {
  const total = sessions.reduce((a, s) => a + transcriptText(s).length, 0);
  const parts = [];
  for (let i = 0; i < sessions.length; i++) {
    const s = sessions[i];
    const head = `### Session ${i + 1}: ${s.title} (${new Date(s.createdAt).toLocaleDateString()})`;
    if (total <= DIRECT_LIMIT) {
      parts.push(`${head}\n${transcriptText(s)}`);
      continue;
    }
    if (cancelled()) throw new Error("Folder summary cancelled");
    onStage?.(`Condensing session ${i + 1} of ${sessions.length}…`);
    const key = `${hash(transcriptText(s))}:${cfg.model}`;
    let digest = s.digest?.key === key ? s.digest.content : "";
    if (!digest) {
      digest = await chatComplete(cfg, [{ role: "system", content: DIGEST_PROMPT }, { role: "user", content: transcriptText(s).slice(0, 120000) }]);
      await updateSession(s.id, { digest: { key, content: digest } });
    }
    parts.push(`${head}\n${digest}`);
  }
  if (cancelled()) throw new Error("Folder summary cancelled");
  const material = parts.join("\n\n");
  const cut = material.length > 120000;
  onStage?.(`Writing ${template.name}…${cut ? " (very large folder: the last sessions were trimmed to fit)" : ""}`);
  const messages = [
    { role: "system", content: FOLDER_SYSTEM },
    { role: "user", content: `${template.prompt}${extra ? `\n\nAdditional instructions: ${extra}` : ""}\n\nWrite ONE combined document covering all ${sessions.length} sessions from the folder "${folder.name}".\n\n${material.slice(0, 120000)}` },
  ];
  const content = await chatComplete(cfg, messages, onToken);
  const doc = {
    id: uid(), sessionId: folderDocKey(folder.id), folderId: folder.id, scope: "folder", sourceSessionIds: sessions.map((s) => s.id),
    templateId: template.id, templateName: template.name, title: `${template.name} · ${folder.name} (${sessions.length} sessions)`, content, trimmed: cut, createdAt: now(), updatedAt: now(),
  };
  await db.documents.add(doc);
  return doc;
}

export const deleteSession = (id) => wipeSessions([id]);

export async function createSession({ folderId, title, source }) {
  const s = { id: uid(), folderId, title: title.trim() || "Untitled session", source, status: "draft", duration: 0, size: 0, segments: [], text: "", createdAt: now(), updatedAt: now() };
  await db.sessions.add(s);
  return s;
}

export const updateSession = (id, patch) => db.sessions.update(id, { ...patch, updatedAt: now() });

export async function saveAudio(sessionId, blob, name) {
  let meta = { duration: 0, peaks: null };
  try {
    meta = await analyzeAudio(blob);
  } catch {
    /* undecodable in browser; playback/transcription may still work */
  }
  await db.audio.put({ sessionId, blob, mime: blob.type, size: blob.size, name: name || "", peaks: meta.peaks });
  await updateSession(sessionId, { status: "audio", duration: meta.duration, size: blob.size, error: "", resume: null });
}

const extFor = (mime = "") => (mime.includes("mp4") ? "mp4" : mime.includes("mpeg") ? "mp3" : mime.includes("wav") ? "wav" : mime.includes("ogg") ? "ogg" : mime.includes("m4a") ? "m4a" : "webm");

const retry = async (fn) => {
  try {
    return await fn();
  } catch (e) {
    if (/^4\d\d:/.test(e.message)) throw e;
    await new Promise((r) => setTimeout(r, 2000));
    return fn();
  }
};

async function transcribeInParts(sessionId, cfg, blob, resume) {
  await updateSession(sessionId, { progress: "Preparing long recording…" });
  const data = await decodeMono16k(blob);
  const parts = splitPoints(data);
  const start = resume && resume.total === parts.length && resume.size === blob.size ? resume.done : 0;
  const segments = start ? [...((await db.sessions.get(sessionId)).segments || [])] : [];
  const joined = () => segments.map((s) => s.text).join(" ");
  for (let i = start; i < parts.length; i++) {
    const [a, b] = parts[i];
    await updateSession(sessionId, { progress: `Part ${i + 1} of ${parts.length}${start ? " (resumed)" : ""}` });
    const res = await retry(() => transcribeAudio(cfg, encodeWav(data.subarray(a, b)), { language: cfg.language, filename: `part-${i + 1}.wav` }));
    const offset = a / SAMPLE_RATE;
    res.segments.forEach((s) => segments.push({ ...s, id: segments.length, start: s.start + offset, end: s.end + offset }));
    await updateSession(sessionId, { segments: [...segments], text: joined(), resume: { done: i + 1, total: parts.length, size: blob.size } });
  }
  return { segments, text: joined(), parts: parts.length };
}

export const canResume = (s) => Boolean(s?.resume && s.resume.done > 0 && s.resume.done < s.resume.total && s.status !== "transcribing");

export async function runTranscription(sessionId, cfg, { fresh = false } = {}) {
  const audio = await db.audio.get(sessionId);
  const session = await db.sessions.get(sessionId);
  if (!audio) throw new Error("No audio attached to this session yet");
  const resume = !fresh && canResume(session) ? session.resume : null;
  await updateSession(sessionId, { status: "transcribing", error: "", progress: "", ...(resume ? {} : { resume: null }) });
  try {
    const long = audio.size > SPLIT_BYTES || (session.duration || 0) > SPLIT_SECONDS;
    const res = long
      ? await transcribeInParts(sessionId, cfg, audio.blob, resume)
      : await transcribeAudio(cfg, audio.blob, { language: cfg.language, filename: audio.name || `audio.${extFor(audio.mime)}` });
    await updateSession(sessionId, { status: "transcribed", segments: res.segments, text: res.text, language: res.language || "", progress: "", resume: null });
    return res;
  } catch (e) {
    const s = await db.sessions.get(sessionId);
    const hint = canResume({ ...s, status: "error" }) ? ` — ${s.resume.done} of ${s.resume.total} parts are saved; press Resume to continue.` : "";
    await updateSession(sessionId, { status: "error", error: e.message + hint, progress: "" });
    throw e;
  }
}

const ENHANCE_PROMPT =
  "Clean up this raw transcript into a polished, readable version. Remove filler words (um, uh, you know, like), false starts and stutters; fix punctuation, capitalisation, grammar and obvious mis-hearings; merge fragments into well-formed paragraphs; keep the [mm:ss] timestamp at the start of each paragraph; label speakers as **Speaker 1:**, **Speaker 2:** only where a change of speaker is clear (keep existing speaker names). Never summarise, shorten meaning or invent content. Output Markdown only.";

const splitText = (text, max = 12000) => {
  const out = [];
  let cur = "";
  for (const line of text.split("\n")) {
    if (cur.length + line.length > max && cur) {
      out.push(cur);
      cur = "";
    }
    cur += (cur ? "\n" : "") + line;
  }
  if (cur) out.push(cur);
  return out;
};

export async function enhanceTranscript(session, cfg, onToken) {
  const pieces = splitText(transcriptText(session, true));
  let out = "";
  for (let i = 0; i < pieces.length; i++) {
    const prefix = out ? `${out}\n\n` : "";
    const msgs = [
      { role: "system", content: ENHANCE_PROMPT },
      { role: "user", content: `Transcript part ${i + 1} of ${pieces.length}:\n\n${pieces[i]}` },
    ];
    const piece = await chatComplete(cfg, msgs, (t) => onToken?.(prefix + t));
    out = prefix + piece;
  }
  await updateSession(session.id, { enhanced: { content: out, createdAt: now(), model: cfg.model } });
  return out;
}

export async function generateDocument(session, template, cfg, { extra, onToken }) {
  const content = await chatComplete(cfg, buildDocMessages(template, transcriptText(session), extra), onToken);
  const doc = { id: uid(), sessionId: session.id, folderId: session.folderId, templateId: template.id, templateName: template.name, title: `${template.name} · ${session.title}`, content, createdAt: now(), updatedAt: now() };
  await db.documents.add(doc);
  return doc;
}

import { useCallback, useEffect, useRef, useState } from "react";

export function useRecorder() {
  const [state, setState] = useState("idle");
  const [elapsed, setElapsed] = useState(0);
  const [level, setLevel] = useState(0);
  const r = useRef({});

  const cleanup = useCallback(() => {
    const c = r.current;
    c.streams?.forEach((s) => s.getTracks().forEach((t) => t.stop()));
    c.ctx?.close().catch(() => {});
    cancelAnimationFrame(c.raf);
    clearInterval(c.timer);
    r.current = {};
    setLevel(0);
  }, []);

  useEffect(() => cleanup, [cleanup]);

  const start = useCallback(async (mode, onEnded) => {
    const streams = [];
    if (mode === "system") {
      const d = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      if (!d.getAudioTracks().length) {
        d.getTracks().forEach((t) => t.stop());
        throw new Error("No system audio was shared. Pick the Zoom/Teams window, tab or screen and tick “Share audio”.");
      }
      streams.push(d);
    }
    const mic = await navigator.mediaDevices
      .getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      .catch((e) => {
        if (mode === "mic") throw e;
        return null;
      });
    if (mic) streams.push(mic);

    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const dest = ctx.createMediaStreamDestination();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    streams.forEach((s) => {
      if (!s.getAudioTracks().length) return;
      const src = ctx.createMediaStreamSource(new MediaStream(s.getAudioTracks()));
      src.connect(dest);
      src.connect(analyser);
    });
    const mime = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((m) => window.MediaRecorder?.isTypeSupported(m)) || "";
    const rec = new MediaRecorder(dest.stream, mime ? { mimeType: mime } : undefined);
    const chunks = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    streams[0].getTracks().forEach((t) => (t.onended = () => onEnded?.()));
    rec.start(1000);

    const buf = new Uint8Array(analyser.frequencyBinCount);
    const tick = () => {
      analyser.getByteTimeDomainData(buf);
      let peak = 0;
      for (const v of buf) peak = Math.max(peak, Math.abs(v - 128));
      setLevel(Math.min(1, peak / 64));
      r.current.raf = requestAnimationFrame(tick);
    };
    setElapsed(0);
    r.current = { streams, ctx, rec, chunks, mime, paused: false };
    r.current.timer = setInterval(() => !r.current.paused && setElapsed((e) => e + 0.25), 250);
    tick();
    setState("recording");
  }, []);

  const pause = useCallback(() => {
    r.current.rec?.pause();
    r.current.paused = true;
    setState("paused");
  }, []);

  const resume = useCallback(() => {
    r.current.rec?.resume();
    r.current.paused = false;
    setState("recording");
  }, []);

  const stop = useCallback(
    () =>
      new Promise((res) => {
        const c = r.current;
        if (!c.rec) return res(null);
        c.rec.onstop = () => {
          const blob = new Blob(c.chunks, { type: (c.mime || "audio/webm").split(";")[0] });
          cleanup();
          setState("idle");
          res(blob);
        };
        c.rec.stop();
      }),
    [cleanup]
  );

  const discard = useCallback(() => {
    cleanup();
    setState("idle");
    setElapsed(0);
  }, [cleanup]);

  return { state, elapsed, level, start, pause, resume, stop, discard };
}

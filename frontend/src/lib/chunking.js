const SR = 16000;
const TARGET_SEC = 600;
const SEARCH_SEC = 20;
export const SPLIT_BYTES = 24 * 1024 * 1024;
export const SPLIT_SECONDS = 1200;

export async function decodeMono16k(blob) {
  const ctx = new OfflineAudioContext(1, SR, SR);
  const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
  const out = new Float32Array(buf.length);
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const ch = buf.getChannelData(c);
    for (let i = 0; i < ch.length; i++) out[i] += ch[i] / buf.numberOfChannels;
  }
  return out;
}

// Cut roughly every 10 minutes, nudged to the quietest 100ms frame nearby.
export function splitPoints(data) {
  const frame = SR / 10;
  const cuts = [0];
  let pos = TARGET_SEC * SR;
  while (pos < data.length - SR * 30) {
    let best = pos;
    let bestE = Infinity;
    for (let p = pos - SEARCH_SEC * SR; p < pos + SEARCH_SEC * SR; p += frame) {
      let e = 0;
      for (let i = p; i < p + frame; i += 4) e += data[i] * data[i];
      if (e < bestE) {
        bestE = e;
        best = p;
      }
    }
    cuts.push(best);
    pos = best + TARGET_SEC * SR;
  }
  cuts.push(data.length);
  return cuts.slice(0, -1).map((a, i) => [a, cuts[i + 1]]);
}

export function encodeWav(samples) {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const str = (o, s) => [...s].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)));
  str(0, "RIFF");
  v.setUint32(4, 36 + samples.length * 2, true);
  str(8, "WAVE");
  str(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, SR, true);
  v.setUint32(28, SR * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, "data");
  v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([buf], { type: "audio/wav" });
}

export const SAMPLE_RATE = SR;

export async function analyzeAudio(blob, bars = 160) {
  const ctx = new OfflineAudioContext(1, 8000, 8000);
  const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
  {
    const data = buf.getChannelData(0);
    const step = Math.max(1, Math.floor(data.length / bars));
    const peaks = [];
    for (let i = 0; i < bars; i++) {
      let max = 0;
      for (let j = i * step; j < Math.min((i + 1) * step, data.length); j += 16) max = Math.max(max, Math.abs(data[j]));
      peaks.push(max);
    }
    const top = Math.max(...peaks, 0.01);
    return { duration: buf.duration, peaks: peaks.map((p) => +(p / top).toFixed(3)) };
  }
}

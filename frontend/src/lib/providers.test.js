import { testProvider, transcribeAudio } from "./providers";

const originalFetch = global.fetch;
const cfg = {
  preset: "deepgram",
  baseUrl: "https://api.deepgram.com/v1",
  model: "nova-3",
  apiKey: " dg-test-key ",
  useRelay: false,
};

const jsonResponse = (data, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: jest.fn().mockResolvedValue(data),
  text: jest.fn().mockResolvedValue(JSON.stringify(data)),
});

beforeEach(() => {
  global.fetch = jest.fn();
});

afterEach(() => {
  if (originalFetch) global.fetch = originalFetch;
  else delete global.fetch;
});

test("validates a Deepgram key through the browser-compatible Listen endpoint", async () => {
  global.fetch.mockResolvedValue(jsonResponse({ results: { channels: [] } }));

  await expect(testProvider({ ...cfg, useRelay: true })).resolves.toEqual([]);

  const [url, init] = global.fetch.mock.calls[0];
  const requestUrl = new URL(url);
  expect(requestUrl.pathname).toBe("/v1/listen");
  expect(requestUrl.searchParams.get("model")).toBe("nova-3");
  expect(init.method).toBe("POST");
  expect(init.headers).toEqual({ "Content-Type": "audio/wav", Authorization: "Token dg-test-key" });
  expect(init.body.type).toBe("audio/wav");
  expect(init.body.size).toBe(32044);
});

test("sends audio to Deepgram and maps utterances into transcript segments", async () => {
  const blob = new Blob(["audio"], { type: "audio/wav" });
  global.fetch.mockResolvedValue(jsonResponse({
    metadata: { duration: 1.5 },
    results: {
      channels: [{
        detected_language: "en",
        alternatives: [{ transcript: "Hello there." }],
      }],
      utterances: [{ start: 0.1, end: 1.2, transcript: "Hello there.", speaker: 0 }],
    },
  }));

  const result = await transcribeAudio(cfg, blob, { language: "auto", filename: "sample.wav" });

  const [url, init] = global.fetch.mock.calls[0];
  const requestUrl = new URL(url);
  expect(requestUrl.pathname).toBe("/v1/listen");
  expect(requestUrl.searchParams.get("model")).toBe("nova-3");
  expect(requestUrl.searchParams.get("smart_format")).toBe("true");
  expect(requestUrl.searchParams.get("utterances")).toBe("true");
  expect(requestUrl.searchParams.get("detect_language")).toBe("true");
  expect(init.headers).toEqual({ "Content-Type": "audio/wav", Authorization: "Token dg-test-key" });
  expect(init.body).toBe(blob);
  expect(result).toEqual({
    text: "Hello there.",
    segments: [{ id: 0, start: 0.1, end: 1.2, text: "Hello there.", speaker: "Speaker 1" }],
    language: "en",
  });
});

test("uses a chosen language and falls back to one segment when utterances are absent", async () => {
  global.fetch.mockResolvedValue(jsonResponse({
    metadata: { duration: 2 },
    results: {
      channels: [{
        alternatives: [{
          transcript: "Hola mundo.",
          words: [{ start: 0.2 }, { end: 1.8 }],
        }],
      }],
    },
  }));

  const result = await transcribeAudio(cfg, new Blob(["audio"], { type: "audio/mpeg" }), {
    language: "es",
    filename: "sample.mp3",
  });

  const [url] = global.fetch.mock.calls[0];
  const requestUrl = new URL(url);
  expect(requestUrl.searchParams.get("language")).toBe("es");
  expect(requestUrl.searchParams.has("detect_language")).toBe(false);
  expect(result.segments).toEqual([{ id: 0, start: 0.2, end: 1.8, text: "Hola mundo.", speaker: "" }]);
});

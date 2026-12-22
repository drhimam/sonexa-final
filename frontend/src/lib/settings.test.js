import { localSettingsPayload } from "./settingsStorage";

test("local settings persistence omits provider settings while preserving ordinary preferences", () => {
  const payload = localSettingsPayload({
    chat: { apiKey: "chat-secret" },
    transcription: { apiKey: "transcription-secret" },
    youtube: { apiKey: "youtube-secret" },
    prefs: { autoGenerate: true },
  });

  expect(payload).not.toHaveProperty("chat");
  expect(payload).not.toHaveProperty("transcription");
  expect(payload).not.toHaveProperty("youtube");
  expect(payload.prefs.autoGenerate).toBe(true);
});

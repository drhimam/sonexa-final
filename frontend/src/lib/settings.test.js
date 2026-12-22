import { accountSettingsSnapshot, initialAccountSettings } from "./settings";
import { localSettingsPayload } from "./settingsStorage";

jest.mock("./AuthContext", () => ({ useAuth: () => ({}) }));
jest.mock("./providerVault", () => ({}));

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

test("account settings sync portable preferences and profile fields only", () => {
  const snapshot = accountSettingsSnapshot({
    prefs: {
      theme: "abyss",
      defaultFolderId: "local-folder-id",
      defaultTemplate: "custom-template-id",
    },
    profile: {
      name: "A User",
      email: "account@example.com",
      company: "Sonexa",
      role: "Owner",
      timezone: "UTC",
    },
  });

  expect(snapshot.preferences.theme).toBe("abyss");
  expect(snapshot.preferences.defaultTemplate).toBe("custom-template-id");
  expect(snapshot.preferences).not.toHaveProperty("defaultFolderId");
  expect(snapshot.profile.name).toBe("A User");
  expect(snapshot.profile).not.toHaveProperty("email");
});

test("initial account sync does not copy another account's local settings", () => {
  const current = {
    prefs: { theme: "abyss", defaultFolderId: "local-folder-id" },
    profile: { name: "Previous user", email: "previous@example.com" },
  };
  const firstLogin = initialAccountSettings(current, null, "account-a", "a@example.com");
  const differentAccount = initialAccountSettings(current, "account-a", "account-b", "b@example.com");

  expect(firstLogin.prefs.theme).toBe("abyss");
  expect(firstLogin.profile.name).toBe("Previous user");
  expect(differentAccount.prefs.theme).toBe("dark");
  expect(differentAccount.prefs.defaultFolderId).toBe("local-folder-id");
  expect(differentAccount.profile.name).toBe("");
  expect(differentAccount.profile.email).toBe("b@example.com");
});

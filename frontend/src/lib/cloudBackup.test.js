import { buildBackup, mergeBackupSnapshots, restoreBackup } from "./backup";
import { driveDownload, driveDownloadIfExists, driveUpload, getDriveToken, googleDriveBackupScope, stripProviderApiKeys } from "./cloud";
import { backupGoogleDrive, mergeCloudBackupSnapshots, restoreGoogleDrive } from "./cloudBackup";

jest.mock("./backup", () => ({
  buildBackup: jest.fn(),
  mergeBackupSnapshots: jest.fn(),
  restoreBackup: jest.fn(),
}));
jest.mock("./cloud", () => ({
  driveDownloadIfExists: jest.fn(),
  driveUpload: jest.fn(),
  driveDownload: jest.fn(),
  getDriveToken: jest.fn(),
  googleDriveBackupScope: jest.fn(() => "drive.file"),
  stripProviderApiKeys: jest.fn(() => "redacted-backup"),
}));

beforeEach(() => {
  jest.clearAllMocks();
  googleDriveBackupScope.mockReturnValue("drive.file");
  stripProviderApiKeys.mockReturnValue("redacted-backup");
  mergeBackupSnapshots.mockReturnValue("merged-backup");
  driveDownloadIfExists.mockResolvedValue("previous-backup");
  buildBackup.mockResolvedValue("backup-with-provider-keys");
  driveDownload.mockResolvedValue("drive-backup");
  getDriveToken.mockResolvedValue("drive-token");
  driveUpload.mockResolvedValue("drive-file-id");
});

test("Google Drive quick backup strips provider keys by default", async () => {
  const settings = {
    cloud: {
      includeAudio: false,
      includeProviderApiKeys: false,
      gdrive: { clientId: "" },
    },
  };

  await backupGoogleDrive(settings);

  expect(getDriveToken).toHaveBeenCalledWith("", "drive.file");
  expect(buildBackup).toHaveBeenCalledWith({ includeAudio: false, settings });
  expect(driveDownloadIfExists).toHaveBeenCalledWith("drive-token");
  expect(mergeBackupSnapshots).toHaveBeenCalledWith("previous-backup", "backup-with-provider-keys");
  expect(stripProviderApiKeys).toHaveBeenCalledWith("merged-backup");
  expect(driveUpload).toHaveBeenCalledWith("drive-token", "redacted-backup");
});

test("Google Drive quick backup includes provider keys only when enabled", async () => {
  const settings = {
    cloud: {
      includeAudio: true,
      includeProviderApiKeys: true,
      gdrive: { clientId: "custom-client-id" },
    },
  };

  await backupGoogleDrive(settings);

  expect(mergeBackupSnapshots).toHaveBeenCalledWith("previous-backup", "backup-with-provider-keys");
  expect(stripProviderApiKeys).not.toHaveBeenCalled();
  expect(driveUpload).toHaveBeenCalledWith("drive-token", "merged-backup");
});

test("merges cloud snapshots and strips keys after merging unless explicitly enabled", () => {
  expect(mergeCloudBackupSnapshots("old", "new", false)).toBe("redacted-backup");
  expect(mergeBackupSnapshots).toHaveBeenCalledWith("old", "new");
  expect(stripProviderApiKeys).toHaveBeenCalledWith("merged-backup");

  stripProviderApiKeys.mockClear();
  expect(mergeCloudBackupSnapshots("old", "new", true)).toBe("merged-backup");
  expect(stripProviderApiKeys).not.toHaveBeenCalled();
});

test("Google Drive restore applies backup data and preserves omitted provider keys", async () => {
  const settings = {
    cloud: { gdrive: { clientId: "drive-client" } },
    transcription: { apiKey: "existing-transcription-key", model: "old-model" },
    youtube: { apiKey: "existing-youtube-key" },
    chat: { apiKey: "existing-chat-key" },
  };
  const replace = jest.fn();
  replace.mockReturnValue(false);
  restoreBackup.mockResolvedValue({
    folders: 1,
    sessions: 2,
    documents: 3,
    messages: 4,
    templates: 5,
    audio: 6,
    settings: { transcription: { model: "restored-model" } },
  });

  const result = await restoreGoogleDrive(settings, replace);

  expect(getDriveToken).toHaveBeenCalledWith("drive-client", "drive.file");
  expect(driveDownload).toHaveBeenCalledWith("drive-token");
  expect(restoreBackup).toHaveBeenCalledWith("drive-backup");
  expect(replace).toHaveBeenCalledWith({
    ...settings,
    transcription: { apiKey: "existing-transcription-key", model: "restored-model" },
    youtube: { apiKey: "existing-youtube-key" },
    chat: { apiKey: "existing-chat-key" },
  });
  expect(result).toMatchObject({ sessions: 2, documents: 3, audio: 6, providerSettingsSkipped: false });
});

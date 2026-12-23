import { buildBackup } from "./backup";
import { driveUpload, getDriveToken, googleDriveBackupScope, stripProviderApiKeys } from "./cloud";
import { backupGoogleDrive } from "./cloudBackup";

jest.mock("./backup", () => ({ buildBackup: jest.fn() }));
jest.mock("./cloud", () => ({
  driveUpload: jest.fn(),
  getDriveToken: jest.fn(),
  googleDriveBackupScope: jest.fn(() => "drive.file"),
  stripProviderApiKeys: jest.fn(() => "redacted-backup"),
}));

beforeEach(() => {
  jest.clearAllMocks();
  googleDriveBackupScope.mockReturnValue("drive.file");
  stripProviderApiKeys.mockReturnValue("redacted-backup");
  buildBackup.mockResolvedValue("backup-with-provider-keys");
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
  expect(stripProviderApiKeys).toHaveBeenCalledWith("backup-with-provider-keys");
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

  expect(stripProviderApiKeys).not.toHaveBeenCalled();
  expect(driveUpload).toHaveBeenCalledWith("drive-token", "backup-with-provider-keys");
});

import { buildBackup, mergeBackupSnapshots, restoreBackup } from "./backup";
import * as cloud from "./cloud";

export function mergeCloudBackupSnapshots(existing, incoming, includeProviderApiKeys) {
  const merged = mergeBackupSnapshots(existing, incoming);
  return includeProviderApiKeys ? merged : cloud.stripProviderApiKeys(merged);
}

export async function backupGoogleDrive(settings) {
  const { cloud: config } = settings;
  const token = await cloud.getDriveToken(config.gdrive.clientId, cloud.googleDriveBackupScope());
  const backup = await buildBackup({ includeAudio: config.includeAudio, settings });
  const existing = await cloud.driveDownloadIfExists(token);
  const upload = mergeCloudBackupSnapshots(existing, backup, config.includeProviderApiKeys);
  await cloud.driveUpload(token, upload);
  return new Date().toISOString();
}

export async function restoreCloudBackup(text, settings, replace) {
  const result = await restoreBackup(text);
  let providerSettingsSkipped = false;
  if (result.settings) {
    const restoredSettings = { ...settings, ...result.settings };
    ["transcription", "youtube", "chat"].forEach((provider) => {
      const incoming = result.settings[provider] || {};
      restoredSettings[provider] = { ...settings[provider], ...incoming };
      if (!Object.prototype.hasOwnProperty.call(incoming, "apiKey")) {
        restoredSettings[provider].apiKey = settings[provider].apiKey;
      }
    });
    providerSettingsSkipped = replace(restoredSettings);
  }
  return { ...result, providerSettingsSkipped };
}

export async function restoreGoogleDrive(settings, replace) {
  const token = await cloud.getDriveToken(settings.cloud.gdrive.clientId, cloud.googleDriveBackupScope());
  const backup = await cloud.driveDownload(token);
  return restoreCloudBackup(backup, settings, replace);
}

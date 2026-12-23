import { buildBackup } from "./backup";
import * as cloud from "./cloud";

export async function backupGoogleDrive(settings) {
  const { cloud: config } = settings;
  const token = await cloud.getDriveToken(config.gdrive.clientId, cloud.googleDriveBackupScope());
  const backup = await buildBackup({ includeAudio: config.includeAudio, settings });
  const upload = config.includeProviderApiKeys ? backup : cloud.stripProviderApiKeys(backup);
  await cloud.driveUpload(token, upload);
  return new Date().toISOString();
}

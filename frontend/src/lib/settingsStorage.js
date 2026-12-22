export const PROVIDER_SETTING_KEYS = ["transcription", "youtube", "chat"];

export function localSettingsPayload(value) {
  const local = { ...value };
  PROVIDER_SETTING_KEYS.forEach((key) => delete local[key]);
  return local;
}

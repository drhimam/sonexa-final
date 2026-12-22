CREATE TABLE IF NOT EXISTS account_settings (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  preferences_json TEXT NOT NULL,
  profile_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

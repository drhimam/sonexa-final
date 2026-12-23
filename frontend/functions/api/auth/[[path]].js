const SESSION_COOKIE = "__Host-sonexa_session";
const SESSION_TTL = 7 * 24 * 60 * 60 * 1000;
const VERIFY_TTL = 24 * 60 * 60 * 1000;
const RESET_TTL = 60 * 60 * 1000;
const EMAIL_COOLDOWN = 60 * 1000;
const LOGIN_WINDOW = 15 * 60 * 1000;
const LOGIN_LOCK = 15 * 60 * 1000;
const LOGIN_LIMIT = 10;
const PASSWORD_ITERATIONS = 310000;
const PBKDF2_MAX_ITERATIONS = 100000;
const DUMMY_SALT = "a5e69d5ce67e462cbb709a3f12a638ad";
const encoder = new TextEncoder();

const json = (data, status = 200, extraHeaders = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "referrer-policy": "no-referrer",
      ...extraHeaders,
    },
  });

const error = (message, status = 400, code) => json({ error: message, ...(code ? { code } : {}) }, status);

function bytesToHex(bytes) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function hexToBytes(hex) {
  return Uint8Array.from(hex.match(/.{2}/g) || [], (byte) => parseInt(byte, 16));
}

function randomToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = "";
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function sha256(value) {
  return bytesToHex(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value))));
}

async function hashPassword(password, saltHex, iterations = PASSWORD_ITERATIONS) {
  if (!Number.isSafeInteger(iterations) || iterations < 1) throw new Error("Invalid password hash iteration count");
  const salt = hexToBytes(saltHex);
  let input = encoder.encode(password);
  let remaining = iterations;
  let stage = 0;
  while (remaining > 0) {
    const stageSalt = new Uint8Array(salt.length + 4);
    stageSalt.set(salt);
    new DataView(stageSalt.buffer).setUint32(salt.length, stage);
    const key = await crypto.subtle.importKey("raw", input, "PBKDF2", false, ["deriveBits"]);
    const stageIterations = Math.min(PBKDF2_MAX_ITERATIONS, remaining);
    const bits = await crypto.subtle.deriveBits(
      { name: "PBKDF2", salt: stageSalt, iterations: stageIterations, hash: "SHA-256" },
      key,
      256,
    );
    input = new Uint8Array(bits);
    remaining -= stageIterations;
    stage += 1;
  }
  return bytesToHex(input);
}

function equalSecret(left, right) {
  if (left.length !== right.length) return false;
  let mismatch = 0;
  for (let i = 0; i < left.length; i++) mismatch |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return mismatch === 0;
}

function parseCookie(request) {
  const cookies = request.headers.get("cookie") || "";
  const cookie = cookies.split(";").map((value) => value.trim()).find((value) => value.startsWith(`${SESSION_COOKIE}=`));
  return cookie ? cookie.slice(SESSION_COOKIE.length + 1) : "";
}

function sessionCookie(token, maxAge = SESSION_TTL / 1000) {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

function sameOrigin(request) {
  const origin = request.headers.get("origin");
  return origin === new URL(request.url).origin;
}

async function readBody(request) {
  try {
    const body = await request.json();
    return body && typeof body === "object" && !Array.isArray(body) ? body : null;
  } catch {
    return null;
  }
}

function validEmail(email) {
  return typeof email === "string" && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function validPassword(password) {
  return typeof password === "string" && password.length >= 12 && password.length <= 128;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[char]);
}

function emailConfigured(env) {
  return Boolean(env.ZEPTOMAIL_API_KEY && env.ZEPTOMAIL_FROM_ADDRESS);
}

async function sendEmail(env, { to, name, subject, html }) {
  if (!emailConfigured(env)) throw new Error("Email delivery is not configured");
  const response = await fetch(env.ZEPTOMAIL_API_URL || "https://cpaas.zohocloud.ca/v1.1/email", {
    method: "POST",
    headers: {
      Authorization: `Zoho-enczapikey ${env.ZEPTOMAIL_API_KEY}`,
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: { address: env.ZEPTOMAIL_FROM_ADDRESS },
      to: [{ email_address: { address: to, name } }],
      subject,
      htmlbody: html,
    }),
  });
  if (!response.ok) {
    const responseText = await response.text();
    let providerError = "";
    try {
      const responseData = JSON.parse(responseText);
      const details = responseData.error && typeof responseData.error === "object"
        ? responseData.error
        : responseData;
      const code = typeof details.code === "string" ? details.code : "";
      const message = typeof details.message === "string"
        ? details.message.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]").slice(0, 160)
        : "";
      providerError = [code, message].filter(Boolean).join(": ");
    } catch {
      providerError = "Unparseable provider response";
    }
    console.error(
      "ZeptoMail rejected account email",
      response.status,
      response.headers.get("content-type") || "unknown content type",
      providerError,
    );
    throw new Error(`Email provider rejected the message (${response.status})`);
  }
}

async function recordActivity(env, userId, eventType) {
  await env.DB.prepare("INSERT INTO auth_activity (user_id, event_type, created_at) VALUES (?, ?, ?)")
    .bind(userId, eventType, Date.now())
    .run();
}

async function emailIsLimited(env, email, purpose, now) {
  const emailHash = await sha256(`${purpose}:${email}`);
  const existing = await env.DB.prepare(
    "SELECT sent_at FROM email_send_limits WHERE email_hash = ? AND purpose = ?",
  ).bind(emailHash, purpose).first();
  if (existing && now - existing.sent_at < EMAIL_COOLDOWN) return true;
  await env.DB.prepare(
    "INSERT INTO email_send_limits (email_hash, purpose, sent_at) VALUES (?, ?, ?) " +
    "ON CONFLICT(email_hash, purpose) DO UPDATE SET sent_at = excluded.sent_at",
  ).bind(emailHash, purpose, now).run();
  return false;
}

async function loginIsLimited(env, email, now) {
  const emailHash = await sha256(`login:${email}`);
  const row = await env.DB.prepare(
    "SELECT attempts, window_started_at, locked_until FROM login_limits WHERE email_hash = ?",
  ).bind(emailHash).first();
  if (row?.locked_until > now) return true;
  if (!row || now - row.window_started_at >= LOGIN_WINDOW) {
    await env.DB.prepare(
      "INSERT INTO login_limits (email_hash, attempts, window_started_at, locked_until) VALUES (?, 0, ?, NULL) " +
      "ON CONFLICT(email_hash) DO UPDATE SET attempts = 0, window_started_at = excluded.window_started_at, locked_until = NULL",
    ).bind(emailHash, now).run();
  }
  return false;
}

async function recordFailedLogin(env, email, now) {
  const emailHash = await sha256(`login:${email}`);
  const row = await env.DB.prepare(
    "SELECT attempts, window_started_at FROM login_limits WHERE email_hash = ?",
  ).bind(emailHash).first();
  const attempts = row && now - row.window_started_at < LOGIN_WINDOW ? row.attempts + 1 : 1;
  const windowStartedAt = attempts === 1 ? now : row.window_started_at;
  const lockedUntil = attempts >= LOGIN_LIMIT ? now + LOGIN_LOCK : null;
  await env.DB.prepare(
    "INSERT INTO login_limits (email_hash, attempts, window_started_at, locked_until) VALUES (?, ?, ?, ?) " +
    "ON CONFLICT(email_hash) DO UPDATE SET attempts = excluded.attempts, window_started_at = excluded.window_started_at, locked_until = excluded.locked_until",
  ).bind(emailHash, attempts, windowStartedAt, lockedUntil).run();
}

async function clearLoginLimit(env, email) {
  const emailHash = await sha256(`login:${email}`);
  await env.DB.prepare("DELETE FROM login_limits WHERE email_hash = ?").bind(emailHash).run();
}

async function createEmailToken(env, user, purpose, now) {
  const token = randomToken();
  const ttl = purpose === "verify" ? VERIFY_TTL : RESET_TTL;
  await env.DB.prepare("DELETE FROM email_tokens WHERE user_id = ? AND purpose = ?")
    .bind(user.id, purpose)
    .run();
  await env.DB.prepare(
    "INSERT INTO email_tokens (token_hash, user_id, purpose, created_at, expires_at) VALUES (?, ?, ?, ?, ?)",
  ).bind(await sha256(token), user.id, purpose, now, now + ttl).run();
  return token;
}

function actionUrl(env, path, token) {
  const origin = env.APP_ORIGIN || "https://sonexa.app";
  return `${origin}${path}?token=${encodeURIComponent(token)}`;
}

async function sendActionEmail(env, user, purpose, token) {
  const verify = purpose === "verify";
  const path = verify ? "/verify-email" : "/reset-password";
  const link = actionUrl(env, path, token);
  const greeting = escapeHtml(user.display_name);
  const action = verify ? "verify your email address" : "reset your password";
  const subject = verify ? "Verify your Sonexa account" : "Reset your Sonexa password";
  const html = `<p>Hello ${greeting},</p><p><a href="${link}">Click here to ${action}</a>.</p><p>This link expires in ${verify ? "24 hours" : "1 hour"}. If you did not request this, you can ignore this email.</p>`;
  await sendEmail(env, { to: user.email, name: user.display_name, subject, html });
}

async function issueActionEmail(env, user, purpose) {
  const now = Date.now();
  if (await emailIsLimited(env, user.email, purpose, now)) return false;
  const token = await createEmailToken(env, user, purpose, now);
  try {
    await sendActionEmail(env, user, purpose, token);
    return true;
  } catch (cause) {
    console.error(
      "Account email delivery failed",
      cause instanceof Error ? `${cause.name}: ${cause.message}` : "UnknownError",
    );
    const emailHash = await sha256(`${purpose}:${user.email}`);
    await env.DB.batch([
      env.DB.prepare("DELETE FROM email_tokens WHERE token_hash = ?").bind(await sha256(token)),
      env.DB.prepare("DELETE FROM email_send_limits WHERE email_hash = ? AND purpose = ?").bind(emailHash, purpose),
    ]);
    throw new Error("Email delivery failed. Please try again later.");
  }
}

async function getUserBySession(request, env) {
  const token = parseCookie(request);
  if (!token) return null;
  const tokenHash = await sha256(token);
  const now = Date.now();
  const result = await env.DB.prepare(
    "SELECT u.id, u.email, u.display_name, u.email_verified_at, s.expires_at " +
    "FROM auth_sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?",
  ).bind(tokenHash).first();
  if (!result) return null;
  if (result.expires_at <= now || !result.email_verified_at) {
    await env.DB.prepare("DELETE FROM auth_sessions WHERE token_hash = ?").bind(tokenHash).run();
    return null;
  }
  return { ...result, tokenHash };
}

async function signup(request, env) {
  const body = await readBody(request);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const password = body?.password;
  if (!validEmail(email)) return error("Enter a valid email address.");
  if (!name || name.length > 100) return error("Enter a name between 1 and 100 characters.");
  if (!validPassword(password)) return error("Password must be 12 to 128 characters.");
  if (!emailConfigured(env)) return error("Email verification is temporarily unavailable. Please try again later.", 503);

  const existing = await env.DB.prepare("SELECT id FROM users WHERE email = ?").bind(email).first();
  if (existing) return json({ message: "If you can register with this address, a verification email will be sent." }, 202);

  const now = Date.now();
  const id = crypto.randomUUID();
  const salt = bytesToHex(crypto.getRandomValues(new Uint8Array(16)));
  const passwordHash = await hashPassword(password, salt);
  try {
    await env.DB.prepare(
      "INSERT INTO users (id, email, display_name, password_hash, password_salt, password_iterations, created_at, updated_at) " +
      "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    ).bind(id, email, name, passwordHash, salt, PASSWORD_ITERATIONS, now, now).run();
  } catch (cause) {
    const duplicate = await env.DB.prepare("SELECT id FROM users WHERE email = ?").bind(email).first();
    if (duplicate) return json({ message: "If you can register with this address, a verification email will be sent." }, 202);
    throw cause;
  }
  await recordActivity(env, id, "signup");
  try {
    await issueActionEmail(env, { id, email, display_name: name }, "verify");
  } catch {
    return error("We could not send the verification email. Please try again later.", 503);
  }
  return json({ message: "If you can register with this address, a verification email will be sent." }, 202);
}

async function verifyEmail(request, env) {
  const body = await readBody(request);
  const token = typeof body?.token === "string" ? body.token : "";
  if (!token || token.length > 128) return error("This verification link is invalid or expired.", 400, "invalid_token");
  const now = Date.now();
  const tokenHash = await sha256(token);
  const tokenRow = await env.DB.prepare(
    "UPDATE email_tokens SET used_at = ? WHERE token_hash = ? AND purpose = 'verify' AND used_at IS NULL AND expires_at > ? RETURNING user_id",
  ).bind(now, tokenHash, now).first();
  if (!tokenRow) return error("This verification link is invalid or expired.", 400, "invalid_token");
  await env.DB.prepare("UPDATE users SET email_verified_at = ?, updated_at = ? WHERE id = ?")
    .bind(now, now, tokenRow.user_id).run();
  await recordActivity(env, tokenRow.user_id, "email_verified");
  return json({ message: "Email verified. You can now sign in." });
}

async function resendVerification(request, env) {
  const body = await readBody(request);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!validEmail(email)) return error("Enter a valid email address.");
  if (!emailConfigured(env)) return error("Email verification is temporarily unavailable. Please try again later.", 503);
  const user = await env.DB.prepare(
    "SELECT id, email, display_name, email_verified_at FROM users WHERE email = ?",
  ).bind(email).first();
  if (user && !user.email_verified_at) {
    try {
      await issueActionEmail(env, user, "verify");
    } catch {
      return error("We could not send the verification email. Please try again later.", 503);
    }
  }
  return json({ message: "If this account needs verification, a new email will be sent." });
}

async function signIn(request, env) {
  const body = await readBody(request);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = body?.password;
  if (!validEmail(email) || typeof password !== "string" || password.length > 128) {
    return error("Email or password is incorrect.", 401, "invalid_credentials");
  }
  const now = Date.now();
  if (await loginIsLimited(env, email, now)) return error("Too many sign-in attempts. Try again later.", 429, "login_limited");
  const user = await env.DB.prepare(
    "SELECT id, email, display_name, password_hash, password_salt, password_iterations, email_verified_at " +
    "FROM users WHERE email = ?",
  ).bind(email).first();
  const candidate = await hashPassword(password, user?.password_salt || DUMMY_SALT, user?.password_iterations || PASSWORD_ITERATIONS);
  if (!user || !equalSecret(candidate, user.password_hash)) {
    await recordFailedLogin(env, email, now);
    return error("Email or password is incorrect.", 401, "invalid_credentials");
  }
  if (!user.email_verified_at) return error("Verify your email before signing in.", 403, "email_not_verified");

  const token = randomToken();
  await clearLoginLimit(env, email);
  await env.DB.prepare("DELETE FROM auth_sessions WHERE user_id = ? AND expires_at <= ?").bind(user.id, now).run();
  await env.DB.prepare("INSERT INTO auth_sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)")
    .bind(await sha256(token), user.id, now, now + SESSION_TTL).run();
  await recordActivity(env, user.id, "login");
  return json(
    { user: { id: user.id, email: user.email, name: user.display_name } },
    200,
    { "set-cookie": sessionCookie(token) },
  );
}

async function forgotPassword(request, env) {
  const body = await readBody(request);
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!validEmail(email)) return error("Enter a valid email address.");
  if (!emailConfigured(env)) return error("Password reset is temporarily unavailable. Please try again later.", 503);
  const user = await env.DB.prepare(
    "SELECT id, email, display_name, email_verified_at FROM users WHERE email = ?",
  ).bind(email).first();
  if (user?.email_verified_at) {
    try {
      await issueActionEmail(env, user, "reset");
      await recordActivity(env, user.id, "password_reset_requested");
    } catch {
      return error("We could not send the reset email. Please try again later.", 503);
    }
  }
  return json({ message: "If a verified account exists for that address, a reset link will be sent." });
}

async function resetPassword(request, env) {
  const body = await readBody(request);
  const token = typeof body?.token === "string" ? body.token : "";
  const password = body?.password;
  if (!validPassword(password)) return error("Password must be 12 to 128 characters.");
  if (!token || token.length > 128) return error("This reset link is invalid or expired.", 400, "invalid_token");
  const now = Date.now();
  const tokenHash = await sha256(token);
  const tokenRow = await env.DB.prepare(
    "UPDATE email_tokens SET used_at = ? WHERE token_hash = ? AND purpose = 'reset' AND used_at IS NULL AND expires_at > ? RETURNING user_id",
  ).bind(now, tokenHash, now).first();
  if (!tokenRow) return error("This reset link is invalid or expired.", 400, "invalid_token");
  const salt = bytesToHex(crypto.getRandomValues(new Uint8Array(16)));
  const passwordHash = await hashPassword(password, salt);
  await env.DB.prepare(
    "UPDATE users SET password_hash = ?, password_salt = ?, password_iterations = ?, updated_at = ? WHERE id = ?",
  ).bind(passwordHash, salt, PASSWORD_ITERATIONS, now, tokenRow.user_id).run();
  await env.DB.prepare("DELETE FROM auth_sessions WHERE user_id = ?").bind(tokenRow.user_id).run();
  await recordActivity(env, tokenRow.user_id, "password_reset_completed");
  return json({ message: "Password updated. You can now sign in." });
}

async function currentUser(request, env) {
  const user = await getUserBySession(request, env);
  if (!user) return error("Sign in to continue.", 401, "not_signed_in");
  return json({ user: { id: user.id, email: user.email, name: user.display_name } });
}

async function readProviderVault(request, env) {
  const user = await getUserBySession(request, env);
  if (!user) return error("Sign in to continue.", 401, "not_signed_in");
  const vault = await env.DB.prepare(
    "SELECT version, salt, iv, ciphertext, updated_at FROM provider_vaults WHERE user_id = ?",
  ).bind(user.id).first();
  return json({
    vault: vault ? {
      version: vault.version,
      salt: vault.salt,
      iv: vault.iv,
      ciphertext: vault.ciphertext,
      updatedAt: vault.updated_at,
    } : null,
  });
}

async function writeProviderVault(request, env) {
  const user = await getUserBySession(request, env);
  if (!user) return error("Sign in to continue.", 401, "not_signed_in");
  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > 160000) return error("The encrypted provider settings are too large.", 413);
  const body = await readBody(request);
  const validBase64 = (value, length, maximum = length) =>
    typeof value === "string" && value.length >= length && value.length <= maximum &&
    /^[A-Za-z0-9+/]+={0,2}$/.test(value);
  if (
    body?.version !== 1 ||
    !validBase64(body.salt, 24, 24) ||
    !validBase64(body.iv, 16, 16) ||
    !validBase64(body.ciphertext, 24, 131072)
  ) {
    return error("The encrypted provider settings are invalid.");
  }
  const now = Date.now();
  await env.DB.prepare(
    "INSERT INTO provider_vaults (user_id, version, salt, iv, ciphertext, created_at, updated_at) " +
    "VALUES (?, 1, ?, ?, ?, ?, ?) " +
    "ON CONFLICT(user_id) DO UPDATE SET version = excluded.version, salt = excluded.salt, " +
    "iv = excluded.iv, ciphertext = excluded.ciphertext, updated_at = excluded.updated_at",
  ).bind(user.id, body.salt, body.iv, body.ciphertext, now, now).run();
  return json({ saved: true });
}

async function deleteProviderVault(request, env) {
  const user = await getUserBySession(request, env);
  if (!user) return error("Sign in to continue.", 401, "not_signed_in");
  await env.DB.prepare("DELETE FROM provider_vaults WHERE user_id = ?").bind(user.id).run();
  return json({ deleted: true });
}

async function readAccountSettings(request, env) {
  const user = await getUserBySession(request, env);
  if (!user) return error("Sign in to continue.", 401, "not_signed_in");
  const row = await env.DB.prepare(
    "SELECT preferences_json, profile_json, cloud_json FROM account_settings WHERE user_id = ?",
  ).bind(user.id).first();
  return json({
    settings: row ? {
      preferences: JSON.parse(row.preferences_json),
      profile: { ...JSON.parse(row.profile_json), email: user.email },
      cloud: JSON.parse(row.cloud_json || "{}"),
    } : null,
    user: { id: user.id, name: user.display_name, email: user.email },
  });
}

async function writeAccountSettings(request, env) {
  const user = await getUserBySession(request, env);
  if (!user) return error("Sign in to continue.", 401, "not_signed_in");
  const body = await readBody(request);
  const preferences = body?.preferences;
  const profile = body?.profile;
  const cloud = body?.cloud;
  const validTheme = ["dark", "light", "abyss"].includes(preferences?.theme);
  const validPlaybackRate = [0.75, 1, 1.25, 1.5, 2].includes(preferences?.playbackRate);
  if (
    !preferences || typeof preferences !== "object" || Array.isArray(preferences) ||
    typeof preferences.autoTranscribe !== "boolean" ||
    typeof preferences.autoGenerate !== "boolean" ||
    typeof preferences.defaultTemplate !== "string" || preferences.defaultTemplate.length > 120 ||
    !validPlaybackRate ||
    typeof preferences.confirmDelete !== "boolean" ||
    typeof preferences.showTimestamps !== "boolean" ||
    typeof preferences.autoScroll !== "boolean" ||
    !validTheme
  ) {
    return error("The account preferences are invalid.");
  }
  const validProfileField = (value, maximum) => typeof value === "string" && value.length <= maximum;
  if (
    !profile || typeof profile !== "object" || Array.isArray(profile) ||
    !validProfileField(profile.name, 100) ||
    !validProfileField(profile.company, 120) ||
    !validProfileField(profile.role, 120) ||
    !validProfileField(profile.timezone, 100)
  ) {
    return error("The account profile is invalid.");
  }
  const validCloudTimestamp = (value) =>
    value === null || (typeof value === "string" && value.length <= 50 && Number.isFinite(Date.parse(value)));
  const validCloudProvider = (value, fields) =>
    value && typeof value === "object" && !Array.isArray(value) &&
    fields.every(([field, type, maximum]) =>
      type === "boolean" ? typeof value[field] === "boolean" :
        value[field] === null ? type === "timestamp" :
          type === "timestamp" ? validCloudTimestamp(value[field]) :
            typeof value[field] === "string" && value[field].length <= maximum);
  if (cloud !== undefined && (
    !cloud || typeof cloud !== "object" || Array.isArray(cloud) ||
    typeof cloud.includeAudio !== "boolean" ||
    typeof cloud.includeProviderApiKeys !== "boolean" ||
    !validCloudProvider(cloud.gdrive, [["enabled", "boolean"], ["clientId", "string", 512], ["lastSync", "timestamp"]]) ||
    !validCloudProvider(cloud.onedrive, [["enabled", "boolean"], ["clientId", "string", 128], ["account", "string", 254], ["lastSync", "timestamp"]]) ||
    !validCloudProvider(cloud.webdav, [["url", "string", 2048], ["username", "string", 254], ["direct", "boolean"], ["lastSync", "timestamp"]])
  )) {
    return error("The cloud storage settings are invalid.");
  }
  const savedPreferences = {
    autoTranscribe: preferences.autoTranscribe,
    autoGenerate: preferences.autoGenerate,
    defaultTemplate: preferences.defaultTemplate,
    playbackRate: preferences.playbackRate,
    confirmDelete: preferences.confirmDelete,
    showTimestamps: preferences.showTimestamps,
    autoScroll: preferences.autoScroll,
    theme: preferences.theme,
  };
  const savedProfile = {
    name: profile.name.trim(),
    company: profile.company.trim(),
    role: profile.role.trim(),
    timezone: profile.timezone.trim(),
  };
  const now = Date.now();
  const savedCloud = cloud === undefined ? null : {
    includeAudio: cloud.includeAudio,
    includeProviderApiKeys: cloud.includeProviderApiKeys,
    gdrive: {
      enabled: cloud.gdrive.enabled,
      clientId: cloud.gdrive.clientId.trim(),
      lastSync: cloud.gdrive.lastSync,
    },
    onedrive: {
      enabled: cloud.onedrive.enabled,
      clientId: cloud.onedrive.clientId.trim(),
      account: cloud.onedrive.account.trim(),
      lastSync: cloud.onedrive.lastSync,
    },
    webdav: {
      url: cloud.webdav.url.trim(),
      username: cloud.webdav.username.trim(),
      direct: cloud.webdav.direct,
      lastSync: cloud.webdav.lastSync,
    },
  };
  await env.DB.prepare(
    "INSERT INTO account_settings (user_id, preferences_json, profile_json, cloud_json, updated_at) VALUES (?, ?, ?, ?, ?) " +
    "ON CONFLICT(user_id) DO UPDATE SET preferences_json = excluded.preferences_json, " +
    "profile_json = excluded.profile_json, cloud_json = COALESCE(?, account_settings.cloud_json), updated_at = excluded.updated_at",
  ).bind(
    user.id,
    JSON.stringify(savedPreferences),
    JSON.stringify(savedProfile),
    JSON.stringify(savedCloud || {}),
    now,
    savedCloud ? JSON.stringify(savedCloud) : null,
  ).run();
  return json({
    settings: {
      preferences: savedPreferences,
      profile: { ...savedProfile, email: user.email },
      cloud: savedCloud || {},
    },
  });
}

async function signOut(request, env) {
  const user = await getUserBySession(request, env);
  if (user) {
    await env.DB.prepare("DELETE FROM auth_sessions WHERE token_hash = ?").bind(user.tokenHash).run();
    await recordActivity(env, user.id, "logout");
  }
  return json({ message: "Signed out." }, 200, { "set-cookie": sessionCookie("", 0) });
}

export async function onRequest({ request, env }) {
  if (!env.DB) return error("Account storage is unavailable.", 503);
  const method = request.method.toUpperCase();
  if (method !== "GET" && !sameOrigin(request)) return error("Cross-origin request rejected.", 403);
  const route = new URL(request.url).pathname.replace(/\/+$/, "");
  try {
    if (route === "/api/auth/provider-vault") {
      if (method === "GET") return await readProviderVault(request, env);
      if (method === "PUT") return await writeProviderVault(request, env);
      if (method === "DELETE") return await deleteProviderVault(request, env);
      return error("Method not allowed.", 405);
    }
    if (route === "/api/auth/settings") {
      if (method === "GET") return await readAccountSettings(request, env);
      if (method === "PUT") return await writeAccountSettings(request, env);
      return error("Method not allowed.", 405);
    }
    if (method === "GET" && route === "/api/auth/me") return await currentUser(request, env);
    if (method !== "POST") return error("Method not allowed.", 405);
    if (route === "/api/auth/signup") return await signup(request, env);
    if (route === "/api/auth/signin") return await signIn(request, env);
    if (route === "/api/auth/signout") return await signOut(request, env);
    if (route === "/api/auth/verify-email") return await verifyEmail(request, env);
    if (route === "/api/auth/resend-verification") return await resendVerification(request, env);
    if (route === "/api/auth/forgot-password") return await forgotPassword(request, env);
    if (route === "/api/auth/reset-password") return await resetPassword(request, env);
    return error("Not found.", 404);
  } catch (cause) {
    console.error(
      "Auth API request failed",
      route,
      cause instanceof Error ? `${cause.name}: ${cause.message}` : "UnknownError",
    );
    return error("The request could not be completed. Please try again.", 500);
  }
}

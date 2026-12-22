const encoder = new TextEncoder();
const decoder = new TextDecoder();
const ITERATIONS = 310000;
const AAD = encoder.encode("sonexa-provider-vault:v1");

function toBase64(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(value) {
  const binary = atob(value);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

export async function deriveAccountPasswordRoot(password, email) {
  const material = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const identitySalt = encoder.encode(`sonexa-provider-vault:account:v1:${email.trim().toLowerCase()}`);
  return new Uint8Array(await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: identitySalt, iterations: ITERATIONS, hash: "SHA-256" },
    material,
    256,
  ));
}

async function deriveVaultKey(passwordRoot, pin, salt) {
  const material = await crypto.subtle.importKey(
    "raw",
    encoder.encode(`${toBase64(passwordRoot)}:${pin}`),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: ITERATIONS, hash: "SHA-256" },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function encryptWithVaultKey(value, key, encodedSalt) {
  const salt = fromBase64(encodedSalt);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: AAD },
    key,
    encoder.encode(JSON.stringify(value)),
  );
  return {
    version: 1,
    salt: toBase64(salt),
    iv: toBase64(iv),
    ciphertext: toBase64(new Uint8Array(encrypted)),
  };
}

export async function encryptProviderVault(value, passwordRoot, pin, existingSalt) {
  const salt = existingSalt ? fromBase64(existingSalt) : crypto.getRandomValues(new Uint8Array(16));
  const key = await deriveVaultKey(passwordRoot, pin, salt);
  return {
    key,
    record: await encryptWithVaultKey(value, key, toBase64(salt)),
  };
}

export async function decryptProviderVault(record, passwordRoot, pin) {
  try {
    const key = await deriveVaultKey(passwordRoot, pin, fromBase64(record.salt));
    const plaintext = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: fromBase64(record.iv), additionalData: AAD },
      key,
      fromBase64(record.ciphertext),
    );
    return { key, value: JSON.parse(decoder.decode(plaintext)) };
  } catch {
    throw new Error("The account password or PIN is incorrect, or the encrypted vault is damaged.");
  }
}

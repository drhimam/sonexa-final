import { webcrypto } from "crypto";
import { TextDecoder, TextEncoder } from "util";

Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });
Object.defineProperty(globalThis, "TextEncoder", { value: TextEncoder, configurable: true });
Object.defineProperty(globalThis, "TextDecoder", { value: TextDecoder, configurable: true });

const { decryptProviderVault, deriveAccountPasswordRoot, encryptProviderVault } = require("./providerVault");

describe("provider settings vault crypto", () => {
  let passwordRoot;

  beforeAll(async () => {
    passwordRoot = await deriveAccountPasswordRoot("correct horse battery staple", "user@example.com");
  });

  test("encrypts and decrypts provider settings without storing plaintext", async () => {
    const providers = { chat: { apiKey: "secret-key", model: "example-model" } };
    const { record } = await encryptProviderVault(providers, passwordRoot, "4821");

    expect(record.ciphertext).not.toContain("secret-key");
    await expect(decryptProviderVault(record, passwordRoot, "4821")).resolves.toMatchObject({ value: providers });
  });

  test("rejects a wrong PIN", async () => {
    const { record } = await encryptProviderVault({ youtube: { apiKey: "secret" } }, passwordRoot, "4821");

    await expect(decryptProviderVault(record, passwordRoot, "4822")).rejects.toThrow(/password or PIN is incorrect/);
  });
});

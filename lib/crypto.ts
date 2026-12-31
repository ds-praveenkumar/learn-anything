import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

function secretKey(): Buffer {
  const raw = process.env.SETTINGS_SECRET;
  if (!raw) throw new Error("SETTINGS_SECRET is not configured.");
  const key = Buffer.from(raw.trim(), "hex");
  if (key.length !== 32) {
    throw new Error("SETTINGS_SECRET must be a 64-character hex string.");
  }
  return key;
}

/** AES-256-GCM encryption for provider API keys stored at rest. */
export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", secretKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("base64url")}:${tag.toString("base64url")}:${encrypted.toString("base64url")}`;
}

export function decryptSecret(payload: string): string | null {
  try {
    const [version, ivB64, tagB64, dataB64] = payload.split(":");
    if (version !== "v1" || !ivB64 || !tagB64 || !dataB64) return null;
    const decipher = createDecipheriv(
      "aes-256-gcm",
      secretKey(),
      Buffer.from(ivB64, "base64url")
    );
    decipher.setAuthTag(Buffer.from(tagB64, "base64url"));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataB64, "base64url")),
      decipher.final(),
    ]);
    return decrypted.toString("utf8");
  } catch {
    return null;
  }
}

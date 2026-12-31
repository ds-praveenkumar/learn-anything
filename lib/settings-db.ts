import { decryptSecret, encryptSecret } from "./crypto";
import { db } from "./db";
import { isProviderId, PROVIDERS } from "./providers";
import type { ProviderId, UserSettings } from "./types";

export class SettingsError extends Error {}

export interface ResolvedTutorConfig {
  provider: ProviderId;
  model: string;
  apiKey: string;
}

interface SettingsRow {
  provider: string;
  model: string;
  api_key_ciphertext: string | null;
}

function mapSettings(row: SettingsRow | undefined): UserSettings {
  if (!row) {
    return { provider: "openai", model: PROVIDERS.openai.model, hasKey: false };
  }
  const provider = isProviderId(row.provider) ? row.provider : "openai";
  return {
    provider,
    model: row.model?.trim() || PROVIDERS[provider].model,
    hasKey: Boolean(row.api_key_ciphertext),
  };
}

export async function getUserSettings(userId: string): Promise<UserSettings> {
  const q = db();
  const rows = await q`
    SELECT provider, model, api_key_ciphertext
    FROM user_settings
    WHERE user_id = ${userId}
    LIMIT 1
  `;
  return mapSettings(rows[0] as SettingsRow | undefined);
}

export async function saveUserSettings(
  userId: string,
  input: { provider: ProviderId; model: string; apiKey?: string }
): Promise<UserSettings> {
  const q = db();
  const rows = await q`
    SELECT provider, model, api_key_ciphertext
    FROM user_settings
    WHERE user_id = ${userId}
    LIMIT 1
  `;
  const existing = rows[0] as SettingsRow | undefined;
  const apiKey = input.apiKey?.trim() ?? "";
  let ciphertext = existing?.api_key_ciphertext ?? null;

  if (apiKey) {
    ciphertext = encryptSecret(apiKey);
  } else if (!existing || !ciphertext || existing.provider !== input.provider) {
    throw new SettingsError(`Enter an API key for ${PROVIDERS[input.provider].label}.`);
  }

  await q`
    INSERT INTO user_settings (user_id, provider, model, api_key_ciphertext, updated_at)
    VALUES (${userId}, ${input.provider}, ${input.model}, ${ciphertext}, now())
    ON CONFLICT (user_id) DO UPDATE SET
      provider = EXCLUDED.provider,
      model = EXCLUDED.model,
      api_key_ciphertext = EXCLUDED.api_key_ciphertext,
      updated_at = now()
  `;
  return { provider: input.provider, model: input.model, hasKey: true };
}

/** Server-only: returns the decrypted provider credentials for a user.
 * API keys never leave the server after saving. */
export async function getTutorConfig(userId: string): Promise<ResolvedTutorConfig | null> {
  const q = db();
  const rows = await q`
    SELECT provider, model, api_key_ciphertext
    FROM user_settings
    WHERE user_id = ${userId}
    LIMIT 1
  `;
  const row = rows[0] as SettingsRow | undefined;
  if (!row?.api_key_ciphertext || !isProviderId(row.provider)) return null;
  const apiKey = decryptSecret(row.api_key_ciphertext);
  if (!apiKey) return null;
  const provider = row.provider;
  return {
    provider,
    model: row.model?.trim() || PROVIDERS[provider].model,
    apiKey,
  };
}

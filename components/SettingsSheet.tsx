"use client";

import { useEffect, useState } from "react";
import { PROVIDERS } from "@/lib/providers";
import type { ProviderId, UserSettings } from "@/lib/types";
import { Sheet } from "./Sheet";

export interface SettingsInput {
  provider: ProviderId;
  model: string;
  apiKey?: string;
}

export function SettingsSheet({
  open,
  config,
  notice,
  onClose,
  onSave,
}: {
  open: boolean;
  config: UserSettings | null;
  notice?: string | null;
  onClose: () => void;
  onSave: (input: SettingsInput) => Promise<void>;
}) {
  const [provider, setProvider] = useState<ProviderId>("openai");
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState(PROVIDERS.openai.model);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const p = config?.provider ?? "openai";
    setProvider(p);
    setModel(config?.model ?? PROVIDERS[p].model);
    setApiKey("");
    setError(null);
    setSaving(false);
  }, [open, config]);

  function pickProvider(next: ProviderId) {
    setProvider(next);
    setModel(PROVIDERS[next].model);
    setApiKey("");
    setError(null);
  }

  const hasSavedKey = Boolean(config?.hasKey && config.provider === provider);
  const preset = PROVIDERS[provider];

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    const key = apiKey.trim();
    const mdl = model.trim();
    if (!mdl) {
      setError("Enter a model name.");
      return;
    }
    if (!key && !hasSavedKey) {
      setError(`Enter an API key for ${preset.label}.`);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave({ provider, model: mdl, apiKey: key || undefined });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save your settings. Try again.");
      setSaving(false);
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="Tutor Settings">
      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}
      <form className="form" onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="provider">AI Provider</label>
          <select
            id="provider"
            value={provider}
            onChange={(e) => pickProvider(e.target.value as ProviderId)}
          >
            {(Object.keys(PROVIDERS) as ProviderId[]).map((id) => (
              <option key={id} value={id}>
                {PROVIDERS[id].label}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="model">Model</label>
          <input
            id="model"
            type="text"
            autoComplete="off"
            spellCheck={false}
            placeholder={preset.model || "model-name"}
            value={model}
            onChange={(e) => setModel(e.target.value)}
          />
          {provider === "groq" && (
            <p className="field-hint">
              Free-tier token limits vary by model. If you hit token-limit errors, try a model with
              a higher TPM such as llama-3.3-70b-versatile.
            </p>
          )}
          {provider === "opencode" && (
            <p className="field-hint">
              Use a paid model from OpenCode Console (for example deepseek-v4.1-flash-fast or
              qwen3.8-max). Free-tier models require the OpenCode app, not an API key.
            </p>
          )}
        </div>

        <div className="field">
          <div className="label-row">
            <label htmlFor="apiKey">API Key</label>
            {preset.keyUrl && (
              <a href={preset.keyUrl} target="_blank" rel="noreferrer" className="link">
                Get a key
              </a>
            )}
          </div>
          <input
            id="apiKey"
            type="password"
            autoComplete="off"
            spellCheck={false}
            placeholder={hasSavedKey ? "Saved — enter a new key to replace" : preset.keyPlaceholder}
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
          />
          {hasSavedKey && (
            <p className="field-hint">
              A key is already saved for your account. Leave this blank to keep it.
            </p>
          )}
        </div>

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        <p className="fineprint">
          Your key is encrypted and saved with your account, so you won&apos;t be asked for it again
          after a reload or on another device. It is only used on the server to call{" "}
          {preset.label}. AI answers can be wrong — verify important facts.
        </p>

        <div className="form-actions">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={saving}>
            {saving ? "Saving…" : "Save Settings"}
          </button>
        </div>
      </form>
    </Sheet>
  );
}

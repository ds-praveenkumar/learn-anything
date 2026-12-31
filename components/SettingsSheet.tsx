"use client";

import { useEffect, useState } from "react";
import { PROVIDERS } from "@/lib/providers";
import type { ProviderConfig, ProviderId } from "@/lib/types";
import { Sheet } from "./Sheet";

export function SettingsSheet({
  open,
  config,
  notice,
  onClose,
  onSave,
}: {
  open: boolean;
  config: ProviderConfig | null;
  notice?: string | null;
  onClose: () => void;
  onSave: (config: ProviderConfig) => void;
}) {
  const [provider, setProvider] = useState<ProviderId>("openai");
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState(PROVIDERS.openai.model);
  const [baseUrl, setBaseUrl] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const p = config?.provider ?? "openai";
    setProvider(p);
    setApiKey(config?.apiKey ?? "");
    setModel(config?.model ?? PROVIDERS[p].model);
    setBaseUrl(config?.baseUrl ?? "");
    setError(null);
  }, [open, config]);

  function pickProvider(next: ProviderId) {
    setProvider(next);
    setModel(PROVIDERS[next].model);
    setBaseUrl("");
    setApiKey("");
    setError(null);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const key = apiKey.trim();
    const mdl = model.trim();
    const url = baseUrl.trim();
    if (!key) return setError("Enter an API key to continue.");
    if (!mdl) return setError("Enter a model name.");
    if (provider === "custom" && !/^https?:\/\//.test(url)) {
      return setError("Enter a full base URL starting with https://");
    }
    onSave({ provider, apiKey: key, model: mdl, baseUrl: provider === "custom" ? url : undefined });
  }

  const preset = PROVIDERS[provider];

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

        {provider === "custom" && (
          <div className="field">
            <label htmlFor="baseUrl">Base URL</label>
            <input
              id="baseUrl"
              type="url"
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              placeholder="https://api.example.com/v1"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
            />
            <p className="field-hint">Must be compatible with the OpenAI chat completions API.</p>
          </div>
        )}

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
            placeholder={preset.keyPlaceholder}
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
          />
        </div>

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        <p className="fineprint">
          Your key is saved in this browser only. It is sent with each reply request to{" "}
          {preset.label} and is never stored on this site’s server. AI answers can be wrong —
          verify important facts.
        </p>

        <div className="form-actions">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn-primary">
            Save Settings
          </button>
        </div>
      </form>
    </Sheet>
  );
}

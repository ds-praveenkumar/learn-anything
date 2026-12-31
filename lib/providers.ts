import type { Phase, ProviderId } from "./types";

export const PROVIDERS: Record<
  ProviderId,
  { label: string; baseUrl: string; model: string; keyPlaceholder: string; keyUrl: string }
> = {
  openai: {
    label: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-4.1-mini",
    keyPlaceholder: "sk-…",
    keyUrl: "https://platform.openai.com/api-keys",
  },
  gemini: {
    label: "Google Gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    model: "gemini-2.5-flash",
    keyPlaceholder: "AIza…",
    keyUrl: "https://aistudio.google.com/apikey",
  },
  groq: {
    label: "Groq",
    baseUrl: "https://api.groq.com/openai/v1",
    model: "llama-3.3-70b-versatile",
    keyPlaceholder: "gsk_…",
    keyUrl: "https://console.groq.com/keys",
  },
  opencode: {
    label: "OpenCode API",
    baseUrl: "https://opencode.ai/inference/openai/v1",
    model: "deepseek-v4.1-flash-fast",
    keyPlaceholder: "OpenCode Console API key",
    keyUrl: "https://opencode.ai/console",
  },
  openrouter: {
    label: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    model: "openai/gpt-4.1-mini",
    keyPlaceholder: "sk-or-…",
    keyUrl: "https://openrouter.ai/keys",
  },
};

export function isProviderId(value: unknown): value is ProviderId {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(PROVIDERS, value);
}

export const PHASE_LABEL: Record<Phase, string> = {
  diagnostic: "Diagnostic",
  teaching: "Guided practice",
  assessment: "Final assessment",
  complete: "Mastered",
};

export const LEVEL_NAMES = [
  "Unaware",
  "Heard of it",
  "Following along",
  "With help",
  "Independent",
  "Can teach",
];

export const SUGGESTIONS = [
  "Bayesian statistics",
  "SQL window functions",
  "JavaScript closures",
  "Git internals",
  "Photosynthesis",
  "Linear algebra",
];

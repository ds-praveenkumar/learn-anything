import type { Phase, ProviderId } from "./types";

export const PROVIDERS: Record<
  ProviderId,
  { label: string; baseUrl: string; model: string; models: string[]; keyPlaceholder: string; keyUrl: string }
> = {
  openai: {
    label: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-4.1-mini",
    models: ["gpt-4.1-mini", "gpt-4.1", "gpt-4o-mini", "gpt-4o", "o4-mini", "o3-mini"],
    keyPlaceholder: "sk-…",
    keyUrl: "https://platform.openai.com/api-keys",
  },
  gemini: {
    label: "Google Gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    model: "gemini-2.5-flash",
    models: ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-2.0-flash"],
    keyPlaceholder: "AIza…",
    keyUrl: "https://aistudio.google.com/apikey",
  },
  groq: {
    label: "Groq",
    baseUrl: "https://api.groq.com/openai/v1",
    model: "llama-3.3-70b-versatile",
    models: [
      "llama-3.3-70b-versatile",
      "llama-3.1-8b-instant",
      "openai/gpt-oss-120b",
      "openai/gpt-oss-20b",
      "qwen/qwen3-32b",
      "meta-llama/llama-4-scout-17b-16e-instruct",
    ],
    keyPlaceholder: "gsk_…",
    keyUrl: "https://console.groq.com/keys",
  },
  opencode: {
    label: "OpenCode API",
    baseUrl: "https://opencode.ai/inference/openai/v1",
    model: "deepseek-v4.1-flash-fast",
    models: [
      "deepseek-v4.1-flash-fast",
      "deepseek-v4.1-flash",
      "deepseek-v4.1-flash-ultra-fast",
      "deepseek-v4-pro",
      "qwen3.8-max",
      "qwen3.8-omni-flash",
      "glm-5.3-flash",
      "glm-5.3-fast",
      "glm-5.3",
      "kimi-k3",
      "kimi-k3.1-pro",
      "kimi-k3.1-pro-fast",
      "minimax-m3.1-flash",
      "mistral-large-4",
      "big-pickle",
      "hy4",
      "nemotron-3.5-super-vl",
    ],
    keyPlaceholder: "OpenCode Console API key",
    keyUrl: "https://opencode.ai/console",
  },
  openrouter: {
    label: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    model: "openrouter/free",
    models: [
      "openrouter/free",
      "z-ai/glm-5.3:free",
      "google/gemma-4-31b-it:free",
      "nvidia/nemotron-3.5-super-vl:free",
      "nvidia/nemotron-3-ultra-550b-a55b:free",
      "prime-intellect/intellect-4:free",
      "recursive/flint-v1.1:free",
      "liquid/lfm-3-1.7b:free",
    ],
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

import type { Message } from "./types";

export type PayloadProfile = "normal" | "groq" | "minimal";

export interface Budget {
  maxMessages: number;
  maxTotalChars: number;
  maxCharsPerMessage: number;
  maxTokens: number;
}

export const BUDGETS: Record<PayloadProfile, Budget> = {
  normal: { maxMessages: 20, maxTotalChars: 8000, maxCharsPerMessage: 2500, maxTokens: 1200 },
  // Groq free tier has small tokens-per-minute limits, so keep the request compact.
  groq: { maxMessages: 8, maxTotalChars: 1800, maxCharsPerMessage: 800, maxTokens: 600 },
  minimal: { maxMessages: 3, maxTotalChars: 800, maxCharsPerMessage: 400, maxTokens: 350 },
};

/** Keep the newest messages within a char budget, drop a leading assistant turn,
 * and truncate any oversized message so a long answer can't blow the TPM limit. */
export function trimHistory(history: Message[], budget: Budget): Message[] {
  const picked: Message[] = [];
  let chars = 0;
  for (let i = history.length - 1; i >= 0 && picked.length < budget.maxMessages; i--) {
    const m = history[i];
    if (m.role !== "user" && m.role !== "assistant") continue;
    let content = m.content;
    if (content.length > budget.maxCharsPerMessage) {
      content = `${content.slice(0, budget.maxCharsPerMessage)}…`;
    }
    if (picked.length > 0 && chars + content.length > budget.maxTotalChars) break;
    picked.unshift({ role: m.role, content });
    chars += content.length;
  }
  while (picked.length && picked[0].role === "assistant") picked.shift();
  return picked;
}

export function isTokenLimitError(status: number, body: string): boolean {
  if (status === 413) return true;
  const lower = body.toLowerCase();
  return (
    lower.includes("request too large") ||
    lower.includes("tokens per minute") ||
    lower.includes("tpm")
  );
}

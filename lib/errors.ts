export interface FriendlyError {
  status: number;
  message: string;
}

/** Translate raw provider failures into short, actionable messages. Never echo
 * raw upstream JSON or stack traces back to the learner. */
export function friendlyTutorError(
  status: number,
  raw: string,
  context?: { provider?: string; model?: string }
): FriendlyError {
  const text = raw.toLowerCase();
  const has = (...keys: string[]) => keys.some((key) => text.includes(key));

  if (
    status === 401 ||
    status === 403 ||
    has("invalid api key", "invalid_api_key", "incorrect api key", "unauthorized", "authentication")
  ) {
    return {
      status: 401,
      message: "Your API key was rejected. Open Settings and check the key for this provider.",
    };
  }
  if (has("insufficient_quota", "billing", "credit balance", "out of credits", "quota exceeded")) {
    return {
      status: 402,
      message:
        context?.provider === "opencode"
          ? "Your OpenCode Console account is out of credit. Add credits at opencode.ai/console, choose a different provider in Settings, or use OpenCode's free models inside the OpenCode app."
          : "Your provider account is out of credit or quota. Check billing with your provider, or switch providers in Settings.",
    };
  }
  if (has("model_not_found", "does not exist", "decommissioned", "no such model", "unknown model") || status === 404) {
    return {
      status: 400,
      message: context?.model
        ? `The model “${context.model}” isn't available from this provider. Choose a different model from the dropdown in Settings.`
        : "That model isn't available from this provider. Choose a different model from the dropdown in Settings.",
    };
  }
  if (has("context_length", "maximum context", "context length", "too many tokens")) {
    return {
      status: 413,
      message:
        "This conversation is too long for the selected model. Start a new session or pick a model with a larger context window.",
    };
  }
  if (has("tokens per minute", "request too large", "token limit", "tpm") || status === 413) {
    return {
      status: 429,
      message:
        "This request was too large for the model's per-minute token limit. Wait a moment, send a shorter answer, or pick a different model in Settings.",
    };
  }
  if (status === 429 || has("rate limit", "rate_limit", "too many requests")) {
    return {
      status: 429,
      message: "The provider is limiting requests right now. Wait a few seconds and try again.",
    };
  }
  if (status === 400) {
    return {
      status: 400,
      message:
        "The provider couldn't process that request. Check the model name in Settings and try again.",
    };
  }
  if (status >= 500) {
    return {
      status: 502,
      message: "The AI provider is having trouble right now. Try again in a moment.",
    };
  }
  return {
    status: 502,
    message: "The tutor couldn't complete that request. Try again in a moment.",
  };
}

export function clientFallbackError(status: number): string {
  if (status === 401) {
    return "Your session or API key needs attention. Refresh and log in again, or check your key in Settings.";
  }
  if (status === 429) {
    return "Too many requests right now. Wait a few seconds and try again.";
  }
  if (status === 413) {
    return "Your message was too large for this model. Send a shorter answer or pick a different model in Settings.";
  }
  if (status === 502 || status === 504) {
    return "The tutor is having trouble responding. Try again in a moment.";
  }
  return "The tutor couldn't complete that request. Try again.";
}

/** Strip technical noise from server-provided error strings before display. */
export function cleanErrorMessage(raw: unknown, status: number): string {
  if (typeof raw === "string") {
    const msg = raw.trim();
    if (
      msg &&
      msg.length <= 220 &&
      !/^(<!doctype|<html|\{|\[)/i.test(msg) &&
      !/\b(?:stack|exception|traceback|sqlstate|syntaxerror)\b/i.test(msg)
    ) {
      return msg;
    }
  }
  return clientFallbackError(status);
}

import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { buildSystemPrompt } from "@/lib/prompt";
import { isProviderId, PROVIDERS } from "@/lib/providers";
import type {
  Message,
  Phase,
  ProviderConfig,
  ProviderId,
  Session,
  Subskill,
  TutorResult,
} from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 60;

const PHASES: Phase[] = ["diagnostic", "teaching", "assessment", "complete"];

function bad(error: string, status = 400) {
  return NextResponse.json({ error }, { status });
}

function parseTutorJson(raw: string): TutorResult | null {
  let text = raw.trim();
  text = text.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  let data: unknown;
  try {
    data = JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
  if (!data || typeof data !== "object") return null;
  const obj = data as Record<string, unknown>;
  if (typeof obj.reply !== "string" || !obj.reply.trim()) return null;
  const out: TutorResult = { reply: obj.reply };
  if (typeof obj.phase === "string" && PHASES.includes(obj.phase as Phase)) {
    out.phase = obj.phase as Phase;
  }
  if (Array.isArray(obj.subskills)) {
    const seen = new Set<string>();
    const list: Subskill[] = [];
    obj.subskills.forEach((item, i) => {
      if (!item || typeof item !== "object") return;
      const s = item as Record<string, unknown>;
      const name = typeof s.name === "string" ? s.name.trim().slice(0, 80) : "";
      if (!name) return;
      let id = typeof s.id === "string" && s.id.trim() ? s.id.trim().slice(0, 24) : `k${i + 1}`;
      if (seen.has(id)) id = `${id}-${i + 1}`;
      seen.add(id);
      const lvl = Math.max(0, Math.min(5, Math.round(Number(s.level) || 0)));
      list.push({ id, name, level: lvl });
    });
    if (list.length) out.subskills = list.slice(0, 12);
  }
  if (typeof obj.focusId === "string") out.focusId = obj.focusId;
  else if (obj.focusId === null) out.focusId = null;
  if (typeof obj.summary === "string") out.summary = obj.summary;
  if (Array.isArray(obj.weakAreas)) {
    out.weakAreas = obj.weakAreas.filter((w): w is string => typeof w === "string").slice(0, 8);
  }
  return out;
}

// Fixed, allowlisted endpoints only — the client never supplies a URL.
function endpointFor(provider: ProviderId): string {
  switch (provider) {
    case "openai":
      return "https://api.openai.com/v1/chat/completions";
    case "gemini":
      return "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";
    case "groq":
      return "https://api.groq.com/openai/v1/chat/completions";
    case "openrouter":
      return "https://openrouter.ai/api/v1/chat/completions";
  }
}

function resolveConfig(config: Partial<ProviderConfig> | undefined) {
  if (!isProviderId(config?.provider)) {
    return { error: "Choose a supported provider in Settings." };
  }
  if (!config?.apiKey?.trim()) {
    return { error: "No API key configured. Open Settings and add your provider key.", status: 401 };
  }
  const provider = config.provider;
  const endpoint = endpointFor(provider);
  const model = config.model?.trim() || PROVIDERS[provider].model;
  if (!model) return { error: "Add a model name." };
  return { provider, apiKey: config.apiKey.trim(), endpoint, model };
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return bad("You need to log in to continue.", 401);

  let body: {
    config?: Partial<ProviderConfig>;
    messages?: Message[];
    session?: Session;
  };
  try {
    body = await req.json();
  } catch {
    return bad("Invalid request body.");
  }

  const session = body.session;
  if (!session || typeof session.topic !== "string" || !Array.isArray(body.messages)) {
    return bad("Missing session or messages.");
  }

  const resolved = resolveConfig(body.config);
  if ("error" in resolved) return bad(resolved.error!, resolved.status ?? 400);

  const history = body.messages
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .slice(-40)
    .map((m) => ({ role: m.role, content: m.content }));

  const chat = [
    { role: "system", content: buildSystemPrompt(session) },
    ...history,
  ];

  const endpoint = resolved.endpoint;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${resolved.apiKey}`,
  };
  if (resolved.provider === "openrouter") {
    headers["HTTP-Referer"] = "https://learn-anything.vercel.app";
    headers["X-Title"] = "Learn Anything";
  }

  const payload = {
    model: resolved.model,
    messages: chat,
    temperature: 0.4,
    max_tokens: 2000,
  };

  async function callProvider(withJsonMode: boolean) {
    return fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(
        withJsonMode ? { ...payload, response_format: { type: "json_object" } } : payload
      ),
      signal: AbortSignal.timeout(50000),
    });
  }

  let upstream: Response;
  try {
    upstream = await callProvider(true);
    if (upstream.status === 400) {
      const text = await upstream.text();
      if (/response_format|json/i.test(text)) {
        upstream = await callProvider(false);
      } else {
        return bad(extractProviderError(text) || "The provider rejected the request.", 400);
      }
    }
  } catch (e) {
    const timedOut = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    return bad(
      timedOut ? "The tutor took too long to respond. Try again." : "Could not reach the AI provider. Check your connection.",
      504
    );
  }

  if (!upstream.ok) {
    const text = await upstream.text().catch(() => "");
    const msg = extractProviderError(text);
    if (upstream.status === 401 || upstream.status === 403) {
      return bad(msg || "Your API key was rejected. Check it in Settings.", 401);
    }
    if (upstream.status === 429) {
      return bad(msg || "The provider is rate limiting requests. Wait a moment and try again.", 429);
    }
    return bad(msg || `The provider returned an error (${upstream.status}).`, 502);
  }

  let data: { choices?: { message?: { content?: string } }[] };
  try {
    data = await upstream.json();
  } catch {
    return bad("The provider sent an unreadable response.", 502);
  }
  const content = data.choices?.[0]?.message?.content;
  if (typeof content !== "string") return bad("The provider returned an empty response.", 502);

  const parsed = parseTutorJson(content);
  if (!parsed) {
    return bad("The tutor's reply could not be read. Try sending your answer again.", 502);
  }
  return NextResponse.json(parsed);
}

function extractProviderError(text: string): string {
  try {
    const obj = JSON.parse(text) as { error?: { message?: string } | string; message?: string };
    const err = obj.error;
    const msg = typeof err === "string" ? err : err?.message || obj.message;
    if (typeof msg === "string" && msg.trim()) return msg.trim().slice(0, 300);
  } catch {
    // not JSON
  }
  return text.trim().slice(0, 300);
}

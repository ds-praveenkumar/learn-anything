import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { isProviderId, PROVIDERS } from "@/lib/providers";
import type { ProviderId } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface ModelOption {
  id: string;
  name: string;
}

function fallbackModels(provider: ProviderId): ModelOption[] {
  return PROVIDERS[provider].models.map((id) => ({ id, name: id }));
}

function isPaidChatModel(model: Record<string, unknown>): boolean {
  if (model.type !== "chat") return false;
  const cost = model.cost as { text?: { input?: { price?: unknown } } } | undefined;
  const price = Number(cost?.text?.input?.price);
  return Number.isFinite(price) && price > 0;
}

async function fetchOpenCodeModels(): Promise<ModelOption[]> {
  const res = await fetch("https://opencode.ai/inference/openai/v1/models", {
    signal: AbortSignal.timeout(8000),
    next: { revalidate: 3600 },
  });
  if (!res.ok) return [];
  const data = (await res.json()) as { data?: Record<string, unknown>[] };
  if (!Array.isArray(data.data)) return [];
  return data.data
    .filter(isPaidChatModel)
    .map((model) => ({
      id: String(model.id ?? ""),
      name: typeof model.name === "string" && model.name ? model.name : String(model.id ?? ""),
    }))
    .filter((model) => model.id)
    .sort((a, b) => a.name.localeCompare(b.name));
}


function isFreeChatModel(model: Record<string, unknown>): boolean {
  const pricing = model.pricing as { prompt?: unknown; completion?: unknown } | undefined;
  const isFree = Number(pricing?.prompt) === 0 && Number(pricing?.completion) === 0;
  if (!isFree) return false;
  const arch = model.architecture as
    | { output_modalities?: unknown; modality?: unknown }
    | undefined;
  const outputs = Array.isArray(arch?.output_modalities) ? arch.output_modalities : [];
  if (outputs.length) {
    return outputs.includes("text") && !outputs.includes("audio") && !outputs.includes("image");
  }
  return String(model.id ?? "").endsWith(":free");
}

async function fetchOpenRouterFreeModels(): Promise<ModelOption[]> {
  const res = await fetch("https://openrouter.ai/api/v1/models", {
    signal: AbortSignal.timeout(8000),
    next: { revalidate: 3600 },
  });
  if (!res.ok) return [];
  const data = (await res.json()) as { data?: Record<string, unknown>[] };
  if (!Array.isArray(data.data)) return [];
  const models = data.data
    .filter(isFreeChatModel)
    .map((model) => ({
      id: String(model.id ?? ""),
      name: typeof model.name === "string" && model.name ? model.name : String(model.id ?? ""),
    }))
    .filter((model) => model.id);
  models.sort((a, b) => {
    if (a.id === "openrouter/free") return -1;
    if (b.id === "openrouter/free") return 1;
    return a.name.localeCompare(b.name);
  });
  return models;
}

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not logged in." }, { status: 401 });

  const provider = new URL(req.url).searchParams.get("provider");
  if (!isProviderId(provider)) {
    return NextResponse.json({ error: "Choose a supported provider." }, { status: 400 });
  }

  let models = fallbackModels(provider);
  if (provider === "opencode") {
    try {
      const live = await fetchOpenCodeModels();
      if (live.length) models = live;
    } catch {
      // fall back to the curated list
    }
  }
  if (provider === "openrouter") {
    try {
      const live = await fetchOpenRouterFreeModels();
      if (live.length) models = live;
    } catch {
      // fall back to the curated free list
    }
  }
  return NextResponse.json({ models });
}

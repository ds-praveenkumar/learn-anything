import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { isProviderId } from "@/lib/providers";
import { getUserSettings, saveUserSettings, SettingsError } from "@/lib/settings-db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not logged in." }, { status: 401 });
  try {
    return NextResponse.json(await getUserSettings(user.id));
  } catch (e) {
    console.error("settings load failed", e);
    return NextResponse.json(
      { error: "Couldn't load your tutor settings. Refresh the page to try again." },
      { status: 502 }
    );
  }
}

export async function PUT(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not logged in." }, { status: 401 });

  let body: { provider?: unknown; model?: unknown; apiKey?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  if (!isProviderId(body.provider)) {
    return NextResponse.json({ error: "Choose a supported provider." }, { status: 400 });
  }
  const model = typeof body.model === "string" ? body.model.trim().slice(0, 100) : "";
  if (!model) {
    return NextResponse.json({ error: "Enter a model name." }, { status: 400 });
  }
  const apiKey = typeof body.apiKey === "string" ? body.apiKey.trim().slice(0, 500) : "";

  try {
    const saved = await saveUserSettings(user.id, {
      provider: body.provider,
      model,
      apiKey: apiKey || undefined,
    });
    return NextResponse.json(saved);
  } catch (e) {
    if (e instanceof SettingsError) {
      return NextResponse.json({ error: e.message }, { status: 400 });
    }
    console.error("settings save failed", e);
    return NextResponse.json(
      { error: "Couldn't save your tutor settings. Try again." },
      { status: 502 }
    );
  }
}

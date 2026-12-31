import { NextResponse } from "next/server";
import { getCurrentUser, statePath } from "@/lib/auth";
import { readJson, writeJson } from "@/lib/blob";
import type { Session } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_SESSIONS = 100;
const MAX_STATE_BYTES = 1_500_000;

interface SavedState {
  sessions: Session[];
  updatedAt: number;
}

function isSessionLike(value: unknown): value is Session {
  if (!value || typeof value !== "object") return false;
  const s = value as Record<string, unknown>;
  return (
    typeof s.id === "string" &&
    typeof s.topic === "string" &&
    typeof s.phase === "string" &&
    typeof s.targetLevel === "number" &&
    Array.isArray(s.subskills) &&
    Array.isArray(s.messages)
  );
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not logged in." }, { status: 401 });
  const saved = await readJson<SavedState>(statePath(user.id));
  return NextResponse.json({
    sessions: Array.isArray(saved?.sessions) ? saved.sessions.filter(isSessionLike) : [],
  });
}

export async function PUT(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not logged in." }, { status: 401 });

  let body: { sessions?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  if (!Array.isArray(body.sessions)) {
    return NextResponse.json({ error: "Sessions must be a list." }, { status: 400 });
  }
  const sessions = body.sessions.filter(isSessionLike).slice(0, MAX_SESSIONS);
  if (JSON.stringify(sessions).length > MAX_STATE_BYTES) {
    return NextResponse.json(
      { error: "Your saved sessions are too large. Delete an old session to keep saving." },
      { status: 413 }
    );
  }

  try {
    await writeJson(statePath(user.id), {
      sessions,
      updatedAt: Date.now(),
    } satisfies SavedState);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("state save failed", e);
    return NextResponse.json({ error: "Couldn't save your sessions." }, { status: 502 });
  }
}

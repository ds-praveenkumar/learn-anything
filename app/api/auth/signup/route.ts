import { NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  createSession,
  createUser,
  getUserByEmail,
  hashPassword,
  isAdminEmail,
  isValidEmail,
  normalizeEmail,
  sessionCookieOptions,
} from "@/lib/auth";

export const runtime = "nodejs";

export async function POST(req: Request) {
  let body: { name?: unknown; email?: unknown; password?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const name = typeof body.name === "string" ? body.name.trim().slice(0, 60) : "";
  const email = typeof body.email === "string" ? normalizeEmail(body.email) : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (name.length < 2) {
    return NextResponse.json({ error: "Enter your name (at least 2 characters)." }, { status: 400 });
  }
  if (!isValidEmail(email)) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }
  if (password.length < 8 || password.length > 200) {
    return NextResponse.json(
      { error: "Use a password between 8 and 200 characters." },
      { status: 400 }
    );
  }

  try {
    const existing = await getUserByEmail(email);
    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists. Log in instead." },
        { status: 409 }
      );
    }

    const user = await createUser({
      name,
      email,
      role: isAdminEmail(email) ? "admin" : "user",
      passwordHash: hashPassword(password),
    });
    const { token, maxAge } = await createSession(user.id);
    const res = NextResponse.json({
      user: { name: user.name, email: user.email, role: user.role },
    });
    res.cookies.set(SESSION_COOKIE, token, sessionCookieOptions(maxAge));
    return res;
  } catch (e) {
    const code = (e as { code?: string })?.code;
    if (code === "23505") {
      return NextResponse.json(
        { error: "An account with this email already exists. Log in instead." },
        { status: 409 }
      );
    }
    console.error("signup failed", e);
    return NextResponse.json(
      { error: "Couldn't create your account right now. Try again." },
      { status: 502 }
    );
  }
}

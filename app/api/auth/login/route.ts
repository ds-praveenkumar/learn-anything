import { NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  createSession,
  getUserByEmail,
  isValidEmail,
  normalizeEmail,
  saveUser,
  sessionCookieOptions,
  verifyPassword,
} from "@/lib/auth";

export const runtime = "nodejs";

export async function POST(req: Request) {
  let body: { email?: unknown; password?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const email = typeof body.email === "string" ? normalizeEmail(body.email) : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (!isValidEmail(email) || !password) {
    return NextResponse.json({ error: "Enter your email and password." }, { status: 400 });
  }

  try {
    const user = await getUserByEmail(email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      // Slow down credential stuffing without locking out real users.
      await new Promise((resolve) => setTimeout(resolve, 350));
      return NextResponse.json({ error: "Incorrect email or password." }, { status: 401 });
    }

    user.lastLoginAt = Date.now();
    await saveUser(user);
    const { token, maxAge } = await createSession(user.emailHash);
    const res = NextResponse.json({
      user: { name: user.name, email: user.email, role: user.role },
    });
    res.cookies.set(SESSION_COOKIE, token, sessionCookieOptions(maxAge));
    return res;
  } catch (e) {
    console.error("login failed", e);
    return NextResponse.json({ error: "Couldn't log you in right now. Try again." }, { status: 502 });
  }
}

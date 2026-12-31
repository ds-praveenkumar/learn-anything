import {
  createHash,
  randomBytes,
  randomUUID,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { cookies } from "next/headers";
import { db, toMs } from "./db";
import type { PublicUser, UserRole } from "./types";

export const SESSION_COOKIE = "la_session";
const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

export interface StoredUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  passwordHash: string;
  createdAt: number;
  lastLoginAt: number;
}

export interface SessionUser extends PublicUser {
  id: string;
  createdAt: number;
}

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  if (email.length < 3 || email.length > 254 || /\s/.test(email)) return false;
  const at = email.indexOf("@");
  if (at <= 0 || at !== email.lastIndexOf("@")) return false;
  const domain = email.slice(at + 1);
  return (
    domain.length >= 3 &&
    domain.includes(".") &&
    !domain.startsWith(".") &&
    !domain.endsWith(".")
  );
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [scheme, salt, hex] = stored.split(":");
  if (scheme !== "scrypt" || !salt || !hex) return false;
  try {
    const expected = Buffer.from(hex, "hex");
    const actual = scryptSync(password, salt, expected.length);
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

export function isAdminEmail(email: string): boolean {
  const list = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((entry) => normalizeEmail(entry))
    .filter(Boolean);
  return list.includes(normalizeEmail(email));
}

function mapUser(row: Record<string, unknown>): StoredUser {
  return {
    id: String(row.id),
    name: String(row.name),
    email: String(row.email),
    role: row.role === "admin" ? "admin" : "user",
    passwordHash: String(row.password_hash),
    createdAt: toMs(row.created_at),
    lastLoginAt: toMs(row.last_login_at),
  };
}

export async function getUserByEmail(email: string): Promise<StoredUser | null> {
  const q = db();
  const rows = await q`
    SELECT id, name, email, role, password_hash, created_at, last_login_at
    FROM users
    WHERE email = ${normalizeEmail(email)}
    LIMIT 1
  `;
  return rows.length ? mapUser(rows[0] as Record<string, unknown>) : null;
}

export async function createUser(input: {
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
}): Promise<StoredUser> {
  const q = db();
  const rows = await q`
    INSERT INTO users (id, name, email, role, password_hash)
    VALUES (${randomUUID()}, ${input.name}, ${input.email}, ${input.role}, ${input.passwordHash})
    RETURNING id, name, email, role, password_hash, created_at, last_login_at
  `;
  return mapUser(rows[0] as Record<string, unknown>);
}

export async function touchLastLogin(userId: string): Promise<void> {
  const q = db();
  await q`UPDATE users SET last_login_at = now() WHERE id = ${userId}`;
}

export async function createSession(userId: string): Promise<{ token: string; maxAge: number }> {
  const token = randomBytes(32).toString("base64url");
  const q = db();
  await q`
    INSERT INTO auth_sessions (token_hash, user_id, expires_at)
    VALUES (${hashToken(token)}, ${userId}, now() + interval '30 days')
  `;
  return { token, maxAge: SESSION_MAX_AGE };
}

export function sessionCookieOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}

export async function destroySession(token: string): Promise<void> {
  try {
    const q = db();
    await q`DELETE FROM auth_sessions WHERE token_hash = ${hashToken(token)}`;
  } catch {
    // session may already be gone
  }
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  try {
    const store = await cookies();
    const token = store.get(SESSION_COOKIE)?.value;
    if (!token) return null;
    const tokenHash = hashToken(token);
    const q = db();
    const rows = await q`
      SELECT u.id, u.name, u.email, u.role, u.created_at, s.expires_at
      FROM auth_sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ${tokenHash}
      LIMIT 1
    `;
    if (!rows.length) return null;
    const row = rows[0] as Record<string, unknown>;
    if (toMs(row.expires_at) < Date.now()) {
      await q`DELETE FROM auth_sessions WHERE token_hash = ${tokenHash}`;
      return null;
    }
    return {
      id: String(row.id),
      name: String(row.name),
      email: String(row.email),
      role: row.role === "admin" ? "admin" : "user",
      createdAt: toMs(row.created_at),
    };
  } catch {
    return null;
  }
}

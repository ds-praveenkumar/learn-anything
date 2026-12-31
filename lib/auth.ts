import {
  createHash,
  randomBytes,
  randomUUID,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { cookies } from "next/headers";
import { deleteBlobs, readJson, writeJson } from "./blob";
import type { PublicUser, UserRole } from "./types";

export const SESSION_COOKIE = "la_session";
const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

export interface StoredUser {
  id: string;
  name: string;
  email: string;
  emailHash: string;
  role: UserRole;
  passwordHash: string;
  createdAt: number;
  lastLoginAt: number;
}

export interface SessionUser extends PublicUser {
  id: string;
  emailHash: string;
  createdAt: number;
}

interface SessionRecord {
  emailHash: string;
  createdAt: number;
  expiresAt: number;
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

export function hashEmail(email: string): string {
  return createHash("sha256").update(normalizeEmail(email)).digest("hex");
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

export function userPath(emailHash: string): string {
  return `users/${emailHash}.json`;
}

export function statePath(userId: string): string {
  return `state/${userId}.json`;
}

function sessionPath(token: string): string {
  return `sessions/${hashToken(token)}.json`;
}

export async function getUserByEmail(email: string): Promise<StoredUser | null> {
  return readJson<StoredUser>(userPath(hashEmail(email)));
}

export async function getUserByEmailHash(emailHash: string): Promise<StoredUser | null> {
  return readJson<StoredUser>(userPath(emailHash));
}

export async function saveUser(user: StoredUser): Promise<void> {
  await writeJson(userPath(user.emailHash), user);
}

export function newUserId(): string {
  return randomUUID();
}

export async function createSession(emailHash: string): Promise<{ token: string; maxAge: number }> {
  const token = randomBytes(32).toString("base64url");
  const now = Date.now();
  const record: SessionRecord = {
    emailHash,
    createdAt: now,
    expiresAt: now + SESSION_MAX_AGE * 1000,
  };
  await writeJson(sessionPath(token), record);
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
    await deleteBlobs(sessionPath(token));
  } catch {
    // session may already be gone
  }
}

// ponytail: session + user lookups read two private blobs per request; add a
// signed JWT cookie or edge config cache if traffic makes Blob reads costly.
export async function getCurrentUser(): Promise<SessionUser | null> {
  try {
    const store = await cookies();
    const token = store.get(SESSION_COOKIE)?.value;
    if (!token) return null;
    const session = await readJson<SessionRecord>(sessionPath(token));
    if (!session) return null;
    if (session.expiresAt < Date.now()) {
      await deleteBlobs(sessionPath(token));
      return null;
    }
    const user = await getUserByEmailHash(session.emailHash);
    if (!user) return null;
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      emailHash: user.emailHash,
      role: user.role,
      createdAt: user.createdAt,
    };
  } catch {
    return null;
  }
}

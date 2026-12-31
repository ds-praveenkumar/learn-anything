import { db } from "./db";
import type { Session } from "./types";

export async function getUserSessions(userId: string): Promise<Session[]> {
  const q = db();
  const rows = await q`SELECT sessions FROM user_state WHERE user_id = ${userId} LIMIT 1`;
  if (!rows.length) return [];
  const sessions = (rows[0] as { sessions?: unknown }).sessions;
  return Array.isArray(sessions) ? (sessions as Session[]) : [];
}

export async function saveUserSessions(userId: string, sessions: unknown[]): Promise<void> {
  const q = db();
  const json = JSON.stringify(sessions);
  await q`
    INSERT INTO user_state (user_id, sessions, updated_at)
    VALUES (${userId}, ${json}::jsonb, now())
    ON CONFLICT (user_id)
    DO UPDATE SET sessions = EXCLUDED.sessions, updated_at = now()
  `;
}

import { db, toMs } from "./db";
import { overallProgress } from "./store";
import type { Phase, Session, UserRole } from "./types";

export interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: number;
  lastLoginAt: number;
  sessions: number;
  messages: number;
}

export interface RecentTutorSession {
  id: string;
  topic: string;
  learner: string;
  phase: Phase;
  mastery: number;
  messages: number;
  updatedAt: number;
}

export interface AdminOverview {
  users: AdminUserRow[];
  recent: RecentTutorSession[];
  stats: { users: number; admins: number; sessions: number; messages: number };
}

export async function getAdminOverview(): Promise<AdminOverview> {
  const q = db();
  const rows = (await q`
    SELECT u.id, u.name, u.email, u.role, u.created_at, u.last_login_at,
           s.sessions, s.updated_at AS state_updated_at
    FROM users u
    LEFT JOIN user_state s ON s.user_id = u.id
    ORDER BY u.created_at DESC
  `) as Record<string, unknown>[];

  const users: AdminUserRow[] = [];
  const recent: RecentTutorSession[] = [];

  for (const row of rows) {
    const email = String(row.email);
    const sessions = Array.isArray(row.sessions) ? (row.sessions as Session[]) : [];
    const stateUpdatedAt = toMs(row.state_updated_at);

    users.push({
      id: String(row.id),
      name: String(row.name),
      email,
      role: row.role === "admin" ? "admin" : "user",
      createdAt: toMs(row.created_at),
      lastLoginAt: toMs(row.last_login_at),
      sessions: sessions.length,
      messages: sessions.reduce(
        (n, s) => n + (Array.isArray(s?.messages) ? s.messages.length : 0),
        0
      ),
    });

    for (const s of sessions) {
      if (!s || typeof s.topic !== "string") continue;
      recent.push({
        id: s.id,
        topic: s.topic,
        learner: email,
        phase: s.phase,
        mastery: overallProgress(s),
        messages: Array.isArray(s.messages) ? s.messages.length : 0,
        updatedAt: typeof s.updatedAt === "number" ? s.updatedAt : stateUpdatedAt,
      });
    }
  }

  recent.sort((a, b) => b.updatedAt - a.updatedAt);

  return {
    users,
    recent: recent.slice(0, 20),
    stats: {
      users: users.length,
      admins: users.filter((u) => u.role === "admin").length,
      sessions: users.reduce((n, u) => n + u.sessions, 0),
      messages: users.reduce((n, u) => n + u.messages, 0),
    },
  };
}

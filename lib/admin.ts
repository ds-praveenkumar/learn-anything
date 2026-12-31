import { statePath, type StoredUser } from "./auth";
import { listBlobs, readJson } from "./blob";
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

interface SavedState {
  sessions?: Session[];
  updatedAt?: number;
}

// ponytail: reads every user/state blob per admin page load; fine for tens of
// accounts, move to a SQL store or aggregate blob if the user base grows.
export async function getAdminOverview(): Promise<AdminOverview> {
  const blobs = await listBlobs("users/");
  const stored = (
    await Promise.all(blobs.map((blob) => readJson<StoredUser>(blob.pathname)))
  ).filter((u): u is StoredUser => Boolean(u && u.id && u.email));

  const states = await Promise.all(
    stored.map((u) => readJson<SavedState>(statePath(u.id)))
  );

  const users: AdminUserRow[] = stored.map((u, i) => {
    const sessions = Array.isArray(states[i]?.sessions) ? states[i]!.sessions! : [];
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      createdAt: u.createdAt,
      lastLoginAt: u.lastLoginAt,
      sessions: sessions.length,
      messages: sessions.reduce((n, s) => n + (Array.isArray(s.messages) ? s.messages.length : 0), 0),
    };
  });

  const recent: RecentTutorSession[] = [];
  stored.forEach((u, i) => {
    const sessions = Array.isArray(states[i]?.sessions) ? states[i]!.sessions! : [];
    sessions.forEach((s) => {
      if (!s || typeof s.topic !== "string") return;
      recent.push({
        id: s.id,
        topic: s.topic,
        learner: u.email,
        phase: s.phase,
        mastery: overallProgress(s),
        messages: Array.isArray(s.messages) ? s.messages.length : 0,
        updatedAt: typeof s.updatedAt === "number" ? s.updatedAt : 0,
      });
    });
  });
  recent.sort((a, b) => b.updatedAt - a.updatedAt);

  users.sort((a, b) => b.createdAt - a.createdAt);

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

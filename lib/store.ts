import type { ProviderConfig, Session } from "./types";

const SESSIONS_KEY = "learn-anything.sessions.v1";
const CONFIG_KEY = "learn-anything.config.v1";

export function loadSessions(): Session[] {
  try {
    const raw = localStorage.getItem(SESSIONS_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw);
    return Array.isArray(list) ? (list as Session[]) : [];
  } catch {
    return [];
  }
}

export function saveSessions(sessions: Session[]) {
  try {
    localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions));
  } catch {
    // storage full or unavailable — session still lives in memory
  }
}

export function loadConfig(): ProviderConfig | null {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (!raw) return null;
    const cfg = JSON.parse(raw) as ProviderConfig;
    return cfg && cfg.provider ? cfg : null;
  } catch {
    return null;
  }
}

export function saveConfig(config: ProviderConfig) {
  try {
    localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
  } catch {
    // ignore
  }
}

export function hasUsableConfig(config: ProviderConfig | null): config is ProviderConfig {
  if (!config) return false;
  return Boolean(config.apiKey?.trim() && config.model?.trim());
}

export function overallProgress(session: Session): number {
  if (!session.subskills.length) return 0;
  const total = session.subskills.reduce(
    (sum, s) => sum + Math.min(s.level, session.targetLevel) / session.targetLevel,
    0
  );
  return Math.round((total / session.subskills.length) * 100);
}

export function phaseMessage(phase: Session["phase"]): string {
  if (phase === "diagnostic") return "Placing you with a few questions — nothing is graded yet.";
  if (phase === "teaching") return "One question at a time. Levels are earned, not given.";
  if (phase === "assessment") return "Final mixed assessment across every subskill.";
  return "Every subskill reached the target level.";
}

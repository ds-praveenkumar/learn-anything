import type { Session } from "./types";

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

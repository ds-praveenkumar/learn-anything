"use client";

import { useEffect, useState } from "react";
import { LedgerMark } from "./Icons";

type ThinkingKind = "start" | "turn" | "assessment";

const STEPS: Record<ThinkingKind, string[]> = {
  start: [
    "Building your skill map…",
    "Breaking the topic into subskills…",
    "Writing your first diagnostic question…",
  ],
  turn: [
    "Reading your reasoning…",
    "Checking it against what you've shown…",
    "Planning the next question…",
  ],
  assessment: [
    "Scoring your assessment…",
    "Checking every subskill against your answers…",
    "Writing your summary…",
  ],
};

const SUB: Record<ThinkingKind, string> = {
  start: "One question at a time — this usually takes a few seconds.",
  turn: "One question at a time — this usually takes a few seconds.",
  assessment: "One question at a time — this usually takes a few seconds.",
};

export function ThinkingIndicator({ kind }: { kind: ThinkingKind }) {
  const steps = STEPS[kind];
  const [step, setStep] = useState(0);

  useEffect(() => {
    setStep(0);
    const timer = window.setInterval(() => {
      setStep((n) => Math.min(n + 1, steps.length - 1));
    }, 2400);
    return () => window.clearInterval(timer);
  }, [kind, steps.length]);

  return (
    <div className="turn tutor">
      <span className="turn-mark" aria-hidden="true">
        <LedgerMark size={14} />
      </span>
      <div className="thinking-card">
        <span className="thinking-bars" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
          <i />
        </span>
        <div className="thinking-copy">
          <p className="thinking-text" role="status" aria-live="polite">
            {steps[step]}
          </p>
          <p className="thinking-sub">{SUB[kind]}</p>
        </div>
      </div>
    </div>
  );
}

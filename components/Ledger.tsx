"use client";

import { useState } from "react";
import { LEVEL_NAMES } from "@/lib/providers";
import { overallProgress, phaseMessage } from "@/lib/store";
import type { Session } from "@/lib/types";
import { CheckIcon, CopyIcon } from "./Icons";

const CELLS = 10;

function SkillMeter({ level }: { level: number }) {
  const filled = Math.max(0, Math.min(LEVEL_NAMES.length - 1, level)) * 2;
  return (
    <span
      className="skill-meter"
      role="img"
      aria-label={`Level ${level} of 5: ${LEVEL_NAMES[level]}`}
    >
      <span className="blocks" aria-hidden="true">
        <span className="blocks-on">{"█".repeat(filled)}</span>
        <span className="blocks-off">{"░".repeat(CELLS - filled)}</span>
      </span>
      <span className="level-num" aria-hidden="true">
        {level}/5
      </span>
    </span>
  );
}

export function Ledger({ session }: { session: Session }) {
  const [copied, setCopied] = useState(false);
  const pct = overallProgress(session);
  const total = session.subskills.length;

  async function copyState() {
    try {
      await navigator.clipboard.writeText(
        JSON.stringify(
          {
            topic: session.topic,
            targetLevel: session.targetLevel,
            phase: session.phase,
            subskills: session.subskills,
            focusId: session.focusId,
            messages: session.messages,
          },
          null,
          2
        )
      );
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // clipboard blocked; nothing to recover
    }
  }

  return (
    <div className="ledger">
      <div className="ledger-head">
        <div className="ledger-top">
          <span className="eyebrow">Mastery</span>
          <span className="ledger-pct" aria-label={`${pct} percent`}>
            {pct}%
          </span>
        </div>
        <div
          className="overall-track"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          aria-label="Overall mastery"
        >
          <span style={{ width: `${pct}%` }} />
        </div>
        <p className="ledger-sub">
          {session.subskills.length
            ? `${total} subskill${total === 1 ? "" : "s"} · target ${session.targetLevel}/5`
            : "Skill map appears after the first reply."}
        </p>
      </div>

      {total > 0 && (
        <ul className="skills">
          {session.subskills.map((s) => {
            const current = s.id === session.focusId && session.phase !== "complete";
            const level = Math.max(0, Math.min(5, s.level));
            return (
              <li key={s.id} className={`skill ${current ? "is-current" : ""}`}>
                <div className="skill-row">
                  <span className="skill-name">{s.name}</span>
                  <span className={`skill-tag ${s.level >= 4 ? "tag-earned" : ""}`}>
                    {current ? "Current focus" : LEVEL_NAMES[level]}
                  </span>
                </div>
                <SkillMeter level={level} />
              </li>
            );
          })}
        </ul>
      )}

      <p className="ledger-note">
        <strong>Phase · {session.phase === "diagnostic" ? "Diagnostic" : session.phase === "teaching" ? "Guided practice" : session.phase === "assessment" ? "Final assessment" : "Complete"}</strong>
        <br />
        {phaseMessage(session.phase)}
      </p>

      {session.phase === "complete" && session.summary && (
        <div className="ledger-result">
          <span className="eyebrow">Result</span>
          <p>{session.summary}</p>
          {!!session.weakAreas?.length && (
            <>
              <span className="eyebrow">Review next</span>
              <ul>
                {session.weakAreas.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}

      <div className="ledger-scale" aria-label="Level scale">
        <span>0 unaware</span>
        <span>3 with help</span>
        <span>5 can teach</span>
      </div>

      {total > 0 && (
        <button type="button" className="text-btn copy-state" onClick={copyState}>
          {copied ? <CheckIcon width={16} height={16} /> : <CopyIcon width={16} height={16} />}
          {copied ? "Copied Saved State" : "Copy Saved State"}
        </button>
      )}
    </div>
  );
}

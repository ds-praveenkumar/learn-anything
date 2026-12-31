"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Ledger } from "@/components/Ledger";
import { Markdown } from "@/components/Markdown";
import { SettingsSheet } from "@/components/SettingsSheet";
import { Sheet } from "@/components/Sheet";
import { ThinkingIndicator } from "@/components/ThinkingIndicator";
import {
  AlertIcon,
  ArrowUpIcon,
  LedgerMark,
  LogOutIcon,
  MicIcon,
  PanelLeftIcon,
  PlusIcon,
  ShieldIcon,
  SlidersIcon,
  SpeakerIcon,
  TrashIcon,
} from "@/components/Icons";
import { logoutAction } from "@/lib/admin-actions";
import { cleanErrorMessage } from "@/lib/errors";
import { PHASE_LABEL, SUGGESTIONS } from "@/lib/providers";
import { startPrompt } from "@/lib/prompt";
import { overallProgress } from "@/lib/store";
import {
  cancelListening,
  ensureEngine,
  finishListening,
  preferredAsrLang,
  speak,
  startListening,
  stopSpeaking,
} from "@/lib/voice";
import type {
  Message,
  Phase,
  PublicUser,
  Session,
  TutorResult,
  UserSettings,
} from "@/lib/types";

const COMMANDS = ["Harder", "Easier", "Just tell me"];

function canTutor(settings: UserSettings | null): settings is UserSettings {
  return Boolean(settings && settings.hasKey && settings.model.trim());
}

type VoiceState = "idle" | "loading" | "listening" | "thinking" | "speaking" | "error";

export function TutorApp({ user }: { user: PublicUser }) {
  const [hydrated, setHydrated] = useState(false);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const skipSaveRef = useRef(true);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [config, setConfig] = useState<UserSettings | null>(null);

  const [topic, setTopic] = useState("");
  const [targetLevel, setTargetLevel] = useState(4);
  const [homeError, setHomeError] = useState<string | null>(null);

  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [progressOpen, setProgressOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsNotice, setSettingsNotice] = useState<string | null>(null);
  const [pendingStart, setPendingStart] = useState<{ topic: string; level: number } | null>(null);
  const [pendingSend, setPendingSend] = useState<string | null>(null);

  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [pulse, setPulse] = useState(0);

  const [voiceOn, setVoiceOn] = useState(false);
  const [voiceState, setVoiceState] = useState<VoiceState>("idle");
  const [voiceText, setVoiceText] = useState("");
  const [voiceNote, setVoiceNote] = useState<string | null>(null);

  const threadRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const topicRef = useRef<HTMLInputElement>(null);

  const active = useMemo(
    () => sessions.find((s) => s.id === activeId) ?? null,
    [sessions, activeId]
  );

  // Latest values for the voice callbacks, which outlive a single render.
  const voiceOnRef = useRef(false);
  const activeRef = useRef<Session | null>(null);
  const loadingRef = useRef(false);
  const configRef = useRef<UserSettings | null>(null);
  const speechSeqRef = useRef(0);
  const sendMessageRef = useRef<(raw?: string) => void>(() => {});
  const beginListeningRef = useRef<() => void>(() => {});
  const speakReplyRef = useRef<(reply: string, sessionId: string) => void>(() => {});
  activeRef.current = active;
  loadingRef.current = loading;
  configRef.current = config;

  // Load saved tutor settings and sessions from the account.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [stateRes, settingsRes] = await Promise.all([
          fetch("/api/state", { cache: "no-store" }),
          fetch("/api/settings", { cache: "no-store" }),
        ]);
        if (stateRes.status === 401 || settingsRes.status === 401) {
          window.location.assign("/login");
          return;
        }
        if (!stateRes.ok) throw new Error("load failed");
        const data = await stateRes.json();
        if (settingsRes.ok) {
          const s = await settingsRes.json();
          if (!cancelled && s && typeof s.provider === "string") {
            setConfig({
              provider: s.provider,
              model: typeof s.model === "string" ? s.model : "",
              hasKey: Boolean(s.hasKey),
            });
          }
        }
        if (cancelled) return;
        const saved: Session[] = Array.isArray(data.sessions) ? data.sessions : [];
        setSessions(saved);
        if (saved.length) {
          const latest = [...saved].sort((a, b) => b.updatedAt - a.updatedAt)[0];
          setActiveId(latest.id);
        }
      } catch {
        if (!cancelled) setSaveStatus("error");
      } finally {
        if (!cancelled) setHydrated(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Debounced save of session state to the account's blob storage.
  useEffect(() => {
    if (!hydrated) return;
    if (skipSaveRef.current) {
      skipSaveRef.current = false;
      return;
    }
    setSaveStatus("saving");
    const t = window.setTimeout(async () => {
      try {
        const res = await fetch("/api/state", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessions }),
        });
        setSaveStatus(res.ok ? "saved" : "error");
      } catch {
        setSaveStatus("error");
      }
    }, 600);
    return () => window.clearTimeout(t);
  }, [sessions, hydrated]);

  // Keep the newest turn in view.
  useEffect(() => {
    const el = threadRef.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollTo({ top: el.scrollHeight, behavior: reduce ? "auto" : "smooth" });
  }, [active?.messages.length, activeId, loading, error]);

  useEffect(() => {
    if (!pulse) return;
    const t = window.setTimeout(() => setPulse(0), 900);
    return () => window.clearTimeout(t);
  }, [pulse]);

  useEffect(() => {
    if (!sidebarOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setSidebarOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sidebarOpen]);

  // Switching sessions while in voice mode: drop the current turn and pick up the new one.
  useEffect(() => {
    if (!voiceOnRef.current) return;
    speechSeqRef.current++;
    stopSpeaking();
    cancelListening();
    setVoiceText("");
    setVoiceNote(null);
    setVoiceState("idle");
    const s = activeRef.current;
    if (!s || loadingRef.current) return;
    const last = s.messages[s.messages.length - 1];
    if (last?.role === "assistant") speakReplyRef.current(last.content, s.id);
    else beginListeningRef.current();
  }, [activeId]);

  useEffect(() => {
    return () => {
      speechSeqRef.current++;
      stopSpeaking();
      cancelListening();
    };
  }, []);

  const callTutor = useCallback(
    async (session: Session, messages: Message[]): Promise<TutorResult> => {
      let res: Response;
      try {
        res = await fetch("/api/tutor", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ session, messages }),
        });
      } catch {
        throw new Error(
          "Couldn't reach the tutor. Check your internet connection and try again."
        );
      }
      let data: unknown = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }
      if (!res.ok) {
        const raw = (data as { error?: unknown } | null)?.error;
        throw new Error(cleanErrorMessage(raw, res.status));
      }
      if (!data || typeof data !== "object") {
        throw new Error("The tutor sent an unreadable reply. Try again.");
      }
      return data as TutorResult;
    },
    []
  );

  const applyResult = useCallback((id: string, result: TutorResult) => {
    setSessions((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s;
        const subskills = result.subskills?.length ? result.subskills : s.subskills;
        let focusId = result.focusId !== undefined ? result.focusId : s.focusId;
        if (focusId && !subskills.some((x) => x.id === focusId)) focusId = s.focusId;
        const phase: Phase = result.phase ?? s.phase;
        return {
          ...s,
          phase,
          subskills,
          focusId,
          summary: result.summary ?? s.summary,
          weakAreas: result.weakAreas ?? s.weakAreas,
          messages: [...s.messages, { role: "assistant", content: result.reply }],
          updatedAt: Date.now(),
        };
      })
    );
  }, []);

  // Voice mode: the tutor reads its reply aloud, then listens for the spoken answer.
  const speakReply = useCallback((reply: string, sessionId: string) => {
    if (!voiceOnRef.current) return;
    const seq = ++speechSeqRef.current;
    setVoiceText("");
    setVoiceState("speaking");
    speak(reply, () => {
      if (seq !== speechSeqRef.current || !voiceOnRef.current) return;
      if (activeRef.current?.id === sessionId && !loadingRef.current) {
        beginListeningRef.current();
      } else {
        setVoiceState("idle");
      }
    });
  }, []);
  speakReplyRef.current = speakReply;

  const beginListening = useCallback(async () => {
    if (!voiceOnRef.current) return;
    if (!activeRef.current || loadingRef.current) return;
    if (!canTutor(configRef.current)) return;
    setVoiceNote(null);
    setVoiceText("");
    setVoiceState("loading");
    try {
      await ensureEngine((got, total) => {
        if (total) {
          setVoiceNote(
            `Downloading speech model… ${Math.min(100, Math.round((got / total) * 100))}%`
          );
        }
      });
      if (!voiceOnRef.current) {
        setVoiceState("idle");
        return;
      }
      setVoiceNote(null);
      await startListening(preferredAsrLang(), {
        onPartial: (t) => setVoiceText(t),
        onTurn: (t) => {
          setVoiceText("");
          if (!t.trim()) {
            setVoiceState("idle");
            return;
          }
          setVoiceState("thinking");
          sendMessageRef.current(t);
        },
        onError: (msg) => {
          setVoiceNote(msg);
          setVoiceState("error");
        },
      });
      if (!voiceOnRef.current) return;
      setVoiceNote(null);
      setVoiceState("listening");
    } catch (e) {
      if (!voiceOnRef.current) {
        setVoiceState("idle");
        return;
      }
      setVoiceNote(
        e instanceof DOMException && e.name === "NotAllowedError"
          ? "Microphone access was blocked. Allow it in your browser and try again."
          : e instanceof Error
            ? e.message
            : "Voice input is unavailable."
      );
      setVoiceState("error");
    }
  }, []);
  beginListeningRef.current = () => void beginListening();

  const toggleVoice = useCallback(() => {
    if (voiceOnRef.current) {
      voiceOnRef.current = false;
      setVoiceOn(false);
      speechSeqRef.current++;
      stopSpeaking();
      cancelListening();
      setVoiceText("");
      setVoiceNote(null);
      setVoiceState("idle");
      return;
    }
    voiceOnRef.current = true;
    setVoiceOn(true);
    setVoiceText("");
    setVoiceNote(null);
    const s = activeRef.current;
    const last = s?.messages[s.messages.length - 1];
    if (s && last?.role === "assistant" && !loadingRef.current) {
      speakReply(last.content, s.id);
    } else {
      void beginListening();
    }
  }, [beginListening, speakReply]);

  const runTurn = useCallback(
    async (session: Session, history: Message[]) => {
      setLoading(true);
      setError(null);
      try {
        const result = await callTutor(session, history);
        applyResult(session.id, result);
        speakReply(result.reply, session.id);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Something went wrong. Try again.");
        if (voiceOnRef.current) setVoiceState("idle");
      } finally {
        setLoading(false);
      }
    },
    [applyResult, callTutor, speakReply]
  );

  const beginSession = useCallback(
    (rawTopic: string, level: number) => {
      const clean = rawTopic.trim().slice(0, 80);
      const id =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `s-${Date.now()}`;
      const now = Date.now();
      const session: Session = {
        id,
        topic: clean,
        targetLevel: level,
        phase: "diagnostic",
        subskills: [],
        focusId: null,
        messages: [],
        createdAt: now,
        updatedAt: now,
      };
      setSessions((prev) => [session, ...prev]);
      setActiveId(id);
      setTopic("");
      setHomeError(null);
      setInput("");
      setError(null);
      setProgressOpen(false);
      setSidebarOpen(false);
      void runTurn(session, [{ role: "user", content: startPrompt(clean, level) }]);
    },
    [runTurn]
  );

  function handleStart(e?: React.FormEvent) {
    e?.preventDefault();
    const clean = topic.trim();
    if (clean.length < 2) {
      setHomeError("Enter a topic you want to learn — at least two characters.");
      return;
    }
    if (!canTutor(config)) {
      setPendingStart({ topic: clean, level: targetLevel });
      setSettingsNotice(
        "Add an AI provider key to start your session. It's saved with your account for next time."
      );
      setSettingsOpen(true);
      return;
    }
    beginSession(clean, targetLevel);
  }

  async function handleSaveSettings(input: {
    provider: UserSettings["provider"];
    model: string;
    apiKey?: string;
  }) {
    const res = await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    let data: unknown = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    if (!res.ok) {
      throw new Error(cleanErrorMessage((data as { error?: unknown } | null)?.error, res.status));
    }
    const saved = data as UserSettings;
    setConfig(saved);
    setSettingsOpen(false);
    setSettingsNotice(null);
    const p = pendingStart;
    const text = pendingSend;
    setPendingStart(null);
    setPendingSend(null);
    if (p) {
      beginSession(p.topic, p.level);
    } else if (text) {
      sendMessage(text, saved);
    }
  }

  function handleSettingOpen() {
    setPendingStart(null);
    setPendingSend(null);
    setSettingsNotice(null);
    setSettingsOpen(true);
  }

  function requireKey(textToSend?: string) {
    if (textToSend !== undefined) setPendingSend(textToSend);
    setSettingsNotice(
      "Add an AI provider key to continue this session. It's saved securely with your account."
    );
    setSettingsOpen(true);
  }

  function sendMessage(raw?: string, cfgOverride?: UserSettings) {
    const text = (raw ?? input).trim();
    if (!text || loading || !active) return;
    if (/^show progress$/i.test(text)) {
      showProgress();
      return;
    }
    const cfg = cfgOverride ?? config;
    if (!canTutor(cfg)) {
      requireKey(text);
      return;
    }
    if (voiceOnRef.current) {
      speechSeqRef.current++;
      stopSpeaking();
      cancelListening();
      setVoiceText("");
      setVoiceNote(null);
      setVoiceState("thinking");
    }
    const next: Session = {
      ...active,
      messages: [...active.messages, { role: "user", content: text }],
      updatedAt: Date.now(),
    };
    setSessions((prev) => prev.map((s) => (s.id === active.id ? next : s)));
    setInput("");
    if (inputRef.current) inputRef.current.style.height = "auto";
    void runTurn(next, next.messages);
  }
  sendMessageRef.current = sendMessage;

  function retry() {
    if (!active || loading) return;
    if (!canTutor(config)) {
      requireKey();
      return;
    }
    const history: Message[] = active.messages.length
      ? active.messages
      : [{ role: "user", content: startPrompt(active.topic, active.targetLevel) }];
    void runTurn(active, history);
  }

  function showProgress() {
    if (typeof window !== "undefined" && window.matchMedia("(min-width: 1180px)").matches) {
      setPulse((p) => p + 1);
    } else {
      setProgressOpen(true);
    }
  }

  function newSession() {
    setActiveId(null);
    setError(null);
    setInput("");
    setSidebarOpen(false);
    setSettingsNotice(null);
    setPendingSend(null);
    setHomeError(null);
  }

  function selectSession(id: string) {
    setActiveId(id);
    setError(null);
    setSidebarOpen(false);
  }

  function deleteSession(id: string) {
    setConfirmId(null);
    setSessions((prev) => {
      const rest = prev.filter((s) => s.id !== id);
      if (id === activeId) {
        const next = [...rest].sort((a, b) => b.updatedAt - a.updatedAt)[0];
        setActiveId(next ? next.id : null);
      }
      return rest;
    });
  }

  const showSidebar = hydrated && sessions.length > 0;
  const pct = active ? overallProgress(active) : 0;
  const thinkingKind: "start" | "turn" | "assessment" =
    active && active.messages.length === 0
      ? "start"
      : active?.phase === "assessment"
        ? "assessment"
        : "turn";
  const initials =
    user.name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "U";
  const saveLabel =
    saveStatus === "saving"
      ? "Saving…"
      : saveStatus === "saved"
        ? "All changes saved"
        : saveStatus === "error"
          ? "Couldn’t sync with your account"
          : "Sessions save to your account";

  if (!hydrated) {
    return (
      <div className="boot">
        <span className="brand-mark">
          <LedgerMark size={20} />
        </span>
        <p role="status">Loading your sessions…</p>
      </div>
    );
  }

  return (
    <div
      className={`app ${showSidebar ? "with-sidebar" : ""} ${active ? "with-inspector" : ""}`}
    >
      {showSidebar && (
        <>
          <aside className={`sidebar ${sidebarOpen ? "is-open" : ""}`} aria-label="Sessions">
            <div className="brand">
              <span className="brand-mark">
                <LedgerMark size={18} />
              </span>
              <span className="brand-name">Learn Anything</span>
            </div>
            <button type="button" className="btn-new" onClick={newSession}>
              <PlusIcon width={18} height={18} />
              New Session
            </button>
            <p className="sidebar-label">Sessions</p>
            <ul className="session-list">
              {sessions
                .slice()
                .sort((a, b) => b.updatedAt - a.updatedAt)
                .map((s) => {
                  const isActive = s.id === activeId;
                  const confirming = confirmId === s.id;
                  return (
                    <li key={s.id} className={`session-item ${isActive ? "is-active" : ""}`}>
                      {confirming ? (
                        <div className="delete-confirm" role="group" aria-label={`Delete ${s.topic}?`}>
                          <span>Delete this session?</span>
                          <div>
                            <button type="button" className="text-btn danger" onClick={() => deleteSession(s.id)}>
                              Delete
                            </button>
                            <button type="button" className="text-btn" onClick={() => setConfirmId(null)}>
                              Keep
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="session-main"
                            onClick={() => selectSession(s.id)}
                            aria-current={isActive ? "page" : undefined}
                          >
                            <span className="session-title">{s.topic}</span>
                            <span className="session-meta">
                              {PHASE_LABEL[s.phase]} · {overallProgress(s)}%
                            </span>
                          </button>
                          <button
                            type="button"
                            className="icon-btn session-del"
                            aria-label={`Delete session ${s.topic}`}
                            onClick={() => setConfirmId(s.id)}
                          >
                            <TrashIcon width={16} height={16} />
                          </button>
                        </>
                      )}
                    </li>
                  );
                })}
            </ul>
            <div className="sidebar-foot">
              <div className="user-row">
                <span className="user-avatar" aria-hidden="true">
                  {initials}
                </span>
                <span className="user-id">
                  <span className="user-name">{user.name}</span>
                  <span className="user-email">{user.email}</span>
                </span>
              </div>
              {user.role === "admin" && (
                <Link href="/admin" className="nav-btn">
                  <ShieldIcon width={18} height={18} />
                  Admin
                </Link>
              )}
              <button type="button" className="nav-btn" onClick={handleSettingOpen}>
                <SlidersIcon width={18} height={18} />
                Settings
              </button>
              <form action={logoutAction}>
                <button type="submit" className="nav-btn">
                  <LogOutIcon width={18} height={18} />
                  Log Out
                </button>
              </form>
              <p className={`sidebar-note ${saveStatus === "error" ? "is-error" : ""}`}>
                {saveLabel}
              </p>
            </div>
          </aside>
          {sidebarOpen && (
            <button
              type="button"
              className="scrim"
              aria-label="Close sessions"
              onClick={() => setSidebarOpen(false)}
            />
          )}
        </>
      )}

      <main className="main">
        {active ? (
          <div className="session-view">
            <header className="toolbar">
              {showSidebar && (
                <button
                  type="button"
                  className="icon-btn toolbar-sidebar"
                  aria-label="Show sessions"
                  onClick={() => setSidebarOpen(true)}
                >
                  <PanelLeftIcon />
                </button>
              )}
              <div className="toolbar-title">
                <h1>{active.topic}</h1>
                <p>
                  {PHASE_LABEL[active.phase]} · Target {active.targetLevel}/5
                </p>
              </div>
              <button
                type="button"
                className={`toolbar-progress toolbar-voice ${voiceOn ? "is-on" : ""}`}
                aria-pressed={voiceOn}
                aria-label={voiceOn ? "Turn voice mode off" : "Turn voice mode on"}
                title={
                  canTutor(config)
                    ? voiceOn
                      ? "Turn voice mode off"
                      : "Voice mode: the tutor speaks and listens"
                    : "Add an AI provider key to use voice mode"
                }
                disabled={!canTutor(config)}
                onClick={toggleVoice}
              >
                <MicIcon width={16} height={16} />
                <span className="toolbar-label">Voice</span>
              </button>
              <button
                type="button"
                className="toolbar-progress"
                onClick={showProgress}
                aria-label={`Show mastery, ${pct} percent`}
              >
                <span className="toolbar-pct">{pct}%</span>
                <span className="toolbar-label">Mastery</span>
              </button>
              {loading && (
                <div className="request-track" role="progressbar" aria-label="Tutor is responding">
                  <span />
                </div>
              )}
            </header>

            <div className="thread" ref={threadRef}>
              <div className="thread-inner">
                {active.messages.map((m, i) =>
                  m.role === "user" ? (
                    <div key={i} className="turn user">
                      <div className="bubble-user">{m.content}</div>
                    </div>
                  ) : (
                    <div key={i} className="turn tutor">
                      <span className="turn-mark" aria-hidden="true">
                        <LedgerMark size={14} />
                      </span>
                      <div className="bubble-tutor">
                        <span className="sr-only">Tutor: </span>
                        <Markdown text={m.content} />
                      </div>
                    </div>
                  )
                )}
                {loading && <ThinkingIndicator kind={thinkingKind} />}
              </div>
            </div>

            {error && (
              <div className="error-banner" role="alert">
                <span className="error-icon" aria-hidden="true">
                  <AlertIcon width={18} height={18} />
                </span>
                <span className="error-text">{error}</span>
                <button type="button" className="btn-secondary small" onClick={retry} disabled={loading}>
                  Try Again
                </button>
              </div>
            )}

            <footer className="composer-dock">
              {!canTutor(config) && (
                <div className="key-needed" role="note">
                  <span>Add an AI provider key to continue this session.</span>
                  <button type="button" className="text-btn" onClick={() => requireKey()}>
                    Add Key
                  </button>
                </div>
              )}
              {voiceOn && (
                <div className={`voice-bar is-${voiceState}`} role="status" aria-live="polite">
                  <span className="voice-state" aria-hidden="true">
                    {voiceState === "speaking" ? (
                      <SpeakerIcon width={16} height={16} />
                    ) : (
                      <MicIcon width={16} height={16} />
                    )}
                  </span>
                  <span className="voice-msg">
                    {voiceNote
                      ? voiceNote
                      : voiceState === "loading"
                        ? "Preparing the speech engine…"
                        : voiceState === "listening"
                          ? voiceText || "Listening — speak your answer."
                          : voiceState === "thinking"
                            ? "Thinking…"
                            : voiceState === "speaking"
                              ? "Tutor is speaking…"
                              : "Voice mode is on."}
                  </span>
                  {voiceState === "listening" && (
                    <button type="button" className="text-btn" onClick={() => finishListening()}>
                      Done
                    </button>
                  )}
                  {voiceState === "speaking" && (
                    <button type="button" className="text-btn" onClick={() => stopSpeaking()}>
                      Skip
                    </button>
                  )}
                  {(voiceState === "idle" || voiceState === "error") && (
                    <button type="button" className="text-btn" onClick={() => void beginListening()}>
                      Listen
                    </button>
                  )}
                </div>
              )}
              <div className="chips" aria-label="Tutor commands">
                <button type="button" className="chip" onClick={showProgress}>
                  Show Progress
                </button>
                {COMMANDS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className="chip"
                    disabled={loading}
                    onClick={() => sendMessage(c)}
                  >
                    {c}
                  </button>
                ))}
              </div>
              <form
                className="composer"
                onSubmit={(e) => {
                  e.preventDefault();
                  sendMessage();
                }}
              >
                <label htmlFor="answer" className="sr-only">
                  Your answer
                </label>
                <textarea
                  id="answer"
                  ref={inputRef}
                  rows={1}
                  value={input}
                  disabled={loading}
                  placeholder={
                    active.phase === "complete"
                      ? "Ask a follow-up or revisit a weak area…"
                      : active.phase === "diagnostic"
                        ? "Type your answer…"
                        : "Explain your reasoning…"
                  }
                  onChange={(e) => {
                    setInput(e.target.value);
                    e.target.style.height = "auto";
                    e.target.style.height = `${Math.min(e.target.scrollHeight, 140)}px`;
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      sendMessage();
                    }
                  }}
                />
                <button
                  type="submit"
                  className={`send-btn ${loading ? "is-loading" : ""}`}
                  aria-label={loading ? "Tutor is responding" : "Send Answer"}
                  disabled={loading || !input.trim()}
                >
                  {loading ? <span className="send-spinner" aria-hidden="true" /> : <ArrowUpIcon />}
                </button>
              </form>
              <p className="composer-note">
                AI tutor · answers can be wrong
                <span className="keys-hint"> · Enter to send, Shift+Enter for a new line</span>
              </p>
            </footer>
          </div>
        ) : (
          <div className="home">
            <header className="home-top">
              <div className="brand home-brand">
                <span className="brand-mark">
                  <LedgerMark size={18} />
                </span>
                <span className="brand-name">Learn Anything</span>
              </div>
              <div className="home-actions">
                {user.role === "admin" && (
                  <Link href="/admin" className="text-btn home-admin-link">
                    Admin
                  </Link>
                )}
                {showSidebar && (
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label="Show sessions"
                    onClick={() => setSidebarOpen(true)}
                  >
                    <PanelLeftIcon />
                  </button>
                )}
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="Tutor Settings"
                  onClick={handleSettingOpen}
                >
                  <SlidersIcon />
                </button>
                <form action={logoutAction}>
                  <button type="submit" className="icon-btn" aria-label="Log Out">
                    <LogOutIcon />
                  </button>
                </form>
              </div>
            </header>

            <div className="home-body">
              {saveStatus === "error" && (
                <p className="notice home-notice" role="alert">
                  We couldn&apos;t load your saved sessions. Check your connection and refresh the
                  page to try again.
                </p>
              )}
              <div className="hero">
                <h1>What do you want to master?</h1>
                <p className="lede">
                  A tutor that asks the questions. You do the reasoning. Every level is earned
                  through real answers, one question at a time.
                </p>
              </div>

              <form className="starter" onSubmit={handleStart} noValidate>
                <label htmlFor="topic" className="sr-only">
                  Topic you want to learn
                </label>
                <input
                  id="topic"
                  ref={topicRef}
                  className="topic-input"
                  type="text"
                  value={topic}
                  onChange={(e) => {
                    setTopic(e.target.value);
                    if (homeError) setHomeError(null);
                  }}
                  placeholder="e.g. Bayesian statistics"
                  autoComplete="off"
                  maxLength={80}
                  autoFocus
                />
                <div className="starter-row">
                  <div className="segmented" role="group" aria-label="Target level">
                    <button
                      type="button"
                      aria-pressed={targetLevel === 4}
                      className={targetLevel === 4 ? "is-on" : ""}
                      onClick={() => setTargetLevel(4)}
                    >
                      Solid · 4/5
                    </button>
                    <button
                      type="button"
                      aria-pressed={targetLevel === 5}
                      className={targetLevel === 5 ? "is-on" : ""}
                      onClick={() => setTargetLevel(5)}
                    >
                      Mastery · 5/5
                    </button>
                  </div>
                  <button type="submit" className="btn-primary">
                    Start Session
                  </button>
                </div>
                {homeError && (
                  <p className="form-error" role="alert">
                    {homeError}
                  </p>
                )}
              </form>

              <div className="suggestions">
                <p className="suggestions-label">Or try one of these</p>
                <div className="suggestion-list">
                  {SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      className="chip"
                      onClick={() => {
                        setTopic(s);
                        setHomeError(null);
                        topicRef.current?.focus();
                      }}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              <p className="fineprint home-fineprint">
                AI-generated questions can be wrong — verify important facts.
              </p>
            </div>
          </div>
        )}
      </main>

      {active && (
        <aside className={`inspector ${pulse ? "is-pulse" : ""}`} aria-label="Mastery panel">
          <Ledger session={active} />
        </aside>
      )}

      <SettingsSheet
        open={settingsOpen}
        config={config}
        notice={settingsNotice}
        onClose={() => {
          setSettingsOpen(false);
          setPendingStart(null);
          setPendingSend(null);
          setSettingsNotice(null);
        }}
        onSave={handleSaveSettings}
      />

      {active && (
        <Sheet open={progressOpen} onClose={() => setProgressOpen(false)} title="Mastery">
          <Ledger session={active} />
        </Sheet>
      )}

      <span className="sr-only" aria-live="polite">
        {pulse ? "Mastery panel updated." : ""}
      </span>
    </div>
  );
}

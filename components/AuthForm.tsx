"use client";

import Link from "next/link";
import { useState } from "react";
import { LedgerMark } from "./Icons";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const isSignup = mode === "signup";
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/auth/${isSignup ? "signup" : "login"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isSignup ? { name, email, password } : { email, password }),
      });
      let data: { error?: string } = {};
      try {
        data = await res.json();
      } catch {
        // fall through to generic message
      }
      if (!res.ok) {
        setError(data.error || "Something went wrong. Try again.");
        setLoading(false);
        return;
      }
      window.location.assign("/");
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.");
      setLoading(false);
    }
  }

  return (
    <main className="auth">
      <div className="auth-card">
        <div className="auth-brand">
          <span className="brand-mark">
            <LedgerMark size={18} />
          </span>
          <span className="brand-name">Learn Anything</span>
        </div>
        <div className="auth-head">
          <h1>{isSignup ? "Create your account" : "Log in"}</h1>
          <p className="lede">
            {isSignup
              ? "Save every tutoring session to your account and pick up where you left off."
              : "Pick up your sessions and mastery progress where you left off."}
          </p>
        </div>

        <form className="form" onSubmit={submit} noValidate>
          {isSignup && (
            <div className="field">
              <label htmlFor="auth-name">Name</label>
              <input
                id="auth-name"
                type="text"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={60}
                required
              />
            </div>
          )}
          <div className="field">
            <label htmlFor="auth-email">Email</label>
            <input
              id="auth-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="auth-password">Password</label>
            <input
              id="auth-password"
              type="password"
              autoComplete={isSignup ? "new-password" : "current-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={isSignup ? 8 : undefined}
              required
            />
            {isSignup && <p className="field-hint">At least 8 characters.</p>}
          </div>

          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}

          <button type="submit" className="btn-primary auth-submit" disabled={loading}>
            {loading
              ? isSignup
                ? "Creating Account…"
                : "Logging In…"
              : isSignup
                ? "Create Account"
                : "Log In"}
          </button>
        </form>

        <p className="auth-switch">
          {isSignup ? "Already have an account? " : "New to Learn Anything? "}
          <Link href={isSignup ? "/login" : "/signup"}>
            {isSignup ? "Log In" : "Create Account"}
          </Link>
        </p>
      </div>
    </main>
  );
}

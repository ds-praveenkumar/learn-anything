# Learn Anything

A self-learning portal built on the [Socratic Tutor skill](https://github.com/janestreet/agent_skills/blob/master/socratic-tutor/SKILL.md?plain=1), designed with Apple's Human Interface Guidelines and the ui-design system.

- **Diagnostic placement** — 3–5 probing questions before any teaching
- **Skill map (levels 0–5)** — rendered as a mono block-meter "Mastery" ledger with overall progress
- **One question at a time** — strict, evidence-based level changes; wrong answers get narrower questions, not answers
- **Spaced review, final assessment, completion summary** with weak areas
- **Commands** — Show Progress, Harder, Easier, Just tell me, Copy Saved State
- **Accounts** — sign up / log in with email and password; every session is saved to the account in Neon Postgres
- **Admin page** — `/admin` shows users, activity stats, recent sessions, role management, and account deletion
- **Light/dark** appearance follows the system

## Storage & auth (Neon Postgres)

- **Database**: Neon Postgres project `learn-anything` with tables `users`, `auth_sessions`, and `user_state` (`sessions jsonb`). All account and tutor data persists in Postgres; `/api/state` upserts the signed-in user's sessions.
- **Sessions** use an HttpOnly, SameSite=Lax cookie with a random 256-bit token; only the token hash is stored in `auth_sessions`.
- **Passwords** are hashed with scrypt and a per-user salt.
- **Admin access** is granted to emails listed in `ADMIN_EMAILS` (comma-separated); admins can promote or demote other users.
- Deleting a user cascades to their auth sessions and saved tutor state.

Environment variables (configured on the Vercel project):

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Neon Postgres pooled connection string |
| `ADMIN_EMAILS` | Comma-separated emails that receive the admin role on signup |

For local development run `vercel env pull .env.local` after linking the project. Point your local `.env.local` `DATABASE_URL` at a separate Neon branch (e.g. `dev`, created from the default branch) so local testing never touches production data; the `dev` branch already has the same schema.

Schema (already applied to the Neon project):

```sql
CREATE TABLE users (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  email text NOT NULL UNIQUE,
  role text NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_login_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE auth_sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE TABLE user_state (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  sessions jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);
```

## Bring your own AI key

The app ships with no server-side LLM key. On first **Start Session** it asks for a provider key (OpenAI, Google Gemini, Groq, or OpenRouter). The key is kept in tab memory only, forwarded per request by `/api/tutor` to a fixed allowlisted provider endpoint, and is never persisted in storage or on the server. Only the provider and model are saved to `localStorage`. `/api/tutor` and `/api/state` require a logged-in session.

## Run locally

```bash
npm install
vercel env pull .env.local
npm run dev
```

## Deploy

```bash
vercel --prod
```

## How it works

- `lib/prompt.ts` — the Socratic Tutor skill instructions plus a JSON output protocol
- `lib/db.ts` / `lib/auth.ts` / `lib/tutor-state.ts` — Neon client, accounts, password/session handling, and saved tutor state
- `app/api/auth/*` — signup, login, logout
- `app/api/state` — load and save the signed-in user's tutor sessions
- `app/api/tutor/route.ts` — authenticated provider proxy
- `app/page.tsx` + `components/TutorApp.tsx` — session lifecycle, chat, commands, server-backed persistence
- `app/login`, `app/signup`, `components/AuthForm.tsx` — authentication screens
- `app/admin/page.tsx` + `lib/admin.ts` + `lib/admin-actions.ts` — admin dashboard and server actions
- `components/Ledger.tsx` — skill map / mastery panel

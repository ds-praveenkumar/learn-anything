# Learn Anything

A self-learning portal built on the [Socratic Tutor skill](https://github.com/janestreet/agent_skills/blob/master/socratic-tutor/SKILL.md?plain=1), designed with Apple's Human Interface Guidelines and the ui-design system.

- **Diagnostic placement** — 3–5 probing questions before any teaching
- **Skill map (levels 0–5)** — rendered as a mono block-meter "Mastery" ledger with overall progress
- **One question at a time** — strict, evidence-based level changes; wrong answers get narrower questions, not answers
- **Spaced review, final assessment, completion summary** with weak areas
- **Commands** — Show Progress, Harder, Easier, Just tell me, Copy Saved State
- **Accounts** — sign up / log in with email and password; every session is saved to the account in Vercel Blob
- **Admin page** — `/admin` shows users, activity stats, recent sessions, role management, and account deletion
- **Light/dark** appearance follows the system

## Storage & auth

- **Vercel Blob (private store)** holds `users/`, `sessions/`, and `state/` JSON blobs. Session state is synced automatically (debounced) through `/api/state`.
- **Sessions** use an HttpOnly, SameSite=Lax cookie with a random 256-bit token; only the token hash is stored server-side.
- **Passwords** are hashed with scrypt and a per-user salt.
- **Admin access** is granted to emails listed in `ADMIN_EMAILS` (comma-separated); admins can promote or demote other users.

Environment variables (configured on the Vercel project):

| Variable | Purpose |
| --- | --- |
| `BLOB_READ_WRITE_TOKEN` | Added automatically when the Blob store is linked to the project |
| `ADMIN_EMAILS` | Comma-separated emails that receive the admin role on signup |

For local development run `vercel env pull .env.local` after linking the project.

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
- `lib/auth.ts` / `lib/blob.ts` — account, password, session cookie, and private Blob helpers
- `app/api/auth/*` — signup, login, logout
- `app/api/state` — load and save the signed-in user's tutor sessions
- `app/api/tutor/route.ts` — authenticated provider proxy
- `app/page.tsx` + `components/TutorApp.tsx` — session lifecycle, chat, commands, server-backed persistence
- `app/login`, `app/signup`, `components/AuthForm.tsx` — authentication screens
- `app/admin/page.tsx` + `lib/admin.ts` + `lib/admin-actions.ts` — admin dashboard and server actions
- `components/Ledger.tsx` — skill map / mastery panel

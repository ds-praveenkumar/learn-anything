# Learn Anything — Socratic Tutor

A self-learning portal built on the [Socratic Tutor skill](https://github.com/janestreet/agent_skills/blob/master/socratic-tutor/SKILL.md?plain=1), designed with Apple's Human Interface Guidelines.

- **Diagnostic placement** — 3–5 probing questions before any teaching
- **Skill map (levels 0–5)** — rendered as a mono block-meter "Mastery" ledger with overall progress
- **One question at a time** — strict, evidence-based level changes; wrong answers get narrower questions, not answers
- **Spaced review, final assessment, completion summary** with weak areas
- **Commands** — Show Progress, Harder, Easier, Just tell me, Copy Saved State
- **Sessions persist** in `localStorage`; light/dark appearance follows the system

## Bring your own AI key

The app ships with no server-side LLM key. On first **Start Session** it asks for a provider key (OpenAI, Google Gemini, Groq, or OpenRouter). The key is kept in tab memory only, forwarded per request by `/api/tutor` to a fixed allowlisted provider endpoint, and is never persisted in storage or on the server. Only the provider and model are saved to `localStorage`.

## Run locally

```bash
npm install
npm run dev
```

## Deploy

```bash
vercel --prod
```

No environment variables are required.

## How it works

- `lib/prompt.ts` — the Socratic Tutor skill instructions plus a JSON output protocol
- `app/api/tutor/route.ts` — provider proxy; sends session state + history, validates and returns `{ reply, phase, subskills, focusId, summary, weakAreas }`
- `app/page.tsx` — session lifecycle, chat, commands, persistence
- `components/Ledger.tsx` — skill map / mastery panel

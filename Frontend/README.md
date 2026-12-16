# Meridian — Frontend

The Next.js side of Meridian's auth system — login, register, protected
pages, the works. It talks to the FastAPI backend in `../Backend` over
`/api/*`, which Next.js quietly forwards server-side, so the browser never
actually leaves its own origin.

## Stack

Next.js 16 (App Router) + TypeScript, Tailwind v4, Zustand for the one bit
of global state worth keeping, react-hook-form + Zod for forms. No
NextAuth — auth here is hand-rolled on purpose.

## Getting started

Fastest way, from the repo root:

```bash
cd .. && docker compose up --build
```

Just this app, against a backend you already have running somewhere:

```bash
pnpm install
cp .env.example .env   # point API_BASE_URL at your backend if it's not on :8000
pnpm dev
```

Then open `http://localhost:3000`.

## The one env var that matters

`API_BASE_URL` (default `http://localhost:8000/v1`). The `/api/*` rewrite,
the browser's axios client, and `middleware.ts` all read this one value —
so if a request is hitting the wrong place, this is the only place to go
looking.

## Structure

```
src/
  app/            (auth) and (app) route groups — redirect-if-logged-in / redirect-if-logged-out
  components/     auth/  layout/  ui/
  lib/            api/ (axios + the refresh logic), validation/ (zod schemas)
  store/          one small Zustand store, display-only
  types/          shared TS types
  middleware.ts   keeps a session alive across a hard page reload
```

## Testing

```bash
pnpm test
```

One file, `middleware.test.ts` — it's the piece with real logic worth
testing (silent refresh across a reload). The forms and pages are thin
enough that testing them directly wouldn't tell you much.

## Want the "why"?

The session design, the two-axios-instances trick, the backend's full API
contract — all of it lives in [ARCHITECTURE.md](../ARCHITECTURE.md) at the
repo root. This file's just "how do I run this thing."

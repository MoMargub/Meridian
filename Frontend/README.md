# Meridian — Auth Frontend

Next.js (App Router) + TypeScript frontend for the full-stack authentication
technical test. It talks to the FastAPI backend in `../Backend` over HTTP
against the documented contract below — the two were built from the same
contract but stay runnable and testable independently.

## Stack

- Next.js 16 (App Router), TypeScript, Tailwind CSS v4
- Zustand for global auth state
- react-hook-form + Zod for form state and validation
- No NextAuth / Auth.js — auth is hand-rolled against a REST backend

## Running locally

### Option A — Docker Compose (fastest, runs the whole app)

```bash
cd ..
docker compose up --build
```

One command starts Postgres, the backend and this frontend together, all
wired up to talk to each other; `docker compose down` stops all three. See
the root `README.md`.

### Option B — just this app, against a backend you already have running

```bash
pnpm install
cp .env.example .env   # adjust API_BASE_URL if the backend isn't on :8000
pnpm dev
```

Open http://localhost:3000. The backend must be running and reachable at
`API_BASE_URL` (default `http://localhost:8000`).

## Environment variables

| Variable       | Used by                                   | Default                 |
| -------------- | ------------------------------------------ | ------------------------ |
| `API_BASE_URL` | `next.config.ts` rewrites, `lib/api/server.ts` | `http://localhost:8000` |

Only one variable is needed on the frontend: everything the browser calls
goes through `/api/*`, which `next.config.ts` rewrites to the backend
server-side, so the backend's cookies land on the frontend as first-party
(no CORS, no cross-site cookie issues in local dev).

## Expected backend contract

The frontend is written against this API shape. Endpoints are called
relative to `/api` from the browser (see `src/lib/api/auth.ts`).

| Method | Path                 | Body                               | Success                                    |
| ------ | -------------------- | ----------------------------------- | ------------------------------------------- |
| POST   | `/auth/register`     | `{ name, email, password }`         | `201` + user object                         |
| POST   | `/auth/login`        | `{ email, password }`               | `200` + user object; sets session cookies   |
| POST   | `/auth/refresh`      | —                                   | `200`; rotates the access token cookie      |
| POST   | `/auth/logout`       | —                                   | `200`; clears cookies, revokes refresh token |
| GET    | `/users/me`          | —                                   | `200` + `{ id, name, email, role, createdAt }` |

Assumptions baked into the frontend, so the backend should match them:

- **Tokens travel as httpOnly, `SameSite=Lax` cookies** set by the backend
  on `/auth/login` and `/auth/refresh` — never read or stored by frontend
  JavaScript. This is why there's no "Authorization" header anywhere in
  `lib/api/`.
- **401 on any request triggers exactly one silent refresh**, then the
  original request is retried once (`src/lib/api/client.ts`). A second 401
  after that is treated as "not logged in."
- **Error responses carry a `message` or `detail` string** that is safe to
  show the user directly (e.g. "Invalid email or password").
- **Route protection is enforced server-side**, not just in the browser:
  `src/app/(app)/layout.tsx` calls `/users/me` with the incoming request's
  cookies on every request to a protected route and redirects to `/login`
  if it doesn't return a user. There's no middleware/proxy file — the
  layout guard was chosen over a `proxy.ts` because it already has to make
  this exact backend call for the authenticated pages' content, and because
  Next 16 explicitly discourages proxy/middleware except as a last resort.

## Key decisions

- **App Router over Pages Router** — colocated layouts (`(auth)` vs. `(app)`
  route groups) make the "redirect if logged out" / "redirect if already
  logged in" guards a one-line check per group instead of a HOC wrapping
  every page.
- **No localStorage, anywhere.** The Zustand store (`src/store/auth-store.ts`)
  only ever holds the user object for display purposes (name/email in the
  nav) and is re-hydrated client-side from server-fetched data
  (`AuthHydrator`) — it is never the source of truth for whether a request
  is authenticated. That's always the cookie, checked by the backend.
- **Zustand's role**: once hydrated, it's what lets the logout button and
  the nav user menu update instantly without a full page reload, without
  prop-drilling the user through every layout.
- **Server Components fetch data directly** (`lib/api/server.ts`), bypassing
  the `/api` rewrite and calling `API_BASE_URL` directly with the forwarded
  `Cookie` header, since the rewrite only applies to browser requests.
- **react-hook-form + Zod** instead of uncontrolled/manual form state, so
  validation rules live in one typed schema (`lib/validation/auth.ts`)
  shared by both the resolver and the TypeScript types for form values.
- **`API_BASE_URL` is a Docker build arg, not just a runtime env var**
  (see `Dockerfile`, `ARG API_BASE_URL`). `next.config.ts`'s `rewrites()`
  runs once during `next build` and its resolved destination is frozen into
  `.next/routes-manifest.json` — a value only set at `docker run`/`docker
  compose up` time arrives after that's already baked in, so the backend's
  in-network address has to be known at build time instead.

## What's intentionally not here

Per the brief, bonus features (password reset, role-based admin view, rate
limiting, email verification) were left out in favor of a complete, clean
core flow: register, login, silent refresh, logout, and two protected pages
(dashboard, profile).

## Project structure

```
src/
  app/
    (auth)/          # login, register — redirects away if already signed in
    (app)/           # dashboard, profile — redirects to /login if signed out
  components/
    auth/            # LoginForm, RegisterForm, AuthHydrator
    layout/           # NavBar, NavLinks, UserMenu
    ui/               # Button, Input, PasswordInput, Card, Alert, Badge, Logo
  lib/
    api/              # client.ts (browser fetch + refresh-on-401), server.ts
                       # (Server Component fetch), auth.ts (typed endpoints)
    validation/       # Zod schemas shared by forms + types
  store/              # Zustand auth store
  types/              # type.ts — shared domain types (AuthUser, UserRole, LoginPayload, RegisterPayload)
```

Component-level prop types (e.g. `ButtonProps`, `InputProps`) stay colocated with
their component instead of moving here — they're implementation details of one
file, not a shared contract, so splitting them out would just add an import for
no benefit. `src/types/type.ts` is for types more than one file needs to agree on.

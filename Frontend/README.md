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
`API_BASE_URL` (default `http://localhost:8000/v1`).

## Environment variables

| Variable       | Used by                                   | Default                 |
| -------------- | ------------------------------------------ | ------------------------ |
| `API_BASE_URL` | `next.config.ts` rewrites, `lib/api/interceptor.ts`, `middleware.ts` | `http://localhost:8000/v1` |

Only one variable is needed on the frontend: everything the browser calls
goes through `/api/*`, which `next.config.ts` rewrites to the backend
server-side, so the backend's cookies land on the frontend as first-party
(no CORS, no cross-site cookie issues in local dev). Note the `/v1` already
in the default — see "API versioning" below for why it lives here instead
of being hardcoded in every file that calls the backend.

## Expected backend contract

The frontend is written against this API shape (paths shown without the
`/v1` prefix, since that prefix lives in `API_BASE_URL`, not in the code —
see "API versioning"). Endpoints are called relative to `/api` from the
browser (see `src/lib/api/api.ts`).

| Method | Path                       | Body                               | Success                                    |
| ------ | -------------------------- | ----------------------------------- | ------------------------------------------- |
| POST   | `/auth/register`           | `{ name, email, password }`         | `201` + user object                         |
| POST   | `/auth/login`              | `{ email, password }`               | `200` + user object; sets session cookies   |
| POST   | `/auth/refresh`            | —                                   | `200`; rotates both session cookies         |
| POST   | `/auth/logout`             | —                                   | `200`; clears cookies, revokes refresh token |
| POST   | `/auth/forgot-password`    | `{ email }`                         | `200` always (doesn't leak whether the email exists) |
| POST   | `/auth/reset-password`     | `{ token, password }`               | `200`; revokes every existing session for that user |
| POST   | `/auth/verify-email`       | `{ token }`                         | `200`                                       |
| GET    | `/users/me`                | —                                   | `200` + `{ id, name, email, role, emailVerified, createdAt }` |
| GET    | `/admin/users`             | —                                   | `200` + every user, or `403` unless admin and email-verified |

Assumptions baked into the frontend, so the backend should match them:

- **Tokens travel as httpOnly, `SameSite=Lax` cookies** set by the backend
  on `/auth/login` and `/auth/refresh` — never read or stored by frontend
  JavaScript. This is why there's no "Authorization" header anywhere in
  `lib/api/`. The one cookie the frontend *does* read directly is
  `access_token_expires_at` — just a timestamp, not a credential, used by
  `AccessTokenCountdown` to drive the dashboard's live countdown.
- **401 on any browser-side request triggers exactly one silent refresh**,
  then the original request is retried once (`src/lib/api/interceptor.ts`).
  A second 401 after that is treated as "not logged in."
- **Error responses carry a `message` or `detail` string** that is safe to
  show the user directly (e.g. "Invalid email or password").
- **Route protection is enforced server-side**, not just in the browser:
  `src/app/(app)/layout.tsx` calls `/users/me` with the incoming
  request's cookies on every request to a protected route and redirects to
  `/login` if it doesn't return a user. `src/middleware.ts` sits in front of
  that: if the access-token cookie is gone (it auto-expires with the JWT)
  but the refresh token is still valid, middleware silently refreshes the
  session and feeds the new cookies into the current request — without it,
  reloading a page after the access token expires would bounce a
  still-logged-in user to `/login` for no reason, since the layout guard
  alone has no way to retry.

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
- **Baseline security headers are set once, in `next.config.ts`**
  (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`), the same
  way the backend sets them in its own middleware — so the page itself can't
  be framed or content-sniffed regardless of which app actually served a
  given response.
- **API versioning lives in `API_BASE_URL`, not in code.** Every backend
  call the frontend makes — the browser via the `/api` rewrite
  (`next.config.ts`), Server Components (`lib/api/interceptor.ts`'s
  `serverAxios`), and `middleware.ts`'s own `fetch` — reads this one env var
  for the backend's address, and that address already includes `/v1`
  (`http://backend:8000/v1` in `docker-compose.yml`). So every call site's
  own code stays version-agnostic (`"/auth/login"`, never `"/v1/auth/login"`),
  and bumping the version is a one-line env var change, not a find-and-replace
  across the codebase. This only works cleanly while every endpoint shares
  one version; see the Backend README's "API versioning" for what changes
  the day one endpoint needs to move ahead of the rest.

## Testing

```bash
pnpm test
```

Runs on [Vitest](https://vitest.dev). One file, `middleware.test.ts`, with
3 tests covering the real auth scenario `middleware.ts` exists for: a valid
access token passes through untouched (no needless refresh call), an
expired access token with a still-valid refresh token gets silently
refreshed with the new cookies forwarded to the current request, and a dead
refresh token redirects to `/login` and clears the stale cookies.

## What's intentionally not here

A component-rendering test suite (no React Testing Library / jsdom) — the
forms and pages are thin wrappers around logic that's tested directly
instead, and that stack wasn't otherwise needed here.

## Project structure

```
src/
  app/
    (auth)/          # login, register, forgot/reset-password — redirects away if already signed in
    (app)/           # dashboard, profile, admin/users — redirects to /login if signed out
    verify-email/    # consumes the emailed verification token
  components/
    auth/            # LoginForm, RegisterForm, ForgotPasswordForm, ResetPasswordForm,
                     # VerifyEmailStatus, VerifyEmailBanner, AuthHydrator, AccessTokenCountdown
    layout/           # NavBar, NavLinks, UserMenu
    ui/               # Button, Input, PasswordInput, Card, Alert, Badge, IconBadge, Spinner, Logo, icons
  lib/
    env.ts            # API_BASE_URL's fallback, written once — next.config.ts,
                      # middleware.ts and the server axios client all import it
    api/              # interceptor.ts (browser axios + refresh-on-401), server.ts
                      # (Server Component fetch), api.ts (typed endpoints)
    validation/       # Zod schemas shared by forms + types
  store/              # Zustand auth store
  types/              # type.ts — shared domain types (AuthUser, UserRole, LoginPayload, RegisterPayload)
  middleware.ts        # silent session refresh on page load (see "Expected backend contract")
```

Component-level prop types (e.g. `ButtonProps`, `InputProps`) stay colocated with
their component instead of moving here — they're implementation details of one
file, not a shared contract, so splitting them out would just add an import for
no benefit. `src/types/type.ts` is for types more than one file needs to agree on.

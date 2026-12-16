# Architecture

Two independent apps that only agree on a contract — a FastAPI backend, a
Next.js frontend, one Postgres behind the backend.

```
Browser -> Next.js :3000 (/api/* rewritten, see next.config.ts) -> FastAPI :8000 -> Postgres :5432
```

## Session model

- **Access token** — JWT, 15 min, stateless. Verified without a DB hit, but
  can't be revoked early: valid until it expires, full stop. The short TTL
  is what bounds that risk.
- **Refresh token** — opaque random string, 7 days, only its SHA-256 hash
  stored in `refresh_tokens`. Checked against the DB on every use, so it's
  actually revocable (logout, or automatically on its own rotation).
  Rotates on every use — the old token is revoked *before* the new one is
  issued, so a crash mid-rotation can't leave two live tokens, and a stolen
  cookie stops working the moment the real user refreshes normally.
- Both live in httpOnly cookies — frontend JS never reads either, which
  closes off token theft via XSS.
- A third cookie, `access_token_expires_at`, is a plain Unix timestamp
  (not httpOnly, not a credential) — exists only so the dashboard's
  countdown can read it directly.
- Logic: `Backend/app/auth_service.py` — `issue_session`, `refresh_session`,
  `revoke_session`.

## Database

4 tables (`Backend/app/models.py`, migrated by `Backend/alembic/`):

- `users` — id, name, unique email, Argon2 hash, role, `email_verified`.
- `refresh_tokens` — hash, expiry, `revoked`/`revoked_at`.
- `password_reset_tokens`, `email_verification_tokens` — identical shape
  (hash, expiry, `used`/`used_at`), sharing one generic
  `SingleUseTokenRepository` instead of duplicating CRUD.

No raw token is ever stored — only SHA-256 hashes. A DB leak alone can't be
replayed against login or a reset link.

## Why two axios instances, and why `middleware.ts` exists

- `axiosClient` (browser) — on a 401, silently refreshes once (shared
  across concurrent callers via one `refreshPromise`) and retries the
  original request.
- `serverAxios` (Server Components) — never auto-refreshes. Mid-SSR there's
  no response left to attach a rotated `Set-Cookie` to, so refreshing here
  would rotate the token on the backend while the browser's cookie jar
  never found out, silently breaking the session. It just forwards
  whatever cookies arrived and accepts a logged-out result if they're stale.
- `middleware.ts` covers the gap neither can: a full page load (hard
  refresh, bookmark) with an expired access token but a live refresh token.
  It refreshes *before* the Server Component runs, splices the new cookies
  into the current request, and forwards `Set-Cookie` to the browser. Only
  runs on `/dashboard`, `/profile`, `/admin`.

## Backend layering

`routes.py` → `auth_service.py` → `repositories.py` → `models.py`. Each
layer only talks to the one below it. The service never imports FastAPI —
that's what makes it unit-testable with no HTTP server, and why its
exceptions (`exceptions.py`) aren't `HTTPException`.

| File | Job |
| --- | --- |
| `config.py` | one `Settings`, loaded from `.env`, cached; refuses to boot in prod with insecure defaults (`JWT_SECRET_KEY` placeholder, `COOKIE_SECURE=false`) |
| `database.py` | async engine, session factory, declarative `Base`; `expire_on_commit=False` so a committed object can still be serialized without a round trip |
| `security.py` | Argon2 password hashing; JWT access tokens; opaque refresh/single-use tokens (raw value + SHA-256 hash, generated together so they can't drift) |
| `cookies.py` | the only file that calls `set_cookie` — one shared kwargs dict keeps all 3 cookies' attributes in sync; clearing sets `max_age=0` with identical attributes to the original set, since mismatched attributes are a classic way a clear silently fails |
| `exceptions.py` | domain errors, each with its own status code → one handler → consistent `{"message": ...}` JSON |
| `mailer.py` | logs the link unless SMTP is fully configured; never fails the request if a real send fails |
| `rate_limit.py` | one shared `slowapi` `Limiter`, reset between tests since it's a module-level singleton |
| `repositories.py` | the only file that writes a query — `SingleUseTokenRepository` is generic over the two single-use token models |
| `deps.py` | `get_current_user`; `require_verified_admin` (role + `email_verified`, two separate checks so an unverified admin gets told specifically) |
| `main.py` | app factory: CORS, rate limiter, security headers, exception handlers, routers under `/v1` |

Noteworthy decisions:

- **Timing-safe login** — `auth_service._DUMMY_PASSWORD_HASH` runs Argon2
  against a throwaway hash for unknown emails too, so login takes the same
  time whether the email exists or not (no timing side-channel for
  email enumeration).
- **`reset_password`** revokes *every* refresh token for the user, not
  just the current session — a reset implies a compromise, so every other
  session should die too (`test_reset_password_revokes_every_existing_session`).
- **`/auth/forgot-password`** always returns the same 200 — same
  enumeration concern, solved by the service returning early for an
  unknown email instead of raising.
- **Refresh tokens are opaque, not JWTs** — storing a hash server-side (so
  it's actually revocable) would be redundant with a JWT's stateless
  validation; opaque + hashed gets real revocation without that redundancy.
- **Argon2 over bcrypt** — no ~73-byte input truncation to work around, and
  the current OWASP recommendation.

## Frontend layering

```
Component -> api.ts -> interceptor.ts (axios + refresh) -> /api/* rewrite -> FastAPI
```

- **Route groups** — `(auth)/layout.tsx` redirects to `/dashboard` if
  already logged in; `(app)/layout.tsx` redirects to `/login` if not;
  `(app)/admin/layout.tsx` redirects non-admins to `/dashboard`. All UX
  only — the real boundary is the backend's `AdminUser` dependency,
  checked again on every request regardless of what the frontend rendered.
- **`auth-store.ts`** (Zustand) — a display cache only (nav bar, user
  menu), never consulted to decide if a request is authenticated. That's
  always the cookie, checked server-side. `AuthHydrator` seeds it from the
  user the server already fetched, so it isn't empty for a flash of a
  moment on load.
- **`lib/validation/auth.ts` + `types/type.ts`** — one Zod schema per
  form; `z.infer<typeof schema>` derives the form's TS type from the same
  schema, so validation and types can't drift apart.
- **`server.ts`** — `getCurrentUserServer()` / `listUsersServer()` forward
  the incoming request's cookies and swallow failure into `null`/`[]`
  rather than throwing; both wrapped in React's `cache()` so a layout and
  its page asking for the same thing in one request costs one network call.

## Where to look

| Looking for | File |
| --- | --- |
| What a route returns/requires | `Backend/app/routes.py`, `schemas.py` |
| Error → status code mapping | `Backend/app/exceptions.py` |
| Token creation/hashing | `Backend/app/security.py` |
| Frontend API calls | `Frontend/src/lib/api/api.ts` |
| Browser silent refresh | `Frontend/src/lib/api/interceptor.ts` |
| Full-reload silent refresh | `Frontend/src/middleware.ts` |
| Server-side current user | `Frontend/src/lib/api/server.ts` |
| Shared TS types | `Frontend/src/types/type.ts` |

Run/test instructions for each app live in its own README:
[Backend/README.md](Backend/README.md), [Frontend/README.md](Frontend/README.md).

# Meridian — Auth Backend

FastAPI implementation of the authentication API documented in
`Frontend/README.md` ("Expected backend contract"). Registration, login,
silent token refresh, logout, and the current-user endpoint — built on
short-lived JWT access tokens and database-backed, revocable refresh tokens.

## Stack

- FastAPI + Uvicorn
- SQLAlchemy 2.0 (async, `asyncpg`) + Alembic migrations
- PostgreSQL
- Argon2 for password hashing, PyJWT for access tokens
- pytest + httpx + an in-memory SQLite database for tests

## Running locally

### Option A — Docker Compose (fastest, runs the whole app)

There's one compose file for the entire project, one level up:

```bash
cd ..
docker compose up --build
```

That one command brings up Postgres, this API (after running
`alembic upgrade head` automatically) and the Next.js frontend together;
`docker compose down` stops all three. See the root `README.md` for details.
This directory's own `docker-compose.yml` was folded into that one — use
Option B below if you want to run just this service on its own.

### Option B — local Python + a Postgres you already have running

```bash
python -m venv .venv
source .venv/Scripts/activate   # .venv/bin/activate on macOS/Linux
pip install -r requirements-dev.txt

cp .env.example .env            # point DATABASE_URL at your Postgres
alembic upgrade head
uvicorn app.main:app --reload
```

## Environment variables

See `.env.example`. The only one you're likely to change locally is
`DATABASE_URL`. `JWT_SECRET_KEY` must be overridden with a real secret
outside local dev (`python -c "import secrets; print(secrets.token_urlsafe(64))"`).

## Running tests

```bash
pytest
```

Tests run against an in-memory SQLite database (via a `get_db` dependency
override), not the Postgres from `docker compose` — no external service
needed to run them, and they're fast enough to run on every save. 25 tests
across 8 files cover: registration (including duplicate-email and
weak-password rejection), login (including wrong password), `/v1/users/me`
with and without a session, refresh-token rotation (and that a replayed,
already-rotated token is rejected), logout revoking the refresh token
server-side (not just clearing the cookie), password reset (including that
resetting a password kills every other session that was already logged in,
not just the one doing the reset), email verification, rate limiting,
role-based admin access (including that an unverified admin is still
blocked), and that the baseline security headers below are actually on the
response rather than just intended.

## Linting

```bash
ruff check .
```

## API

Every endpoint below except `/health` is versioned under `/v1` (see
"API versioning" below) — e.g. the full path for login is `/v1/auth/login`.

| Method | Path                      | Auth           | Rate limited | Notes                                           |
| ------ | ------------------------- | -------------- | ------------ | ------------------------------------------------ |
| POST   | `/auth/register`          | —              | yes          | `201` + user, or `409` if the email is taken     |
| POST   | `/auth/login`             | —              | yes          | `200` + user; sets `access_token`/`refresh_token` cookies |
| POST   | `/auth/refresh`           | refresh cookie | no           | `200`; rotates both cookies                      |
| POST   | `/auth/logout`            | refresh cookie | no           | `200`; revokes the refresh token, clears cookies |
| POST   | `/auth/forgot-password`   | —              | yes          | `200` always, regardless of whether the email exists |
| POST   | `/auth/reset-password`    | reset token    | yes          | `200`; also revokes every refresh token for that user |
| POST   | `/auth/verify-email`      | verify token   | yes          | `200`                                            |
| GET    | `/users/me`               | access cookie  | no           | `200` + user, or `401`                           |
| GET    | `/admin/users`            | access cookie  | no           | `200` + all users, or `403` unless admin *and* email-verified |
| GET    | `/health`                 | —              | no           | liveness check (unversioned — infra, not public API) |

"Rate limited" means `LOGIN_RATE_LIMIT` (default `5/minute` per client IP) —
every endpoint that takes a credential, password, or guessable token is
covered, not just login.

Full request/response schemas are in Swagger (`/docs`) once the server is
running. Every error response is `{"message": "<string safe to show a user>"}`,
with an added `"errors": {field: message}` for 422 validation failures.

Every response, on every route, also carries three baseline hardening
headers — `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
`Referrer-Policy: strict-origin-when-cross-origin` — set once in `main.py`
rather than endpoint by endpoint. None of them change behavior for this API;
they just close off a few generic browser-side attacks (content sniffing,
clickjacking, referrer leakage) that cost nothing to rule out.

## API versioning

Every router is mounted under `/v1` today, via one shared `API_PREFIX`
passed to each `app.include_router(...)` call in `main.py`. All three
routers happen to share one version right now because nothing has needed to
diverge yet — but each `include_router` call takes its own `prefix`
independently, so moving just one router to `/v2` later (while the rest
stay on `/v1`) is a one-line change to that router's own call, not a
redesign. A future `/v2` would be mounted alongside `/v1`, not in place of
it, so existing clients keep working.

On the frontend, the version isn't hardcoded per call site at all — it's
baked into the `API_BASE_URL` env var itself (`http://backend:8000/v1` in
`docker-compose.yml`), so every frontend code path that calls the backend
picks it up automatically. See `Frontend/README.md`'s "API versioning"
section for why that's the simpler choice while every endpoint is on one
version.

## Architecture

```
app/
  main.py           # app factory: CORS, security headers, exception handlers, routers
  config.py         # Settings (env vars)
  database.py       # async engine/session, declarative Base
  security.py       # password hashing, JWT, opaque refresh tokens
  cookies.py        # httpOnly cookie set/clear, one place both agree
  exceptions.py     # domain errors + their mapping to JSON responses
  models.py         # SQLAlchemy ORM: User, RefreshToken, PasswordResetToken, EmailVerificationToken
  schemas.py        # Pydantic request/response DTOs
  repositories.py   # data access only — no business logic
  auth_service.py   # AuthService — the actual business logic
  mailer.py         # sends (or, by default, mock-logs) password-reset/verification emails
  rate_limit.py     # shared slowapi Limiter instance
  deps.py           # get_current_user, AdminUser, DB session dependency
  routes.py         # thin controllers: parse request, call service, respond
alembic/            # migrations (single source of truth for the schema)
tests/
```

Flat on purpose: one file per concern is enough for an API this size —
splitting further into nested packages would be more folders than logic.
Each layer still only
talks to the one below it: routes call `AuthService`, the service calls
the repositories, repositories talk to the database. Routes never touch
SQLAlchemy directly, and the service never sees `Request`/`Response` —
that split is what makes `AuthService` testable without spinning up HTTP
at all, and is also why the exception types in `exceptions.py` aren't
`HTTPException`: a service raising `InvalidCredentialsError` doesn't need
to know it'll become a 401.

## Key decisions

- **Refresh tokens are opaque random strings, not JWTs** — the raw value
  goes to the client in a cookie, but only its SHA-256 hash is ever stored
  in `refresh_tokens`. A stateless JWT refresh token would make "store
  refresh tokens in the database so you can invalidate them" (an explicit
  requirement) redundant with the JWT's own stateless validation — storing
  state server-side anyway removes that redundancy, and hashing it means a
  database leak alone can't be replayed as a live session the way a leaked
  raw token could.
- **Refresh tokens rotate on every use.** `/auth/refresh` revokes the
  presented token and issues a new one. A stolen cookie that's already been
  used by its legitimate owner stops working the next time either party
  tries it — see `tests/test_refresh_and_logout.py`.
- **Argon2 over bcrypt.** Both satisfy the requirement; Argon2 has no
  70-ish-byte input quirk to work around and is the current OWASP
  recommendation.
- **Cookie names (`access_token`, `refresh_token`), paths (`/v1/auth/*`,
  `/v1/users/me`), and error shape (`{"message": ...}`) are not arbitrary** —
  they match exactly what `Frontend/src/lib/api/*.ts` already expects, since
  the frontend was built first against a documented contract.
- **`/v1` prefix on every router.** See "API versioning" above.
- **Alembic over a hand-maintained `schema.sql`.** It's the single source
  of truth for the schema, applies with one command, and the "up" and
  "down" migrations are both verified (see below) rather than assumed.
- **`Settings` refuses to start in production with an insecure default.**
  `JWT_SECRET_KEY`'s and `COOKIE_SECURE`'s defaults are fine for local dev
  but would be a real vulnerability if carried into a real deployment by
  mistake (forgetting to create `.env`, for instance). Rather than silently
  running insecurely, `Settings` raises at construction time — i.e. at
  process startup — if `ENV=production` and either is still at its unsafe
  default. Local dev is unaffected since `ENV` defaults to `development`.

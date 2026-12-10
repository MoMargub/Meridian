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
needed to run them, and they're fast enough to run on every save. 9 tests
cover: registration (including duplicate-email and weak-password
rejection), login (including wrong password), `/users/me` with and without
a session, refresh-token rotation (and that a replayed, already-rotated
token is rejected), and that logout revokes the refresh token server-side
(not just that the browser's cookie gets cleared).

## Linting

```bash
ruff check .
```

## API

| Method | Path             | Auth           | Notes                                           |
| ------ | ---------------- | -------------- | ------------------------------------------------ |
| POST   | `/auth/register` | —              | `201` + user, or `409` if the email is taken     |
| POST   | `/auth/login`    | —              | `200` + user; sets `access_token`/`refresh_token` cookies |
| POST   | `/auth/refresh`  | refresh cookie | `200`; rotates both cookies                      |
| POST   | `/auth/logout`   | refresh cookie | `200`; revokes the refresh token, clears cookies |
| GET    | `/users/me`      | access cookie  | `200` + user, or `401`                           |
| GET    | `/health`        | —              | liveness check                                   |

Full request/response schemas are in Swagger (`/docs`) once the server is
running. Every error response is `{"message": "<string safe to show a user>"}`,
with an added `"errors": {field: message}` for 422 validation failures.

## Architecture

```
app/
  main.py           # app factory: CORS, exception handlers, routers
  config.py         # Settings (env vars)
  database.py       # async engine/session, declarative Base
  security.py       # password hashing, JWT, opaque refresh tokens
  cookies.py        # httpOnly cookie set/clear, one place both agree
  exceptions.py     # domain errors + their mapping to JSON responses
  models.py         # SQLAlchemy ORM: User, RefreshToken
  schemas.py        # Pydantic request/response DTOs
  repositories.py   # data access only — no business logic
  auth_service.py   # AuthService — the actual business logic
  deps.py           # get_current_user, DB session dependency
  routes.py         # thin controllers: parse request, call service, respond
alembic/            # migrations (single source of truth for the schema)
tests/
```

Flat on purpose: this is a ~700-line API with two tables and five
endpoints, so one file per concern is enough — splitting further into
nested packages would be more folders than logic. Each layer still only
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
- **Cookie names (`access_token`, `refresh_token`), paths (`/auth/*`,
  `/users/me`), and error shape (`{"message": ...}`) are not arbitrary** —
  they match exactly what `Frontend/src/lib/api/*.ts` already expects, since
  the frontend was built first against a documented contract.
- **No API versioning prefix.** The frontend's `next.config.ts` rewrite
  (`/api/:path*` → `{API_BASE_URL}/:path*`) and `lib/api/server.ts` both
  call paths directly off the root; a `/v1` prefix here would silently
  break both.
- **Alembic over a hand-maintained `schema.sql`.** It's the single source
  of truth for the schema, applies with one command, and the "up" and
  "down" migrations are both verified (see below) rather than assumed.

## What's intentionally not here

Matching the frontend: no password reset, role-based admin endpoints, rate
limiting, or email verification. These are the bonus items in the brief;
the core flow (register, login, silent refresh, logout, two protected
pages) is complete and tested first, per the brief's own instruction to do
fewer things properly rather than many things partially.

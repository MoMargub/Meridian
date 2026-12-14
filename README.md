# Meridian — Full Stack Authentication System

This is a small but complete auth system: registration, login, silent token
refresh, logout, and a couple of protected pages behind it. The approach is
short-lived JWT access tokens paired with longer-lived refresh tokens that
actually live in the database, so a session can be revoked instead of just
trusted blindly until it expires on its own.

The repo is split into two apps that know nothing about each other's internals:

- `Frontend/` — Next.js (App Router), TypeScript, Zustand. Its own details are in [Frontend/README.md](Frontend/README.md).
- `Backend/` — FastAPI, SQLAlchemy, PostgreSQL. Its own details are in [Backend/README.md](Backend/README.md).

## The easiest way to run it

Open a terminal at the repo root — the folder this file and `package.json`
are sitting in, one level above `Frontend/` and `Backend/` — and run:

```bash
npm run start
```

That single command is really just a shortcut. Here's what it's doing for you
underneath, in case something looks off and you want to know where to look:

`npm run start` doesn't contain any real logic itself — it's an alias in the
root `package.json` that hands off to `docker compose up --build -d`. Docker
is doing all the actual work; npm just saves you from typing the longer
command every time.

Once Compose takes over, it brings up three containers in an order that
actually matters: Postgres first, and it waits for Postgres's own healthcheck
to pass — not just for the container to start, but for the database to be
genuinely ready to accept connections — before touching anything else. Then
the backend starts, and its entrypoint script runs the database migration
(`alembic upgrade head`, which creates the `users` and `refresh_tokens` tables
if they don't exist yet) before it ever starts serving traffic on port 8000.
Only after that does the frontend start, already pointed at the backend over
Docker's internal network, serving the app on port 3000. The `-d` flag just
means all of this happens in the background, so you get your terminal back
immediately instead of having to leave a window open and watching logs scroll.

Once it's up, open `http://localhost:3000`, register an account, and you're in.

A few more commands you'll actually use day to day:

| Command | What it does |
| --- | --- |
| `npm run start` | Build and start Postgres, the backend, and the frontend together |
| `npm run stop:backend` | Stop just the backend (frontend and the database keep running) |
| `npm run stop:frontend` | Stop just the frontend (backend and the database keep running) |
| `npm run stop` | Stop and remove all three containers |

Every one of these is a thin wrapper over `docker compose` — look in the root
`package.json`, next to `docker-compose.yml`, if you want to see exactly what
each alias runs. If you don't have Node installed, or you'd rather not go
through npm at all, just run the underlying `docker compose` commands
yourself; nothing here actually depends on npm beyond that convenience. If
you ever want to wipe the database along with the containers, add `-v` to
`docker compose down`.

You don't need to configure anything before your first run, either.
`Backend/.env` is optional — Compose will read it if it's there, which is
handy for overriding something like `JWT_SECRET_KEY`, but the defaults work
fine for local use without one.

## Running Postgres, the backend, and the frontend by hand

If you'd rather not use Docker at all — or you want to run the pieces
separately while developing — each app has its own README with the fuller
story: architecture, tests, the design decisions, and the API contract
between them. See [Frontend/README.md](Frontend/README.md) and
[Backend/README.md](Backend/README.md) for that. The short version, if you
already have Python, Node, and a local Postgres instance:

```bash
# Backend
cd Backend
python -m venv .venv && source .venv/Scripts/activate
pip install -r requirements-dev.txt
cp .env.example .env   # point DATABASE_URL at the Postgres you have running
alembic upgrade head
uvicorn app.main:app --reload

# Frontend, in a separate terminal
cd Frontend
pnpm install
cp .env.example .env
pnpm dev
```

## Forgot password / how email sending works

Click "Forgot password?" on the login page, enter an email, and the backend
issues a single-use token (30-minute expiry) tied to that account — the same
pattern refresh tokens use, just for this one purpose.

By default, no real email gets sent. The reset link is logged straight to the
backend's console (`docker compose logs backend`) instead, which is enough to
try the whole flow end to end without setting anything up. The same applies
to the email-verification link sent at registration.

If you want it to send a real email instead, here's how to wire up Gmail:

1. Go to [myaccount.google.com/security](https://myaccount.google.com/security) and turn on **2-Step Verification** — this is required before the next step will even appear.
2. Go to [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords) and create an **App Password** (any name is fine, e.g. "auth-system").
3. Google shows a 16-character code in four groups of four — copy it and remove the spaces.
4. In `Backend/.env`, fill in:
   ```
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=587
   SMTP_USERNAME=your.address@gmail.com
   SMTP_PASSWORD=the16charactercode
   SMTP_FROM_EMAIL=your.address@gmail.com
   SMTP_USE_TLS=true
   ```
5. Restart the backend so it picks up the new `.env`: `docker compose up -d backend`. No rebuild is needed — only code changes require one; `.env` is read straight from disk when the container starts.
6. Try `/forgot-password` again and check the recipient's real inbox.

If `SMTP_HOST` is set but the username or password is missing, or the real
send fails for any reason (wrong password, network issue), the backend falls
back to logging the link instead of failing the request — so a half-finished
SMTP setup never breaks registration or password reset for your users.

## What's actually implemented, and where to find it

This table exists mostly so it's easy to verify any specific requirement is
really satisfied, rather than taking it on faith:

| Requirement | Where to look |
| --- | --- |
| Registration with email uniqueness and Argon2-hashed passwords | `Backend/app/auth_service.py` |
| Login — a 15-minute JWT access token plus a 7-day refresh token | `Backend/app/security.py` |
| Refresh tokens stored in Postgres, hashed, and genuinely revocable | `Backend/app/models.py` |
| Silent token refresh — in the browser (axios interceptor) and across a full page reload (middleware) | `Frontend/src/lib/api/interceptor.ts`, `Frontend/src/middleware.ts`; `Backend` `/v1/auth/refresh` rotates the token server-side |
| A live countdown on the dashboard showing exactly how long the access token has left | `Backend/app/cookies.py` (`access_token_expires_at`, readable on purpose), `Frontend/src/components/auth/AccessTokenCountdown.tsx` |
| Logout that actually invalidates the refresh token, not just the cookie | covered in `Backend/tests/test_refresh_and_logout.py` |
| Password reset via a single-use, 30-minute emailed token | `Backend/app/auth_service.py` (`request_password_reset`/`reset_password`), `Frontend/src/app/(auth)/{forgot-password,reset-password}` |
| Email verification via a single-use, 24-hour emailed token | `Backend/app/auth_service.py` (`verify_email`), `Frontend/src/app/verify-email` |
| Role-based admin view, server- and API-enforced, not just hidden in the UI | `Backend/app/deps.py` (`AdminUser`), `Frontend/src/app/(app)/admin` |
| Rate limiting on every credential/token-guessing endpoint (login, register, forgot/reset-password, verify-email) | `Backend/app/rate_limit.py`, decorators in `Backend/app/routes.py` |
| Fails fast in production if `JWT_SECRET_KEY`/`COOKIE_SECURE` are left at insecure defaults | `Backend/app/config.py` (`Settings._refuse_insecure_production_config`) |
| Two protected pages that redirect to login when you're signed out | `Frontend/src/app/(app)/{dashboard,profile}` |
| A profile page showing name, email, and account creation date | `Frontend/src/app/(app)/profile/page.tsx` |
| No JWT or refresh token ever touching `localStorage` | enforced by using httpOnly cookies only — see either README |
| Versioned API (`/v1`) | `Backend/app/main.py`; `Frontend/next.config.ts` rewrite, `lib/api/server.ts`, `middleware.ts` |
| Baseline security headers on every response, both apps | `Backend/app/main.py` (`add_security_headers`), `Frontend/next.config.ts` (`headers()`) |
| Meaningful backend tests | `Backend/tests/` — 25 tests across 8 files, covering real auth scenarios |
| Frontend unit tests | `Frontend/src/middleware.test.ts` — 3 tests covering the session-refresh decision: valid token, silent refresh, dead refresh token |
| Swagger / OpenAPI docs | `http://localhost:8000/docs` once the backend is running |
| A real migration file, not just a schema dump | `Backend/alembic/versions/` |
| Everything orchestrated through Docker Compose | this repo's `docker-compose.yml` |

For the bigger picture of how the two apps fit together — and a deeper,
file-by-file walkthrough of each one — see the root
[ARCHITECTURE.md](ARCHITECTURE.md).
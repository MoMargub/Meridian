# Meridian — Full Stack Authentication System

Registration, login, silent token refresh, logout, password reset, email
verification, and role-based admin access — short-lived JWT access tokens
paired with longer-lived refresh tokens that live in the database, so a
session can actually be revoked instead of just trusted until it expires.

Two independent apps, one contract:

- [`Frontend/`](Frontend/README.md) — Next.js (App Router), TypeScript, Zustand
- [`Backend/`](Backend/README.md) — FastAPI, SQLAlchemy, PostgreSQL

How they talk to each other, how a session works, and a file-by-file
breakdown of both: [ARCHITECTURE.md](ARCHITECTURE.md).

## Run it

```bash
npm run start   # = docker compose up --build -d
```

Brings up Postgres (waits for its own healthcheck, not just container
start), then the backend (runs `alembic upgrade head` before it serves
traffic), then the frontend. Open `http://localhost:3000`, register, you're
in. No `.env` needed to start — `Backend/.env` is optional, for overriding
things like `JWT_SECRET_KEY`.

| Command | Does |
| --- | --- |
| `npm run start` | Build + start Postgres, backend, and frontend |
| `npm run stop:backend` | Stop just the backend |
| `npm run stop:frontend` | Stop just the frontend |
| `npm run stop` | Stop + remove all three (`docker compose down -v` also wipes the DB) |

Each is a thin wrapper over `docker compose` — see the root `package.json`.
To run the pieces by hand instead of via Docker, see
[Backend/README.md](Backend/README.md) and
[Frontend/README.md](Frontend/README.md).

## Email (forgot-password / verify-email)

No SMTP configured by default — the link is logged to
`docker compose logs backend` instead, which is enough to try the whole
flow end to end. To send real email via Gmail, add to `Backend/.env`:

```
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USERNAME=your.address@gmail.com
SMTP_PASSWORD=<16-char Google App Password, no spaces>
SMTP_FROM_EMAIL=your.address@gmail.com
SMTP_USE_TLS=true
```

Get the App Password at
[myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords)
(requires 2-Step Verification first). Restart with
`docker compose up -d backend` — no rebuild needed, `.env` is read at
container start. A missing credential or a failed real send falls back to
logging the link instead of failing the request.

## What's implemented, and where

| Requirement | Where |
| --- | --- |
| Registration — unique email, Argon2-hashed passwords | `Backend/app/auth_service.py` |
| Login — 15-min JWT access token + 7-day refresh token | `Backend/app/security.py` |
| Refresh tokens stored hashed in Postgres, genuinely revocable | `Backend/app/models.py` |
| Silent refresh — in the browser and across a full page reload | `Frontend/src/lib/api/interceptor.ts`, `Frontend/src/middleware.ts` |
| Live access-token countdown on the dashboard | `Frontend/src/components/auth/AccessTokenCountdown.tsx` |
| Logout revokes the refresh token server-side, not just the cookie | `Backend/tests/test_refresh_and_logout.py` |
| Password reset — single-use, 30-minute emailed token | `Backend/app/auth_service.py` |
| Email verification — single-use, 24-hour emailed token | `Backend/app/auth_service.py` |
| Role-based admin view, enforced server- and API-side | `Backend/app/deps.py`, `Frontend/src/app/(app)/admin` |
| Rate limiting on every credential/token-guessing endpoint | `Backend/app/rate_limit.py`, `routes.py` |
| Fails fast in prod on insecure `JWT_SECRET_KEY`/`COOKIE_SECURE` | `Backend/app/config.py` |
| No JWT/refresh token in `localStorage` — httpOnly cookies only | both apps |
| Versioned API (`/v1`) | `Backend/app/main.py`, `Frontend/next.config.ts` |
| Baseline security headers on every response, both apps | `Backend/app/main.py`, `Frontend/next.config.ts` |
| Tests | Backend: 25 tests / 8 files · Frontend: 3 (`middleware.test.ts`) |
| Swagger / OpenAPI docs | `http://localhost:8000/docs` |
| Real migrations, not a schema dump | `Backend/alembic/versions/` |

The *why* behind each of these lives in [ARCHITECTURE.md](ARCHITECTURE.md).

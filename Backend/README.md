# Meridian — Backend

The FastAPI service behind Meridian's auth system. Registration, login,
refresh-token rotation, logout, password reset, email verification, and a
role-gated admin endpoint — all backed by Postgres.

## Stack

FastAPI + Uvicorn, SQLAlchemy 2.0 (async) + Alembic, PostgreSQL, Argon2
for passwords, PyJWT for access tokens. Tests run on pytest + httpx
against an in-memory SQLite database.

## Getting started

Fastest way, from the repo root:

```bash
cd .. && docker compose up --build
```

Just this service, against a Postgres you already have running:

```bash
python -m venv .venv
source .venv/Scripts/activate   # .venv/bin/activate on macOS/Linux
pip install -r requirements-dev.txt

cp .env.example .env   # point DATABASE_URL at your Postgres
alembic upgrade head
uvicorn app.main:app --reload
```

## Config

Everything lives in `.env.example`. Locally you'll probably only ever
touch `DATABASE_URL`. `JWT_SECRET_KEY` needs a real value outside dev:

```bash
python -c "import secrets; print(secrets.token_urlsafe(64))"
```

## Tests / lint

```bash
pytest
ruff check .
```

25 tests across 8 files, all against in-memory SQLite — no real database
needed to run them.

## API

Everything's under `/v1` except `/health`.

| Method | Path | Notes |
| --- | --- | --- |
| POST | `/auth/register` | 201 + user, or 409 if the email's taken |
| POST | `/auth/login` | 200 + user, sets session cookies |
| POST | `/auth/refresh` | rotates both cookies |
| POST | `/auth/logout` | revokes the refresh token server-side |
| POST | `/auth/forgot-password` | always 200 — never reveals whether the email exists |
| POST | `/auth/reset-password` | also kills every other session on that account |
| POST | `/auth/verify-email` | — |
| GET | `/users/me` | 200 + user, or 401 |
| GET | `/admin/users` | admin + verified only, else 403 |
| GET | `/health` | unversioned — for load balancer / Docker health checks |

Rate limited at 5/minute/IP on anything credential- or token-shaped.
Errors come back as `{"message": "..."}`. Full schemas live at `/docs`
once it's running.

## Structure

```
app/
  main.py, config.py, database.py        wiring, settings, the DB engine
  security.py, cookies.py, exceptions.py hashing/JWT, cookies, error -> JSON mapping
  models.py, schemas.py, repositories.py ORM, DTOs, data access
  auth_service.py                        the actual business logic
  mailer.py, rate_limit.py, deps.py, routes.py
alembic/   migrations
tests/
```

One file per concern — routes → service → repositories → models, each
layer only talking to the one directly below it.

## Want the "why"?

Why refresh tokens are opaque instead of JWTs, why login takes the same
time for a wrong password as for a nonexistent email, why resetting a
password kills every other session — all of that lives in
[ARCHITECTURE.md](../ARCHITECTURE.md) at the repo root. This file's just
"how do I run this thing."

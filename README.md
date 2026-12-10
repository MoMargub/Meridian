# Meridian — Full Stack Authentication System

Registration, login, silent token refresh, logout, and two protected pages,
built on short-lived JWT access tokens and revocable, database-backed
refresh tokens.

- `Frontend/` — Next.js (App Router) + TypeScript + Zustand ([its README](Frontend/README.md))
- `Backend/` — FastAPI + SQLAlchemy + PostgreSQL ([its README](Backend/README.md))

## Run everything with one command

Open a terminal **at the repo root** — the same folder this `README.md` and
`package.json` live in, one level above `Frontend/` and `Backend/` — and run:

```bash
npm run start
```

That's it from your side. Here's what actually happens behind the scenes
when you run it:

1. `npm run start` doesn't do anything itself — it's just an alias defined
   in the root `package.json` that hands off to
   `docker compose up --build -d`. Docker is doing the real work; npm is
   only there so you have one short command to remember instead of three.
2. Compose reads `docker-compose.yml` at the root and brings up three
   containers, in dependency order:
   - **`db`** (Postgres) starts first. Compose waits until its healthcheck
     passes — i.e. until Postgres is actually ready to accept connections,
     not just "the container started" — before moving on.
   - **`backend`** starts next, *only* once `db` is healthy. Its
     `docker-entrypoint.sh` runs `alembic upgrade head` first (creating the
     `users`/`refresh_tokens` tables if they don't exist yet), then starts
     the FastAPI server on **http://localhost:8000**.
   - **`frontend`** starts last, already pointed at the backend over
     Docker's internal network, and serves the app on
     **http://localhost:3000**.
3. The `-d` flag means all of this runs in the background, so your terminal
   is free immediately — you don't have to leave a window open.

Once that's done, open **http://localhost:3000**, register an account, and
you're in.

| Command | What it does |
| --- | --- |
| `npm run start` | Build + start Postgres, backend, and frontend together |
| `npm run stop:backend` | Stop only the backend container (frontend + db keep running) |
| `npm run stop:frontend` | Stop only the frontend container (backend + db keep running) |
| `npm run stop` | Stop and remove all three containers |

These four are the only commands you need day to day. Each one is just a
thin alias over `docker compose` (see root `package.json` next to
`docker-compose.yml`) — if you don't have Node installed, or just prefer
it, run the underlying `docker compose` commands directly instead; nothing
here depends on npm beyond that convenience wrapper. Add `-v` to
`docker compose down` if you ever want to wipe the database too.

Nothing needs to be configured first — `Backend/.env` is optional (compose
reads it if present, for overriding things like `JWT_SECRET_KEY`, but has
working defaults without one for local use).

## Running the two apps independently

Each has its own README with the full story (architecture, tests, decisions,
the documented API contract between them): [Frontend/README.md](Frontend/README.md),
[Backend/README.md](Backend/README.md). Short version:

```bash
# Backend
cd Backend
python -m venv .venv && source .venv/Scripts/activate
pip install -r requirements-dev.txt
cp .env.example .env   # point DATABASE_URL at a Postgres you have running
alembic upgrade head
uvicorn app.main:app --reload

# Frontend (separate terminal)
cd Frontend
pnpm install
cp .env.example .env
pnpm dev
```

## What's implemented

| Requirement | Where |
| --- | --- |
| Registration, email uniqueness, hashed passwords (Argon2) | `Backend/app/auth_service.py` |
| Login — JWT access token (15 min) + refresh token (7 days) | `Backend/app/security.py` |
| Refresh tokens stored in Postgres, hashed, revocable | `Backend/app/models.py` |
| Token refresh, transparent to the user | `Frontend/src/lib/api/client.ts` (client), `Backend` `/auth/refresh` (rotates) |
| Logout invalidates the refresh token server-side | tested in `Backend/tests/test_refresh_and_logout.py` |
| Two protected pages, redirect to login when signed out | `Frontend/src/app/(app)/{dashboard,profile}` |
| Profile page: name, email, account creation date | `Frontend/src/app/(app)/profile/page.tsx` |
| JWT/cookies never in `localStorage` | httpOnly cookies only, see both READMEs |
| ≥3 backend tests | `Backend/tests/` (9 tests) |
| Swagger / OpenAPI | http://localhost:8000/docs |
| Migration | `Backend/alembic/versions/` |
| Docker Compose | this file |

Bonus items (password reset, role-based admin view, rate limiting, email
verification) were left out deliberately, per the brief's own instruction to
do the core well rather than many things partially.

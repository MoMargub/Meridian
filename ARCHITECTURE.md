# Architecture

This is really two separate apps that happen to live in one repository and
talk to each other over plain HTTP — a FastAPI backend and a Next.js
frontend — with one PostgreSQL database behind the backend. Neither app
knows anything about the other's internals; they only agree on a contract:
a handful of REST endpoints and the shape of the JSON (and cookies) that
cross between them.

```
Browser
   |
   v
Next.js (Frontend, :3000)
   |  requests to /api/* get rewritten to the backend (see next.config.ts)
   v
FastAPI (Backend, :8000)
   |
   v
PostgreSQL (:5432)
```

## How the backend is organized

Inside `Backend/app/`, the code is arranged in layers, and each layer is only
allowed to talk to the one directly beneath it. A request comes in through
`routes.py`, which doesn't know how to touch a database at all — it just
calls into `auth_service.py` through a small dependency-injection layer in
`deps.py`. The service is where the actual business rules live: what it
means to register, to log in, to issue or rotate a session. The service in
turn never writes a line of SQL itself; that's `repositories.py`'s job,
sitting on top of the ORM tables defined in `models.py` and the
request/response shapes defined separately in `schemas.py` (deliberately not
the same classes — more on that below).

A few supporting pieces sit off to the side of that chain rather than inside
it:

- `config.py` holds a single `Settings` object, loaded once from `.env`.
- `security.py` is where passwords get hashed with Argon2, access tokens get
  signed as JWTs, and refresh tokens get generated and hashed.
- `cookies.py` is the only file in the whole backend that actually calls
  `response.set_cookie` — so the access and refresh cookies can never
  accidentally drift apart in their settings.
- `exceptions.py` defines a small hierarchy of app-specific errors, each
  carrying its own HTTP status code, and one handler turns any of them into
  a consistent JSON body — so routes and services never need to import
  FastAPI's `HTTPException` directly.
- `database.py` owns the async engine, the session factory, and the `Base`
  class every model inherits from.

`main.py` ties all of it together: it's the only place that actually
constructs the `FastAPI` app, adds CORS, wires in the error handlers, and
mounts the two routers.

The reason for splitting it this way is pretty simple in practice: if the
rule for refreshing a session ever changes — say, tokens start rotating
differently — the only file that has to change is `auth_service.py`.
If the storage engine ever changed, only `repositories.py` would need to
know about it. Nothing about HTTP, cookies, or status codes would need to
move at all.

## How the login session actually works

There are two tokens issued at login, and they're deliberately very
different from each other. The access token is a JWT — short-lived, fifteen
minutes, and completely self-contained, so the backend can verify it without
ever touching the database. That's fast, but it comes with a real downside:
once a JWT is issued, there's no way to revoke it early. It's valid until it
expires, full stop. That tradeoff is exactly why its lifetime is kept so
short — fifteen minutes is the worst-case window if one ever leaked.

The refresh token is the opposite kind of thing: a random opaque string,
valid for seven days, with only its SHA-256 hash ever stored in the
`refresh_tokens` table. Because it's checked against the database on every
use, it actually can be revoked — on logout, or automatically, every single
time it's used to mint a new session (which also means a stolen refresh
token stops working the moment the real user refreshes their session
normally). Both tokens live in httpOnly cookies, so frontend JavaScript never
gets a chance to read either one directly, which closes off the most common
way a token would otherwise leak through an XSS bug.

The full rotation logic lives in `auth_service.py`, in `issue_session`,
`refresh_session`, and `revoke_session`, if you want to read the actual code
behind this.

## What's in the database

Just two tables, both defined as SQLAlchemy models in `models.py` and
created by the one Alembic migration in `alembic/versions/`:

`users` holds an id, name, a unique email, the Argon2 password hash, a role,
and timestamps. `refresh_tokens` holds an id, a foreign key back to the user
(cascading on delete), the hashed token, its expiry, and a `revoked`/
`revoked_at` pair that records whether and when it stopped being valid. Both
tables pick up `created_at`/`updated_at` automatically from a shared
`TimestampMixin`. None of this is set up by hand — the migration runs
automatically every time the backend container starts, before the server
accepts its first request.

## How the frontend is organized

```
src/
  app/                 the actual routes — (auth) and (app) are route groups, not real URL segments
  components/
    auth/               LoginForm, RegisterForm, and AuthHydrator (syncs the server-known user into the client store)
    layout/              NavBar, NavLinks, UserMenu
    ui/                  generic building blocks that don't know anything about auth — Button, Input, Card, and the like
  lib/
    api/
      interceptor.ts     the axios instance and its silent-refresh-on-401 logic (browser side), plus a second, simpler axios instance for the server
      api.ts              the one file that actually lists real endpoints, built on top of interceptor.ts
      server.ts           a helper Server Components use to fetch the current user
    validation/           zod schemas for form input
    cn.ts                 a small clsx wrapper for conditionally combining Tailwind classes
    format.ts             small display-formatting helpers
  store/
    auth-store.ts          a Zustand store holding the client's cached copy of the current user
  types/
    type.ts                every shared TypeScript type and interface in the app, kept in one place on purpose
```

### Why there are two separate axios instances

The browser-facing one, `axiosClient`, has a response interceptor that
quietly catches a 401, refreshes the access token behind the scenes, and
retries the request that failed — a component never even finds out its
first request failed. The server-facing one, `serverAxios`, deliberately has
none of that. During server-side rendering there's no response object left
to send a freshly rotated refresh-token cookie back to the browser on, so an
automatic refresh there would quietly rotate the token on the backend while
the browser's cookie jar never heard about it — breaking the user's session
without any visible error. So Server Components just forward whatever
cookies the request already has, and accept a logged-out result if those
cookies happen to be stale. Only the browser ever triggers a real refresh.

### How a request actually gets from a component to the database

```
Component  ->  api.ts (one named endpoint)  ->  interceptor.ts (axios + the refresh logic)
           ->  /api/*  (rewritten by Next.js, see next.config.ts)
           ->  the FastAPI backend
```

Because of that rewrite, the browser only ever talks to its own origin —
`localhost:3000/api/...` — and Next.js is the one forwarding that to the
backend server-to-server. That keeps cookies same-site and keeps CORS about
as simple as it can be, since the browser never technically makes a
cross-origin request at all.

## If you're trying to find something specific

| What you're looking for | Where to look |
| --- | --- |
| What a given API route returns or requires | `Backend/app/routes.py` and `schemas.py` |
| What status code a particular error produces | `Backend/app/exceptions.py` |
| How tokens get created, hashed, and verified | `Backend/app/security.py` |
| How the frontend actually calls the backend | `Frontend/src/lib/api/api.ts` |
| How the silent token refresh works | `Frontend/src/lib/api/interceptor.ts` |
| What a Server Component sees about the current user | `Frontend/src/lib/api/server.ts` |
| Where every shared TypeScript type lives | `Frontend/src/types/type.ts` |

For a much deeper, file-by-file walkthrough of the backend specifically, see
`Backend/arch.md`.
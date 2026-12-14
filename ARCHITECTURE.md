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

This document starts with the big picture — how the two apps talk to each
other, how a session actually works, what's in the database — and then
goes one level deeper into each app on its own, file by file, further down.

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
constructs the `FastAPI` app, adds CORS, wires in the error handlers, mounts
the three routers, and attaches a small middleware that stamps every
response with a few baseline hardening headers (`X-Content-Type-Options`,
`X-Frame-Options`, `Referrer-Policy`) — cheap insurance against a few
generic browser attacks, set in one place instead of repeated per route.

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

There's a third, much less interesting cookie: `access_token_expires_at`, set
alongside the access token with the same lifetime. It holds nothing but a
Unix timestamp — not a credential — so it's deliberately *not* httpOnly, which
lets the dashboard's "Access token" countdown read it directly instead of
guessing how much time is left.

The full rotation logic lives in `auth_service.py`, in `issue_session`,
`refresh_session`, and `revoke_session`, if you want to read the actual code
behind this.

## What's in the database

Four tables, all defined as SQLAlchemy models in `models.py` and created by
the two Alembic migrations in `alembic/versions/`:

`users` holds an id, name, a unique email, the Argon2 password hash, a role,
and an `email_verified` flag, on top of timestamps. `refresh_tokens` holds
an id, a foreign key back to the user (cascading on delete), the hashed
token, its expiry, and a `revoked`/`revoked_at` pair that records whether
and when it stopped being valid. `password_reset_tokens` and
`email_verification_tokens` are shaped the same way as each other — user,
hashed token, expiry, a `used`/`used_at` pair instead of `revoked` — because
they solve the same problem (a single-use link mailed to someone) for two
different purposes; `repositories.py` even shares one generic
`SingleUseTokenRepository` between them instead of writing the same CRUD
twice. Every table picks up `created_at`/`updated_at` automatically from a
shared `TimestampMixin`. None of this is set up by hand — the migrations run
automatically every time the backend container starts, before the server
accepts its first request.

## How the frontend is organized

```
src/
  app/                 the actual routes — (auth) and (app) are route groups, not real URL segments
  components/
    auth/               LoginForm, RegisterForm, ForgotPasswordForm, ResetPasswordForm, VerifyEmailStatus,
                        VerifyEmailBanner, AuthHydrator (syncs the server-known user into the client store),
                        and AccessTokenCountdown (the dashboard's live "time left" display)
    layout/              NavBar, NavLinks, UserMenu
    ui/                  generic building blocks that don't know anything about auth — Button, Input, Card, and the like
  lib/
    env.ts               API_BASE_URL's fallback, written once — next.config.ts, middleware.ts
                        and the server axios client all import it instead of each hardcoding it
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
  middleware.ts            runs before any Server Component on a protected route — see below
```

### Why there's a `middleware.ts` as well as the axios interceptor

The axios interceptor's silent refresh only fires from inside the browser,
on a request the browser itself made. It can't help with the very first
load of a page — a hard refresh, or a bookmark — because at that point
there's no JavaScript running yet to catch a 401; it's a Server Component
reading cookies directly. Without anything else in place, someone whose
15-minute access token just expired but whose 7-day refresh token is still
perfectly valid would get bounced to `/login` on a page reload, for no real
reason.

`middleware.ts` runs ahead of that: it checks whether the access-token
cookie is present. If it is, or if there's no refresh token either, it gets
out of the way immediately. If the access token is gone but the refresh
token is still there, it calls `/auth/refresh` itself, splices the newly
rotated cookies into the *current* request (so the Server Component about
to run sees the user as already logged in, not one reload behind), and
forwards the same `Set-Cookie` headers on to the browser. If the refresh
call fails — the refresh token's expired or been revoked too — it redirects
to `/login` and clears both cookies. It only runs on the three route
prefixes that actually need a session (`/dashboard`, `/profile`, `/admin`),
not on every request.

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
| How the silent token refresh works in the browser | `Frontend/src/lib/api/interceptor.ts` |
| How the silent token refresh works across a full page reload | `Frontend/src/middleware.ts` |
| What a Server Component sees about the current user | `Frontend/src/lib/api/server.ts` |
| Where every shared TypeScript type lives | `Frontend/src/types/type.ts` |

Everything above is the big picture. The rest of this document is a much
deeper, file-by-file walkthrough of each app on its own — the backend
first, then the frontend.

---

# Backend, file by file

The short version of the layering, if you skipped the overview above: a
request comes in through `routes.py`, which calls `auth_service.py`, which
calls `repositories.py`, which talks to the database through the
SQLAlchemy models in `models.py`. Nothing skips a layer. Routes never touch
SQLAlchemy directly, and the service never imports anything from FastAPI —
which is what makes `AuthService` testable as plain Python, no HTTP server
required, and why none of the exception types below are `HTTPException`.

## `config.py` — one `Settings` object, loaded once

Everything configurable lives on a single `pydantic-settings` `Settings`
class, read from `.env` on first use and cached after that via
`@lru_cache` on `get_settings()` — so every module that needs a setting
calls the same function and gets the same object back, instead of each
file reading `os.environ` on its own.

Two things in here are worth calling out specifically:

- The expiry fields are stored as the units a human would actually set in
  `.env` (`access_token_expire_minutes`, `refresh_token_expire_days`, and
  so on), and each has a matching `_expire_seconds` property that does the
  unit conversion once. Nothing downstream multiplies by 60 itself.
- `_refuse_insecure_production_config` is a `model_validator` that runs
  right after `Settings` is constructed — i.e. at process startup — and
  raises if `ENV=production` but `JWT_SECRET_KEY` is still the hardcoded
  placeholder, or `COOKIE_SECURE` is still `false`. Local dev never hits
  this, because `ENV` defaults to `development`. It exists because the
  realistic way this kind of bug ships to production isn't someone
  deliberately choosing a weak secret — it's someone forgetting to create
  `.env` at all, inheriting insecure defaults that were only ever meant for
  a laptop. Failing loudly at startup beats failing silently in front of
  real users.

## `database.py` — the async engine and the declarative base

Thin on purpose: it builds the async SQLAlchemy engine from
`settings.database_url`, a session factory (`AsyncSessionLocal`), and
`get_db()`, the FastAPI dependency that hands every request its own
session and closes it afterward. `expire_on_commit=False` is set
deliberately — without it, every attribute on an ORM object would need a
fresh database round trip to read *after* a commit, which would bite the
exact pattern this codebase uses everywhere (commit, then return the same
object to a route that serializes it).

The `NAMING_CONVENTION` dict looks like boilerplate but solves a specific
annoyance: without it, Alembic autogenerates constraint names that differ
by database dialect and sometimes by SQLAlchemy version, so two people
running `alembic revision --autogenerate` on the same schema can get
different migration diffs. Pinning the naming convention up front means
the names are deterministic no matter who generates the migration.

## `models.py` — four tables, one shared mixin

`User`, `RefreshToken`, `PasswordResetToken`, and `EmailVerificationToken`.
`TimestampMixin` gives every one of them `created_at`/`updated_at` for free,
set by the database itself (`server_default=func.now()`), not by
application code — so they're correct even if a row gets inserted some
other way.

The two single-use token tables are intentionally identical in shape to
each other (user, hashed token, expiry, `used`/`used_at`) — they exist for
different reasons but solve the exact same problem, a link mailed to
someone that should work exactly once before it expires. `RefreshToken`
looks almost the same but uses `revoked`/`revoked_at` instead of
`used`/`used_at`, because a refresh token's story is different: it isn't
single-use in the same sense, it's valid for repeated use until something
revokes it (logout, or its own rotation on the next refresh).

None of these tables ever store a raw token — only `hashlib.sha256` hashes,
computed in `security.py`. If the database ever leaked, there'd be nothing
in it a thief could replay directly against a login or a reset link; they'd
need the raw value that was actually emailed or cookied to the user, which
never touches the database at all.

## `security.py` — passwords, JWTs, and opaque tokens, in one place

Three independent jobs, kept in one file because they're all "turn
something secret into something that can be safely compared or stored
later," and nothing else in the app should be reaching for `argon2` or
`jwt` directly:

- **Passwords** go through Argon2 (`argon2-cffi`), via `hash_password` /
  `verify_password`. Argon2 was picked over bcrypt mainly because it has no
  73-byte input truncation to work around and is the current OWASP
  recommendation — not because bcrypt would have been wrong.
- **Access tokens** are JWTs, built by `create_access_token` with a `sub`
  (the user id), `iat`, `exp`, and a `type: "access"` claim, signed with
  `jwt_secret_key`. `decode_access_token` just calls `jwt.decode` and lets
  `jwt.PyJWTError` bubble up — the caller (`AuthService.get_current_user`)
  is the one that turns "this token doesn't decode" into a 401, because
  `security.py` has no concept of HTTP status codes at all.
- **Refresh tokens and single-use tokens** are not JWTs — they're random
  strings from `secrets.token_urlsafe`, long enough to be unguessable.
  `issue_refresh_token()` and `issue_opaque_token()` both return the raw
  value (for the cookie or the email) *and* its SHA-256 hash (for the
  database) in the same dataclass, so the two can never accidentally drift
  out of sync by being computed in two different places.

## `cookies.py` — the only file that calls `set_cookie`

Every cookie this API ever sets or clears — `access_token`, `refresh_token`,
`access_token_expires_at` — goes through `set_session_cookies` or
`clear_session_cookies` here, both built on one shared `_cookie_kwargs`
dict (`httponly`, `samesite="lax"`, `secure` from settings, `path="/"`).
The reason this is its own file instead of a couple of lines inside
`routes.py` wherever a cookie happens to get set: if `samesite` or
`secure` needs to change, it changes in exactly one place, and all three
cookies physically cannot end up with different settings from each other
by accident. `access_token_expires_at` reuses the same dict with just
`httponly` flipped to `False` (`_readable_cookie_kwargs`) — everything
else about it, including when it expires, still tracks the real access
token exactly. Clearing a cookie is implemented as setting it to an empty
value with `max_age=0` rather than FastAPI's `delete_cookie`, specifically
so the clear carries the *exact* same attributes (domain, path, samesite)
as the set — a delete with mismatched attributes is a classic way a
cookie silently fails to actually clear in the browser.

## `exceptions.py` — errors that don't know they're HTTP errors

`AuthService` and the repositories raise plain Python exceptions —
`InvalidCredentialsError`, `EmailAlreadyRegisteredError`, and so on — each
a subclass of `AppError` carrying its own `status_code` and a default
`message` that's already safe to show a user directly. `register_exception_handlers`
installs one handler that turns any `AppError` into
`{"message": "..."}` at the right status code, another that turns Pydantic's
`RequestValidationError` into the same shape plus a per-field `errors` map,
and a catch-all that logs the real exception server-side but only ever
returns a generic "Something went wrong" to the client — so a bug never
accidentally leaks a stack trace or an internal detail to whoever's
poking at the API.

The handful of errors that share a status code and message on purpose —
`InvalidAccessTokenError`, `InvalidRefreshTokenError`, and
`UserNotFoundError` all return the same 401 "Your session has expired" —
aren't duplication so much as "these are different failures that should
look identical from outside," which matters for `InvalidCredentialsError`
specifically: a wrong password and an unregistered email produce the exact
same 401, so the error response itself can't be used to enumerate which
emails are registered.

## `mailer.py` — logs a link unless SMTP is actually configured

`_deliver()` checks whether `smtp_host`, `smtp_username`, and
`smtp_password` are all set. If any is missing, it logs the subject and
body instead of sending anything — which is what makes the whole
forgot-password / verify-email flow usable out of the box with zero setup,
and it's also exactly why the test suite's `conftest.py` forces
`smtp_host` to `""` for every test, so a test run never depends on (or
accidentally fires) a real SMTP connection even if the developer running
it happens to have real credentials in their own `.env`.

If SMTP *is* configured but sending fails for any reason — wrong password,
no network — it catches the error, logs it, and falls back to logging the
link anyway rather than raising. A broken mail server was deliberately
made a non-fatal problem for this API: registration and password reset
should never 500 just because an SMTP relay is down.

## `rate_limit.py` — five lines, shared everywhere

One `Limiter` instance, built on `slowapi`, keyed by remote address. Every
route that `@limiter.limit(...)`-decorates in `routes.py` shares this exact
object, which matters for the tests: `tests/conftest.py` calls
`limiter.reset()` before each test specifically because it's a module-level
singleton, and without resetting it, a rate limit tripped by one test
would leak into the next one.

## `repositories.py` — the only file that writes a query

`UserRepository` and `RefreshTokenRepository` are plain data access: get by
email, get by id, create, mark something. No business rules live here —
"is this password reset token still valid" is a database lookup
(`get_valid_by_hash`, checking `used` and `expires_at` in one place), but
"what happens when it's not" is `AuthService`'s decision, not this file's.

`SingleUseTokenRepository` is a generic class parameterized over
`PasswordResetToken` and `EmailVerificationToken` — Python's new
`class Foo[T: (...)]` syntax — specifically because those two models are
identical in shape and in every operation done to them. Before this existed,
the obvious alternative was two nearly-identical repository classes that
would have to be kept in sync by hand every time one changed; the generic
version makes that impossible by construction, since there's only one
implementation to change.

`_as_aware_utc` is a small but necessary detail: SQLite (used in tests)
drops timezone info on round-trip through storage even when the column is
`DateTime(timezone=True)`, while Postgres (used for real) doesn't. Without
this helper, the exact same expiry-comparison code would behave differently
in tests than in production — comparing an aware `datetime.now(UTC)`
against a naive value raises `TypeError` outright. Treating a naive value
as UTC when it's read back is a one-line fix that makes the two backends
behave identically for this comparison.

## `auth_service.py` — where the actual rules live

This is the file to read if you want to understand the "why," not just the
"what," of how a session works. A few things worth knowing before you dive
in:

- **`_DUMMY_PASSWORD_HASH`** is computed once, at import time, by hashing a
  random throwaway string. `authenticate()` uses it when the email doesn't
  exist at all, so that `verify_password` still runs — against something,
  even though it's guaranteed to fail — instead of returning early. Argon2
  verification takes a roughly constant amount of time regardless of the
  password; skipping it entirely for an unregistered email would make that
  case measurably faster to respond to than a registered email with a
  wrong password, which is exactly the kind of timing signal an attacker
  can use to enumerate which emails have accounts. This makes the two
  indistinguishable by response time, not just by response body.
- **`issue_session`** is reused by both `authenticate`-then-login and by
  `refresh_session` — logging in and refreshing a session both end with
  "mint a new access token and a new refresh token," so that step only
  exists once.
- **`refresh_session`** revokes the token it was just handed *before*
  issuing the replacement. That ordering is what makes rotation actually
  mean something: if the old token were left valid until the new one was
  successfully created, a crash in between would leave two live tokens
  instead of one, and a replay of the old cookie wouldn't be reliably
  rejected.
- **`reset_password`** does three things in a specific order: set the new
  password hash, mark the reset token used, and revoke *every* refresh
  token belonging to that user — not just one. The reasoning: a password
  reset is usually happening because someone suspects their account is
  compromised, so the one session they're actively using at that moment is
  the least interesting one to worry about. Every other session — on
  another device, in another browser, however it got there — needs to die
  too, or the reset didn't actually accomplish anything from a security
  standpoint. This has its own regression test
  (`test_reset_password_revokes_every_existing_session`) because it's easy
  to refactor away by accident and the tests wouldn't otherwise notice.

## `deps.py` — where "who is this request from" gets decided

`get_current_user` pulls the access-token cookie off the request and hands
it to `AuthService.get_current_user`, which does the actual JWT decode and
user lookup. `require_verified_admin` stacks two independent checks on top
of that — role and `email_verified` — and deliberately keeps them as two
separate `if` statements with two separate exception types
(`AdminAccessRequiredError`, `EmailNotVerifiedError`) rather than one
combined check, so an unverified admin gets told specifically that they
need to verify their email, not a generic "forbidden."

## `routes.py` — thin on purpose

Every route function here does the same three things: parse the request
(FastAPI/Pydantic already did this by the time the function body runs),
call exactly one method on `AuthService`, and shape the response. There's
no branching logic in this file — if you're looking for *why* something
happens, it's not here, it's in `auth_service.py`.

The one thing worth noticing: `/auth/forgot-password` always returns the
same `200` with the same message, whether or not the email exists. That's
not a shortcut — `AuthService.request_password_reset` quietly returns
early for an unknown email without raising anything, specifically so this
route has nothing different to report either way. Same email-enumeration
concern as the dummy password hash in `auth_service.py`, solved at a
different layer.

## `schemas.py` — not the same classes as `models.py`, on purpose

`UserRead`, `UserCreate`, and friends are Pydantic models, deliberately
separate from the SQLAlchemy models in `models.py` even though some fields
overlap. The reason: a response schema and a database row have different
jobs. `UserRead` is a `CamelModel`, meaning every field it serializes comes
out as `camelCase` for the frontend, aliased from the `snake_case` Python
attribute — a database column should never have to think about what case
convention the API's consumers prefer. It's also how a password hash is
guaranteed to never leak in a response: `UserRead` simply doesn't have a
`password_hash` field, so there's no field to accidentally serialize, as
opposed to trusting every call site to remember to strip it out of a `User`
object before returning it.

## `main.py` — where it's all wired together

The app factory (`create_app()`) does five things, in order: configure
CORS from `settings.cors_origins`, install the rate limiter's middleware,
attach the security-headers middleware (`X-Content-Type-Options`,
`X-Frame-Options`, `Referrer-Policy`, set on every response regardless of
route), register the exception handlers from `exceptions.py`, and mount
the three routers under `API_PREFIX` (`/v1`). `/health` is deliberately
*not* versioned — it's infrastructure for a load balancer or `docker
compose`'s healthcheck to poll, not part of the public API contract, so it
doesn't need to move if `/v1` ever becomes `/v2`.

## `alembic/`

One migration per schema change, not a hand-maintained `schema.sql`. The
entrypoint script (`docker-entrypoint.sh`) runs `alembic upgrade head`
before `uvicorn` ever starts accepting connections, so the database schema
and the code that expects it can never drift apart in a fresh container.

## `tests/`

`conftest.py` is worth a direct look if you're adding a new test: `client`
gives you a fully wired FastAPI app with the database swapped for an
in-memory SQLite instance (via `get_db` dependency override) and the rate
limiter reset, so every test starts from a clean slate without needing a
real Postgres running. Each test file maps to one area of behavior —
registration, login, refresh/logout, password reset, email verification,
rate limiting, admin access, and the baseline security headers — rather
than one file per route, since several tests in the same file often share
a login-then-act setup that would otherwise be duplicated across files.

---

# Frontend, file by file

## The App Router layout, and why routes are split into two groups

`src/app/(auth)/` and `src/app/(app)/` are Next.js route groups — the
parentheses mean the folder name never becomes part of the URL, it's purely
an organizational tool. Each group has its own `layout.tsx`, and each
layout does exactly one piece of guarding:

- **`(auth)/layout.tsx`** calls `getCurrentUserServer()` and redirects to
  `/dashboard` if a user comes back. This is the layout behind login,
  register, forgot-password, and reset-password — there's no reason for
  someone who's already signed in to see a login form, so it never renders
  one for them.
- **`(app)/layout.tsx`** does the opposite check: no user, redirect to
  `/login`. Everything behind it — dashboard, profile, the admin section —
  is assumed to require a session, so the check lives once, at the layout
  level, instead of being repeated at the top of every page component.
- **`(app)/admin/layout.tsx`** stacks one more check on top of that,
  specifically for the admin section: redirect to `/dashboard` if the
  signed-in user's role isn't `"admin"`.

None of these are the real security boundary — they're UX. A redirect here
means someone types `/admin/users` into the address bar while signed in as
a regular user and bounces straight back to `/dashboard` instead of staring
at a half-rendered page before an API call fails. The real boundary is the
backend's `AdminUser` dependency on `/admin/users` itself (see the Backend
section above), which doesn't care what the frontend decided to render —
it checks role and `email_verified` again, independently, on every
request. If this layout's check were ever wrong or got bypassed somehow,
the API call behind it still wouldn't return anyone else's data.

## `lib/api/` — two files with two different jobs

- **`interceptor.ts`** builds `axiosClient`, the browser-facing instance
  every component actually calls through. Its response interceptor is the
  silent-refresh logic: on a `401` that isn't itself the refresh call, it
  calls `/auth/refresh` through a `refreshPromise` that's shared across
  concurrent requests — if three components 401 at the same moment, they
  trigger exactly one refresh call between them, not three, because the
  second and third callers find `refreshPromise` already set and just await
  the same promise. Once it resolves, the original failed request is
  retried once, flagged with `__isRetry` (a module augmentation declared in
  `types/type.ts`) so a second 401 after a *successful* refresh is treated
  as "really logged out" instead of retried forever. This same file also
  exports `serverAxios`, a plain axios instance with none of that
  interceptor logic, for a reason covered below.
- **`server.ts`** is what Server Components call. `getCurrentUserServer()`
  and `listUsersServer()` both read the incoming request's cookies with
  `next/headers`' `cookies()`, forward them as a `Cookie` header on
  `serverAxios`, and swallow any failure into `null` or `[]` rather than
  throwing — a Server Component failing to fetch the current user should
  render "logged out," not crash the page. Both are wrapped in React's
  `cache()`, so if a layout and the page it wraps both ask for the current
  user in the same request, it's one network call, not two.

### Why `serverAxios` doesn't get the same silent-refresh logic as the browser's client

This is the one piece of this codebase most worth understanding before
changing it. A Server Component runs during the server's response to the
browser's own request — by the time it runs, there's no way to attach a
*new* `Set-Cookie` header to a response that's already being streamed back
for an unrelated reason. If `serverAxios` silently rotated the refresh
token on the backend the same way the browser's interceptor does, the
backend's database would end up with a new refresh token hash while the
browser's actual cookie jar never heard about it — the old cookie the
browser is still holding would now be invalid, and the user's session
would break the next time they really needed a refresh, with no visible
error pointing at why. So Server Components only ever forward whatever
cookies arrived with the request, and accept a logged-out result if those
happen to be stale. The *only* place a real refresh happens outside the
browser's own interceptor is `middleware.ts` (see above), and that's only
safe because middleware runs early enough in the request lifecycle to
still attach fresh `Set-Cookie` headers to the response that's about to go
out.

## `lib/validation/auth.ts` and `types/type.ts`

Form validation is Zod schemas, one per form, with a shared `strongPassword`
schema reused by registration and password reset so the actual rule (8+
characters, one uppercase letter, one digit) lives in exactly one place.
`react-hook-form`'s `zodResolver` wires a schema directly into a form's
validation, and `z.infer<typeof schema>` in `type.ts` derives the
TypeScript type for that form's values from the same schema — so the
validation rule and the type it produces can't drift apart from each other,
because the type isn't hand-written at all, it's computed from the
validator.

`type.ts` is also where the axios module itself gets augmented
(`declare module "axios"`) to add the `__isRetry` flag `interceptor.ts`
relies on — doing this in the shared types file instead of inline in
`interceptor.ts` means any other file that touches `AxiosRequestConfig`
sees the same augmented type without needing its own copy of the
declaration.

## `store/auth-store.ts` — a cache for display, never a source of truth

The entire Zustand store is nine lines: `user`, a `status`, `setUser`, and
`clear`. It exists for exactly one reason — so the nav bar's user menu and
logout button can update instantly without a full page reload, without
every layout having to thread the user object down as props. It is
deliberately never consulted to decide whether a request is authenticated;
that's always the cookie, checked server-side. `AuthHydrator` is a small
client component rendered once in `(app)/layout.tsx` that seeds this store
with the user the server already fetched, via a `useEffect` — purely so the
store isn't empty for a flash of a moment before the browser notices who's
logged in.

## `components/`

- **`auth/`** — one component per form (`LoginForm`, `RegisterForm`,
  `ForgotPasswordForm`, `ResetPasswordForm`), plus `VerifyEmailStatus`
  (calls `/auth/verify-email` on mount and shows the result),
  `VerifyEmailBanner` (the static reminder shown across every protected
  page until `emailVerified` is true), and `AccessTokenCountdown` (reads
  the `access_token_expires_at` cookie — see "How the login session
  actually works" above — and ticks down every second on the dashboard).
  Every form follows the same shape:
  `useForm` with a Zod resolver, a submit handler that calls one `api.*`
  method, and `toErrorMessage()` from `interceptor.ts` to turn whatever the
  backend sent back into copy that's safe to show directly — with an
  optional per-status override where generic copy wouldn't be specific
  enough (e.g. mapping a login `401` to "Invalid email or password"
  instead of a generic fallback).
- **`layout/`** — `NavBar`, `NavLinks` (reads the Zustand store directly to
  decide whether to show the admin "Users" link), and `UserMenu` (the
  dropdown with profile/dashboard/sign-out, closing on an outside click or
  `Escape`).
- **`ui/`** — the building blocks that don't know anything about auth:
  `Button`, `Input`, `PasswordInput` (a visibility toggle on top of
  `Input`'s same label/error/hint pattern), `Card`, `Alert`, `Badge`,
  `IconBadge`, `Spinner`, `Logo`, and the small inline icon set in
  `icons.tsx`. Nothing in this folder imports from `lib/api` or
  `store/` — if a component here ever needed either, it would mean it
  stopped being a generic building block.

## `next.config.ts`

Three things worth knowing:

- **`rewrites()`** is what makes `/api/*` from the browser land on the
  backend without the browser ever making a cross-origin request — Next.js
  proxies it server-to-server. This is also why there's no CORS
  configuration to speak of on the frontend side at all; as far as the
  browser's concerned, it only ever talked to its own origin.
- **`headers()`** attaches the same baseline hardening headers the backend
  sets in its own middleware (`X-Content-Type-Options: nosniff`,
  `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`)
  to every response this app serves — so the protection doesn't depend on
  which of the two apps happened to handle a given request.
- **`API_BASE_URL` is read at build time, not just runtime** (see the
  `Dockerfile`'s `ARG API_BASE_URL`), because `rewrites()` resolves its
  destination once during `next build` and freezes it into
  `.next/routes-manifest.json`. A value only available at `docker run` time
  would arrive after that file's already been written — see `Frontend/README.md`
  for the fuller explanation and why that makes Docker's build args matter
  here specifically.

## Testing

`middleware.test.ts` is the only test file, and deliberately so — see
`Frontend/README.md` for what's intentionally not covered (component
rendering, mainly, since the forms and pages here are thin wrappers around
logic — Zod schemas, the interceptor, the middleware — that's each tested
on its own instead). `vitest.config.mts` runs tests in a plain Node
environment, not jsdom, because `middleware.ts` is server-side code that
never touches the DOM.

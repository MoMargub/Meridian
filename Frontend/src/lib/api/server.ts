import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import type { AuthUser } from "@/types/type";

// Server Components run outside the browser, so requests to the backend
// bypass the next.config.ts rewrite (that only proxies browser requests)
// and go straight to the backend, forwarding the incoming request's
// cookies by hand so the backend can see the access token.
const BACKEND_URL = process.env.API_BASE_URL ?? "http://localhost:8000";

/**
 * Fetches the current user for use in Server Components/layouts.
 * Returns null on any failure (no session, expired token, backend down)
 * so callers can redirect to /login rather than throwing.
 *
 * Wrapped in React's `cache()` so the root (app) layout's auth guard and a
 * page that also needs the user (e.g. /profile) share one backend call per
 * request instead of fetching twice.
 */
export const getCurrentUserServer = cache(async (): Promise<AuthUser | null> => {
  const cookieStore = await cookies();
  const cookieHeader = cookieStore.toString();

  if (!cookieHeader) {
    return null;
  }

  try {
    const response = await fetch(`${BACKEND_URL}/users/me`, {
      headers: { Cookie: cookieHeader },
      cache: "no-store",
    });

    if (!response.ok) {
      return null;
    }

    return (await response.json()) as AuthUser;
  } catch {
    return null;
  }
});

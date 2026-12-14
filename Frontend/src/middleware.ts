import { NextRequest, NextResponse } from "next/server";
import { API_BASE_URL } from "@/lib/env";

export const runtime = "nodejs";

// a page reload with an expired access token but a still-valid refresh token shouldn't
// bounce the user to /login — refresh here, before any Server Component reads cookies()
export async function middleware(request: NextRequest) {
  const accessToken = request.cookies.get("access_token")?.value;
  const refreshToken = request.cookies.get("refresh_token")?.value;

  // access_token's cookie max-age matches the JWT's own exp, so the browser already
  // dropped it by the time it's truly expired — its absence here *is* the expiry signal
  if (accessToken || !refreshToken) {
    return NextResponse.next();
  }

  const refreshResponse = await fetch(`${API_BASE_URL}/auth/refresh`, {
    method: "POST",
    headers: { cookie: request.headers.get("cookie") ?? "" },
  });

  if (!refreshResponse.ok) {
    const redirectResponse = NextResponse.redirect(new URL("/login", request.url));
    redirectResponse.cookies.delete("access_token");
    redirectResponse.cookies.delete("refresh_token");
    return redirectResponse;
  }

  const setCookies = refreshResponse.headers.getSetCookie();

  // mirror the refreshed cookies onto *this* request so downstream Server Components see them now
  for (const setCookie of setCookies) {
    const pair = setCookie.split(";", 1)[0];
    const eqIndex = pair.indexOf("=");
    request.cookies.set(pair.slice(0, eqIndex), pair.slice(eqIndex + 1));
  }

  const response = NextResponse.next({ request });
  for (const setCookie of setCookies) {
    response.headers.append("Set-Cookie", setCookie);
  }
  return response;
}

export const config = {
  matcher: ["/dashboard/:path*", "/profile/:path*", "/admin/:path*"],
};

import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { middleware } from "./middleware";

function requestWithCookies(cookieHeader: string) {
  return new NextRequest(new URL("/dashboard", "http://localhost:3000"), {
    headers: { cookie: cookieHeader },
  });
}

describe("middleware: session refresh on page load", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
  });

  it("lets an already-authenticated request through without attempting a refresh", async () => {
    const request = requestWithCookies("access_token=still-valid; refresh_token=abc");

    const response = await middleware(request);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(response.status).toBe(200);
  });

  it("silently refreshes and forwards the new cookies when the access token expired but the refresh token is still valid", async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      headers: {
        getSetCookie: () => [
          "access_token=new-access; Path=/; HttpOnly",
          "refresh_token=new-refresh; Path=/; HttpOnly",
        ],
      },
    });
    const request = requestWithCookies("refresh_token=still-valid-refresh-token");

    const response = await middleware(request);

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/auth/refresh"),
      expect.objectContaining({ method: "POST" })
    );
    // the page's Server Components must see the refreshed session on *this* request, not just the next one
    expect(request.headers.get("cookie")).toContain("access_token=new-access");
    expect(response.headers.getSetCookie().join(";")).toContain("access_token=new-access");
    expect(response.status).toBe(200);
  });

  it("redirects to /login and clears cookies when the refresh token itself is no good", async () => {
    fetchMock.mockResolvedValue({ ok: false, headers: { getSetCookie: () => [] } });
    const request = requestWithCookies("refresh_token=expired-or-revoked");

    const response = await middleware(request);

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toContain("/login");
    expect(response.cookies.get("access_token")?.value).toBe("");
    expect(response.cookies.get("refresh_token")?.value).toBe("");
  });
});

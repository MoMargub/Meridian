import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { serverAxios } from "@/lib/api/interceptor";
import type { AuthUser } from "@/types/type";

// wrapped in cache() so one request only ever fetches the current user once
export const getCurrentUserServer = cache(async (): Promise<AuthUser | null> => {
  const cookieStore = await cookies();
  const cookieHeader = cookieStore.toString();

  if (!cookieHeader) {
    return null;
  }

  try {
    const { data } = await serverAxios.get<AuthUser>("/users/me", {
      headers: { Cookie: cookieHeader },
    });
    return data;
  } catch {
    return null;
  }
});

// returns [] on anything but a successful 200 — the admin layout guard is what actually protects this
export const listUsersServer = cache(async (): Promise<AuthUser[]> => {
  const cookieStore = await cookies();
  const cookieHeader = cookieStore.toString();

  if (!cookieHeader) {
    return [];
  }

  try {
    const { data } = await serverAxios.get<AuthUser[]>("/admin/users", {
      headers: { Cookie: cookieHeader },
    });
    return data;
  } catch {
    return [];
  }
});

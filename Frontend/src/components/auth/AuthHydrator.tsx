"use client";

import { useEffect } from "react";
import { useAuthStore } from "@/store/auth-store";
import type { AuthUser } from "@/types/auth";

/**
 * Seeds the Zustand auth store from the user a Server Component already
 * fetched (so the SSR'd page never shows a flash of logged-out UI), then
 * lets the store take over as the single client-side source of truth —
 * e.g. for the logout button or anything that updates auth state without a
 * full page reload.
 */
export function AuthHydrator({ user }: { user: AuthUser }) {
  const setUser = useAuthStore((state) => state.setUser);

  useEffect(() => {
    setUser(user);
  }, [user, setUser]);

  return null;
}

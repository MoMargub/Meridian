"use client";

import { useEffect } from "react";
import { useAuthStore } from "@/store/auth-store";
import type { AuthUser } from "@/types/type";

// seeds the client auth store with the user the server already fetched, avoiding a logged-out flash
export function AuthHydrator({ user }: { user: AuthUser }) {
  const setUser = useAuthStore((state) => state.setUser);

  useEffect(() => {
    setUser(user);
  }, [user, setUser]);

  return null;
}

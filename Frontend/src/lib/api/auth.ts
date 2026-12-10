import { apiFetch } from "@/lib/api/client";
import type { AuthUser, LoginPayload, RegisterPayload } from "@/types/type";

export function login(payload: LoginPayload) {
  return apiFetch<AuthUser>("/api/auth/login", { method: "POST", body: payload });
}

export function register(payload: RegisterPayload) {
  return apiFetch<AuthUser>("/api/auth/register", { method: "POST", body: payload });
}

export function logout() {
  return apiFetch<void>("/api/auth/logout", { method: "POST" });
}

export function getCurrentUser() {
  return apiFetch<AuthUser>("/api/users/me");
}

import { apiFetch } from "@/lib/api/client";
import type { AuthUser } from "@/types/auth";

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
}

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

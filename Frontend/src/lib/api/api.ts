import { http } from "@/lib/api/interceptor";
import type {
  AuthUser,
  ForgotPasswordPayload,
  LoginPayload,
  MessageResponse,
  RegisterPayload,
  ResetPasswordPayload,
  VerifyEmailPayload,
} from "@/types/type";

export const api = {
  login: (payload: LoginPayload) => http.post<AuthUser>("/auth/login", payload),

  register: (payload: RegisterPayload) => http.post<AuthUser>("/auth/register", payload),

  logout: () => http.post<void>("/auth/logout"),

  getCurrentUser: () => http.get<AuthUser>("/users/me"),

  forgotPassword: (payload: ForgotPasswordPayload) =>
    http.post<MessageResponse>("/auth/forgot-password", payload),

  resetPassword: (payload: ResetPasswordPayload) =>
    http.post<MessageResponse>("/auth/reset-password", payload),

  verifyEmail: (payload: VerifyEmailPayload) =>
    http.post<MessageResponse>("/auth/verify-email", payload),

  listUsers: () => http.get<AuthUser[]>("/admin/users"),
};
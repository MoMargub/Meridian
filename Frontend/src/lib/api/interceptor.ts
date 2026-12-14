import axios, { AxiosError, type AxiosRequestConfig } from "axios";
import type { ApiErrorResponseBody } from "@/types/type";
import { API_BASE_URL } from "@/lib/env";

const axiosClient = axios.create({
  baseURL: "/api",
  headers: { "Content-Type": "application/json" },
  withCredentials: true,
});

export class ApiError extends Error {
  status: number;
  details?: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

const FALLBACK_ERROR_MESSAGE = "Something went wrong. Please try again.";

// this is the one place that now decides it, with optional per-status overrides.
export function toErrorMessage(err: unknown, statusMessages?: Record<number, string>): string {
  if (!(err instanceof ApiError)) return FALLBACK_ERROR_MESSAGE;
  return statusMessages?.[err.status] ?? err.message;
}

let refreshPromise: Promise<boolean> | null = null;

function refreshAccessToken(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = axiosClient
      .post("/auth/refresh")
      .then(() => true)
      .catch(() => false)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

axiosClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const { config, response } = error;

    // A 401 on the refresh call itself means the session is really gone, not retryable.
    if (response?.status === 401 && config && config.url !== "/auth/refresh" && !config.__isRetry) {
      const refreshed = await refreshAccessToken();
      if (refreshed) {
        return axiosClient({ ...config, __isRetry: true } as AxiosRequestConfig);
      }
    }

    const data = response?.data as ApiErrorResponseBody | undefined;
    const message = data?.message || data?.detail || FALLBACK_ERROR_MESSAGE;
    return Promise.reject(new ApiError(message, response?.status ?? 0, data));
  }
);

// Thin CRUD wrappers so api.ts only ever deals with endpoints, not axios itself.
export const http = {
  get: <T>(url: string, config?: AxiosRequestConfig) =>
    axiosClient.get<T>(url, config).then((res) => res.data),

  post: <T>(url: string, body?: unknown, config?: AxiosRequestConfig) =>
    axiosClient.post<T>(url, body, config).then((res) => res.data),

  put: <T>(url: string, body?: unknown, config?: AxiosRequestConfig) =>
    axiosClient.put<T>(url, body, config).then((res) => res.data),

  patch: <T>(url: string, body?: unknown, config?: AxiosRequestConfig) =>
    axiosClient.patch<T>(url, body, config).then((res) => res.data),

  delete: <T>(url: string, config?: AxiosRequestConfig) =>
    axiosClient.delete<T>(url, config).then((res) => res.data),
};

export const serverAxios = axios.create({
  baseURL: API_BASE_URL,
  headers: { "Content-Type": "application/json" },
});

export default axiosClient;

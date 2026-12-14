// Single source of truth for API_BASE_URL's fallback — next.config.ts, middleware.ts

export const API_BASE_URL = process.env.API_BASE_URL ?? "http://localhost:8000/v1";
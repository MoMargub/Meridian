"use client";

import { useEffect, useState } from "react";

// Mirrors access_token's own lifetime, set by the backend alongside the (httpOnly)
// access_token cookie itself — see Backend/app/cookies.py. Readable on purpose: it's
// just a timestamp, not a credential, so the UI can show a countdown without ever
// touching the token value.
const EXPIRY_COOKIE = "access_token_expires_at";

function readExpiresAt(): number | null {
  const match = document.cookie.match(new RegExp(`(?:^|; )${EXPIRY_COOKIE}=([^;]*)`));
  if (!match) return null;
  const expiresAt = Number(match[1]);
  return Number.isFinite(expiresAt) ? expiresAt : null;
}

function formatRemaining(seconds: number): string {
  const clamped = Math.max(0, seconds);
  const minutes = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${minutes}:${secs.toString().padStart(2, "0")}`;
}

export function AccessTokenCountdown() {
  const [remaining, setRemaining] = useState<number | null>(null);

  useEffect(() => {
    const tick = () => {
      const expiresAt = readExpiresAt();
      setRemaining(expiresAt === null ? null : expiresAt - Math.floor(Date.now() / 1000));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  // null on the server (no document) and for the one client render before the
  // first tick runs — skip it rather than flash a wrong value
  if (remaining === null) return null;

  const expired = remaining <= 0;
  return (
    <span
      className={`font-mono text-sm font-semibold tabular-nums ${
        expired ? "text-rose-600" : "text-slate-900"
      }`}
    >
      {expired ? "Expired" : formatRemaining(remaining)}
    </span>
  );
}

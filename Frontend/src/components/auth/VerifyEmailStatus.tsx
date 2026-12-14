"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api/api";
import { ApiError } from "@/lib/api/interceptor";
import { Button } from "@/components/ui/Button";
import { Alert } from "@/components/ui/Alert";
import { Spinner } from "@/components/ui/Spinner";

type Status = "checking" | "verified" | "failed";

export function VerifyEmailStatus({ token }: { token: string }) {
  const [status, setStatus] = useState<Status>("checking");
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    api
      .verifyEmail({ token })
      .then(() => {
        if (!cancelled) setStatus("verified");
      })
      .catch((err) => {
        if (cancelled) return;
        setMessage(err instanceof ApiError ? err.message : "Something went wrong.");
        setStatus("failed");
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  if (status === "checking") {
    return (
      <div className="flex items-center justify-center gap-2.5 text-sm text-slate-500">
        <Spinner className="h-4 w-4" />
        Verifying your email…
      </div>
    );
  }

  if (status === "failed") {
    return (
      <div className="flex flex-col gap-4">
        <Alert variant="error">{message ?? "This verification link is invalid or has expired."}</Alert>
        <Link href="/dashboard" prefetch={false}>
          <Button variant="secondary">Go to dashboard</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <Alert variant="success">Your email is verified.</Alert>
      <Link href="/dashboard" prefetch={false}>
        <Button>Go to dashboard</Button>
      </Link>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";
import { Alert } from "@/components/ui/Alert";

export const metadata: Metadata = {
  title: "Reset password · Meridian",
};

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;

  if (!token) {
    return (
      <div className="flex flex-col gap-6">
        <Alert variant="error">
          This reset link is missing its token. Request a new one from the{" "}
          <Link href="/forgot-password" prefetch={false} className="font-medium underline">
            forgot password
          </Link>{" "}
          page.
        </Alert>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <div className="animate-in flex flex-col gap-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Choose a new password
        </h1>
        <p className="text-sm text-slate-500">Make it something you haven&apos;t used before.</p>
      </div>
      <ResetPasswordForm token={token} />
    </div>
  );
}

import type { Metadata } from "next";
import { Logo } from "@/components/ui/Logo";
import { Card, CardContent } from "@/components/ui/Card";
import { VerifyEmailStatus } from "@/components/auth/VerifyEmailStatus";
import { Alert } from "@/components/ui/Alert";

export const metadata: Metadata = {
  title: "Verify email · Meridian",
};

// deliberately outside the (auth) and (app) route groups: this link works whether or not the browser has a session
export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 bg-slate-50 px-4 py-12">
      <Logo />
      <Card className="w-full max-w-sm">
        <CardContent className="flex flex-col gap-4 text-center">
          <h1 className="text-lg font-semibold text-slate-900">Email verification</h1>
          {token ? (
            <VerifyEmailStatus token={token} />
          ) : (
            <Alert variant="error">This link is missing its verification token.</Alert>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

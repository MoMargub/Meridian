// shown on every protected page until the account is verified; enforcement itself lives on the backend
export function VerifyEmailBanner() {
  return (
    <div className="border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-center text-sm text-amber-800 sm:px-6">
      Verify your email to unlock full access. This demo mocks email delivery — check the backend
      server&apos;s logs for your verification link.
    </div>
  );
}

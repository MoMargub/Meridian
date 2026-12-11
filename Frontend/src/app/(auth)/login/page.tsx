import type { Metadata } from "next";
import { LoginForm } from "@/components/auth/LoginForm";

export const metadata: Metadata = {
  title: "Sign in · Meridian",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ registered?: string; reset?: string }>;
}) {
  const { registered, reset } = await searchParams;

  return (
    <div className="flex flex-col gap-8">
      <div className="animate-in flex flex-col gap-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Welcome <span className="bg-gradient-to-r from-indigo-600 to-fuchsia-600 bg-clip-text text-transparent">back</span>
        </h1>
        <p className="text-sm text-slate-500">Sign in to continue to your account.</p>
      </div>
      <LoginForm justRegistered={registered === "1"} justReset={reset === "1"} />
    </div>
  );
}

import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUserServer } from "@/lib/api/server";
import { Logo } from "@/components/ui/Logo";
import { Button } from "@/components/ui/Button";

const pillars = [
  {
    title: "Hashed, never plain-text",
    description: "Passwords are hashed with bcrypt before they ever touch the database.",
  },
  {
    title: "httpOnly cookies",
    description: "Access and refresh tokens live in httpOnly cookies, out of reach of JavaScript.",
  },
  {
    title: "Real token revocation",
    description: "Refresh tokens are stored server-side, so logout actually ends the session.",
  },
];

export default async function Home() {
  const user = await getCurrentUserServer();

  if (user) {
    redirect("/dashboard");
  }

  return (
    <div className="flex flex-1 flex-col bg-slate-50">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-6 sm:px-6">
        <Logo />
        <div className="flex items-center gap-2">
          <Link href="/login">
            <Button variant="ghost" fullWidth={false} className="px-4">
              Sign in
            </Button>
          </Link>
          <Link href="/register">
            <Button fullWidth={false} className="px-4">
              Get started
            </Button>
          </Link>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center gap-10 px-4 py-20 text-center sm:px-6">
        <div className="flex flex-col gap-4">
          <span className="mx-auto inline-flex w-fit items-center rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700">
            Full-stack authentication, done properly
          </span>
          <h1 className="text-4xl font-semibold tracking-tight text-slate-900 sm:text-5xl">
            Auth that doesn&apos;t cut corners
          </h1>
          <p className="mx-auto max-w-xl text-base text-slate-500">
            Registration, login, silent token refresh and real session revocation —
            built on short-lived JWTs and server-side refresh tokens, not just a cookie and a prayer.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link href="/register">
            <Button fullWidth={false} className="px-6">
              Create an account
            </Button>
          </Link>
          <Link href="/login">
            <Button variant="secondary" fullWidth={false} className="px-6">
              Sign in
            </Button>
          </Link>
        </div>

        <dl className="grid w-full gap-4 pt-6 sm:grid-cols-3">
          {pillars.map((pillar) => (
            <div
              key={pillar.title}
              className="flex flex-col gap-1.5 rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm"
            >
              <dt className="text-sm font-semibold text-slate-900">{pillar.title}</dt>
              <dd className="text-sm text-slate-500">{pillar.description}</dd>
            </div>
          ))}
        </dl>
      </main>
    </div>
  );
}

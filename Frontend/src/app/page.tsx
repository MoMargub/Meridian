import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUserServer } from "@/lib/api/server";
import { Logo } from "@/components/ui/Logo";
import { Button } from "@/components/ui/Button";
import { IconBadge } from "@/components/ui/IconBadge";
import { LockIcon, ShieldIcon, KeyIcon, SparkIcon } from "@/components/ui/icons";

const pillars = [
  {
    icon: LockIcon,
    tone: "indigo" as const,
    title: "Hashed, never plain-text",
    description: "Passwords are hashed with Argon2 before they ever touch the database.",
  },
  {
    icon: ShieldIcon,
    tone: "fuchsia" as const,
    title: "httpOnly cookies",
    description: "Access and refresh tokens live in httpOnly cookies, out of reach of JavaScript.",
  },
  {
    icon: KeyIcon,
    tone: "emerald" as const,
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
    <div className="relative flex flex-1 flex-col overflow-hidden bg-slate-50">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="animate-blob absolute -left-32 -top-32 h-96 w-96 rounded-full bg-indigo-300/30 blur-3xl" />
        <div
          className="animate-blob absolute -right-24 top-40 h-96 w-96 rounded-full bg-fuchsia-300/30 blur-3xl"
          style={{ animationDelay: "5s" }}
        />
      </div>

      <header className="relative mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-6 sm:px-6">
        <Logo />
        <div className="flex items-center gap-2">
          <Link href="/login" prefetch={false}>
            <Button variant="ghost" fullWidth={false} className="px-4">
              Sign in
            </Button>
          </Link>
          <Link href="/register" prefetch={false}>
            <Button fullWidth={false} className="px-4">
              Get started
            </Button>
          </Link>
        </div>
      </header>

      <main className="relative mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center gap-10 px-4 py-20 text-center sm:px-6">
        <div className="animate-in flex flex-col gap-4">
          <span className="mx-auto inline-flex w-fit items-center gap-1.5 rounded-full bg-linear-to-r from-indigo-50 to-fuchsia-50 px-3 py-1 text-xs font-medium text-indigo-700">
            <SparkIcon className="h-3.5 w-3.5" />
            Full-stack authentication, done properly
          </span>
          <h1 className="text-4xl font-semibold tracking-tight text-slate-900 sm:text-5xl">
            Auth that doesn&apos;t{" "}
            <span className="bg-linear-to-r from-indigo-600 via-violet-600 to-fuchsia-600 bg-clip-text text-transparent">
              cut corners
            </span>
          </h1>
          <p className="mx-auto max-w-xl text-base text-slate-500">
            Registration, login, silent token refresh and real session revocation —
            built on short-lived JWTs and server-side refresh tokens, not just a cookie and a prayer.
          </p>
        </div>

        <div className="animate-in flex items-center gap-3" style={{ "--delay": "100ms" } as React.CSSProperties}>
          <Link href="/register" prefetch={false}>
            <Button fullWidth={false} className="px-6">
              Create an account
            </Button>
          </Link>
          <Link href="/login" prefetch={false}>
            <Button variant="secondary" fullWidth={false} className="px-6">
              Sign in
            </Button>
          </Link>
        </div>

        <dl className="grid w-full gap-4 pt-6 sm:grid-cols-3">
          {pillars.map((pillar, i) => (
            <div
              key={pillar.title}
              style={{ "--delay": `${200 + i * 100}ms` } as React.CSSProperties}
              className="animate-in group flex flex-col items-start gap-3 rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition-all hover:-translate-y-1 hover:border-indigo-200 hover:shadow-lg hover:shadow-indigo-500/10"
            >
              <IconBadge tone={pillar.tone}>
                <pillar.icon className="h-5 w-5" />
              </IconBadge>
              <div>
                <dt className="text-sm font-semibold text-slate-900">{pillar.title}</dt>
                <dd className="text-sm text-slate-500">{pillar.description}</dd>
              </div>
            </div>
          ))}
        </dl>
      </main>
    </div>
  );
}

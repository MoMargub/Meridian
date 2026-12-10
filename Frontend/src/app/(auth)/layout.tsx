import { redirect } from "next/navigation";
import { getCurrentUserServer } from "@/lib/api/server";
import { Logo } from "@/components/ui/Logo";
import { IconBadge } from "@/components/ui/IconBadge";
import { ShieldIcon, LockIcon, KeyIcon } from "@/components/ui/icons";

const highlights = [
  {
    icon: ShieldIcon,
    tone: "indigo" as const,
    title: "Short-lived access tokens",
    description: "15-minute JWTs limit the damage window if one is ever leaked.",
  },
  {
    icon: LockIcon,
    tone: "fuchsia" as const,
    title: "httpOnly session cookies",
    description: "Tokens never touch localStorage, so client-side scripts can't read them.",
  },
  {
    icon: KeyIcon,
    tone: "emerald" as const,
    title: "Revocable refresh tokens",
    description: "Stored server-side, so signing out actually invalidates the session.",
  },
];

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUserServer();

  if (user) {
    redirect("/dashboard");
  }

  return (
    <div className="flex min-h-full flex-1">
      <div className="relative hidden w-1/2 flex-col justify-between overflow-hidden bg-slate-900 px-12 py-12 lg:flex">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="animate-blob absolute -left-20 top-0 h-80 w-80 rounded-full bg-indigo-500/30 blur-3xl" />
          <div
            className="animate-blob absolute -right-10 bottom-10 h-96 w-96 rounded-full bg-fuchsia-500/20 blur-3xl"
            style={{ animationDelay: "4s" }}
          />
        </div>

        <Logo className="relative [&_span]:text-white" />

        <div className="relative flex flex-col gap-8">
          <h2 className="animate-in text-2xl font-semibold leading-snug text-white">
            A reference implementation of auth done properly.
          </h2>
          <ul className="flex flex-col gap-5">
            {highlights.map((item, i) => (
              <li
                key={item.title}
                className="animate-in flex gap-3.5"
                style={{ "--delay": `${150 + i * 90}ms` } as React.CSSProperties}
              >
                <IconBadge tone={item.tone} className="h-9 w-9">
                  <item.icon className="h-4 w-4" />
                </IconBadge>
                <div>
                  <p className="text-sm font-medium text-white">{item.title}</p>
                  <p className="text-sm text-slate-400">{item.description}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-slate-500">Built for the full stack auth technical test.</p>
      </div>

      <div className="flex w-full flex-1 flex-col items-center justify-center px-4 py-12 sm:px-6 lg:w-1/2">
        <div className="mb-8 lg:hidden">
          <Logo />
        </div>
        <div className="animate-in w-full max-w-sm">{children}</div>
      </div>
    </div>
  );
}

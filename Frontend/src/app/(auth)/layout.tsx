import { redirect } from "next/navigation";
import { getCurrentUserServer } from "@/lib/api/server";
import { Logo } from "@/components/ui/Logo";

const highlights = [
  {
    title: "Short-lived access tokens",
    description: "15-minute JWTs limit the damage window if one is ever leaked.",
  },
  {
    title: "httpOnly session cookies",
    description: "Tokens never touch localStorage, so client-side scripts can't read them.",
  },
  {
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
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(99,102,241,0.35),transparent_45%),radial-gradient(circle_at_80%_70%,rgba(129,140,248,0.25),transparent_40%)]"
        />
        <Logo className="relative [&_span]:text-white" />
        <div className="relative flex flex-col gap-8">
          <h2 className="text-2xl font-semibold leading-snug text-white">
            A reference implementation of auth done properly.
          </h2>
          <ul className="flex flex-col gap-5">
            {highlights.map((item) => (
              <li key={item.title} className="flex gap-3">
                <span className="mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-500/20 text-indigo-300">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path
                      d="m5 13 4 4L19 7"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </span>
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
        <div className="w-full max-w-sm">{children}</div>
      </div>
    </div>
  );
}

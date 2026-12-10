import type { Metadata } from "next";
import Link from "next/link";
import { getCurrentUserServer } from "@/lib/api/server";
import { formatDate } from "@/lib/format";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { IconBadge } from "@/components/ui/IconBadge";
import { ShieldIcon, MailIcon, CalendarIcon, LockIcon, KeyIcon, SparkIcon } from "@/components/ui/icons";

export const metadata: Metadata = {
  title: "Dashboard · Meridian",
};

const stats = [
  { icon: ShieldIcon, tone: "indigo" as const, label: "Role" },
  { icon: MailIcon, tone: "fuchsia" as const, label: "Email" },
  { icon: CalendarIcon, tone: "emerald" as const, label: "Member since" },
];

const sessionFacts = [
  {
    icon: LockIcon,
    tone: "indigo" as const,
    title: "Access token",
    description: "Short-lived JWT, 15 minutes, sent as an httpOnly cookie.",
  },
  {
    icon: KeyIcon,
    tone: "fuchsia" as const,
    title: "Refresh token",
    description: "7-day token, stored server-side so it can be revoked on logout.",
  },
  {
    icon: SparkIcon,
    tone: "emerald" as const,
    title: "Silent refresh",
    description: "A 401 triggers one background refresh, then retries the request.",
  },
];

export default async function DashboardPage() {
  // Re-uses the same cached call the (app) layout already made for its
  // auth guard — no extra round-trip to the backend.
  const user = await getCurrentUserServer();
  const statValues = [
    <Badge key="role" variant="accent" className="w-fit">
      {user?.role}
    </Badge>,
    <span key="email" className="truncate text-sm font-medium text-slate-900">
      {user?.email}
    </span>,
    <span key="since" className="text-sm font-medium text-slate-900">
      {user ? formatDate(user.createdAt) : "—"}
    </span>,
  ];

  return (
    <div className="flex flex-col gap-8">
      <div className="animate-in flex flex-col gap-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Welcome back, {user?.name.split(" ")[0]}
        </h1>
        <p className="text-sm text-slate-500">Here&apos;s what&apos;s on your account.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {stats.map((stat, i) => (
          <Card
            key={stat.label}
            style={{ "--delay": `${i * 80}ms` } as React.CSSProperties}
            className="animate-in hover:-translate-y-1 hover:shadow-lg hover:shadow-indigo-500/10"
          >
            <CardContent className="flex flex-col gap-2">
              <IconBadge tone={stat.tone} className="h-9 w-9">
                <stat.icon className="h-4 w-4" />
              </IconBadge>
              <span className="text-xs font-medium uppercase tracking-wide text-slate-400">
                {stat.label}
              </span>
              {statValues[i]}
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="animate-in" style={{ "--delay": "240ms" } as React.CSSProperties}>
        <CardHeader>
          <CardTitle>How this session is protected</CardTitle>
          <CardDescription>The parts of the auth system actually guarding this page.</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="flex flex-col divide-y divide-slate-100">
            {sessionFacts.map((fact) => (
              <li key={fact.title} className="flex items-center gap-3.5 py-3 first:pt-0 last:pb-0">
                <IconBadge tone={fact.tone} className="h-9 w-9">
                  <fact.icon className="h-4 w-4" />
                </IconBadge>
                <div className="flex flex-col gap-0.5">
                  <span className="text-sm font-medium text-slate-900">{fact.title}</span>
                  <span className="text-sm text-slate-500">{fact.description}</span>
                </div>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <Link
        href="/profile"
        className="animate-in group flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-indigo-200 hover:bg-indigo-50/40 hover:shadow-md"
        style={{ "--delay": "320ms" } as React.CSSProperties}
      >
        <div>
          <p className="text-sm font-medium text-slate-900">View your profile</p>
          <p className="text-sm text-slate-500">Name, email and account details.</p>
        </div>
        <span className="text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-indigo-600">
          →
        </span>
      </Link>
    </div>
  );
}

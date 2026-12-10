import type { Metadata } from "next";
import Link from "next/link";
import { getCurrentUserServer } from "@/lib/api/server";
import { formatDate } from "@/lib/format";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";

export const metadata: Metadata = {
  title: "Dashboard · Meridian",
};

const sessionFacts = [
  {
    title: "Access token",
    description: "Short-lived JWT, 15 minutes, sent as an httpOnly cookie.",
  },
  {
    title: "Refresh token",
    description: "7-day token, stored server-side so it can be revoked on logout.",
  },
  {
    title: "Silent refresh",
    description: "A 401 triggers one background refresh, then retries the request.",
  },
];

export default async function DashboardPage() {
  // Re-uses the same cached call the (app) layout already made for its
  // auth guard — no extra round-trip to the backend.
  const user = await getCurrentUserServer();

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Welcome back, {user?.name.split(" ")[0]}
        </h1>
        <p className="text-sm text-slate-500">Here&apos;s what&apos;s on your account.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="flex flex-col gap-1.5">
            <span className="text-xs font-medium uppercase tracking-wide text-slate-400">
              Role
            </span>
            <Badge variant="accent" className="w-fit">
              {user?.role}
            </Badge>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex flex-col gap-1.5">
            <span className="text-xs font-medium uppercase tracking-wide text-slate-400">
              Email
            </span>
            <span className="truncate text-sm font-medium text-slate-900">{user?.email}</span>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex flex-col gap-1.5">
            <span className="text-xs font-medium uppercase tracking-wide text-slate-400">
              Member since
            </span>
            <span className="text-sm font-medium text-slate-900">
              {user ? formatDate(user.createdAt) : "—"}
            </span>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>How this session is protected</CardTitle>
          <CardDescription>The parts of the auth system actually guarding this page.</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="flex flex-col divide-y divide-slate-100">
            {sessionFacts.map((fact) => (
              <li key={fact.title} className="flex flex-col gap-0.5 py-3 first:pt-0 last:pb-0">
                <span className="text-sm font-medium text-slate-900">{fact.title}</span>
                <span className="text-sm text-slate-500">{fact.description}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <Link
        href="/profile"
        className="group flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-colors hover:border-indigo-200 hover:bg-indigo-50/40"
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

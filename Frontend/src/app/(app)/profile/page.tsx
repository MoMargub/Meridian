import type { Metadata } from "next";
import { getCurrentUserServer } from "@/lib/api/server";
import { formatDate } from "@/lib/format";
import { Card, CardContent } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import type { AuthUser } from "@/types/type";

export const metadata: Metadata = {
  title: "Profile · Meridian",
};

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

const fields: Array<{ label: string; value: (user: AuthUser) => string }> = [
  { label: "Full name", value: (user) => user.name },
  { label: "Email address", value: (user) => user.email },
  { label: "Account created", value: (user) => formatDate(user.createdAt) },
];

export default async function ProfilePage() {
  const user = await getCurrentUserServer();

  if (!user) {
    return null;
  }

  return (
    <div className="flex flex-col gap-8">
      <div className="animate-in flex flex-col gap-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Your profile</h1>
        <p className="text-sm text-slate-500">Account details tied to your session.</p>
      </div>

      <Card className="animate-in">
        <div className="flex items-center gap-4 p-6 pb-0">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 text-lg font-semibold text-white shadow-md shadow-indigo-500/30">
            {initials(user.name) || "?"}
          </span>
          <div className="flex flex-col gap-0.5">
            <span className="text-base font-semibold text-slate-900">{user.name}</span>
            <span className="text-sm text-slate-500">{user.email}</span>
          </div>
          <Badge variant="accent" className="ml-auto self-start">
            {user.role}
          </Badge>
        </div>
        <CardContent>
          <dl className="flex flex-col divide-y divide-slate-100">
            {fields.map((field) => (
              <div
                key={field.label}
                className="flex flex-col gap-1 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
              >
                <dt className="text-sm text-slate-500">{field.label}</dt>
                <dd className="text-sm font-medium text-slate-900">{field.value(user)}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>
    </div>
  );
}

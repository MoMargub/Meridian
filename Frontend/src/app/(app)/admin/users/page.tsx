import type { Metadata } from "next";
import { listUsersServer } from "@/lib/api/server";
import { formatDate } from "@/lib/format";
import { Card, CardContent } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";

export const metadata: Metadata = {
  title: "Users · Meridian",
};

export default async function AdminUsersPage() {
  const users = await listUsersServer();

  return (
    <div className="flex flex-col gap-8">
      <div className="animate-in flex flex-col gap-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Users</h1>
        <p className="text-sm text-slate-500">
          Every registered account. Visible to admins only.
        </p>
      </div>

      <Card className="animate-in overflow-hidden">
        <CardContent className="p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-6 py-3 font-medium">Name</th>
                <th className="px-6 py-3 font-medium">Email</th>
                <th className="px-6 py-3 font-medium">Role</th>
                <th className="px-6 py-3 font-medium">Verified</th>
                <th className="px-6 py-3 font-medium">Joined</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((user) => (
                <tr key={user.id}>
                  <td className="px-6 py-3.5 font-medium text-slate-900">{user.name}</td>
                  <td className="px-6 py-3.5 text-slate-600">{user.email}</td>
                  <td className="px-6 py-3.5">
                    <Badge variant="accent">{user.role}</Badge>
                  </td>
                  <td className="px-6 py-3.5">
                    <Badge variant={user.emailVerified ? "success" : "neutral"}>
                      {user.emailVerified ? "Verified" : "Unverified"}
                    </Badge>
                  </td>
                  <td className="px-6 py-3.5 text-slate-500">{formatDate(user.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {users.length === 0 && (
            <p className="px-6 py-8 text-center text-sm text-slate-500">No users to show.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

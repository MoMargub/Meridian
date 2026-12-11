import { redirect } from "next/navigation";
import { getCurrentUserServer } from "@/lib/api/server";

// the (app) layout already enforces "must be signed in" — this just adds the role check on top
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUserServer();

  if (user?.role !== "admin") {
    redirect("/dashboard");
  }

  return <>{children}</>;
}

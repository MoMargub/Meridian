import { redirect } from "next/navigation";
import { getCurrentUserServer } from "@/lib/api/server";
import { AuthHydrator } from "@/components/auth/AuthHydrator";
import { VerifyEmailBanner } from "@/components/auth/VerifyEmailBanner";
import { NavBar } from "@/components/layout/NavBar";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUserServer();

  if (!user) {
    redirect("/login");
  }

  return (
    <div className="flex min-h-full flex-1 flex-col bg-slate-50">
      <AuthHydrator user={user} />
      <NavBar />
      {!user.emailVerified && <VerifyEmailBanner />}
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}

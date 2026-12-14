import Link from "next/link";
import { Logo } from "@/components/ui/Logo";
import { NavLinks } from "@/components/layout/NavLinks";
import { UserMenu } from "@/components/layout/UserMenu";

export function NavBar() {
  return (
    <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/80 backdrop-blur-sm">
      <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/dashboard" prefetch={false} className="shrink-0">
          <Logo />
        </Link>
        <NavLinks />
        <UserMenu />
      </div>
    </header>
  );
}

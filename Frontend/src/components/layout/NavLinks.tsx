"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { useAuthStore } from "@/store/auth-store";

const links = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/profile", label: "Profile" },
];

export function NavLinks() {
  const pathname = usePathname();
  const user = useAuthStore((state) => state.user);
  const visibleLinks = user?.role === "admin" ? [...links, { href: "/admin/users", label: "Users" }] : links;

  return (
    <nav className="flex items-center gap-1">
      {visibleLinks.map((link) => {
        const active = pathname === link.href;
        return (
          <Link
            key={link.href}
            href={link.href}
            prefetch={false}
            className={cn(
              "rounded-lg px-3 py-2 text-sm font-medium transition-all",
              active
                ? "bg-linear-to-r from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-500/25"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            )}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}

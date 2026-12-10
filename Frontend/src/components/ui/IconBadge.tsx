import { cn } from "@/lib/cn";
import type { IconBadgeProps, IconBadgeTone } from "@/types/type";

const toneClasses: Record<IconBadgeTone, string> = {
  indigo: "from-indigo-500 to-violet-500 shadow-indigo-500/30",
  fuchsia: "from-fuchsia-500 to-pink-500 shadow-fuchsia-500/30",
  emerald: "from-emerald-500 to-teal-500 shadow-emerald-500/30",
  amber: "from-amber-500 to-orange-500 shadow-amber-500/30",
};

/** A small gradient icon chip — the one place that color language lives, so
 * every stat card / highlight list reuses it instead of inlining gradients. */
export function IconBadge({ tone = "indigo", className, ...props }: IconBadgeProps) {
  return (
    <span
      className={cn(
        "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-md",
        toneClasses[tone],
        className
      )}
      {...props}
    />
  );
}

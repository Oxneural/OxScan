import type { ElementType, ReactNode } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";

/** Compact metric card with icon badge, formatted value, and optional link target. */
export function KpiCard({
  label,
  value,
  sub,
  icon: Icon,
  iconClassName = "bg-primary text-white",
  href,
  badge,
  className,
}: {
  label: string;
  value: string | number;
  sub?: string;
  icon: ElementType;
  iconClassName?: string;
  href?: string;
  badge?: ReactNode;
  className?: string;
}) {
  const body = (
    <div
      className={cn(
        "card p-4 sm:p-5 h-full flex flex-col justify-between gap-3 transition-all",
        href && "hover:border-primary/40 hover:shadow-sm",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-ink-muted leading-snug">{label}</p>
          <p className="text-xl sm:text-2xl font-display font-semibold text-ink mt-1 tabular-nums break-words">
            {typeof value === "number" ? value.toLocaleString("en-IN") : value}
          </p>
        </div>
        <div
          className={cn(
            "w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0",
            iconClassName,
          )}
        >
          <Icon className="w-4 h-4" />
        </div>
      </div>
      {(sub || badge) && (
        <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs text-ink-muted">
          <span className="leading-snug">{sub}</span>
          {badge}
        </div>
      )}
    </div>
  );

  return href ? (
    <Link href={href} className="block focus:outline-none focus:ring-2 focus:ring-primary/30 rounded-2xl">
      {body}
    </Link>
  ) : (
    body
  );
}

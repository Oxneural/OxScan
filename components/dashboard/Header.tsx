// components/dashboard/Header.tsx
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, ExternalLink, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/Badge";

type RouteMeta = {
  title: string;
  desc: string;
  breadcrumbs: { label: string; href?: string }[];
};

function resolveRoute(pathname: string): RouteMeta {
  if (pathname === "/dashboard") {
    return {
      title: "Overview",
      desc: "Platform performance, orders, and QR scan activity.",
      breadcrumbs: [{ label: "Dashboard" }],
    };
  }
  if (pathname.startsWith("/dashboard/analytics")) {
    return {
      title: "Analytics",
      desc: "Traffic, device, and venue insights.",
      breadcrumbs: [{ label: "Dashboard", href: "/dashboard" }, { label: "Analytics" }],
    };
  }
  if (/^\/dashboard\/restaurants\/[^/]+\/menu/.test(pathname)) {
    return {
      title: "Menu Editor",
      desc: "Manage categories, pricing, and item availability.",
      breadcrumbs: [
        { label: "Dashboard", href: "/dashboard" },
        { label: "Restaurants", href: "/dashboard/restaurants" },
        { label: "Menu" },
      ],
    };
  }
  if (pathname.startsWith("/dashboard/restaurants")) {
    return {
      title: "Restaurants",
      desc: "Manage venues, menus, and QR codes.",
      breadcrumbs: [{ label: "Dashboard", href: "/dashboard" }, { label: "Restaurants" }],
    };
  }
  if (pathname.startsWith("/dashboard/scans")) {
    return {
      title: "Scan Logs",
      desc: "Inspect real-time customer QR scan events.",
      breadcrumbs: [{ label: "Dashboard", href: "/dashboard" }, { label: "Scan Logs" }],
    };
  }
  return {
    title: "Dashboard",
    desc: "",
    breadcrumbs: [{ label: "Dashboard" }],
  };
}

export default function DashboardHeader({
  user,
}: {
  user?: { name: string; email: string } | null;
}) {
  const pathname = usePathname();
  const pageInfo = resolveRoute(pathname);

  return (
    <header className="bg-surface/95 backdrop-blur-md border-b border-line px-4 md:px-6 lg:px-8 py-3.5 flex items-center justify-between gap-3 sticky top-0 z-30">
      <div className="min-w-0 pl-11 lg:pl-0">
        <nav aria-label="Breadcrumb" className="hidden sm:flex items-center gap-1 text-[11px] text-ink-muted mb-0.5">
          {pageInfo.breadcrumbs.map((crumb, index) => (
            <span key={crumb.label} className="inline-flex items-center gap-1">
              {index > 0 && <ChevronRight className="w-3 h-3 text-ink-soft" />}
              {crumb.href ? (
                <Link href={crumb.href} className="hover:text-primary transition-colors">
                  {crumb.label}
                </Link>
              ) : (
                <span className="text-ink font-medium">{crumb.label}</span>
              )}
            </span>
          ))}
        </nav>
        <h1 className="text-lg font-display font-semibold text-ink leading-tight truncate">
          {pageInfo.title}
        </h1>
        {pageInfo.desc && (
          <p className="text-xs text-ink-muted mt-0.5 hidden md:block truncate">
            {pageInfo.desc}
          </p>
        )}
      </div>

      <div className="flex items-center gap-2.5 flex-shrink-0">
        <Link
          href="/service"
          prefetch={false}
          className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-line bg-canvas hover:bg-surface-subtle text-xs font-medium text-ink transition-colors"
        >
          <span>Service Desk</span>
          <ExternalLink className="w-3.5 h-3.5 text-ink-muted" />
        </Link>

        <div className="flex items-center gap-2 pl-2 sm:border-l border-line">
          {user && (
            <div className="hidden md:block text-right leading-tight">
              <p className="text-xs font-semibold text-ink truncate max-w-[140px]">{user.name}</p>
              <p className="text-[11px] text-ink-muted truncate max-w-[160px]">{user.email}</p>
            </div>
          )}
          <Badge tone="primary" className="py-1">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Super Admin</span>
          </Badge>
        </div>
      </div>
    </header>
  );
}

// components/dashboard/Sidebar.tsx
"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import {
  QrCode,
  LayoutDashboard,
  Store,
  BarChart3,
  ScanLine,
  UtensilsCrossed,
  Menu,
  X,
  LogOut,
  ChevronRight,
  Camera,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { logoutStaff } from "@/lib/client-logout";

type NavItem = {
  href: string;
  label: string;
  icon: React.ElementType;
  exact?: boolean;
};

const navSections: { title: string; items: NavItem[] }[] = [
  {
    title: "Insights",
    items: [
      { href: "/dashboard", label: "Overview", icon: LayoutDashboard, exact: true },
      { href: "/dashboard/analytics", label: "Analytics", icon: BarChart3 },
      { href: "/dashboard/scans", label: "Scan Logs", icon: ScanLine },
    ],
  },
  {
    title: "Management",
    items: [
      { href: "/dashboard/restaurants", label: "Restaurants", icon: Store },
      { href: "/service", label: "Restaurant service", icon: UtensilsCrossed },
    ],
  },
];

export default function DashboardSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  async function handleLogout() {
    await logoutStaff();
    router.push("/login");
    router.refresh();
  }

  const isActive = (href: string, exact?: boolean) =>
    exact ? pathname === href : pathname.startsWith(href);

  const SidebarContent = () => (
    <div className="flex flex-col h-full">
      {/* Brand */}
      <div className="px-5 py-4 border-b border-line">
        <Link href="/dashboard" className="flex items-center gap-3 group">
          <div className="w-9 h-9 bg-primary rounded-xl flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
            <QrCode className="w-5 h-5 text-white" />
          </div>
          <div>
            <p className="font-display font-semibold text-ink text-base leading-tight">
              MenuQR
            </p>
            <p className="text-[11px] text-ink-muted font-medium">Super Admin</p>
          </div>
        </Link>
      </div>

      {/* Navigation Sections */}
      <nav aria-label="Dashboard navigation" className="flex-1 px-3 py-4 space-y-5 overflow-y-auto">
        {navSections.map((section) => (
          <div key={section.title} className="space-y-1">
            <p className="text-[10px] font-semibold text-ink-soft uppercase tracking-wider px-3 mb-1.5">
              {section.title}
            </p>
            {section.items.map(({ href, label, icon: Icon, exact }) => {
              const active = isActive(href, exact);
              return (
                <Link
                  key={href}
                  href={href}
                  prefetch={href === "/service" ? false : undefined}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all group",
                    active
                      ? "bg-primary-soft/70 text-primary-active font-semibold"
                      : "text-ink-muted hover:bg-surface-muted hover:text-ink",
                  )}
                >
                  <Icon
                    size={18}
                    className={cn(
                      "flex-shrink-0 transition-colors",
                      active ? "text-primary" : "text-ink-soft group-hover:text-ink",
                    )}
                  />
                  <span className="truncate">{label}</span>
                  {active && (
                    <ChevronRight className="w-3.5 h-3.5 ml-auto text-primary flex-shrink-0" />
                  )}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Utility links & Logout */}
      <div className="px-3 pb-4 pt-3 border-t border-line space-y-1.5">
        <Link
          href="/scanner"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-2.5 px-3 py-2.5 bg-surface-subtle hover:bg-primary-soft/60 text-primary-active rounded-xl text-xs font-semibold transition-colors"
        >
          <Camera className="w-4 h-4 flex-shrink-0" />
          <span>Table QR Scanner</span>
          <ChevronRight className="w-3.5 h-3.5 ml-auto" />
        </Link>

        <button
          type="button"
          onClick={handleLogout}
          className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-ink-muted hover:bg-red-50 hover:text-red-700 transition-colors w-full"
        >
          <LogOut size={18} className="flex-shrink-0" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex flex-col fixed left-0 top-0 bottom-0 w-64 bg-surface border-r border-line z-40">
        <SidebarContent />
      </aside>

      {/* Mobile toggle */}
      <button
        type="button"
        onClick={() => setMobileOpen(true)}
        aria-label="Open navigation menu"
        className="lg:hidden fixed top-3.5 left-3.5 z-50 w-9 h-9 bg-surface rounded-xl border border-line flex items-center justify-center shadow-sm text-ink"
      >
        <Menu size={18} />
      </button>

      {/* Mobile sidebar */}
      {mobileOpen && (
        <>
          <div
            className="lg:hidden fixed inset-0 bg-ink/40 z-40 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="lg:hidden fixed left-0 top-0 bottom-0 w-72 bg-surface z-50 shadow-2xl border-r border-line">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="absolute top-3.5 right-3.5 w-8 h-8 flex items-center justify-center rounded-lg hover:bg-surface-muted text-ink-muted"
            >
              <X className="w-4 h-4" />
            </button>
            <SidebarContent />
          </aside>
        </>
      )}
    </>
  );
}

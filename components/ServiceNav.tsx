"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  BarChart3,
  BellRing,
  ChefHat,
  ExternalLink,
  History,
  LayoutDashboard,
  LayoutGrid,
  Menu,
  QrCode,
  ScanLine,
  ShieldCheck,
  Store,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { BoardLogout } from "@/app/service/Board";
import { money } from "@/lib/bill";

const ROLE_NAMES: Record<string, string> = {
  admin: "Super Admin",
  reception: "Reception",
  kitchen: "Kitchen",
  waiter: "Waiter",
};

type VenueOption = {
  id: string;
  name: string;
  slug: string;
  isActive?: boolean;
};

type FloorStats = {
  vacantCount: number;
  occupiedCount: number;
  billRequestedCount: number;
  todayCollectedPaise?: number;
};

export default function ServiceNav({
  role,
  restaurant,
  restaurants = [],
  floorStats,
  activeTicketsCount,
}: {
  role: string;
  restaurant: VenueOption | null | undefined;
  restaurants?: VenueOption[];
  floorStats?: FloorStats;
  activeTicketsCount?: number;
}) {
  const pathname = usePathname();
  const isReception = role === "reception" || role === "admin";
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [barVisible, setBarVisible] = useState(true);

  useEffect(() => {
    try {
      if (localStorage.getItem("noiza-reception-menubar") === "closed") {
        setBarVisible(false);
      }
    } catch {
      // ignore storage restrictions
    }
  }, []);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen]);

  function toggleMenubar(next: boolean) {
    setBarVisible(next);
    try {
      localStorage.setItem("noiza-reception-menubar", next ? "open" : "closed");
    } catch {
      // ignore
    }
  }

  const venueId = restaurant?.id;
  const navItems =
    isReception && venueId
      ? [
          {
            href: `/service?restaurant=${venueId}#floor-tables`,
            label: "Tables",
            icon: LayoutGrid,
            active: pathname === "/service",
            badge:
              floorStats && floorStats.billRequestedCount > 0
                ? String(floorStats.billRequestedCount)
                : undefined,
          },
          {
            href: `/service?restaurant=${venueId}#kitchen-board`,
            label: "Kitchen Board",
            icon: ChefHat,
            active: false,
            badge:
              typeof activeTicketsCount === "number" && activeTicketsCount > 0
                ? String(activeTicketsCount)
                : undefined,
          },
          {
            href: `/service/sales/${venueId}`,
            label: "Sales & insights",
            icon: BarChart3,
            active: pathname.startsWith("/service/sales/"),
          },
          {
            href: `/service/history/${venueId}`,
            label: "Order history and invoices",
            icon: History,
            active:
              pathname.startsWith("/service/history/") ||
              pathname.startsWith("/service/invoice/"),
          },
          {
            href: `/service/menu/${venueId}`,
            label: "Edit menu",
            icon: UtensilsCrossed,
            active: pathname.startsWith("/service/menu/"),
          },
        ]
      : [];

  return (
    <>
      <header className="sticky top-0 z-30 bg-surface/95 backdrop-blur-md border-b border-line">
        {/* Primary Top Bar */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            {isReception && restaurant && (
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Open reception menu"
                aria-expanded={drawerOpen}
                className="md:hidden btn-outline px-2.5 py-1.5 min-h-[36px] text-xs flex-shrink-0"
              >
                <Menu className="w-4 h-4 text-primary" />
              </button>
            )}

            <Link
              href={role === "admin" ? "/dashboard" : "/service"}
              prefetch={false}
              className="flex items-center gap-2.5 flex-shrink-0"
            >
              <div className="w-9 h-9 rounded-xl bg-primary flex items-center justify-center shadow-sm">
                <QrCode className="w-5 h-5 text-white" />
              </div>
              <span className="font-display font-semibold text-lg text-ink">
                Noiza
              </span>
            </Link>

            <Badge tone="primary" className="hidden xs:inline-flex sm:inline-flex">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{ROLE_NAMES[role] ?? role}</span>
            </Badge>

            {restaurant && (
              <span className="hidden md:inline-flex items-center gap-1.5 text-xs text-ink-muted border-l border-line pl-3 min-w-0 truncate">
                <Store className="w-3.5 h-3.5 text-primary flex-shrink-0" />
                <span className="font-medium text-ink truncate">
                  {restaurant.name}
                </span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            {isReception &&
              floorStats &&
              floorStats.billRequestedCount > 0 && (
                <Link
                  href={`/service?restaurant=${venueId}#floor-tables`}
                  className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-900 border border-amber-300 px-2.5 py-1 text-xs font-semibold hover:bg-amber-200 transition-colors"
                >
                  <BellRing className="w-3 h-3 text-amber-700" />
                  <span className="tabular-nums">{floorStats.billRequestedCount}</span>
                  <span className="hidden sm:inline">Bill req</span>
                </Link>
              )}

            {isReception && restaurant && !barVisible && (
              <button
                type="button"
                onClick={() => toggleMenubar(true)}
                className="hidden md:inline-flex btn-outline px-3 py-1.5 min-h-[36px] text-xs"
              >
                <Menu className="w-3.5 h-3.5 text-primary" />
                <span>Show menu bar</span>
              </button>
            )}

            {role === "admin" && (
              <Link
                href="/dashboard"
                prefetch={false}
                className="hidden sm:inline-flex btn-outline px-3 py-1.5 min-h-[36px] text-xs"
              >
                <LayoutDashboard className="w-3.5 h-3.5 text-primary" />
                <span>Dashboard</span>
              </Link>
            )}

            <BoardLogout />
          </div>
        </div>

        {/* Reception Quick Menubar (Desktop/Tablet, Closeable when not needed) */}
        {isReception && restaurant && barVisible && (
          <div className="hidden md:block border-t border-line bg-canvas/85">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex items-center justify-between gap-3">
              <nav
                aria-label="Reception navigation"
                className="flex flex-wrap items-center gap-1.5 min-w-0"
              >
                {navItems.map(({ href, label, icon: Icon, active, badge }) => (
                  <Link
                    key={label}
                    href={href}
                    prefetch={false}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                      active
                        ? "bg-primary text-white shadow-2xs"
                        : "text-ink-muted hover:text-ink hover:bg-surface"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 flex-shrink-0" />
                    <span>{label}</span>
                    {badge && (
                      <span
                        className={`px-1.5 py-0.2 rounded-full text-[10px] font-semibold tabular-nums ${
                          active
                            ? "bg-white/20 text-white"
                            : "bg-primary-soft text-primary-active"
                        }`}
                      >
                        {badge}
                      </span>
                    )}
                  </Link>
                ))}
              </nav>

              <div className="flex items-center gap-2 flex-shrink-0">
                <a
                  href={`/menu/${restaurant.slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline px-2 py-1"
                >
                  <span>Guest menu</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                <button
                  type="button"
                  onClick={() => toggleMenubar(false)}
                  title="Hide reception menu bar"
                  aria-label="Close menu bar"
                  className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Left Slide-Over Reception Hamburger Drawer (Mobile only) */}
      {isReception && restaurant && drawerOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 bg-ink/50 backdrop-blur-[2px] flex justify-start"
          onClick={() => setDrawerOpen(false)}
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Reception menu"
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-xs sm:max-w-sm bg-surface border-r border-line h-full shadow-2xl flex flex-col"
          >
            {/* Drawer Header */}
            <header className="px-5 py-4 border-b border-line flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-display font-semibold text-base text-ink truncate">
                  {restaurant.name}
                </p>
                <p className="text-xs text-ink-muted">
                  {ROLE_NAMES[role] ?? role} · Reception menu
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close reception menu"
                className="w-9 h-9 rounded-xl flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface-muted transition-colors flex-shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </header>

            <div className="flex-1 overflow-y-auto p-4 space-y-5">
              {/* Live Floor Snapshot inside Menu */}
              {floorStats && (
                <div className="rounded-2xl bg-canvas border border-line p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-ink">Floor status</span>
                    {typeof floorStats.todayCollectedPaise === "number" && (
                      <span className="font-semibold text-primary tabular-nums">
                        Today {money(floorStats.todayCollectedPaise)}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Badge tone="success" dot>
                      {floorStats.vacantCount} Vacant
                    </Badge>
                    <Badge tone="primary" dot>
                      {floorStats.occupiedCount} Occupied
                    </Badge>
                    {floorStats.billRequestedCount > 0 && (
                      <Badge tone="warning" dot>
                        {floorStats.billRequestedCount} Bill req.
                      </Badge>
                    )}
                  </div>
                </div>
              )}

              {/* Navigation Links */}
              <nav aria-label="Reception drawer links" className="space-y-1">
                <p className="px-2 text-[10px] font-semibold uppercase tracking-wider text-ink-soft mb-1.5">
                  Operations &amp; reports
                </p>
                {navItems.map(({ href, label, icon: Icon, active, badge }) => (
                  <Link
                    key={`drawer-${label}`}
                    href={href}
                    prefetch={false}
                    onClick={() => setDrawerOpen(false)}
                    className={`flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                      active
                        ? "bg-primary-soft/80 text-primary-active font-semibold"
                        : "text-ink-muted hover:text-ink hover:bg-canvas"
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 flex-shrink-0 text-primary" />
                      <span className="truncate">{label}</span>
                    </span>
                    {badge && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800 tabular-nums">
                        {badge}
                      </span>
                    )}
                  </Link>
                ))}
              </nav>

              {/* Venue Switcher (if admin has multiple restaurants) */}
              {restaurants.length > 1 && (
                <div className="space-y-1.5 pt-2 border-t border-line">
                  <p className="px-2 text-[10px] font-semibold uppercase tracking-wider text-ink-soft">
                    Switch restaurant
                  </p>
                  <div className="space-y-1">
                    {restaurants.map((r) => (
                      <Link
                        key={r.id}
                        href={`/service?restaurant=${r.id}`}
                        prefetch={false}
                        onClick={() => setDrawerOpen(false)}
                        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-medium ${
                          r.id === venueId
                            ? "bg-primary text-white"
                            : "text-ink-muted hover:text-ink hover:bg-canvas"
                        }`}
                      >
                        <span className="truncate">{r.name}</span>
                        {!r.isActive && (
                          <span className="text-[10px] opacity-75">Inactive</span>
                        )}
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {/* Quick Tools */}
              <div className="space-y-1 pt-2 border-t border-line">
                <p className="px-2 text-[10px] font-semibold uppercase tracking-wider text-ink-soft mb-1.5">
                  Quick links
                </p>
                <a
                  href={`/menu/${restaurant.slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setDrawerOpen(false)}
                  className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-sm font-medium text-ink-muted hover:text-ink hover:bg-canvas"
                >
                  <span className="flex items-center gap-2.5">
                    <ExternalLink className="w-4 h-4 text-primary" />
                    <span>Preview guest menu</span>
                  </span>
                </a>
                <Link
                  href="/scanner"
                  onClick={() => setDrawerOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium text-ink-muted hover:text-ink hover:bg-canvas"
                >
                  <ScanLine className="w-4 h-4 text-primary" />
                  <span>QR scanner</span>
                </Link>
                {role === "admin" && (
                  <Link
                    href="/dashboard"
                    prefetch={false}
                    onClick={() => setDrawerOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium text-ink-muted hover:text-ink hover:bg-canvas"
                  >
                    <LayoutDashboard className="w-4 h-4 text-primary" />
                    <span>Super Admin dashboard</span>
                  </Link>
                )}
              </div>
            </div>

            <footer className="p-4 border-t border-line bg-canvas/70 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="btn-secondary flex-1 text-xs py-2 min-h-[36px]"
              >
                Close menu
              </button>
              <BoardLogout />
            </footer>
          </aside>
        </div>
      )}
    </>
  );
}

import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Award,
  ChefHat,
  IndianRupee,
  LayoutDashboard,
  QrCode,
  Receipt,
  ShieldCheck,
  Store,
} from "lucide-react";
import { currentStaff } from "@/lib/staff";
import { prisma } from "@/lib/prisma";
import { bill, money } from "@/lib/bill";
import { Badge } from "@/components/ui/Badge";
import { KpiCard } from "@/components/ui/KpiCard";
import Board, { BoardLogout } from "./Board";
import Tables from "./Tables";
import LiveUpdates from "@/components/LiveUpdates";
import StaffForm from "./StaffForm";
import WaiterTables from "./WaiterTables";
import { activeTickets } from "@/lib/tickets";

const roleNames: Record<string, string> = {
  admin: "Super Admin",
  reception: "Reception",
  kitchen: "Kitchen",
  waiter: "Waiter",
};

export default async function ServicePage({
  searchParams,
}: {
  searchParams: Promise<{ restaurant?: string }>;
}) {
  const staff = await currentStaff();
  if (!staff) redirect("/login");
  const restaurants = await prisma.restaurant.findMany({
    where:
      staff.role === "admin"
        ? {}
        : { id: staff.restaurantId ?? "", isActive: true },
    select: {
      id: true,
      name: true,
      slug: true,
      taxBps: true,
      isActive: true,
      address: true,
      phone: true,
      googleReviewUrl: true,
    },
    orderBy: { name: "asc" },
  });
  const selected = (await searchParams).restaurant;
  const restaurant =
    restaurants.find((r) => r.id === selected) ?? restaurants[0];
  const reception = staff.role === "admin" || staff.role === "reception";
  const showBoard = !!restaurant && (reception || staff.role === "kitchen" || staff.role === "waiter");
  const istOffsetMs = 330 * 60_000;
  const istToday = new Date(Date.now() + istOffsetMs).toISOString().slice(0, 10);
  const todayStartIst = new Date(istToday + "T00:00:00Z");
  const todayEndIst = new Date(todayStartIst);
  todayEndIst.setUTCDate(todayEndIst.getUTCDate() + 1);
  const todayStartUtc = new Date(todayStartIst.getTime() - istOffsetMs);
  const todayEndUtc = new Date(todayEndIst.getTime() - istOffsetMs);

  const [tables, waiterTables, staffAccounts, boardTickets, todayPaidAgg, todayTopDishRows] =
    await Promise.all([
      restaurant && reception
        ? prisma.diningTable.findMany({
            where: { restaurantId: restaurant.id },
            orderBy: { label: "asc" },
            include: {
              sessions: {
                where: { closedAt: null },
                include: {
                  orders: {
                    where: { status: { not: "Cancelled" } },
                    select: {
                      id: true,
                      source: true,
                      createdAt: true,
                      lines: {
                        select: { dishName: true, unitPaise: true, quantity: true },
                      },
                    },
                  },
                },
              },
            },
          })
        : [],
      restaurant && staff.role === "waiter"
        ? prisma.diningTable.findMany({
            where: { restaurantId: restaurant.id, active: true },
            orderBy: { label: "asc" },
            select: {
              id: true,
              label: true,
              token: true,
              sessions: {
                where: { closedAt: null },
                take: 1,
                select: {
                  id: true,
                  joinCode: true,
                  _count: {
                    select: {
                      orders: { where: { status: { not: "Cancelled" } } },
                    },
                  },
                },
              },
            },
          })
        : [],
      restaurant && staff.role === "admin"
        ? prisma.user.findMany({
            where: { restaurantId: restaurant.id, role: { in: ["reception", "kitchen", "waiter"] } },
            orderBy: [{ isActive: "desc" }, { name: "asc" }],
            select: { id: true, name: true, email: true, role: true, isActive: true },
          })
        : [],
      showBoard ? activeTickets(restaurant.id) : [],
      restaurant && reception
        ? prisma.diningSession.aggregate({
            where: {
              table: { restaurantId: restaurant.id },
              paidPaise: { not: null },
              closedAt: { gte: todayStartUtc, lt: todayEndUtc },
            },
            _count: { _all: true },
            _sum: { paidPaise: true },
          })
        : null,
      restaurant && reception
        ? prisma.orderLine.groupBy({
            by: ["dishName"],
            where: {
              order: {
                restaurantId: restaurant.id,
                createdAt: { gte: todayStartUtc, lt: todayEndUtc },
                status: { not: "Cancelled" },
              },
            },
            _sum: { quantity: true },
            orderBy: { _sum: { quantity: "desc" } },
            take: 1,
          })
        : [],
    ]);

  const occupiedCount = tables.filter((t) => t.sessions.length > 0).length;
  const billRequestedCount = tables.filter((t) => t.sessions[0]?.billRequested).length;
  const vacantCount = tables.filter((t) => t.active && t.sessions.length === 0).length;
  const openTabsPaise = tables.reduce((total, table) => {
    const s = table.sessions[0];
    if (!s) return total;
    return total + bill(s.orders, s.taxBps, s.discountPaise).total;
  }, 0);
  const readyTicketsCount = boardTickets.filter((t) => t.status === "Ready").length;
  const todayCollectedPaise = todayPaidAgg?._sum.paidPaise ?? 0;
  const todayPaidCount = todayPaidAgg?._count._all ?? 0;
  const topDishToday = todayTopDishRows[0];
  const serializedTables = tables.map((table) => ({
    ...table,
    sessions: table.sessions.map((session) => ({
      ...session,
      openedAt: session.openedAt.toISOString(),
      orders: session.orders.map((order) => ({
        ...order,
        createdAt: order.createdAt.toISOString(),
      })),
    })),
  }));
  const tickets = boardTickets.map((ticket) => ({
    ...ticket,
    createdAt: ticket.createdAt.toISOString(),
  }));

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {/* Sticky Service Navbar */}
      <header className="sticky top-0 z-30 bg-surface/95 backdrop-blur-md border-b border-line">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link href={staff.role === "admin" ? "/dashboard" : "/service"} prefetch={false} className="flex items-center gap-2.5 flex-shrink-0">
              <div className="w-9 h-9 rounded-xl bg-primary flex items-center justify-center shadow-sm">
                <QrCode className="w-5 h-5 text-white" />
              </div>
              <span className="font-display font-semibold text-lg text-ink">MenuQR</span>
            </Link>
            <Badge tone="primary" className="hidden xs:inline-flex sm:inline-flex">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{roleNames[staff.role] ?? staff.role}</span>
            </Badge>
            {restaurant && (
              <span className="hidden md:inline-flex items-center gap-1.5 text-xs text-ink-muted border-l border-line pl-3 truncate">
                <Store className="w-3.5 h-3.5 text-primary flex-shrink-0" />
                <span className="font-medium text-ink truncate">{restaurant.name}</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 flex-shrink-0">
            {staff.role === "admin" && (
              <Link
                href="/dashboard"
                prefetch={false}
                className="btn-outline px-3 py-1.5 min-h-[36px] text-xs"
              >
                <LayoutDashboard className="w-3.5 h-3.5 text-primary" />
                <span>Dashboard</span>
              </Link>
            )}
            <BoardLogout />
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Page Heading + Venue Switcher */}
        <section className="card p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl sm:text-3xl font-display font-semibold text-ink">
                  Restaurant service
                </h1>
                {restaurant && !restaurant.isActive && (
                  <Badge tone="neutral">Inactive Venue</Badge>
                )}
              </div>
              <p className="text-xs sm:text-sm text-ink-muted mt-1">
                {restaurant
                  ? `Live floor operations, kitchen tickets, and billing for ${restaurant.name}.`
                  : "Select or activate a restaurant to manage service."}
              </p>
            </div>

            {restaurant && reception && (
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="success" dot>{vacantCount} Vacant</Badge>
                <Badge tone="primary" dot>{occupiedCount} Occupied</Badge>
                {billRequestedCount > 0 && (
                  <Badge tone="warning" dot>{billRequestedCount} Bill Requested</Badge>
                )}
              </div>
            )}
          </div>

          {restaurants.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-line">
              <nav aria-label="Select restaurant" className="flex flex-wrap items-center gap-2">
                {restaurants.map((r) => {
                  const current = restaurant?.id === r.id;
                  return (
                    <Link
                      key={r.id}
                      href={{ pathname: "/service", query: { restaurant: r.id } }}
                      prefetch={false}
                      aria-current={current ? "page" : undefined}
                      className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium transition-all border ${
                        current
                          ? "bg-primary text-white border-transparent shadow-sm"
                          : "bg-canvas text-ink-muted border-line hover:bg-surface-subtle hover:text-ink"
                      }`}
                    >
                      {r.name}
                    </Link>
                  );
                })}
              </nav>

              {restaurant && reception && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <a href="#floor-tables" className="px-2.5 py-1.5 rounded-lg bg-canvas border border-line hover:bg-surface-subtle font-medium text-ink">
                    Floor &amp; Tables
                  </a>
                  <a href="#kitchen-board" className="px-2.5 py-1.5 rounded-lg bg-canvas border border-line hover:bg-surface-subtle font-medium text-ink">
                    Kitchen Board
                  </a>
                  {staff.role === "admin" && (
                    <a href="#staff-roster" className="px-2.5 py-1.5 rounded-lg bg-canvas border border-line hover:bg-surface-subtle font-medium text-ink">
                      Staff ({staffAccounts.filter((a) => a.isActive).length})
                    </a>
                  )}
                </div>
              )}
            </div>
          )}
        </section>

        {restaurant && <LiveUpdates />}

        {staff.role === "admin" && restaurant && (
          <div id="staff-roster">
            <StaffForm
              key={"staff-" + restaurant.id}
              restaurantId={restaurant.id}
              name={restaurant.name}
              accounts={staffAccounts}
            />
          </div>
        )}

        {restaurant && staff.role === "waiter" && (
          <WaiterTables
            restaurantId={restaurant.id}
            slug={restaurant.slug}
            tables={waiterTables}
          />
        )}

        {restaurant && reception && (
          <section aria-label="Today at a glance" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard
              label="Today Collected"
              value={money(todayCollectedPaise)}
              sub={`${todayPaidCount} settled bill${todayPaidCount === 1 ? "" : "s"} · Full report →`}
              icon={IndianRupee}
              iconClassName="bg-primary text-white"
              href={`/service/sales/${restaurant.id}`}
            />
            <KpiCard
              label="Open Tables Tab"
              value={money(openTabsPaise)}
              sub={
                billRequestedCount > 0
                  ? `${occupiedCount} active · ${billRequestedCount} check req.`
                  : `${occupiedCount} active table${occupiedCount === 1 ? "" : "s"}`
              }
              icon={Receipt}
              iconClassName="bg-amber-600 text-white"
            />
            <KpiCard
              label="Kitchen Queue"
              value={tickets.length}
              sub={
                readyTicketsCount > 0
                  ? `${readyTicketsCount} ready to serve`
                  : "Live prep & pass queue"
              }
              icon={ChefHat}
              iconClassName="bg-terracotta text-white"
              href="#kitchen-board"
            />
            <KpiCard
              label="Top Dish Today"
              value={topDishToday?.dishName ?? "No orders yet"}
              sub={
                topDishToday?._sum.quantity
                  ? `${topDishToday._sum.quantity} ordered today · Insights →`
                  : "Updates as orders come in"
              }
              icon={Award}
              iconClassName="bg-ink-muted text-white"
              href={`/service/sales/${restaurant.id}`}
            />
          </section>
        )}

        {restaurant && reception && (
          <div id="floor-tables">
            <Tables
              key={"tables-" + restaurant.id}
              tables={serializedTables}
              restaurant={restaurant}
            />
          </div>
        )}

        {showBoard ? (
          <div id="kitchen-board">
            <Board key={restaurant.id} restaurant={restaurant} role={staff.role} tickets={tickets} />
          </div>
        ) : (
          <div className="card p-8 text-center text-sm text-ink-muted">
            No restaurant assigned. Contact your administrator.
          </div>
        )}
      </main>
    </div>
  );
}

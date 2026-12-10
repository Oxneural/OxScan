import Link from "next/link";
import { redirect } from "next/navigation";
import { currentStaff } from "@/lib/staff";
import { prisma } from "@/lib/prisma";
import { Badge } from "@/components/ui/Badge";
import ServiceNav from "@/components/ServiceNav";
import Board from "./Board";
import Tables from "./Tables";
import LiveUpdates from "@/components/LiveUpdates";
import StaffForm from "./StaffForm";
import WaiterTables from "./WaiterTables";
import { activeTickets } from "@/lib/tickets";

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

  const [tables, waiterTables, staffAccounts, boardTickets, todayPaidAgg] =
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
    ]);

  const occupiedCount = tables.filter((t) => t.sessions.length > 0).length;
  const billRequestedCount = tables.filter((t) => t.sessions[0]?.billRequested).length;
  const vacantCount = tables.filter((t) => t.active && t.sessions.length === 0).length;
  const todayCollectedPaise = todayPaidAgg?._sum.paidPaise ?? 0;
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
      <ServiceNav
        role={staff.role}
        restaurant={restaurant ?? null}
        restaurants={staff.role === "admin" ? restaurants : []}
        activeTicketsCount={tickets.length}
        floorStats={
          restaurant && reception
            ? {
                vacantCount,
                occupiedCount,
                billRequestedCount,
                todayCollectedPaise,
              }
            : undefined
        }
      />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Venue Switcher (shown for multi-venue Admin or inactive venue notice) */}
        {(restaurants.length > 1 || (restaurant && !restaurant.isActive)) && (
          <section className="card p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-display font-semibold text-ink">
                  {restaurant?.name ?? "Restaurant service"}
                </h1>
                {restaurant && !restaurant.isActive && (
                  <Badge tone="neutral">Inactive Venue</Badge>
                )}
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

            {restaurants.length > 1 && (
              <nav aria-label="Select restaurant" className="flex flex-wrap items-center gap-2 pt-2 border-t border-line">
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
            )}
          </section>
        )}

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

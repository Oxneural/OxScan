import Link from "next/link";
import { redirect } from "next/navigation";
import { currentStaff } from "@/lib/staff";
import { prisma } from "@/lib/prisma";
import Board, { BoardLogout } from "./Board";
import Tables from "./Tables";
import LiveUpdates from "@/components/LiveUpdates";
import StaffForm from "./StaffForm";
import WaiterTables from "./WaiterTables";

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
    select: { id: true, name: true, slug: true, taxBps: true },
    orderBy: { name: "asc" },
  });
  const selected = (await searchParams).restaurant;
  const restaurant =
    restaurants.find((r) => r.id === selected) ?? restaurants[0];
  const reception = staff.role === "admin" || staff.role === "reception";
  const [tables, waiterTables, staffAccounts] = await Promise.all([
    restaurant && reception
      ? prisma.diningTable.findMany({
          where: { restaurantId: restaurant.id },
          orderBy: { label: "asc" },
          include: {
            sessions: {
              where: { closedAt: null },
              include: {
                orders: {
                  select: {
                    lines: { select: { unitPaise: true, quantity: true } },
                  },
                },
              },
            },
          },
        })
      : [],
    restaurant && staff.role === "waiter"
      ? prisma.diningTable.findMany({
          where: { restaurantId: restaurant.id, active: true, sessions: { some: { closedAt: null } } },
          orderBy: { label: "asc" },
          select: { id: true, label: true, token: true, sessions: {
            where: { closedAt: null }, take: 1, select: { joinCode: true },
          } },
        })
      : [],
    restaurant && staff.role === "admin"
      ? prisma.user.findMany({
          where: { restaurantId: restaurant.id, role: { in: ["reception", "kitchen", "waiter"] } },
          orderBy: [{ isActive: "desc" }, { name: "asc" }],
          select: { id: true, name: true, email: true, role: true, isActive: true },
        })
      : [],
  ]);
  return (
    <main className="service-shell">
      <header className="service-head">
        <strong>MenuQR</strong>
        <div className="flex gap-4">
          {staff.role === "admin" && <Link href="/dashboard">Dashboard</Link>}
          <BoardLogout />
        </div>
      </header>
      <h1>Restaurant service</h1>
      <nav aria-label="Select restaurant" className="flex flex-wrap gap-2 mb-6">
        {restaurants.map((r) => (
          <Link
            key={r.id}
            href={{ pathname: "/service", query: { restaurant: r.id } }}
            aria-current={restaurant?.id === r.id ? "page" : undefined}
            className="venue-tab"
          >
            {r.name}
          </Link>
        ))}
      </nav>
      {restaurant && <LiveUpdates />}
      {staff.role === "admin" && restaurant && (
        <StaffForm
          key={"staff-" + restaurant.id}
          restaurantId={restaurant.id}
          name={restaurant.name}
          accounts={staffAccounts}
        />
      )}
      {restaurant && staff.role === "waiter" && (
        <WaiterTables slug={restaurant.slug} tables={waiterTables} />
      )}
      {restaurant && reception && (
        <Tables
          key={"tables-" + restaurant.id}
          tables={tables}
          restaurant={restaurant}
        />
      )}
      {restaurant && ["admin", "reception", "kitchen", "waiter"].includes(staff.role) ? (
        <Board key={restaurant.id} restaurant={restaurant} role={staff.role} />
      ) : (
        <p>No restaurant assigned. Contact your administrator.</p>
      )}
    </main>
  );
}

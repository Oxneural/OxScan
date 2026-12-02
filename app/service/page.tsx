import Link from "next/link";
import { redirect } from "next/navigation";
import { currentStaff } from "@/lib/staff";
import { prisma } from "@/lib/prisma";
import Board, { BoardLogout } from "./Board";
import StaffForm from "./StaffForm";

export default async function ServicePage({ searchParams }: { searchParams: Promise<{ restaurant?: string }> }) {
  const staff = await currentStaff();
  if (!staff) redirect("/login");
  const restaurants = await prisma.restaurant.findMany({
    where: staff.role === "admin" ? {} : { id: staff.restaurantId ?? "", isActive: true },
    select: { id: true, name: true, slug: true }, orderBy: { name: "asc" }
  });
  const selected = (await searchParams).restaurant;
  const restaurant = restaurants.find(r => r.id === selected) ?? restaurants[0];
  return <main className="service-shell">
    <header className="service-head"><strong>MenuQR</strong><div className="flex gap-4">
      {staff.role === "admin" && <Link href="/dashboard">Dashboard</Link>}
      <BoardLogout /></div></header>
    <h1>Restaurant service</h1>
    <nav aria-label="Select restaurant" className="flex flex-wrap gap-2 mb-6">{restaurants.map(r =>
      <Link key={r.id} href={{ pathname: "/service", query: { restaurant: r.id } }} aria-current={restaurant?.id === r.id ? "page" : undefined} className="venue-tab">{r.name}</Link>
    )}</nav>
    {restaurant && ["admin","reception","kitchen"].includes(staff.role) ? <Board key={restaurant.id} restaurant={restaurant} role={staff.role} /> : <p>No restaurant assigned. Contact your administrator.</p>}
    {staff.role === "admin" && restaurant && <StaffForm key={restaurant.id} restaurantId={restaurant.id} name={restaurant.name} />}
  </main>;
}

// app/menu/[slug]/page.tsx
import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import { canServe, currentStaff } from "@/lib/staff";
import ScanVisit from "@/components/ScanVisit";
import LiveUpdates from "@/components/LiveUpdates";
import { DiningControls } from "@/components/DiningControls";
import { guestSession } from "@/lib/dining";
import { bill, money } from "@/lib/bill";
import MenuClient from "./MenuClient";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const restaurant = await prisma.restaurant.findUnique({ where: { slug } });
  if (!restaurant) return { title: "Menu Not Found" };
  return {
    title: `${restaurant.name} — Menu`,
    description: restaurant.description || `View the full menu for ${restaurant.name}`,
  };
}

export default async function MenuPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ service?: string; table?: string }> }) {
  const { slug } = await params;

  const restaurant = await prisma.restaurant.findUnique({
    where: { slug, isActive: true },
    include: {
      categories: {
        include: {
          menuItems: {
            where: { archived:false, isAvailable: true },
            orderBy: [{ isFeatured: "desc" }, { name: "asc" }],
          },
        },
        orderBy: { sortOrder: "asc" },
      },
    },
  });

  if (!restaurant) notFound();

  const query = await searchParams;
  const table = query.table ? await prisma.diningTable.findFirst({
    where: {token:query.table,restaurantId:restaurant.id,active:true},
    select: {id:true,label:true}
  }) : null;
  if (query.table && !table) notFound();
  const active = table && await prisma.diningSession.findUnique({
    where:{openTableId:table.id},select:{id:true,codeDay:true}
  });
  const requestedSource = query.service === "waiter" || query.service === "reception" ? query.service : null;
  const source = active && requestedSource && canServe(await currentStaff(), restaurant.id, [requestedSource])
    ? requestedSource : "guest";
  const joined = !!active && (source !== "guest" || await guestSession() === active.id);
  const session = joined && active ? await prisma.diningSession.findUnique({
    where:{id:active.id,closedAt:null},include:{orders:{include:{lines:true},orderBy:{createdAt:"asc"}}}
  }) : null;
  return <>
    <ScanVisit slug={slug} reception={source !== "guest"} />
    <LiveUpdates />
    <section className="dining-strip">
      <strong>{table ? "Table " + table.label : "Browse menu"}</strong>
      {!table && <p>Scan the QR at your table to place an order.</p>}
      {table && !active && <p>Ask reception to open your table for ordering.</p>}
      {table && active && source === "guest" && <DiningControls restaurantId={restaurant.id} token={query.table!} joined={!!session} requested={session?.billRequested ?? false} legacyCode={!active.codeDay} />}
      {session && <details><summary>Table orders · {money(bill(session.orders,session.taxBps,session.discountPaise).total)}</summary>
        {session.orders.length === 0 && <p>Your first order will appear here.</p>}
        {session.orders.map(o=><div key={o.id}><strong>#{o.id.slice(-6).toUpperCase()} · {o.status}</strong><p>{o.lines.map(l=>l.quantity+" × "+l.dishName).join(", ")}</p></div>)}
      </details>}
    </section>
    <MenuClient key={session?.id ?? "browse"} restaurant={restaurant} source={source} seating={session && table ? {id:session.id,label:table.label}:null} />
  </>;
}

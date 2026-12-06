import { after, NextResponse } from "next/server";
import { guestSession } from "@/lib/dining";
import { prisma } from "@/lib/prisma";
import { sendRestaurantPush } from "@/lib/push";

export async function POST() {
  const id = await guestSession();
  if (!id)
    return NextResponse.json(
      { error: "Join your table first." },
      { status: 403 },
    );
  const result = await prisma.diningSession.updateMany({
    where: {
      id,
      closedAt: null,
      table: { active: true, restaurant: { isActive: true } },
    },
    data: { billRequested: true },
  });
  if (!result.count)
    return NextResponse.json(
      { error: "This seating has ended." },
      { status: 409 },
    );

  after(async () => {
    const session = await prisma.diningSession.findUnique({
      where: { id },
      select: { table: { select: { label: true, restaurantId: true } } },
    });
    if (session) {
      await sendRestaurantPush({
        restaurantId: session.table.restaurantId,
        roles: ["reception", "admin"],
        title: `Bill requested · Table ${session.table.label}`,
        body: "Guests have requested the bill at this table.",
        url: `/service?restaurant=${session.table.restaurantId}#floor-tables`,
        tag: `bill-${id}`,
        requireInteraction: true,
      });
    }
  });

  return NextResponse.json({ ok: true });
}

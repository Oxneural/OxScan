import { NextResponse } from "next/server";
import { guestSession } from "@/lib/dining";
import { prisma } from "@/lib/prisma";
import { changed } from "@/lib/service-events";
export async function POST() {
  const id = await guestSession();
  if (!id)
    return NextResponse.json(
      { error: "Join your table first." },
      { status: 403 },
    );
  const session = await prisma.diningSession.findUnique({
    where: { id },
    include: { table: true },
  });
  const result = await prisma.diningSession.updateMany({
    where: {
      id,
      closedAt: null,
      table: { active: true, restaurant: { isActive: true } },
    },
    data: { billRequested: true },
  });
  if (!session || !result.count)
    return NextResponse.json(
      { error: "This seating has ended." },
      { status: 409 },
    );
  changed(session.table.restaurantId, id);
  return NextResponse.json({ ok: true });
}

import { NextResponse } from "next/server";
import { guestSession } from "@/lib/dining";
import { prisma } from "@/lib/prisma";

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

  return NextResponse.json({ ok: true });
}

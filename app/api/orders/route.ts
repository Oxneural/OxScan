import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { canServe, currentStaff } from "@/lib/staff";

import { guestSession } from "@/lib/dining";
import { changed } from "@/lib/service-events";

const error = (message: string, status: number) =>
  NextResponse.json({ error: message }, { status });
const orderSchema = z.object({
  restaurantId: z.string().min(1),
  requestId: z.string().uuid(),
  sessionId: z.string().min(1),
  source: z.enum(["guest", "reception"]),
  lines: z
    .array(
      z.object({
        id: z.string().min(1),
        quantity: z.number().int().min(1).max(99),
      }),
    )
    .min(1)
    .max(100),
});
const roles = ["reception", "kitchen"];

export async function POST(request: NextRequest) {
  const parsed = orderSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return error("Check the table and quantities.", 400);
  const { restaurantId, requestId, sessionId, source, lines } = parsed.data;
  if (
    source === "reception" &&
    !canServe(await currentStaff(), restaurantId, ["reception"])
  )
    return error("Access denied.", 403);
  if (source === "guest" && (await guestSession()) !== sessionId)
    return error("Join your table before ordering.", 403);
  const ids = lines.map((line) => line.id);
  if (new Set(ids).size !== ids.length)
    return error("Combine duplicate dishes.", 400);
  const order = await prisma.$transaction(async (tx) => {
    const session = await tx.diningSession.findFirst({
      where: {
        id: sessionId,
        closedAt: null,
        table: { active: true, restaurantId, restaurant: { isActive: true } },
      },
      include: { table: true },
    });
    if (!session) return null;
    const previous = await tx.tableOrder.findUnique({
      where: { restaurantId_requestId: { restaurantId, requestId } },
    });
    if (previous) return previous.sessionId === sessionId ? previous : null;
    const dishes = await tx.menuItem.findMany({
      where: {
        id: { in: ids },
        archived: false,
        isAvailable: true,
        category: { restaurantId, restaurant: { isActive: true } },
      },
    });
    if (dishes.length !== lines.length) return null;
    const snapshots = lines.map((line) => {
      const dish = dishes.find((item) => item.id === line.id)!;
      return {
        dishName: dish.name,
        unitPaise: Math.round(dish.price * 100),
        quantity: line.quantity,
      };
    });
    return tx.tableOrder.create({
      data: {
        restaurantId,
        requestId,
        sessionId,
        tableLabel: session.table.label,
        source,
        lines: { create: snapshots },
      },
    });
  });
  if (order) changed(restaurantId, sessionId);
  return order
    ? NextResponse.json({ id: order.id })
    : error(
        "The session or a dish has changed. Refresh the menu before ordering.",
        409,
      );
}

export async function GET(request: NextRequest) {
  const restaurantId = request.nextUrl.searchParams.get("restaurantId") || "";
  if (!canServe(await currentStaff(), restaurantId, roles))
    return error("Access denied.", 403);
  const orders = await prisma.tableOrder.findMany({
    where: { restaurantId, status: { not: "Served" } },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      tableLabel: true,
      source: true,
      status: true,
      createdAt: true,
      lines: true,
    },
  });
  return NextResponse.json(orders, {
    headers: { "Cache-Control": "private, no-store" },
  });
}

const transitions = {
  Received: { next: "Preparing", role: "kitchen" },
  Preparing: { next: "Ready", role: "kitchen" },
  Ready: { next: "Served", role: "reception" },
};
export async function PATCH(request: NextRequest) {
  const parsed = z
    .object({
      id: z.string(),
      restaurantId: z.string(),
      status: z.enum(["Received", "Preparing", "Ready"]),
    })
    .safeParse(await request.json().catch(() => null));
  if (!parsed.success) return error("Invalid ticket update.", 400);
  const { id, restaurantId, status } = parsed.data;
  const { role, next } = transitions[status];
  if (!canServe(await currentStaff(), restaurantId, [role]))
    return error("Access denied.", 403);
  const result = await prisma.tableOrder.updateMany({
    where: { id, restaurantId, status },
    data: { status: next },
  });
  if (result.count) {
    const order = await prisma.tableOrder.findUnique({
      where: { id },
      select: { sessionId: true },
    });
    changed(restaurantId, order?.sessionId ?? undefined);
  }
  return result.count
    ? NextResponse.json({ status: next })
    : error("The ticket has changed. Refresh the board.", 409);
}

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { canServe, currentStaff } from "@/lib/staff";

const error = (message: string, status: number) => NextResponse.json({ error: message }, { status });
const orderSchema = z.object({
  restaurantId: z.string().min(1),
  requestId: z.string().uuid(),
  tableLabel: z.string().trim().min(1).max(32),
  source: z.enum(["guest", "reception"]),
  lines: z.array(z.object({ id: z.string().min(1), quantity: z.number().int().min(1).max(99) })).min(1).max(100)
});
const roles = ["reception", "kitchen"];

export async function POST(request: NextRequest) {
  const parsed = orderSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return error("Check the table and quantities.", 400);
  const { restaurantId, requestId, tableLabel, source, lines } = parsed.data;
  if (source === "reception" && !canServe(await currentStaff(), restaurantId, ["reception"])) return error("Access denied.", 403);
  const ids = lines.map(line => line.id);
  if (new Set(ids).size !== ids.length) return error("Combine duplicate dishes.", 400);
  const order = await prisma.$transaction(async tx => {
    const previous = await tx.tableOrder.findUnique({ where: { restaurantId_requestId: { restaurantId, requestId } } });
    if (previous) return previous;
    const dishes = await tx.menuItem.findMany({ where: {
      id: { in: ids }, isAvailable: true, category: { restaurantId, restaurant: { isActive: true } }
    } });
    if (dishes.length !== lines.length) return null;
    const snapshots = lines.map(line => {
      const dish = dishes.find(item => item.id === line.id)!;
      return { dishName: dish.name, unitPaise: Math.round(dish.price * 100), quantity: line.quantity };
    });
    return tx.tableOrder.create({ data: { restaurantId, requestId, tableLabel, source, lines: { create: snapshots } } });
  });
  return order ? NextResponse.json({ id: order.id }) : error("A dish is unavailable. Refresh the menu to review your order.", 409);
}

export async function GET(request: NextRequest) {
  const restaurantId = request.nextUrl.searchParams.get("restaurantId") || "";
  if (!canServe(await currentStaff(), restaurantId, roles)) return error("Access denied.", 403);
  const orders = await prisma.tableOrder.findMany({
    where: { restaurantId, status: { not: "Served" } }, orderBy: { createdAt: "asc" },
    select: { id: true, tableLabel: true, source: true, status: true, createdAt: true, lines: true }
  });
  return NextResponse.json(orders, { headers: { "Cache-Control": "private, no-store" } });
}

const transitions = {
  Received: { next: "Preparing", role: "kitchen" },
  Preparing: { next: "Ready", role: "kitchen" },
  Ready: { next: "Served", role: "reception" }
};
export async function PATCH(request: NextRequest) {
  const parsed = z.object({
    id: z.string(), restaurantId: z.string(), status: z.enum(["Received", "Preparing", "Ready"])
  }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return error("Invalid ticket update.", 400);
  const { id, restaurantId, status } = parsed.data;
  const { role, next } = transitions[status];
  if (!canServe(await currentStaff(), restaurantId, [role])) return error("Access denied.", 403);
  const result = await prisma.tableOrder.updateMany({ where: { id, restaurantId, status }, data: { status: next } });
  return result.count ? NextResponse.json({ status: next }) : error("The ticket has changed. Refresh the board.", 409);
}

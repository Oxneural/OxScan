import { randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { serializable } from "@/lib/prisma";
import { bill } from "@/lib/bill";
import { allocateSeatingCode } from "@/lib/seating-code";

import { currentStaff, canServe } from "@/lib/staff";

const label = z.string().trim().min(1).max(32);
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), label }),
  z.object({ action: z.literal("rename"), tableId: z.string(), label }),
  z.object({ action: z.literal("deactivate"), tableId: z.string() }),
  z.object({ action: z.literal("activate"), tableId: z.string() }),
  z.object({ action: z.literal("open"), tableId: z.string() }),
  z.object({
    action: z.literal("tax"),
    taxBps: z.number().int().min(0).max(10000),
  }),
  z.object({ action: z.literal("closeEmpty"), sessionId: z.string() }),
  z.object({
    action: z.literal("settle"),
    sessionId: z.string(),
    taxBps: z.number().int().min(0).max(10000),
    discountPaise: z.number().int().nonnegative(),
    expectedTotal: z.number().int().nonnegative(),
    paymentMethod: z.enum(["Cash", "UPI", "Card"]),
  }),
]);
class Conflict extends Error {}
export async function POST(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("restaurant") || "";
  const staff = await currentStaff();
  if (!staff || !canServe(staff, id, ["reception", "waiter"]))
    return NextResponse.json(
      { error: "Service access required." },
      { status: 403 },
    );
  const input = schema.safeParse(await req.json().catch(() => null));
  if (!input.success)
    return NextResponse.json(
      { error: "Check the table or billing details." },
      { status: 400 },
    );
  const action = input.data;
  if (
    action.action !== "open" &&
    action.action !== "closeEmpty" &&
    !canServe(staff, id, ["reception"])
  )
    return NextResponse.json(
      { error: "Reception access required." },
      { status: 403 },
    );
  try {
    await serializable(async (tx) => {
      const restaurant = await tx.restaurant.findFirst({
        where: { id, isActive: true },
      });
      if (!restaurant) throw new Conflict("Restaurant is inactive.");
      if (action.action === "tax") {
        await tx.restaurant.update({
          where: { id },
          data: { taxBps: action.taxBps },
        });
        return;
      }
      if (action.action === "create") {
        await tx.diningTable.create({
          data: {
            restaurantId: id,
            label: action.label,
            token: randomBytes(24).toString("hex"),
          },
        });
        return;
      }
      if ("tableId" in action) {
        const table = await tx.diningTable.findFirst({
          where: { id: action.tableId, restaurantId: id },
        });
        if (!table) throw new Conflict("Table unavailable.");
        const open = await tx.diningSession.findUnique({
          where: { openTableId: table.id },
        });
        if (action.action === "open") {
          if (open || !table.active)
            throw new Conflict("Table must be active and vacant.");
          const seating = await allocateSeatingCode(tx, id);
          if (!seating) throw new Conflict("All seating codes for today have been used.");
          await tx.diningSession.create({
            data: {
              tableId: table.id,
              openTableId: table.id,
              taxBps: restaurant.taxBps,
              ...seating,
            },
          });
        } else {
          if (action.action === "deactivate" && open)
            throw new Conflict(
              "Close the dining session before deactivating this table.",
            );
          await tx.diningTable.update({
            where: { id: table.id },
            data:
              action.action === "rename"
                ? { label: action.label }
                : { active: action.action === "activate" },
          });
        }
        return;
      }
      const session = await tx.diningSession.findFirst({
        where: { id: action.sessionId, table: { restaurantId: id } },
        include: { table: true, orders: { include: { lines: true } } },
      });
      if (!session || session.closedAt)
        throw new Conflict("This session is already closed or unavailable.");
      const close = { closedAt: new Date(), openTableId: null, joinCode: null };
      if (action.action === "closeEmpty") {
        if (session.orders.length)
          throw new Conflict("Record payment to close an occupied table.");
        await tx.diningSession.update({
          where: { id: session.id },
          data: close,
        });
      } else {
        const summary = bill(
          session.orders,
          action.taxBps,
          action.discountPaise,
        );
        if (
          !session.orders.length ||
          summary.total !== action.expectedTotal ||
          action.discountPaise > summary.subtotal
        )
          throw new Conflict(
            "The bill has changed. Review it before recording payment.",
          );
        await tx.diningSession.update({
          where: { id: session.id },
          data: {
            ...close,
            taxBps: action.taxBps,
            discountPaise: action.discountPaise,
            paidPaise: summary.total,
            paymentMethod: action.paymentMethod,
            invoiceTable: session.table.label,
            invoiceRestaurant: restaurant.name,
            paidBy: staff.id,
          },
        });
      }
    }, { retryUnique: action.action === "open" });

    return NextResponse.json({ ok: true });
  } catch (e) {
    if (
      e instanceof Conflict ||
      (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
    )
      return NextResponse.json(
        {
          error:
            e instanceof Conflict
              ? e.message
              : "Table name or active seating already exists.",
        },
        { status: 409 },
      );
    throw e;
  }
}

import { randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { serializable } from "@/lib/prisma";
import { bill } from "@/lib/bill";
import { allocateSeatingCode } from "@/lib/seating-code";

import { currentStaff, canServe } from "@/lib/staff";
import { signReceiptToken } from "@/lib/receipt";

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
    action: z.literal("transfer"),
    sessionId: z.string(),
    targetTableId: z.string(),
  }),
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
    const settled = await serializable(async (tx) => {
      const restaurant = await tx.restaurant.findFirst({
        where: { id, isActive: true },
      });
      if (!restaurant) throw new Conflict("Restaurant is inactive.");
      if (action.action === "tax") {
        await tx.restaurant.update({
          where: { id },
          data: { taxBps: action.taxBps },
        });
        return null;
      }
      if (action.action === "create") {
        await tx.diningTable.create({
          data: {
            restaurantId: id,
            label: action.label,
            token: randomBytes(24).toString("hex"),
          },
        });
        return null;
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
        return null;
      }
      const session = await tx.diningSession.findFirst({
        where: { id: action.sessionId, table: { restaurantId: id } },
        include: { table: true, orders: { include: { lines: true } } },
      });
      if (!session || session.closedAt)
        throw new Conflict("This session is already closed or unavailable.");

      if (action.action === "transfer") {
        const target = await tx.diningTable.findFirst({
          where: { id: action.targetTableId, restaurantId: id, active: true },
        });
        if (!target) throw new Conflict("Target table is inactive or unavailable.");
        if (target.id === session.tableId)
          throw new Conflict("Table is already assigned to this session.");
        const occupied = await tx.diningSession.findUnique({
          where: { openTableId: target.id },
        });
        if (occupied) throw new Conflict("Target table is already occupied.");
        await tx.diningSession.update({
          where: { id: session.id },
          data: { tableId: target.id, openTableId: target.id },
        });
        await tx.tableOrder.updateMany({
          where: { sessionId: session.id },
          data: { tableLabel: target.label },
        });
        return null;
      }

      const activeOrders = session.orders.filter((o) => o.status !== "Cancelled");
      const close = { closedAt: new Date(), openTableId: null, joinCode: null };
      if (action.action === "closeEmpty") {
        if (activeOrders.length)
          throw new Conflict("Record payment to close an occupied table.");
        await tx.diningSession.update({
          where: { id: session.id },
          data: close,
        });
        return null;
      } else {
        const summary = bill(
          activeOrders,
          action.taxBps,
          action.discountPaise,
        );
        if (
          !activeOrders.length ||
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
        await tx.tableOrder.updateMany({
          where: {
            sessionId: session.id,
            status: { in: ["Received", "Preparing", "Ready"] },
          },
          data: { status: "Served" },
        });
        return {
          invoiceId: session.id,
          receiptToken: signReceiptToken(session.id),
          paidPaise: summary.total,
          paymentMethod: action.paymentMethod,
          invoiceTable: session.table.label,
        };
      }
    }, { retryUnique: action.action === "open" });

    return NextResponse.json(settled ? { ok: true, ...settled } : { ok: true });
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

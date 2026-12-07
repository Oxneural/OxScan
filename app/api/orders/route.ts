import { after, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma, serializable } from "@/lib/prisma";
import { canServe, currentStaff } from "@/lib/staff";
import { guestSession } from "@/lib/dining";
import { sendRestaurantPush } from "@/lib/push";

const error = (message: string, status: number) =>
  NextResponse.json({ error: message }, { status });
const orderSchema = z.object({
  restaurantId: z.string().min(1),
  requestId: z.string().uuid(),
  sessionId: z.string().min(1),
  source: z.enum(["guest", "reception", "waiter"]),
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
const roles = ["reception", "kitchen", "waiter"];
const sourceNames: Record<string, string> = {
  guest: "QR menu",
  reception: "Reception",
  waiter: "Waiter",
};

export async function POST(request: NextRequest) {
  const parsed = orderSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return error("Check the table and quantities.", 400);
  const { restaurantId, requestId, sessionId, source, lines } = parsed.data;
  if (
    source !== "guest" &&
    !canServe(await currentStaff(), restaurantId, [source])
  )
    return error("Access denied.", 403);
  if (source === "guest" && (await guestSession()) !== sessionId)
    return error("Join your table before ordering.", 403);
  const ids = lines.map((line) => line.id);
  if (new Set(ids).size !== ids.length)
    return error("Combine duplicate dishes.", 400);

  const result = await serializable(async (tx) => {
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
    if (previous) {
      return previous.sessionId === sessionId
        ? { order: previous, created: false as const, summary: "" }
        : null;
    }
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
    const order = await tx.tableOrder.create({
      data: {
        restaurantId,
        requestId,
        sessionId,
        tableLabel: session.table.label,
        source,
        lines: { create: snapshots },
      },
    });
    const totalQty = snapshots.reduce((sum, s) => sum + s.quantity, 0);
    const preview = snapshots
      .slice(0, 3)
      .map((s) => `${s.quantity}× ${s.dishName}`)
      .join(", ");
    const suffix = snapshots.length > 3 ? ` +${snapshots.length - 3} more` : "";
    return {
      order,
      created: true as const,
      summary: `${totalQty} item${totalQty === 1 ? "" : "s"} (${sourceNames[source] ?? source}): ${preview}${suffix}`,
    };
  }, { retryUnique: true });

  if (!result) {
    return error(
      "The session or a dish has changed. Refresh the menu before ordering.",
      409,
    );
  }

  if (result.created) {
    after(async () => {
      await sendRestaurantPush({
        restaurantId,
        roles: ["kitchen", "reception", "admin"],
        title: `New order · Table ${result.order.tableLabel}`,
        body: result.summary,
        url: `/service?restaurant=${restaurantId}#kitchen-board`,
        tag: `order-${result.order.id}`,
        requireInteraction: true,
      });
    });
  }

  return NextResponse.json({ id: result.order.id });
}

export async function GET(request: NextRequest) {
  const restaurantId = request.nextUrl.searchParams.get("restaurantId") || "";
  if (!canServe(await currentStaff(), restaurantId, roles))
    return error("Access denied.", 403);
  const orders = await prisma.tableOrder.findMany({
    where: {
      restaurantId,
      status: { notIn: ["Served", "Cancelled"] },
      OR: [{ sessionId: null }, { session: { closedAt: null } }],
    },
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
  Received: { next: "Preparing", roles: ["kitchen"] },
  Preparing: { next: "Ready", roles: ["kitchen"] },
  Ready: { next: "Served", roles: ["reception", "waiter"] },
};
const patchSchema = z.union([
  z.object({
    id: z.string().min(1),
    restaurantId: z.string().min(1),
    status: z.enum(["Received", "Preparing", "Ready"]),
  }),
  z.object({
    id: z.string().min(1),
    restaurantId: z.string().min(1),
    action: z.literal("cancel"),
  }),
]);

export async function PATCH(request: NextRequest) {
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return error("Invalid ticket update.", 400);

  if (!("status" in parsed.data)) {
    const { id, restaurantId } = parsed.data;
    const [staff, guestSid] = await Promise.all([currentStaff(), guestSession()]);
    const isStaff = canServe(staff, restaurantId, ["reception", "waiter"]);
    if (!isStaff && !guestSid) return error("Access denied.", 403);

    const outcome = await serializable(async (tx) => {
      const order = await tx.tableOrder.findFirst({
        where: { id, restaurantId },
        select: {
          id: true,
          status: true,
          sessionId: true,
          tableLabel: true,
          session: { select: { closedAt: true } },
        },
      });
      if (!order) return { type: "not_found" } as const;
      if (!isStaff && order.sessionId !== guestSid) {
        return { type: "forbidden" } as const;
      }
      if (order.session?.closedAt) {
        return { type: "closed" } as const;
      }
      if (order.status !== "Received") {
        return { type: "started" } as const;
      }
      const updated = await tx.tableOrder.updateMany({
        where: { id, restaurantId, status: "Received" },
        data: { status: "Cancelled" },
      });
      if (!updated.count) return { type: "started" } as const;
      return { type: "cancelled", tableLabel: order.tableLabel } as const;
    });

    if (outcome.type === "forbidden") return error("Access denied.", 403);
    if (outcome.type === "not_found") return error("Order not found.", 404);
    if (outcome.type === "closed") {
      return error("This table session has already closed.", 409);
    }
    if (outcome.type === "started") {
      return error(
        "Order cannot be cancelled because kitchen preparation has already started.",
        409,
      );
    }

    after(async () => {
      await sendRestaurantPush({
        restaurantId,
        roles: ["kitchen", "reception"],
        title: `Order cancelled · Table ${outcome.tableLabel}`,
        body: `Ticket #${id.slice(-6).toUpperCase()} was cancelled before preparation started.`,
        url: `/service?restaurant=${restaurantId}#kitchen-board`,
        tag: `cancel-${id}`,
      });
    });

    return NextResponse.json({ status: "Cancelled" });
  }

  const { id, restaurantId, status } = parsed.data;
  const { roles: allowedRoles, next } = transitions[status];
  if (!canServe(await currentStaff(), restaurantId, allowedRoles))
    return error("Access denied.", 403);
  const result = await prisma.tableOrder.updateMany({
    where: { id, restaurantId, status },
    data: { status: next },
  });
  if (!result.count) {
    return error("The ticket has changed. Refresh the board.", 409);
  }

  if (next === "Ready") {
    after(async () => {
      const ticket = await prisma.tableOrder.findUnique({
        where: { id },
        select: { tableLabel: true },
      });
      if (ticket) {
        await sendRestaurantPush({
          restaurantId,
          roles: ["reception", "waiter", "admin"],
          title: `Order ready · Table ${ticket.tableLabel}`,
          body: `Ticket #${id.slice(-6).toUpperCase()} is ready to serve.`,
          url: `/service?restaurant=${restaurantId}#kitchen-board`,
          tag: `ready-${id}`,
        });
      }
    });
  }

  return NextResponse.json({ status: next });
}

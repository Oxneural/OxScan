import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { canServe, currentStaff } from "@/lib/staff";
import {
  isTrustedPushEndpoint,
  pushConfigured,
  sendDirectPush,
  vapidPublicKey,
} from "@/lib/push";

const endpointSchema = z
  .string()
  .url()
  .max(2048)
  .refine(isTrustedPushEndpoint, "Untrusted push notification endpoint.");

const subscribeSchema = z.object({
  endpoint: endpointSchema,
  keys: z.object({
    p256dh: z.string().min(10).max(512),
    auth: z.string().min(5).max(512),
  }),
  restaurantId: z.string().optional().nullable(),
});

const unsubscribeSchema = z.object({
  endpoint: z.string().url().max(2048),
});

export async function GET() {
  const staff = await currentStaff();
  if (!staff) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json({
    enabled: pushConfigured(),
    publicKey: vapidPublicKey(),
  });
}

export async function POST(request: NextRequest) {
  const staff = await currentStaff();
  if (!staff) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!pushConfigured()) {
    return NextResponse.json(
      { error: "Push notifications are not configured on this server." },
      { status: 503 },
    );
  }

  const parsed = subscribeSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid or unsupported push subscription." },
      { status: 400 },
    );
  }

  const { endpoint, keys, restaurantId } = parsed.data;
  const targetRestaurantId =
    staff.role === "admin"
      ? restaurantId || null
      : staff.restaurantId;

  if (
    targetRestaurantId &&
    !canServe(staff, targetRestaurantId, ["reception", "kitchen", "waiter"])
  ) {
    return NextResponse.json({ error: "Access denied." }, { status: 403 });
  }

  if (staff.role === "admin" && targetRestaurantId) {
    const exists = await prisma.restaurant.findUnique({
      where: { id: targetRestaurantId },
      select: { id: true },
    });
    if (!exists) {
      return NextResponse.json({ error: "Restaurant not found." }, { status: 404 });
    }
  }

  await prisma.pushSubscription.upsert({
    where: { endpoint },
    update: {
      userId: staff.id,
      restaurantId: targetRestaurantId,
      p256dh: keys.p256dh,
      auth: keys.auth,
    },
    create: {
      userId: staff.id,
      restaurantId: targetRestaurantId,
      endpoint,
      p256dh: keys.p256dh,
      auth: keys.auth,
    },
  });

  return NextResponse.json({ ok: true });
}

export async function DELETE(request: NextRequest) {
  const staff = await currentStaff();
  if (!staff) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = unsubscribeSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid subscription endpoint." }, { status: 400 });
  }

  await prisma.pushSubscription.deleteMany({
    where: { endpoint: parsed.data.endpoint, userId: staff.id },
  });

  return NextResponse.json({ ok: true });
}

export async function PATCH(request: NextRequest) {
  const staff = await currentStaff();
  if (!staff) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const parsed = unsubscribeSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid subscription endpoint." }, { status: 400 });
  }

  const sub = await prisma.pushSubscription.findFirst({
    where: { endpoint: parsed.data.endpoint, userId: staff.id },
    select: { id: true, endpoint: true, p256dh: true, auth: true, restaurantId: true },
  });
  if (!sub) {
    return NextResponse.json(
      { error: "Subscription not found on server. Re-enable push alerts." },
      { status: 404 },
    );
  }

  const res = await sendDirectPush(sub, {
    title: "Noiza · Test Notification",
    body: "Background alerts are working on this device even when the tab is closed.",
    url: sub.restaurantId ? `/service?restaurant=${sub.restaurantId}` : "/service",
    tag: `test-${Date.now()}`,
    restaurantId: sub.restaurantId,
    forceNotification: true,
  });

  if (!res.ok) {
    if (res.statusCode === 404 || res.statusCode === 410) {
      await prisma.pushSubscription.delete({ where: { id: sub.id } });
    }
    return NextResponse.json(
      { error: res.error || "Push provider rejected this subscription." },
      { status: 502 },
    );
  }

  return NextResponse.json({ ok: true });
}

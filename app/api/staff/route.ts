import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { getAdminSession } from "@/lib/staff";
import { prisma } from "@/lib/prisma";

const staffRoles = ["reception", "kitchen", "waiter"] as const;

export async function POST(request: NextRequest) {
  if (!await getAdminSession()) return NextResponse.json({ error: "Administrator access required." }, { status: 403 });
  const data = z.object({
    restaurantId: z.string().min(1),
    email: z.string().email(),
    name: z.string().trim().min(1).max(100),
    role: z.enum(staffRoles),
    password: z.string().min(10).refine(password => Buffer.byteLength(password) <= 72),
  }).safeParse(await request.json().catch(() => null));
  if (!data.success) return NextResponse.json({ error: "Check the account details and use a password of at least 10 characters and no more than 72 bytes." }, { status: 400 });
  try {
    const { password, ...staff } = data.data;
    await prisma.user.create({ data: { ...staff, password: await bcrypt.hash(password, 12) } });
    return NextResponse.json({ created: true }, { status: 201 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002") return NextResponse.json({ error: "This email already has an account." }, { status: 409 });
      if (error.code === "P2003") return NextResponse.json({ error: "Restaurant not found." }, { status: 404 });
    }
    throw error;
  }
}

const patchSchema = z.union([
  z.object({
    restaurantId: z.string().min(1),
    staffId: z.string().min(1),
    isActive: z.boolean(),
  }),
  z.object({
    action: z.literal("resetPassword"),
    restaurantId: z.string().min(1),
    staffId: z.string().min(1),
    password: z
      .string()
      .min(10)
      .refine((password) => Buffer.byteLength(password) <= 72),
  }),
]);

export async function PATCH(request: NextRequest) {
  if (!await getAdminSession()) return NextResponse.json({ error: "Administrator access required." }, { status: 403 });
  const data = patchSchema.safeParse(await request.json().catch(() => null));
  if (!data.success) {
    return NextResponse.json(
      { error: "Check the staff account details and use a password of at least 10 characters and no more than 72 bytes." },
      { status: 400 },
    );
  }

  if (!("isActive" in data.data)) {
    const { restaurantId, staffId, password } = data.data;
    const hashedPassword = await bcrypt.hash(password, 12);
    const result = await prisma.user.updateMany({
      where: { id: staffId, restaurantId, role: { in: [...staffRoles] } },
      data: { password: hashedPassword, sessionVersion: { increment: 1 } },
    });
    return result.count
      ? NextResponse.json({ reset: true })
      : NextResponse.json({ error: "Staff account not found for this restaurant." }, { status: 404 });
  }

  const { restaurantId, staffId, isActive } = data.data;
  const result = await prisma.user.updateMany({
    where: { id: staffId, restaurantId, role: { in: [...staffRoles] } },
    data: { isActive, ...(isActive ? {} : { sessionVersion: { increment: 1 } }) },
  });
  return result.count
    ? NextResponse.json({ isActive })
    : NextResponse.json({ error: "Staff account not found for this restaurant." }, { status: 404 });
}

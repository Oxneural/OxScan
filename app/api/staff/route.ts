import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { getAdminSession } from "@/lib/staff";
import { prisma } from "@/lib/prisma";

export async function POST(request: NextRequest) {
  if (!await getAdminSession()) return NextResponse.json({ error: "Administrator access required." }, { status: 403 });
  const data = z.object({ restaurantId: z.string().min(1), email: z.string().email(), name: z.string().trim().min(1).max(100),
    role: z.enum(["reception","kitchen"]), password: z.string().min(10).max(72) }).safeParse(await request.json().catch(() => null));
  if (!data.success) return NextResponse.json({ error: "Check the account details and use a password of 10–72 characters." }, { status: 400 });
  try {
    const { password, ...staff } = data.data;
    await prisma.user.create({ data: { ...staff, password: await bcrypt.hash(password, 12) } });
    return NextResponse.json({ created: true }, { status: 201 });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return NextResponse.json({ error: "This email already has an account." }, { status: 409 });
    throw e;
  }
}

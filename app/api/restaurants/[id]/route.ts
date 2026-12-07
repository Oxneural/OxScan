// app/api/restaurants/[id]/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { canServe,currentStaff,getAdminSession } from "@/lib/staff";
import { z } from "zod";
import { safeHttpUrl } from "@/lib/receipt";

const updateSchema = z.object({
  name: z.string().min(2).optional(),
  description: z.string().optional(),
  address: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().email().optional().or(z.literal("")),
  logoUrl: z.string().optional(),
  googleReviewUrl: z.string().optional(),
  isActive: z.boolean().optional(),
});

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!canServe(await currentStaff(),id,["reception"])) return NextResponse.json({error:"Access denied."},{status:403});
  const restaurant = await prisma.restaurant.findUnique({
    where: { id },
    include: {
      categories: {
        include: { menuItems: true },
        orderBy: { sortOrder: "asc" },
      },
      qrCodes: true,
      _count: { select: { scanLogs: true } },
    },
  });

  if (!restaurant) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json({ restaurant });
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  try {
    const body = await request.json();
    const parsed = updateSchema.parse(body);
    const data = {
      ...parsed,
      ...(parsed.email !== undefined ? { email: parsed.email || null } : {}),
      ...(parsed.googleReviewUrl !== undefined
        ? { googleReviewUrl: safeHttpUrl(parsed.googleReviewUrl) }
        : {}),
    };

    const restaurant = await prisma.restaurant.update({
      where: { id },
      data,
    });

    return NextResponse.json({ restaurant });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Validation failed" }, { status: 400 });
    }
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  await prisma.restaurant.delete({ where: { id } });
  return NextResponse.json({ success: true });
}

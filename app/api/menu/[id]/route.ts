// app/api/menu/[id]/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { changed } from "@/lib/service-events";
import { currentStaff, canServe } from "@/lib/staff";
import { z } from "zod";

const updateSchema = z.object({
  archived: z.boolean().optional(),
  categoryId: z.string().optional(),
  name: z.string().min(2).optional(),
  description: z.string().nullish(),
  price: z.number().positive().optional(),
  imageUrl: z.string().nullish(),
  isVeg: z.boolean().optional(),
  isAvailable: z.boolean().optional(),
  isFeatured: z.boolean().optional(),
  spiceLevel: z.number().min(0).max(3).optional(),
});

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const item = await prisma.menuItem.findUnique({
    where: { id },
    include: { category: true },
  });
  if (
    !item ||
    !canServe(await currentStaff(), item.category.restaurantId, ["reception"])
  )
    return NextResponse.json({ error: "Access denied." }, { status: 403 });
  const parsed = updateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return NextResponse.json(
      { error: "Check the item details." },
      { status: 400 },
    );
  if (
    parsed.data.categoryId &&
    !(await prisma.category.findFirst({
      where: {
        id: parsed.data.categoryId,
        restaurantId: item.category.restaurantId,
      },
    }))
  )
    return NextResponse.json({ error: "Invalid category." }, { status: 400 });
  const updated = await prisma.menuItem.update({
    where: { id },
    data: parsed.data,
  });
  changed(item.category.restaurantId, undefined, true);
  return NextResponse.json({ item: updated });
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const item = await prisma.menuItem.findUnique({
    where: { id },
    include: { category: true },
  });
  if (
    !item ||
    !canServe(await currentStaff(), item.category.restaurantId, ["reception"])
  )
    return NextResponse.json({ error: "Access denied." }, { status: 403 });
  await prisma.menuItem.update({ where: { id }, data: { archived: true } });
  changed(item.category.restaurantId, undefined, true);
  return NextResponse.json({ success: true });
}

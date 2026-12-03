import { NextResponse } from "next/server";
import { currentStaff } from "@/lib/staff";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const session = await currentStaff();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const user = await prisma.user.findUnique({
    where: { id: session.id },
    select: { id: true, name: true, email: true, role: true },
  });
  return user ? NextResponse.json({ user }) : NextResponse.json({ error: "User not found" }, { status: 404 });
}

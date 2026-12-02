import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { signToken } from "@/lib/auth";
import { z } from "zod";
export async function POST(req: NextRequest) {
  const data = z
    .object({
      token: z.string().length(48),
      restaurantId: z.string(),
      code: z.string().trim().toUpperCase().length(10),
    })
    .safeParse(await req.json().catch(() => null));
  if (data.success) {
    const { token, restaurantId, code } = data.data;
    const session = await prisma.diningSession.findFirst({
      where: {
        closedAt: null,
        joinCode: code,
        table: {
          token,
          restaurantId,
          active: true,
          restaurant: { isActive: true },
        },
      },
    });
    if (session) {
      const res = NextResponse.json({ ok: true });
      res.cookies.set(
        "dining-pass",
        await signToken({ purpose: "dining", sessionId: session.id }),
        {
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          sameSite: "strict",
          path: "/",
          maxAge: 86400,
        },
      );
      return res;
    }
  }
  return NextResponse.json(
    { error: "Check the seating code with reception." },
    { status: 403 },
  );
}

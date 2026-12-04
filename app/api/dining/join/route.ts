import { NextRequest, NextResponse } from "next/server";
import { serializable } from "@/lib/prisma";
import { signToken } from "@/lib/auth";
import { z } from "zod";

const joinSchema = z.object({
  token: z.string().length(48),
  restaurantId: z.string(),
  code: z.string().trim().toUpperCase().regex(/^(?:[0-9]{4}|[0-9A-F]{10})$/),
});
const maxFailures = 5;
const windowMs = 15 * 60 * 1000;
const rejected = () =>
  NextResponse.json({ error: "Check the seating code with reception or your waiter." }, { status: 403 });

export async function POST(req: NextRequest) {
  const parsed = joinSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return rejected();
  const { token, restaurantId, code } = parsed.data;

  const result = await serializable(async tx => {
    const session = await tx.diningSession.findFirst({
      where: {
        closedAt: null,
        table: { token, restaurantId, active: true, restaurant: { isActive: true } },
      },
      select: { id: true, joinCode: true, joinFailures: true, joinWindowStartedAt: true },
    });
    if (!session) return { type: "rejected" } as const;

    const now = Date.now();
    const startedAt = session.joinWindowStartedAt?.getTime() ?? 0;
    const inWindow = now - startedAt < windowMs;
    const failures = inWindow ? session.joinFailures : 0;
    const retryAfter = Math.ceil((inWindow ? startedAt + windowMs - now : windowMs) / 1000);
    if (failures >= maxFailures) return { type: "limited", retryAfter } as const;
    if (session.joinCode === code) return { type: "allowed", sessionId: session.id } as const;

    await tx.diningSession.update({
      where: { id: session.id },
      data: {
        joinFailures: failures + 1,
        joinWindowStartedAt: inWindow ? session.joinWindowStartedAt : new Date(now),
      },
    });
    return failures + 1 >= maxFailures
      ? { type: "limited", retryAfter } as const
      : { type: "rejected" } as const;
  });

  if (result.type === "rejected") return rejected();
  if (result.type === "limited") {
    return NextResponse.json(
      { error: "Too many attempts at this table. Wait a few minutes or ask your waiter to place the order." },
      { status: 429, headers: { "Retry-After": String(result.retryAfter) } },
    );
  }

  const isHttps =
    req.nextUrl.protocol === "https:" ||
    req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() === "https";

  const response = NextResponse.json({ ok: true });
  response.cookies.set(
    "dining-pass",
    await signToken({ purpose: "dining", sessionId: result.sessionId }),
    {
      httpOnly: true,
      secure: isHttps,
      sameSite: "strict",
      path: "/",
      maxAge: 86400,
    },
  );
  return response;
}

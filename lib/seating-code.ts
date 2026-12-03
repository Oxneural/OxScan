import { randomInt } from "node:crypto";
import type { Prisma } from "@prisma/client";

export function seatingDay(now = new Date()) {
  // India Standard Time is UTC+05:30 year-round.
  return new Date(now.getTime() + 330 * 60_000).toISOString().slice(0, 10);
}

export async function allocateSeatingCode(tx: Prisma.TransactionClient, restaurantId: string, now = new Date()) {
  const day = seatingDay(now);
  const unavailable = await tx.diningSession.findMany({
    where: { codeRestaurantId: restaurantId, OR: [{ codeDay: day }, { joinCode: { not: null } }] },
    select: { codeDay: true, reservedCode: true, joinCode: true },
  });

  const occupied = new Set(unavailable.map(session => session.codeDay === day ? session.reservedCode : session.joinCode));
  const available = [];
  for (let number = 0; number < 10_000; number++) {
    const code = String(number).padStart(4, "0");
    if (!occupied.has(code)) available.push(code);
  }
  if (!available.length) return null;
  const code = available[randomInt(available.length)];
  return { codeRestaurantId: restaurantId, codeDay: day, reservedCode: code, joinCode: code };
}

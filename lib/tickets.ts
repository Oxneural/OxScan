import { prisma } from "./prisma";

export function activeTickets(restaurantId: string) {
  return prisma.tableOrder.findMany({
    where: { restaurantId, status: { in: ["Received", "Preparing", "Ready"] } },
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
}

import { getSession } from "./auth";
import { prisma } from "./prisma";

export async function currentStaff() {
  const session = await getSession();
  if (typeof session?.userId !== "string") return null;
  const staff = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      restaurantId: true,
      isActive: true,
      sessionVersion: true,
    },
  });
  if (!staff?.isActive || staff.sessionVersion !== (session.sessionVersion ?? 0)) return null;
  return staff;
}

export async function getAdminSession() {
  const staff = await currentStaff();
  return staff?.role === "admin" ? staff : null;
}

export function canServe(staff: Awaited<ReturnType<typeof currentStaff>>, id: string, roles: string[]) {
  return staff?.role === "admin" || (!!staff && staff.restaurantId === id && roles.includes(staff.role));
}

import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { canServe, currentStaff } from "@/lib/staff";
import Card from "./Card";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const t = await prisma.diningTable.findUnique({
    where: { id: (await params).id, active: true },
    include: { restaurant: true },
  });
  if (!t || !canServe(await currentStaff(), t.restaurantId, ["reception"]))
    notFound();
  return (
    <Card
      origin={process.env.PUBLIC_MENU_ORIGIN}
      name={t.restaurant.name}
      label={t.label}
      path={"/menu/" + t.restaurant.slug + "?table=" + t.token}
    />
  );
}

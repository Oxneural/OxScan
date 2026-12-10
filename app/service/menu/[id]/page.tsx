import { notFound } from "next/navigation";
import Editor from "@/app/dashboard/restaurants/[id]/menu/page";
import ServiceNav from "@/components/ServiceNav";
import { prisma } from "@/lib/prisma";
import { currentStaff, canServe } from "@/lib/staff";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const staff = await currentStaff();
  if (!staff || !canServe(staff, id, ["reception"])) notFound();
  const restaurant = await prisma.restaurant.findUnique({
    where: { id },
    select: { id: true, name: true, slug: true, isActive: true },
  });
  if (!restaurant) notFound();

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <ServiceNav role={staff.role} restaurant={restaurant} />
      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <Editor />
      </main>
    </div>
  );
}

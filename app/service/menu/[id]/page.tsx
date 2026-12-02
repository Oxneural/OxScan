import { notFound } from "next/navigation";
import Editor from "@/app/dashboard/restaurants/[id]/menu/page";
import { currentStaff, canServe } from "@/lib/staff";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  if (!canServe(await currentStaff(), (await params).id, ["reception"]))
    notFound();
  return (
    <main className="service-shell py-6">
      <Editor />
    </main>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import Editor from "@/app/dashboard/restaurants/[id]/menu/page";
import { currentStaff, canServe } from "@/lib/staff";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!canServe(await currentStaff(), id, ["reception"])) notFound();
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="bg-surface border-b border-line px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <Link
          href={"/service?restaurant=" + id}
          className="btn-outline px-3 py-1.5 min-h-[36px] text-xs"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to service</span>
        </Link>
        <span className="text-xs font-medium text-ink-muted">Menu Editor</span>
      </header>
      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <Editor />
      </main>
    </div>
  );
}

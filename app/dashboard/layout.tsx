// app/dashboard/layout.tsx
import { redirect } from "next/navigation";
import { currentStaff } from "@/lib/staff";
import DashboardSidebar from "@/components/dashboard/Sidebar";
import DashboardHeader from "@/components/dashboard/Header";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await currentStaff();
  if (!session) redirect("/login");
  if (session.role !== "admin") redirect("/service");

  return (
    <div className="min-h-screen bg-canvas text-ink flex">
      <DashboardSidebar />
      <div className="flex-1 flex flex-col min-w-0 lg:ml-64">
        <DashboardHeader user={{ name: session.name, email: session.email }} />
        <main className="flex-1 p-4 md:p-6 lg:p-8 overflow-x-hidden">
          {children}
        </main>
      </div>
    </div>
  );
}

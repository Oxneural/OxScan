// app/page.tsx
import { redirect } from "next/navigation";
import { currentStaff } from "@/lib/staff";

export default async function HomePage() {
  const session = await currentStaff();
  if (session) {
    redirect(session.role === "admin" ? "/dashboard" : "/service");
  } else {
    redirect("/login");
  }
}

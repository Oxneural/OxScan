"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
export default function LiveUpdates({
  restaurant,
  staff = false,
  session = "",
}: {
  restaurant: string;
  staff?: boolean;
  session?: string;
}) {
  const router = useRouter();
  useEffect(() => {
    const stream = new EventSource(
      "/api/events?restaurant=" +
        encodeURIComponent(restaurant) +
        "&view=" +
        (staff ? "staff" : "menu"),
    );
    stream.onmessage = () => {
      router.refresh();
      window.dispatchEvent(new Event("tickets-changed"));
    };
    return () => stream.close();
  }, [restaurant, staff, session, router]);
  return null;
}

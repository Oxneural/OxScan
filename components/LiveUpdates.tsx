"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function LiveUpdates() {
  const router = useRouter();

  useEffect(() => {
    function refresh() {
      if (document.visibilityState !== "visible") return;
      router.refresh();
      window.dispatchEvent(new Event("tickets-changed"));
    }

    const timer = window.setInterval(refresh, 6000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", refresh);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [router]);

  return null;
}

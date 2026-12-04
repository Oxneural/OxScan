"use client";

import { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";

export default function LiveUpdates() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    function refresh() {
      if (pending || !navigator.onLine || document.visibilityState !== "visible") return;
      startTransition(() => {
        router.refresh();
      });
    }

    const timer = window.setInterval(refresh, 6000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", refresh);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [pending, router]);

  return null;
}

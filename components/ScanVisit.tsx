"use client";
import { useEffect, useRef } from "react";
export default function ScanVisit({
  slug,
  reception,
}: {
  slug: string;
  reception: boolean;
}) {
  const last = useRef("");
  useEffect(() => {
    if (reception) return;
    if (last.current === slug) return;
    last.current = slug;
    const visitorId =
      localStorage.getItem("menuqr-visitor") ||
      (() => {
        const id = `v-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
        localStorage.setItem("menuqr-visitor", id);
        return id;
      })();
    fetch("/api/scan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        restaurantSlug: slug,
        visitorId,
        referrer: document.referrer || "direct",
      }),
    }).catch(() => {});
  }, [slug, reception]);

  return null;
}

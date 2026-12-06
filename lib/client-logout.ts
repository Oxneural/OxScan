"use client";

/** Unsubscribes active Web Push notifications on this browser and signs out. */
export async function logoutStaff(): Promise<boolean> {
  try {
    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration("/sw.js");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await fetch("/api/push/subscribe", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        }).catch(() => {});
        await sub.unsubscribe().catch(() => {});
      }
    }
  } catch {
    // Ignore push cleanup failures so sign-out always completes.
  }
  const res = await fetch("/api/auth/logout", { method: "POST" });
  return res.ok;
}

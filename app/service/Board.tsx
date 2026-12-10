"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Bell,
  BellOff,
  BellRing,
  ChefHat,
  Clock,
  LogOut,
  RefreshCw,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { playKitchenBell, unlockKitchenAudio } from "@/lib/kitchen-sound";
import { logoutStaff } from "@/lib/client-logout";

type Ticket = {
  id: string;
  tableLabel: string;
  source: string;
  status: string;
  createdAt: string;
  lines: { id: string; dishName: string; quantity: number; unitPaise: number }[];
};

export function BoardLogout() {
  return (
    <button
      type="button"
      onClick={async () => {
        if (await logoutStaff()) {
          location.assign("/login");
        }
      }}
      className="btn-outline px-3 py-1.5 min-h-[36px] text-xs"
    >
      <LogOut className="w-3.5 h-3.5 text-ink-muted" />
      <span>Sign out</span>
    </button>
  );
}

const stages = [
  { key: "Received", accent: "border-t-ink-soft", badgeTone: "info" as const },
  { key: "Preparing", accent: "border-t-terracotta", badgeTone: "warning" as const },
  { key: "Ready", accent: "border-t-primary", badgeTone: "success" as const },
];
const sourceLabels: Record<string, string> = {
  guest: "QR menu",
  reception: "Reception",
  waiter: "Waiter",
};
const actions = ["Start preparing", "Mark ready", "Mark served"];

function ageMinutes(createdAt: string): number {
  return Math.max(0, Math.floor((Date.now() - new Date(createdAt).getTime()) / 60_000));
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replaceAll("-", "+").replaceAll("_", "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function sameApplicationKey(
  currentKey: ArrayBuffer | null | undefined,
  expected: Uint8Array,
): boolean {
  if (!currentKey) return true;
  const view = new Uint8Array(currentKey);
  if (view.byteLength !== expected.byteLength) return false;
  for (let i = 0; i < view.byteLength; i++) {
    if (view[i] !== expected[i]) return false;
  }
  return true;
}

export default function Board({
  restaurant,
  role,
  tickets: initialTickets,
}: {
  restaurant: { id: string; name: string; slug: string };
  role: string;
  tickets?: Ticket[];
}) {
  const [tickets, setTickets] = useState<Ticket[] | null>(initialTickets ?? null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [pushAvailable, setPushAvailable] = useState(false);
  const [pushPublicKey, setPushPublicKey] = useState<string | null>(null);
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [alertStatus, setAlertStatus] = useState("");
  const [newOrdersAlert, setNewOrdersAlert] = useState<Ticket[]>([]);

  const refreshing = useRef(false);
  const seenTicketsRef = useRef<Map<string, string> | null>(
    initialTickets
      ? new Map(initialTickets.map((t) => [t.id, t.status]))
      : null,
  );
  const alertedAtRef = useRef<Map<string, number>>(new Map());
  const soundEnabledRef = useRef(false);
  const baseTitleRef = useRef<string>("");

  const ORDER_ALERT_TTL_MS = 2 * 60_000;

  useEffect(() => {
    if (newOrdersAlert.length === 0) return;
    const timer = setInterval(() => {
      const now = Date.now();
      setNewOrdersAlert((prev) => {
        const next = prev.filter(
          (item) => now - (alertedAtRef.current.get(item.id) ?? now) < ORDER_ALERT_TTL_MS,
        );
        return next.length === prev.length ? prev : next;
      });
    }, 10_000);
    return () => clearInterval(timer);
  }, [newOrdersAlert.length, ORDER_ALERT_TTL_MS]);

  useEffect(() => {
    if (!alertStatus) return;
    const timer = setTimeout(() => setAlertStatus(""), 6_000);
    return () => clearTimeout(timer);
  }, [alertStatus]);

  useEffect(() => {
    baseTitleRef.current = document.title;
    try {
      const saved = localStorage.getItem("menuqr-kitchen-sound") === "1";
      setSoundEnabled(saved);
      soundEnabledRef.current = saved;
    } catch {
      // ignore storage access issues
    }
  }, []);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    if (!baseTitleRef.current) return;
    if (newOrdersAlert.length > 0) {
      document.title = `🔔 (${newOrdersAlert.length}) New Order · ${restaurant.name}`;
    } else {
      document.title = baseTitleRef.current;
    }
    return () => {
      if (baseTitleRef.current) document.title = baseTitleRef.current;
    };
  }, [newOrdersAlert.length, restaurant.name]);

  // Check Web Push capability, heal stale keys, and sync subscription to active restaurant
  useEffect(() => {
    let active = true;
    const supported =
      typeof window !== "undefined" &&
      "serviceWorker" in navigator &&
      "PushManager" in window &&
      "Notification" in window;

    if (!supported) return;

    (async () => {
      try {
        const res = await fetch("/api/push/subscribe", { cache: "no-store" });
        if (!res.ok || !active) return;
        const data = (await res.json()) as { enabled: boolean; publicKey: string | null };
        if (!active || !data.enabled || !data.publicKey) return;
        setPushAvailable(true);
        setPushPublicKey(data.publicKey);

        const reg = await navigator.serviceWorker.register("/sw.js");
        await navigator.serviceWorker.ready;
        const existing = await reg.pushManager.getSubscription();
        if (!active || !existing) return;

        const expectedKey = urlBase64ToUint8Array(data.publicKey);
        if (!sameApplicationKey(existing.options?.applicationServerKey, expectedKey)) {
          await existing.unsubscribe();
          if (active) setPushSubscribed(false);
          return;
        }

        if (Notification.permission === "granted") {
          const json = existing.toJSON();
          const syncRes = await fetch("/api/push/subscribe", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              endpoint: existing.endpoint,
              keys: json.keys,
              restaurantId: restaurant.id,
            }),
          });
          if (active && syncRes.ok) {
            setPushSubscribed(true);
          }
        }
      } catch {
        // ignore service worker init errors on unsupported contexts
      }
    })();

    return () => {
      active = false;
    };
  }, [restaurant.id]);

  const applyTickets = useCallback((nextTickets: Ticket[]) => {
    const now = Date.now();
    if (seenTicketsRef.current) {
      const newlyReceived: Ticket[] = [];
      let newlyReady = false;
      for (const t of nextTickets) {
        const prevStatus = seenTicketsRef.current.get(t.id);
        const ageMs = now - new Date(t.createdAt).getTime();
        if (!prevStatus && t.status === "Received" && ageMs < 3 * 60_000) {
          newlyReceived.push(t);
          if (!alertedAtRef.current.has(t.id)) {
            alertedAtRef.current.set(t.id, now);
          }
        } else if (prevStatus && prevStatus !== "Ready" && t.status === "Ready") {
          newlyReady = true;
        }
      }

      // Only un-accepted ("Received") tickets remain in the banner, expiring after 2 minutes.
      const receivedIds = new Set(
        nextTickets.filter((t) => t.status === "Received").map((t) => t.id),
      );
      for (const id of Array.from(alertedAtRef.current.keys())) {
        if (!receivedIds.has(id)) {
          alertedAtRef.current.delete(id);
        }
      }

      if (newlyReceived.length > 0) {
        setNewOrdersAlert((prev) => {
          const retained = prev.filter(
            (p) =>
              receivedIds.has(p.id) &&
              now - (alertedAtRef.current.get(p.id) ?? now) < ORDER_ALERT_TTL_MS,
          );
          const existingIds = new Set(retained.map((p) => p.id));
          return [...newlyReceived.filter((t) => !existingIds.has(t.id)), ...retained].slice(0, 5);
        });
        if (soundEnabledRef.current) {
          void playKitchenBell("order");
        }
      } else {
        setNewOrdersAlert((prev) => {
          const retained = prev.filter(
            (p) =>
              receivedIds.has(p.id) &&
              now - (alertedAtRef.current.get(p.id) ?? now) < ORDER_ALERT_TTL_MS,
          );
          return retained.length === prev.length ? prev : retained;
        });
        if (newlyReady && (role === "reception" || role === "waiter") && soundEnabledRef.current) {
          void playKitchenBell("ready");
        }
      }
    }

    seenTicketsRef.current = new Map(nextTickets.map((t) => [t.id, t.status]));
    setTickets(nextTickets);
  }, [role, ORDER_ALERT_TTL_MS]);

  useEffect(() => {
    if (initialTickets) {
      applyTickets(initialTickets);
    }
  }, [initialTickets, applyTickets]);

  const refresh = useCallback(async () => {
    if (refreshing.current) return;
    refreshing.current = true;
    try {
      const res = await fetch("/api/orders?restaurantId=" + restaurant.id, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error();
      const nextTickets = (await res.json()) as Ticket[];
      applyTickets(nextTickets);
      setError("");
    } catch {
      setError("Could not refresh tickets. Check your connection or sign in again.");
    } finally {
      refreshing.current = false;
    }
  }, [restaurant.id, applyTickets]);

  useEffect(() => {
    if (!initialTickets) {
      void refresh();
    }
    const onSwMessage = (event: MessageEvent) => {
      if (event.data?.type !== "menuqr-push") return;
      const targetRestaurantId = event.data.restaurantId as string | null | undefined;
      const matchesBoard = !targetRestaurantId || targetRestaurantId === restaurant.id;
      const handled = matchesBoard && document.visibilityState === "visible";
      event.ports?.[0]?.postMessage({ handled });
      if (matchesBoard) {
        void refresh();
      }
    };
    window.addEventListener("tickets-changed", refresh);
    navigator.serviceWorker?.addEventListener("message", onSwMessage);
    return () => {
      window.removeEventListener("tickets-changed", refresh);
      navigator.serviceWorker?.removeEventListener("message", onSwMessage);
    };
  }, [refresh, initialTickets, restaurant.id]);

  async function toggleSound() {
    if (!soundEnabled) {
      await unlockKitchenAudio();
      await playKitchenBell("order");
      setSoundEnabled(true);
      try {
        localStorage.setItem("menuqr-kitchen-sound", "1");
      } catch {
        // ignore
      }
      setAlertStatus("Kitchen bell enabled for open tab.");
    } else {
      setSoundEnabled(false);
      try {
        localStorage.setItem("menuqr-kitchen-sound", "0");
      } catch {
        // ignore
      }
      setAlertStatus("");
    }
  }

  async function togglePush() {
    if (!pushPublicKey) return;
    setPushBusy(true);
    setAlertStatus("");
    try {
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const existing = await reg.pushManager.getSubscription();

      if (existing && pushSubscribed) {
        await fetch("/api/push/subscribe", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: existing.endpoint }),
        });
        await existing.unsubscribe();
        setPushSubscribed(false);
        setAlertStatus("Background push alerts turned off.");
        return;
      }

      if (Notification.permission === "denied") {
        setAlertStatus(
          "Notifications are blocked for this site. Click the site settings icon in the address bar and set Notifications to Allow.",
        );
        return;
      }

      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setAlertStatus("Allow browser notifications in site settings to receive background alerts.");
        return;
      }

      const expectedKey = urlBase64ToUint8Array(pushPublicKey);
      let activeSub = existing;
      if (activeSub && !sameApplicationKey(activeSub.options?.applicationServerKey, expectedKey)) {
        await activeSub.unsubscribe();
        activeSub = null;
      }

      const subscription =
        activeSub ??
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: expectedKey,
        }));

      const json = subscription.toJSON();
      const res = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          endpoint: subscription.endpoint,
          keys: json.keys,
          restaurantId: restaurant.id,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error || "Could not enable push alerts.");
      }

      setPushSubscribed(true);
      if (!soundEnabled) {
        await unlockKitchenAudio();
        await playKitchenBell("ready");
        setSoundEnabled(true);
        try {
          localStorage.setItem("menuqr-kitchen-sound", "1");
        } catch {
          // ignore
        }
      }
      setAlertStatus("Background push + kitchen bell enabled.");
    } catch (e) {
      setAlertStatus(
        e instanceof Error ? e.message : "Could not update push notifications.",
      );
    } finally {
      setPushBusy(false);
    }
  }

  async function testPushNotification() {
    setPushBusy(true);
    setAlertStatus("");
    try {
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const existing = await reg.pushManager.getSubscription();
      if (!existing) {
        setPushSubscribed(false);
        setAlertStatus("Enable push alerts first before running a test.");
        return;
      }
      const res = await fetch("/api/push/subscribe", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint: existing.endpoint }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(body?.error || "Test push failed.");
      }
      setAlertStatus("Test push sent! You should see a system notification right now.");
    } catch (e) {
      setAlertStatus(e instanceof Error ? e.message : "Test push failed.");
    } finally {
      setPushBusy(false);
    }
  }

  async function advance(t: Ticket) {
    setBusy(t.id);
    try {
      const res = await fetch("/api/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: t.id,
          restaurantId: restaurant.id,
          status: t.status,
        }),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      setNewOrdersAlert((prev) => prev.filter((item) => item.id !== t.id));
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update ticket.");
    } finally {
      setBusy("");
    }
  }

  async function cancelTicket(t: Ticket) {
    setBusy(t.id);
    setError("");
    try {
      const res = await fetch("/api/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: t.id,
          restaurantId: restaurant.id,
          action: "cancel",
        }),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      setNewOrdersAlert((prev) => prev.filter((item) => item.id !== t.id));
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not cancel ticket.");
    } finally {
      setBusy("");
    }
  }

  return (
    <section className="card p-4 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-line">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-primary-soft/70 flex items-center justify-center text-primary-active">
            <ChefHat className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-display font-semibold text-ink">
              {restaurant.name} · Kitchen Board
            </h2>
            <p className="text-xs text-ink-muted">
              {tickets
                ? `${tickets.length} active ticket${tickets.length === 1 ? "" : "s"}`
                : "Syncing live tickets…"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void toggleSound()}
            className={`px-3 py-1.5 min-h-[36px] text-xs rounded-xl border font-medium inline-flex items-center gap-1.5 transition-colors ${
              soundEnabled
                ? "bg-primary-soft/80 border-primary/30 text-primary-active"
                : "bg-surface border-line text-ink-muted hover:text-ink"
            }`}
          >
            {soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5 text-primary" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" />
            )}
            <span>{soundEnabled ? "Bell On" : "Enable bell"}</span>
          </button>

          {soundEnabled && (
            <button
              type="button"
              onClick={() => void playKitchenBell("order")}
              className="btn-outline px-2.5 py-1.5 min-h-[36px] text-xs"
              title="Test kitchen bell"
            >
              <Bell className="w-3.5 h-3.5 text-primary" />
              <span>Test</span>
            </button>
          )}

          {pushAvailable && (
            <>
              <button
                type="button"
                disabled={pushBusy}
                onClick={() => void togglePush()}
                className={`px-3 py-1.5 min-h-[36px] text-xs rounded-xl border font-medium inline-flex items-center gap-1.5 transition-colors ${
                  pushSubscribed
                    ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                    : "bg-surface border-line text-ink-muted hover:text-ink"
                }`}
              >
                {pushSubscribed ? (
                  <BellRing className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <BellOff className="w-3.5 h-3.5" />
                )}
                <span>
                  {pushBusy
                    ? "Updating…"
                    : pushSubscribed
                      ? "Push On"
                      : "Enable push alerts"}
                </span>
              </button>
              {pushSubscribed && (
                <button
                  type="button"
                  disabled={pushBusy}
                  onClick={() => void testPushNotification()}
                  className="btn-outline px-2.5 py-1.5 min-h-[36px] text-xs"
                  title="Send a real server push notification to this device"
                >
                  <BellRing className="w-3.5 h-3.5 text-primary" />
                  <span>Test push</span>
                </button>
              )}
            </>
          )}

          <button
            type="button"
            onClick={() => void refresh()}
            className="btn-outline px-3 py-1.5 min-h-[36px] text-xs"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh board</span>
          </button>
        </div>
      </div>

      {alertStatus && (
        <p role="status" className="text-xs font-medium text-primary bg-surface-subtle border border-line rounded-xl px-3.5 py-2">
          {alertStatus}
        </p>
      )}

      {newOrdersAlert.length > 0 && (
        <div
          role="status"
          className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <BellRing className="w-4 h-4 text-amber-700 flex-shrink-0 animate-bounce" />
            <p className="text-xs sm:text-sm font-semibold text-amber-900 truncate">
              New order received:{" "}
              {newOrdersAlert
                .map((t) => `Table ${t.tableLabel} (#${t.id.slice(-6).toUpperCase()})`)
                .join(", ")}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setNewOrdersAlert([])}
            aria-label="Dismiss new order alert"
            className="p-1 rounded-lg text-amber-800 hover:bg-amber-200/60"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {tickets === null ? (
        <div className="py-10 text-center text-sm text-ink-muted">Loading tickets…</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {stages.map((stage, i) => {
            const laneTickets = tickets.filter((t) => t.status === stage.key);
            return (
              <section
                key={stage.key}
                className={`rounded-2xl bg-surface-muted/70 border border-line border-t-4 ${stage.accent} p-3.5 flex flex-col gap-3`}
              >
                <header className="flex items-center justify-between px-1">
                  <h3 className="font-semibold text-sm text-ink">{stage.key}</h3>
                  <Badge tone={stage.badgeTone}>{laneTickets.length}</Badge>
                </header>

                {laneTickets.length === 0 ? (
                  <p className="py-6 text-center text-xs text-ink-muted">No tickets</p>
                ) : (
                  <div className="space-y-3">
                    {laneTickets.map((t) => {
                      const mins = ageMinutes(t.createdAt);
                      const totalRupees =
                        t.lines.reduce((sum, l) => sum + l.unitPaise * l.quantity, 0) / 100;
                      const canAdvance =
                        role === "admin" ||
                        (i === 2
                          ? role === "reception" || role === "waiter"
                          : role === "kitchen");

                      return (
                        <article
                          key={t.id}
                          className="rounded-xl bg-surface border border-line p-3.5 shadow-xs space-y-2.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h4 className="font-semibold text-ink text-sm">
                                Table {t.tableLabel}
                              </h4>
                              <small className="block text-[11px] text-ink-muted mt-0.5">
                                #{t.id.slice(-6).toUpperCase()} ·{" "}
                                {sourceLabels[t.source] ?? t.source} ·{" "}
                                {new Date(t.createdAt).toLocaleTimeString([], {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}
                              </small>
                            </div>
                            <Badge tone={mins >= 15 ? "danger" : mins >= 8 ? "warning" : "neutral"}>
                              <Clock className="w-3 h-3" />
                              <span>{mins}m</span>
                            </Badge>
                          </div>

                          <ul className="border-y border-line py-2 space-y-1 text-xs sm:text-sm text-ink">
                            {t.lines.map((l) => (
                              <li key={l.id} className="flex items-baseline gap-1.5">
                                <b className="font-semibold text-primary tabular-nums">
                                  {l.quantity} ×
                                </b>
                                <span>{l.dishName}</span>
                              </li>
                            ))}
                          </ul>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                            <p className="font-semibold text-sm text-ink tabular-nums">
                              ₹{totalRupees.toLocaleString("en-IN")}
                            </p>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {t.status === "Received" &&
                                (role === "reception" || role === "waiter" || role === "admin") && (
                                  <button
                                    type="button"
                                    className="btn-outline px-2.5 py-2 min-h-[40px] text-xs text-red-700 border-red-200 hover:bg-red-50"
                                    disabled={!!busy}
                                    onClick={() => void cancelTicket(t)}
                                  >
                                    Cancel order
                                  </button>
                                )}
                              {canAdvance && (
                                <button
                                  type="button"
                                  className="btn-primary px-3 py-2 min-h-[40px] text-xs"
                                  disabled={!!busy}
                                  onClick={() => advance(t)}
                                >
                                  {actions[i]}
                                </button>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </section>
  );
}

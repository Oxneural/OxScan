"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChefHat, Clock, LogOut, RefreshCw, AlertCircle } from "lucide-react";
import { Badge } from "@/components/ui/Badge";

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
        if ((await fetch("/api/auth/logout", { method: "POST" })).ok) {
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

export default function Board({
  restaurant,
  role,
  tickets,
}: {
  restaurant: { id: string; name: string; slug: string };
  role: string;
  tickets: Ticket[];
}) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  function refresh() {
    startRefresh(() => router.refresh());
  }

  async function advance(t: Ticket) {
    setBusy(t.id);
    setError("");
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
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update ticket.");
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
              {tickets.length} active ticket{tickets.length === 1 ? "" : "s"}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={refresh}
          disabled={refreshing}
          className="btn-outline px-3 py-1.5 min-h-[36px] text-xs"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>{refreshing ? "Refreshing…" : "Refresh board"}</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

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
                        role === "admin" || role === (i === 2 ? "reception" : "kitchen");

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

                          <div className="flex items-center justify-between gap-2 pt-0.5">
                            <p className="font-semibold text-sm text-ink tabular-nums">
                              ₹{totalRupees.toLocaleString("en-IN")}
                            </p>
                            {canAdvance && (
                              <button
                                type="button"
                                className="btn-primary px-3 py-2 min-h-[40px] text-xs"
                                disabled={!!busy || refreshing}
                                onClick={() => advance(t)}
                              >
                                {actions[i]}
                              </button>
                            )}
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
    </section>
  );
}

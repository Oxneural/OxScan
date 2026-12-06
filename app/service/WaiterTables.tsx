"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AlertCircle, Play, Utensils, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/Badge";

type Table = {
  id: string;
  label: string;
  token: string;
  sessions: {
    id: string;
    joinCode: string | null;
    _count: { orders: number };
  }[];
};

export default function WaiterTables({
  restaurantId,
  slug,
  tables,
}: {
  restaurantId: string;
  slug: string;
  tables: Table[];
}) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const occupied = tables.filter((t) => t.sessions.length > 0);
  const vacant = tables.filter((t) => t.sessions.length === 0);

  async function manageTable(
    busyKey: string,
    payload: { action: "open"; tableId: string } | { action: "closeEmpty"; sessionId: string },
  ) {
    setBusyId(busyKey);
    setError("");
    try {
      const res = await fetch(
        "/api/dining/manage?restaurant=" + restaurantId,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error || "Could not update table session.");
      }
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not update table session.",
      );
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="card p-4 sm:p-6 space-y-5" aria-labelledby="waiter-tables">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="waiter-tables" className="text-lg sm:text-xl font-display font-semibold text-ink">
            Floor &amp; ordering
          </h2>
          <p className="text-xs sm:text-sm text-ink-muted mt-0.5">
            Open a vacant table when guests sit, close an empty session if they switch tables, or take an order.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="primary" dot>{occupied.length} Occupied</Badge>
          <Badge tone="success" dot>{vacant.length} Vacant</Badge>
        </div>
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

      {tables.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line-strong bg-canvas/50 p-6 text-center text-sm text-ink-muted">
          No active tables are set up for this restaurant yet.
        </div>
      ) : (
        <div className="space-y-5">
          {/* Occupied Tables */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Occupied tables ({occupied.length})
            </h3>
            {occupied.length ? (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {occupied.map((table) => {
                  const session = table.sessions[0];
                  const isEmpty = session._count.orders === 0;
                  return (
                    <article
                      key={table.id}
                      className="rounded-2xl border border-primary/35 bg-surface p-4 flex flex-col justify-between gap-3 shadow-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display font-semibold text-ink text-base">
                          Table {table.label}
                        </span>
                        {session?.joinCode && (
                          <p className="text-xs text-ink-muted">
                            Seating code{" "}
                            <strong className="font-mono text-sm text-primary bg-primary-soft/60 px-2 py-0.5 rounded-md">
                              {session.joinCode}
                            </strong>
                          </p>
                        )}
                      </div>

                      <div className="space-y-2">
                        <Link
                          className="btn-primary min-h-11 text-xs sm:text-sm w-full"
                          aria-label={"Take order for table " + table.label}
                          href={{
                            pathname: "/menu/" + slug,
                            query: { service: "waiter", table: table.token },
                          }}
                        >
                          <Utensils className="w-4 h-4" />
                          <span>Table {table.label}</span>
                        </Link>

                        {isEmpty && (
                          <button
                            type="button"
                            disabled={busyId === session.id}
                            onClick={() =>
                              void manageTable(session.id, {
                                action: "closeEmpty",
                                sessionId: session.id,
                              })
                            }
                            aria-label={"Close empty session for table " + table.label}
                            className="btn-outline min-h-[38px] text-xs w-full"
                          >
                            <XCircle className="w-3.5 h-3.5 text-ink-muted" />
                            <span>
                              {busyId === session.id
                                ? "Closing…"
                                : "Close empty session"}
                            </span>
                          </button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-ink-muted">
                No occupied tables right now. Open a vacant table below when guests arrive.
              </p>
            )}
          </div>

          {/* Vacant Tables */}
          {vacant.length > 0 && (
            <div className="space-y-3 pt-4 border-t border-line">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                Vacant tables ({vacant.length})
              </h3>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {vacant.map((table) => (
                  <article
                    key={table.id}
                    className="rounded-2xl border border-line bg-canvas/60 p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display font-semibold text-ink text-base">
                        Table {table.label}
                      </span>
                      <Badge tone="success" dot>Vacant</Badge>
                    </div>

                    <button
                      type="button"
                      disabled={busyId === table.id}
                      onClick={() =>
                        void manageTable(table.id, {
                          action: "open",
                          tableId: table.id,
                        })
                      }
                      aria-label={"Open session for table " + table.label}
                      className="btn-outline min-h-11 text-xs sm:text-sm w-full"
                    >
                      <Play className="w-4 h-4 text-primary" />
                      <span>
                        {busyId === table.id ? "Opening…" : "Open session"}
                      </span>
                    </button>
                  </article>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

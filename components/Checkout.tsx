"use client";
import { useState, useRef } from "react";
import { ShoppingBag, CheckCircle2 } from "lucide-react";

type Dish = { id: string; name: string; price: number };

export default function Checkout({
  dishes,
  quantities,
  change,
  restaurantId,
  source,
  sessionId,
  table,
  clear,
}: {
  dishes: Dish[];
  quantities: Record<string, number>;
  change: (id: string, delta: number) => void;
  restaurantId: string;
  sessionId: string;
  table: string;
  source: "guest" | "reception" | "waiter";
  clear: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [receipt, setReceipt] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef({ payload: "", key: "" });
  const selected = dishes.filter((d) => quantities[d.id] > 0);
  const count = selected.reduce((n, d) => n + quantities[d.id], 0);
  const total =
    selected.reduce(
      (n, d) => n + Math.round(d.price * 100) * quantities[d.id],
      0,
    ) / 100;

  async function submit() {
    setBusy(true);
    setError("");
    try {
      const data = {
        restaurantId,
        sessionId,
        source,
        lines: selected.map((d) => ({ id: d.id, quantity: quantities[d.id] })),
      };
      const payload = JSON.stringify(data);
      if (pending.current.payload !== payload) {
        const bytes = crypto.getRandomValues(new Uint8Array(16));
        bytes[6] = (bytes[6] & 15) | 64;
        bytes[8] = (bytes[8] & 63) | 128;
        const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(
          "",
        );
        pending.current = {
          payload,
          key: [
            hex.slice(0, 8),
            hex.slice(8, 12),
            hex.slice(12, 16),
            hex.slice(16, 20),
            hex.slice(20),
          ].join("-"),
        };
      }
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...data, requestId: pending.current.key }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error);
      clear();
      setReceipt(result.id.slice(-6).toUpperCase());
      pending.current.payload = "";
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not send order. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  if (!count && !receipt) return null;

  if (!open) {
    return (
      <button
        type="button"
        className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 btn-primary rounded-2xl px-5 py-3 shadow-xl max-w-[92vw] text-sm"
        onClick={() => setOpen(true)}
      >
        <ShoppingBag className="w-4 h-4 flex-shrink-0" />
        <span className="truncate">
          Review order · {count} items · ₹{total}
        </span>
      </button>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-ink/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <section
        className="w-full sm:max-w-md bg-surface border border-line rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 shadow-2xl max-h-[90dvh] overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-label="Table order"
      >
        {receipt ? (
          <div className="text-center space-y-4 py-3">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <h2 className="text-2xl font-display font-semibold text-ink">
              Order received
            </h2>
            <p className="text-sm text-ink-muted">
              Ticket #{receipt} for table {table} has been sent to the kitchen.
            </p>
            <button
              type="button"
              className="btn-primary w-full"
              onClick={() => {
                setReceipt("");
                setOpen(false);
              }}
            >
              Done
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <h2 className="text-xl font-display font-semibold text-ink">
                Your order
              </h2>
              <span className="text-xs font-semibold text-primary bg-primary-soft/70 px-2.5 py-1 rounded-full">
                Table {table}
              </span>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submit();
              }}
            >
              <fieldset disabled={busy} className="space-y-3 min-w-0">
                <div className="divide-y divide-line">
                  {selected.map((d) => (
                    <div
                      key={d.id}
                      className="py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-ink truncate">
                          {d.name}
                        </p>
                        <p className="text-xs text-ink-muted tabular-nums">
                          ₹{d.price.toLocaleString("en-IN")} × {quantities[d.id]} = ₹
                          {((Math.round(d.price * 100) * quantities[d.id]) / 100).toLocaleString("en-IN")}
                        </p>
                      </div>
                      <div className="inline-flex items-center gap-1.5 flex-shrink-0">
                        <button
                          type="button"
                          aria-label={"Remove one " + d.name}
                          onClick={() => change(d.id, -1)}
                          className="w-9 h-9 rounded-lg bg-surface-muted hover:bg-line font-semibold text-ink"
                        >
                          −
                        </button>
                        <span className="w-6 text-center text-sm font-semibold tabular-nums">
                          {quantities[d.id]}
                        </span>
                        <button
                          type="button"
                          aria-label={"Add one " + d.name}
                          onClick={() => change(d.id, 1)}
                          className="w-9 h-9 rounded-lg bg-surface-muted hover:bg-line font-semibold text-ink"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="pt-3 border-t border-line flex items-center justify-between">
                  <span className="text-sm font-medium text-ink-muted">Total</span>
                  <span className="text-lg font-bold text-primary tabular-nums">
                    Total ₹{total.toLocaleString("en-IN")}
                  </span>
                </div>

                {error && (
                  <p role="alert" className="text-xs font-medium text-red-600">
                    {error}
                  </p>
                )}

                <div className="flex flex-wrap gap-2.5 pt-1">
                  <button
                    type="submit"
                    disabled={!table.trim()}
                    className="btn-primary flex-1 text-sm"
                  >
                    {busy ? "Sending…" : "Send to kitchen"}
                  </button>
                  <button
                    type="button"
                    className="btn-secondary text-sm"
                    onClick={() => setOpen(false)}
                  >
                    Continue browsing
                  </button>
                </div>
              </fieldset>
            </form>
          </div>
        )}
      </section>
    </div>
  );
}

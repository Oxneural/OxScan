"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  UtensilsCrossed,
  BarChart3,
  History,
  QrCode,
  PlusCircle,
  Settings2,
  Receipt,
  AlertCircle,
  Play,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { bill, money } from "@/lib/bill";

type Session = {
  id: string;
  joinCode: string | null;
  taxBps: number;
  billRequested: boolean;
  orders: { lines: { quantity: number; unitPaise: number }[] }[];
};
type Table = {
  id: string;
  label: string;
  token: string;
  active: boolean;
  sessions: Session[];
};
type Command = (data: Record<string, unknown>) => Promise<void>;

function Billing({ session, send }: { session: Session; send: Command }) {
  const [tax, setTax] = useState(String(session.taxBps / 100));
  const [discount, setDiscount] = useState("0");
  const [method, setMethod] = useState("Cash");
  const taxBps = Math.round(Number(tax) * 100),
    discountPaise = Math.round(Number(discount) * 100);
  const summary = bill(session.orders, taxBps, discountPaise);

  return (
    <details className="mt-3 rounded-xl border border-line bg-canvas/80 p-3">
      <summary className="cursor-pointer text-xs sm:text-sm font-semibold text-ink flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5">
          <Receipt className="w-3.5 h-3.5 text-primary" />
          <span>
            Bill · {money(summary.total)}
            {session.billRequested ? " · Requested" : ""}
          </span>
        </span>
      </summary>
      <form
        className="mt-3 pt-3 border-t border-line space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void send({
            action: "settle",
            sessionId: session.id,
            taxBps,
            discountPaise,
            expectedTotal: summary.total,
            paymentMethod: method,
          });
        }}
      >
        <div className="flex items-center justify-between text-xs text-ink-muted">
          <span>Subtotal {money(summary.subtotal)}</span>
          <span>
            Tax {money(summary.tax)} · Total {money(summary.total)}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <label className="block text-xs font-medium text-ink-muted">
            Discount (₹)
            <input
              className="input mt-1 py-2"
              type="number"
              min="0"
              max={summary.subtotal / 100}
              step=".01"
              required
              value={discount}
              onChange={(e) => setDiscount(e.target.value)}
            />
          </label>
          <label className="block text-xs font-medium text-ink-muted">
            Tax (%)
            <input
              className="input mt-1 py-2"
              type="number"
              min="0"
              max="100"
              step=".01"
              required
              value={tax}
              onChange={(e) => setTax(e.target.value)}
            />
          </label>
          <label className="block text-xs font-medium text-ink-muted">
            Payment method
            <select
              className="input mt-1 py-2"
              value={method}
              onChange={(e) => setMethod(e.target.value)}
            >
              {["Cash", "UPI", "Card"].map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </label>
        </div>

        <button className="btn-primary w-full text-xs sm:text-sm">
          Record payment and close
        </button>
      </form>
    </details>
  );
}

export default function Tables({
  tables,
  restaurant,
}: {
  tables: Table[];
  restaurant: { id: string; name: string; slug: string; taxBps: number };
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function send(data: Record<string, unknown>) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(
        "/api/dining/manage?restaurant=" + restaurant.id,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        },
      );
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.error || "Unable to save. Please try again.");
      }
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card p-4 sm:p-6 space-y-5">
      {/* Header & Quick Links */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-line">
        <div>
          <h2 className="text-lg sm:text-xl font-display font-semibold text-ink">
            Tables and billing
          </h2>
          <p className="text-xs text-ink-muted mt-0.5">
            Open table sessions, share 4-digit seating codes, and settle bills.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={"/service/menu/" + restaurant.id}
            prefetch={false}
            className="btn-outline px-3 py-2 min-h-[36px] text-xs"
          >
            <UtensilsCrossed className="w-3.5 h-3.5 text-primary" />
            <span>Edit menu</span>
          </Link>
          <Link
            href={"/service/sales/" + restaurant.id}
            prefetch={false}
            className="btn-outline px-3 py-2 min-h-[36px] text-xs"
          >
            <BarChart3 className="w-3.5 h-3.5 text-primary" />
            <span>Sales report</span>
          </Link>
          <Link
            href={"/service/history/" + restaurant.id}
            prefetch={false}
            className="btn-outline px-3 py-2 min-h-[36px] text-xs"
          >
            <History className="w-3.5 h-3.5 text-primary" />
            <span>Order history and invoices</span>
          </Link>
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

      <fieldset disabled={busy} className="space-y-5 min-w-0">
        {/* Table setup & tax */}
        <details className="rounded-xl border border-line bg-canvas/70 p-3.5">
          <summary className="cursor-pointer text-sm font-semibold text-ink inline-flex items-center gap-2">
            <Settings2 className="w-4 h-4 text-primary" />
            <span>Table setup and tax</span>
          </summary>

          <div className="mt-4 pt-4 border-t border-line grid grid-cols-1 md:grid-cols-2 gap-4">
            <form
              className="flex flex-wrap items-end gap-2.5"
              onSubmit={(e) => {
                e.preventDefault();
                const f = e.currentTarget;
                void send({
                  action: "create",
                  label: new FormData(f).get("label"),
                });
              }}
            >
              <label className="flex-1 min-w-[160px] text-xs font-medium text-ink-muted">
                New table name
                <input
                  className="input mt-1"
                  name="label"
                  placeholder="e.g. Terrace 7"
                  required
                  maxLength={32}
                />
              </label>
              <button className="btn-primary text-xs sm:text-sm">
                <PlusCircle className="w-4 h-4" />
                <span>Add table</span>
              </button>
            </form>

            <form
              className="flex flex-wrap items-end gap-2.5"
              onSubmit={(e) => {
                e.preventDefault();
                void send({
                  action: "tax",
                  taxBps: Math.round(
                    Number(new FormData(e.currentTarget).get("tax")) * 100,
                  ),
                });
              }}
            >
              <label className="flex-1 min-w-[160px] text-xs font-medium text-ink-muted">
                Tax for new sessions (%)
                <input
                  className="input mt-1"
                  name="tax"
                  type="number"
                  min="0"
                  max="100"
                  step=".01"
                  required
                  defaultValue={restaurant.taxBps / 100}
                />
              </label>
              <button className="btn-secondary text-xs sm:text-sm">Save tax</button>
            </form>
          </div>
        </details>

        {tables.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line-strong bg-canvas/50 p-10 text-center">
            <p className="text-sm text-ink-muted">
              Add your first table to generate its permanent QR card.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {tables.map((t) => {
              const session = t.sessions[0];
              const statusTone = !t.active
                ? "neutral"
                : session?.billRequested
                  ? "warning"
                  : session
                    ? "primary"
                    : "success";
              const statusLabel = !t.active
                ? "Inactive"
                : session
                  ? "Occupied"
                  : "Vacant";

              return (
                <article
                  key={t.id}
                  className={`rounded-2xl border p-4 flex flex-col justify-between transition-all ${
                    session?.billRequested
                      ? "border-amber-300 bg-amber-50/30"
                      : session
                        ? "border-primary/40 bg-surface shadow-xs"
                        : "border-line bg-surface"
                  }`}
                >
                  <div>
                    <header className="flex items-start justify-between gap-2 pb-3 border-b border-line">
                      <div className="min-w-0">
                        <h3 className="text-base font-display font-semibold text-ink truncate">
                          Table {t.label}
                        </h3>
                        {session && (
                          <p className="text-xs text-ink-muted mt-0.5">
                            Seating code{" "}
                            <strong className="font-mono text-sm text-primary bg-primary-soft/60 px-2 py-0.5 rounded-md">
                              {session.joinCode}
                            </strong>
                          </p>
                        )}
                      </div>
                      <Badge tone={statusTone} dot>
                        {statusLabel}
                      </Badge>
                    </header>

                    {/* Primary table actions */}
                    <div className="flex flex-wrap items-center gap-2 mt-3">
                      {t.active && !session && (
                        <button
                          type="button"
                          onClick={() => send({ action: "open", tableId: t.id })}
                          className="btn-primary text-xs px-3 py-2 min-h-[36px]"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>Open session</span>
                        </button>
                      )}

                      {session && (
                        <>
                          <Link
                            href={
                              "/menu/" +
                              restaurant.slug +
                              "?service=reception&table=" +
                              t.token
                            }
                            prefetch={false}
                            className="btn-primary text-xs px-3 py-2 min-h-[36px]"
                          >
                            New table order
                          </Link>
                          {!session.orders.length && (
                            <button
                              type="button"
                              onClick={() =>
                                send({ action: "closeEmpty", sessionId: session.id })
                              }
                              className="btn-outline text-xs px-3 py-2 min-h-[36px]"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Close empty session</span>
                            </button>
                          )}
                        </>
                      )}

                      {t.active && (
                        <Link
                          href={"/service/card/" + t.id}
                          prefetch={false}
                          className="btn-secondary text-xs px-3 py-2 min-h-[36px]"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                          <span>Print or download QR</span>
                        </Link>
                      )}
                    </div>

                    {session && session.orders.length > 0 && (
                      <Billing key={session.id} session={session} send={send} />
                    )}
                  </div>

                  {/* Table edit accordion */}
                  <details className="mt-3 pt-2.5 border-t border-line/70">
                    <summary className="cursor-pointer text-xs font-medium text-ink-muted hover:text-ink">
                      Edit table
                    </summary>
                    <div className="mt-2.5 space-y-2.5">
                      <form
                        className="flex flex-wrap items-end gap-2"
                        onSubmit={(e) => {
                          e.preventDefault();
                          void send({
                            action: "rename",
                            tableId: t.id,
                            label: new FormData(e.currentTarget).get("label"),
                          });
                        }}
                      >
                        <label className="flex-1 min-w-[120px] text-xs font-medium text-ink-muted">
                          Table name
                          <input
                            name="label"
                            className="input mt-1 py-1.5 text-xs"
                            defaultValue={t.label}
                            maxLength={32}
                            required
                          />
                        </label>
                        <button className="btn-secondary text-xs px-3 py-1.5 min-h-[34px]">
                          Rename
                        </button>
                      </form>
                      {!session && (
                        <button
                          type="button"
                          onClick={() =>
                            send({
                              action: t.active ? "deactivate" : "activate",
                              tableId: t.id,
                            })
                          }
                          className="btn-outline w-full text-xs py-1.5 min-h-[34px]"
                        >
                          {t.active ? "Deactivate" : "Reactivate"}
                        </button>
                      )}
                    </div>
                  </details>
                </article>
              );
            })}
          </div>
        )}
      </fieldset>
    </section>
  );
}

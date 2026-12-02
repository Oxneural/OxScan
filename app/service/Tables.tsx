"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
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
    <details>
      <summary>
        Bill · {money(summary.total)}
        {session.billRequested ? " · Requested" : ""}
      </summary>
      <form
        className="inline-form"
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
        <p>Subtotal {money(summary.subtotal)}</p>
        <label>
          Discount (₹)
          <input
            className="input"
            type="number"
            min="0"
            max={summary.subtotal / 100}
            step=".01"
            required
            value={discount}
            onChange={(e) => setDiscount(e.target.value)}
          />
        </label>
        <label>
          Tax (%)
          <input
            className="input"
            type="number"
            min="0"
            max="100"
            step=".01"
            required
            value={tax}
            onChange={(e) => setTax(e.target.value)}
          />
        </label>
        <p>
          Tax {money(summary.tax)} · Total {money(summary.total)}
        </p>
        <label>
          Payment method
          <select
            className="input"
            value={method}
            onChange={(e) => setMethod(e.target.value)}
          >
            {["Cash", "UPI", "Card"].map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </label>
        <button className="service-action">Record payment and close</button>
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
      if (!res.ok) throw new Error((await res.json()).error);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="table-service">
      <h2>Tables and billing</h2>
      <div className="inline-form">
        <Link href={"/service/menu/" + restaurant.id}>Edit menu</Link>
        <Link href={"/service/sales/" + restaurant.id}>Sales report</Link>
        <Link href={"/service/history/" + restaurant.id}>
          Order history and invoices
        </Link>
      </div>
      {error && <p role="alert">{error}</p>}
      <fieldset disabled={busy}>
        <details>
          <summary>Table setup and tax</summary>
          <form
            className="inline-form"
            onSubmit={(e) => {
              e.preventDefault();
              const f = e.currentTarget;
              void send({
                action: "create",
                label: new FormData(f).get("label"),
              });
            }}
          >
            <label>
              New table name
              <input className="input" name="label" required maxLength={32} />
            </label>
            <button>Add table</button>
          </form>
          <form
            className="inline-form"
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
            <label>
              Tax for new sessions (%)
              <input
                className="input"
                name="tax"
                type="number"
                min="0"
                max="100"
                step=".01"
                required
                defaultValue={restaurant.taxBps / 100}
              />
            </label>
            <button>Save tax</button>
          </form>
        </details>
        {tables.length === 0 && (
          <p>Add your first table to generate its permanent QR card.</p>
        )}
        {tables.map((t) => {
          const session = t.sessions[0];
          return (
            <article key={t.id} className="table-row">
              <header>
                <h3>Table {t.label}</h3>
                <span>
                  {!t.active ? "Inactive" : session ? "Occupied" : "Vacant"}
                </span>
              </header>
              <div className="inline-form">
                {t.active && (
                  <Link href={"/service/card/" + t.id}>
                    Print or download QR
                  </Link>
                )}
                {t.active && !session && (
                  <button
                    onClick={() => send({ action: "open", tableId: t.id })}
                  >
                    Open session
                  </button>
                )}
                {session && (
                  <>
                    <span>
                      Seating code <strong>{session.joinCode}</strong>
                    </span>
                    <Link
                      href={
                        "/menu/" +
                        restaurant.slug +
                        "?service=reception&table=" +
                        t.token
                      }
                    >
                      New table order
                    </Link>
                    {!session.orders.length && (
                      <button
                        onClick={() =>
                          send({ action: "closeEmpty", sessionId: session.id })
                        }
                      >
                        Close empty session
                      </button>
                    )}
                  </>
                )}
              </div>
              {session && session.orders.length > 0 && (
                <Billing key={session.id} session={session} send={send} />
              )}
              <details>
                <summary>Edit table</summary>
                <form
                  className="inline-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void send({
                      action: "rename",
                      tableId: t.id,
                      label: new FormData(e.currentTarget).get("label"),
                    });
                  }}
                >
                  <label>
                    Table name
                    <input
                      name="label"
                      className="input"
                      defaultValue={t.label}
                      maxLength={32}
                      required
                    />
                  </label>
                  <button>Rename</button>
                </form>
                {!session && (
                  <button
                    onClick={() =>
                      send({
                        action: t.active ? "deactivate" : "activate",
                        tableId: t.id,
                      })
                    }
                  >
                    {t.active ? "Deactivate" : "Reactivate"}
                  </button>
                )}
              </details>
            </article>
          );
        })}
      </fieldset>
    </section>
  );
}

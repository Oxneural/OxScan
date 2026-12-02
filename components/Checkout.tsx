"use client";
import { useState, useRef } from "react";

type Dish = { id: string; name: string; price: number };
export default function Checkout({ dishes, quantities, change, restaurantId, reception, clear }: {
  dishes: Dish[]; quantities: Record<string,number>; change: (id: string, delta: number) => void;
  restaurantId: string; reception: boolean; clear: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [table, setTable] = useState("");
  const [receipt, setReceipt] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef({ payload: "", key: "" });
  const selected = dishes.filter(d => quantities[d.id] > 0);
  const count = selected.reduce((n,d) => n + quantities[d.id], 0);
  const total = selected.reduce((n,d) => n + Math.round(d.price * 100) * quantities[d.id], 0) / 100;
  async function submit() {
    setBusy(true); setError("");
    try {
      const data = { restaurantId, tableLabel: table.trim(), source: reception ? "reception" : "guest", lines: selected.map(d => ({ id: d.id, quantity: quantities[d.id] })) };
      const payload = JSON.stringify(data);
      if (pending.current.payload !== payload) {
        const bytes = crypto.getRandomValues(new Uint8Array(16)); bytes[6] = bytes[6] & 15 | 64; bytes[8] = bytes[8] & 63 | 128;
        const hex = Array.from(bytes, b => b.toString(16).padStart(2,"0")).join("");
        pending.current = { payload, key: [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join("-") };
      }
      const res = await fetch("/api/orders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...data, requestId: pending.current.key }) });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error);
      clear(); setReceipt(result.id.slice(-6).toUpperCase()); pending.current.payload = "";
    } catch(e) { setError(e instanceof Error ? e.message : "Could not send order. Try again."); }
    finally { setBusy(false); }
  }
  if (!count && !receipt) return null;
  if (!open) return <button className="basket-launch" onClick={() => setOpen(true)}>Review order · {count} items · ₹{total}</button>;
  return <div className="basket-overlay"><section className="basket" role="dialog" aria-modal="true" aria-label="Table order">
    {receipt ? <><h2>Order received</h2><p>Ticket #{receipt} for table {table} has been sent to the kitchen.</p>
      <button className="service-action" onClick={() => { setReceipt(""); setOpen(false); setTable(""); }}>Done</button></> :
    <><h2>Your order</h2><form onSubmit={e => { e.preventDefault(); void submit(); }}><fieldset disabled={busy}>
      {selected.map(d => <div key={d.id} className="basket-line"><span>{d.name}</span><div><button type="button" aria-label={"Remove one " + d.name} onClick={() => change(d.id,-1)}>−</button> {quantities[d.id]} <button type="button" aria-label={"Add one " + d.name} onClick={() => change(d.id,1)}>+</button></div></div>)}
      <label>Table number or name<input className="input" required maxLength={32} value={table} onChange={e => setTable(e.target.value)} /></label>
      <p className="my-3 font-bold">Total ₹{total.toLocaleString("en-IN")}</p>
      {error && <p role="alert">{error}</p>}
      <div className="flex flex-wrap gap-3"><button type="submit" disabled={!table.trim()} className="service-action">{busy ? "Sending…" : "Send to kitchen"}</button>
      <button type="button" onClick={() => setOpen(false)}>Continue browsing</button></div>
    </fieldset></form></>}
  </section></div>;
}

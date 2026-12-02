"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type Ticket = { id: string; tableLabel: string; source: string; status: string; createdAt: string; lines: { id: string; dishName: string; quantity: number; unitPaise: number }[] };
export function BoardLogout() {
  return <button onClick={async () => { if ((await fetch("/api/auth/logout", { method: "POST" })).ok) location.assign("/login"); }}>Sign out</button>;
}
const stages = ["Received", "Preparing", "Ready"];
const actions = ["Start preparing", "Mark ready", "Mark served"];
export default function Board({ restaurant, role }: { restaurant: { id: string; name: string; slug: string }; role: string }) {
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/orders?restaurantId=" + restaurant.id, { cache: "no-store" });
      if (!res.ok) throw new Error();
      setTickets(await res.json()); setError("");
    } catch { setError("Could not refresh tickets. Check your connection or sign in again."); }
  }, [restaurant.id]);
  useEffect(() => { void refresh(); const timer = setInterval(refresh, 5000); return () => clearInterval(timer); }, [refresh]);
  async function advance(t: Ticket) {
    setBusy(t.id);
    try {
      const res = await fetch("/api/orders", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: t.id, restaurantId: restaurant.id, status: t.status }) });
      if (!res.ok) throw new Error((await res.json()).error);
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Could not update ticket."); }
    finally { setBusy(""); }
  }
  return <>
    <div className="service-tools"><h2>{restaurant.name}</h2>{role !== "kitchen" && <Link className="service-action" href={"/menu/" + restaurant.slug + "?service=reception"}>New table order</Link>}</div>
    {error && <p role="alert">{error}</p>}
    {tickets === null ? <p>Loading tickets…</p> : <div className="ticket-board">{stages.map((stage, i) =>
      <section className="ticket-lane" key={stage}><h3>{stage} <span>{tickets.filter(t => t.status === stage).length}</span></h3>
        {tickets.filter(t => t.status === stage).length === 0 && <p className="empty-lane">No tickets</p>}
        {tickets.filter(t => t.status === stage).map(t => <article className="ticket" key={t.id}>
          <h4>Table {t.tableLabel}</h4><small>#{t.id.slice(-6).toUpperCase()} · {t.source === "guest" ? "QR menu" : "Reception"} · {new Date(t.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</small>
          <ul>{t.lines.map(l => <li key={l.id}><b>{l.quantity} ×</b> {l.dishName}</li>)}</ul>
          <p>₹{(t.lines.reduce((sum,l) => sum + l.unitPaise * l.quantity, 0) / 100).toLocaleString("en-IN")}</p>
          {(role === "admin" || role === (i === 2 ? "reception" : "kitchen")) && <button className="service-action" disabled={!!busy} onClick={() => advance(t)}>{actions[i]}</button>}
        </article>)}
      </section>)}</div>}
  </>;
}

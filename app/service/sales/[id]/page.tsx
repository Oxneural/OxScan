import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { canServe, currentStaff } from "@/lib/staff";
import { money } from "@/lib/bill";

export default async function Sales({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ date?: string; period?: string }>;
}) {
  const { id } = await params;
  if (!canServe(await currentStaff(), id, ["reception"])) notFound();
  const restaurant = await prisma.restaurant.findUnique({ where: { id }, select: { name: true } });
  if (!restaurant) notFound();
  const { date, period } = await searchParams;
  const monthly = period === "month";
  const offset = 330 * 60_000;
  const today = new Date(Date.now() + offset).toISOString().slice(0, 10);
  const candidate = typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : today;
  const parsed = Date.parse(candidate + "T00:00:00Z");
  const day = Number.isFinite(parsed) && new Date(parsed).toISOString().slice(0, 10) === candidate ? candidate : today;
  const start = new Date((monthly ? day.slice(0, 7) + "-01" : day) + "T00:00:00Z");
  const end = new Date(start);
  if (monthly) end.setUTCMonth(end.getUTCMonth() + 1);
  else end.setUTCDate(end.getUTCDate() + 1);
  const totals = await prisma.diningSession.groupBy({
    by: ["paymentMethod"],
    where: { table: { restaurantId: id }, paidPaise: { not: null }, closedAt: {
      gte: new Date(start.getTime() - offset), lt: new Date(end.getTime() - offset),
    } },
    _count: { _all: true }, _sum: { paidPaise: true },
  });
  return <main className="service-shell pt-5">
    <Link href={"/service?restaurant=" + id}>Back to service</Link>
    <h1>Sales report</h1><p>{restaurant.name} · India Standard Time</p>
    <form className="inline-form">
      <label>Period<select name="period" className="input" defaultValue={monthly ? "month" : "day"}>
        <option value="day">Daily</option><option value="month">Monthly</option>
      </select></label>
      <label>Date<input type="date" name="date" className="input" defaultValue={day} required /></label>
      <button className="service-action">View sales</button>
    </form>
    <h2>{monthly ? day.slice(0, 7) : day}</h2>
    <table className="sales-table"><thead><tr><th>Payment</th><th>Invoices</th><th>Collected</th></tr></thead>
      <tbody>{["Cash", "UPI", "Card"].map(method => {
        const row = totals.find(total => total.paymentMethod === method);
        return <tr key={method}><th scope="row">{method}</th><td>{row?._count._all ?? 0}</td><td>{money(row?._sum.paidPaise ?? 0)}</td></tr>;
      })}</tbody>
      <tfoot><tr><th>Total</th><td>{totals.reduce((n, row) => n + row._count._all, 0)}</td><td>{money(totals.reduce((n, row) => n + (row._sum.paidPaise ?? 0), 0))}</td></tr></tfoot>
    </table>
  </main>;
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, IndianRupee, Receipt, Wallet } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { canServe, currentStaff } from "@/lib/staff";
import { money } from "@/lib/bill";
import { KpiCard } from "@/components/ui/KpiCard";

export default async function Sales({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ date?: string; period?: string }>;
}) {
  const { id } = await params;
  if (!canServe(await currentStaff(), id, ["reception"])) notFound();
  const restaurant = await prisma.restaurant.findUnique({
    where: { id },
    select: { name: true },
  });
  if (!restaurant) notFound();
  const { date, period } = await searchParams;
  const monthly = period === "month";
  const offset = 330 * 60_000;
  const today = new Date(Date.now() + offset).toISOString().slice(0, 10);
  const candidate =
    typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : today;
  const parsed = Date.parse(candidate + "T00:00:00Z");
  const day =
    Number.isFinite(parsed) &&
    new Date(parsed).toISOString().slice(0, 10) === candidate
      ? candidate
      : today;
  const start = new Date(
    (monthly ? day.slice(0, 7) + "-01" : day) + "T00:00:00Z",
  );
  const end = new Date(start);
  if (monthly) end.setUTCMonth(end.getUTCMonth() + 1);
  else end.setUTCDate(end.getUTCDate() + 1);
  const totals = await prisma.diningSession.groupBy({
    by: ["paymentMethod"],
    where: {
      table: { restaurantId: id },
      paidPaise: { not: null },
      closedAt: {
        gte: new Date(start.getTime() - offset),
        lt: new Date(end.getTime() - offset),
      },
    },
    _count: { _all: true },
    _sum: { paidPaise: true },
  });

  const totalInvoices = totals.reduce((n, row) => n + row._count._all, 0);
  const totalCollectedPaise = totals.reduce(
    (n, row) => n + (row._sum.paidPaise ?? 0),
    0,
  );
  const avgTicketPaise =
    totalInvoices > 0 ? Math.round(totalCollectedPaise / totalInvoices) : 0;

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="bg-surface border-b border-line px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <Link
          href={"/service?restaurant=" + id}
          className="btn-outline px-3 py-1.5 min-h-[36px] text-xs"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to service</span>
        </Link>
        <span className="text-xs font-medium text-ink-muted">
          {restaurant.name} · India Standard Time
        </span>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        <section className="card p-5 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-display font-semibold text-ink">
              Sales report
            </h1>
            <p className="text-xs sm:text-sm text-ink-muted mt-1">
              {restaurant.name} · {monthly ? day.slice(0, 7) : day} (IST)
            </p>
          </div>

          <form className="flex flex-wrap items-end gap-2.5">
            <label className="block text-xs font-medium text-ink-muted">
              Period
              <select
                name="period"
                className="input mt-1 w-auto py-2"
                defaultValue={monthly ? "month" : "day"}
              >
                <option value="day">Daily</option>
                <option value="month">Monthly</option>
              </select>
            </label>
            <label className="block text-xs font-medium text-ink-muted">
              Date
              <input
                type="date"
                name="date"
                className="input mt-1 w-auto py-2"
                defaultValue={day}
                required
              />
            </label>
            <button className="btn-primary text-xs sm:text-sm">View sales</button>
          </form>
        </section>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <KpiCard
            label="Total Collected"
            value={money(totalCollectedPaise)}
            icon={IndianRupee}
            iconClassName="bg-primary text-white"
          />
          <KpiCard
            label="Paid Invoices"
            value={totalInvoices}
            icon={Receipt}
            iconClassName="bg-terracotta text-white"
          />
          <KpiCard
            label="Average Bill"
            value={money(avgTicketPaise)}
            icon={Wallet}
            iconClassName="bg-ink-muted text-white"
          />
        </div>

        <section className="card overflow-hidden">
          <header className="px-5 py-4 border-b border-line">
            <h2 className="text-base font-display font-semibold text-ink">
              {monthly ? day.slice(0, 7) : day} · Payment Breakdown
            </h2>
          </header>
          <div className="ui-table-wrap">
            <table className="ui-table">
              <thead>
                <tr>
                  <th className="ui-th">Payment</th>
                  <th className="ui-th text-right">Invoices</th>
                  <th className="ui-th text-right">Collected</th>
                </tr>
              </thead>
              <tbody>
                {["Cash", "UPI", "Card"].map((method) => {
                  const row = totals.find(
                    (total) => total.paymentMethod === method,
                  );
                  return (
                    <tr key={method} className="ui-tr">
                      <th scope="row" className="ui-td font-semibold">
                        {method}
                      </th>
                      <td className="ui-td text-right tabular-nums">
                        {row?._count._all ?? 0}
                      </td>
                      <td className="ui-td text-right font-semibold text-primary tabular-nums">
                        {money(row?._sum.paidPaise ?? 0)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-surface-muted/80 font-semibold">
                  <th className="ui-td">Total</th>
                  <td className="ui-td text-right tabular-nums">
                    {totalInvoices}
                  </td>
                  <td className="ui-td text-right text-primary tabular-nums">
                    {money(totalCollectedPaise)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      </main>
    </div>
  );
}

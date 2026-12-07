import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Award,
  BadgePercent,
  Clock,
  History,
  IndianRupee,
  Receipt,
  Store,
  Utensils,
  Wallet,
} from "lucide-react";
import { prisma } from "@/lib/prisma";
import { canServe, currentStaff } from "@/lib/staff";
import { bill, money } from "@/lib/bill";
import { KpiCard } from "@/components/ui/KpiCard";
import { Badge } from "@/components/ui/Badge";
import {
  DailyRevenueChart,
  PeakHoursChart,
  type DailySalesBucket,
  type HourlyOrderBucket,
} from "./InsightsCharts";

const SOURCE_LABELS: Record<string, { label: string; tone: string }> = {
  guest: { label: "QR Menu", tone: "bg-primary" },
  waiter: { label: "Waiter", tone: "bg-terracotta" },
  reception: { label: "Reception", tone: "bg-ink-muted" },
};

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
  const nowIst = new Date(Date.now() + offset);
  const today = nowIst.toISOString().slice(0, 10);
  const yesterday = new Date(nowIst.getTime() - 24 * 60 * 60_000)
    .toISOString()
    .slice(0, 10);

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

  const rangeStart = new Date(start.getTime() - offset);
  const rangeEnd = new Date(end.getTime() - offset);

  const [paidSessions, periodOrders, openSessions] = await Promise.all([
    prisma.diningSession.findMany({
      where: {
        table: { restaurantId: id },
        paidPaise: { not: null },
        closedAt: { gte: rangeStart, lt: rangeEnd },
      },
      select: {
        paidPaise: true,
        discountPaise: true,
        paymentMethod: true,
        closedAt: true,
      },
    }),
    prisma.tableOrder.findMany({
      where: {
        restaurantId: id,
        createdAt: { gte: rangeStart, lt: rangeEnd },
        status: { not: "Cancelled" },
      },
      select: {
        source: true,
        createdAt: true,
        lines: { select: { dishName: true, unitPaise: true, quantity: true } },
      },
    }),
    prisma.diningSession.findMany({
      where: {
        table: { restaurantId: id },
        closedAt: null,
      },
      select: {
        billRequested: true,
        taxBps: true,
        discountPaise: true,
        orders: {
          where: { status: { not: "Cancelled" } },
          select: {
            lines: { select: { unitPaise: true, quantity: true } },
          },
        },
      },
    }),
  ]);

  // Aggregate payment breakdown & totals
  const paymentMap = new Map<string, { count: number; revenuePaise: number }>([
    ["Cash", { count: 0, revenuePaise: 0 }],
    ["UPI", { count: 0, revenuePaise: 0 }],
    ["Card", { count: 0, revenuePaise: 0 }],
  ]);
  const dailySalesMap = new Map<string, { revenuePaise: number; invoices: number }>();
  if (monthly) {
    const cursor = new Date(start);
    while (cursor < end) {
      dailySalesMap.set(cursor.toISOString().slice(0, 10), {
        revenuePaise: 0,
        invoices: 0,
      });
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
  }

  let totalInvoices = 0;
  let totalCollectedPaise = 0;
  let totalDiscountPaise = 0;
  let discountedBillsCount = 0;

  for (const s of paidSessions) {
    const paid = s.paidPaise ?? 0;
    const discount = s.discountPaise ?? 0;
    totalInvoices += 1;
    totalCollectedPaise += paid;
    totalDiscountPaise += discount;
    if (discount > 0) discountedBillsCount += 1;

    const method =
      s.paymentMethod && paymentMap.has(s.paymentMethod)
        ? s.paymentMethod
        : "Cash";
    const entry = paymentMap.get(method)!;
    entry.count += 1;
    entry.revenuePaise += paid;

    if (monthly && s.closedAt) {
      const istKey = new Date(s.closedAt.getTime() + offset)
        .toISOString()
        .slice(0, 10);
      const dayBucket = dailySalesMap.get(istKey);
      if (dayBucket) {
        dayBucket.revenuePaise += paid;
        dayBucket.invoices += 1;
      }
    }
  }

  const avgTicketPaise =
    totalInvoices > 0 ? Math.round(totalCollectedPaise / totalInvoices) : 0;

  // Aggregate dishes, order sources, & hourly rush (IST)
  const sourceStats = new Map<string, { orders: number; items: number }>([
    ["guest", { orders: 0, items: 0 }],
    ["waiter", { orders: 0, items: 0 }],
    ["reception", { orders: 0, items: 0 }],
  ]);
  const dishMap = new Map<string, { quantity: number; revenuePaise: number }>();
  const hourlyBuckets: HourlyOrderBucket[] = Array.from(
    { length: 24 },
    (_, hour) => ({
      hour,
      label: `${String(hour).padStart(2, "0")}:00`,
      orders: 0,
    }),
  );

  let totalItemsOrdered = 0;
  for (const order of periodOrders) {
    const hourIst = new Date(order.createdAt.getTime() + offset).getUTCHours();
    hourlyBuckets[hourIst].orders += 1;

    const srcKey = sourceStats.has(order.source) ? order.source : "guest";
    const src = sourceStats.get(srcKey)!;
    src.orders += 1;

    for (const line of order.lines) {
      totalItemsOrdered += line.quantity;
      src.items += line.quantity;
      const dish = dishMap.get(line.dishName) ?? {
        quantity: 0,
        revenuePaise: 0,
      };
      dish.quantity += line.quantity;
      dish.revenuePaise += line.unitPaise * line.quantity;
      dishMap.set(line.dishName, dish);
    }
  }

  const topDishes = Array.from(dishMap.entries())
    .map(([dishName, val]) => ({ dishName, ...val }))
    .sort((a, b) => b.quantity - a.quantity || b.revenuePaise - a.revenuePaise)
    .slice(0, 10);

  const maxDishQty = topDishes[0]?.quantity ?? 1;

  const peakHour = hourlyBuckets.reduce<HourlyOrderBucket | null>(
    (best, curr) => (!best || curr.orders > best.orders ? curr : best),
    null,
  );

  const dailyTrend: DailySalesBucket[] = Array.from(dailySalesMap.entries()).map(
    ([dateKey, val]) => ({
      date: dateKey,
      label: dateKey.slice(8),
      revenueRupees: Math.round(val.revenuePaise) / 100,
      invoices: val.invoices,
    }),
  );

  // Aggregate live unpaid tabs for shift context
  let openTabPaise = 0;
  let billRequestedOpenCount = 0;
  for (const openSession of openSessions) {
    if (openSession.billRequested) billRequestedOpenCount += 1;
    openTabPaise += bill(
      openSession.orders,
      openSession.taxBps,
      openSession.discountPaise,
    ).total;
  }

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {/* Top Navbar */}
      <header className="sticky top-0 z-20 bg-surface/95 backdrop-blur-md border-b border-line">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href={"/service?restaurant=" + id}
              className="btn-outline px-3 py-1.5 min-h-[36px] text-xs flex-shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to service</span>
            </Link>
            <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-ink-muted truncate">
              <Store className="w-3.5 h-3.5 text-primary flex-shrink-0" />
              <span className="font-medium text-ink truncate">{restaurant.name}</span>
              <span>· IST</span>
            </span>
          </div>

          <Link
            href={"/service/history/" + id}
            prefetch={false}
            className="btn-outline px-3 py-1.5 min-h-[36px] text-xs flex-shrink-0"
          >
            <History className="w-3.5 h-3.5 text-primary" />
            <span className="hidden xs:inline">Order history and invoices</span>
            <span className="xs:hidden">Invoices</span>
          </Link>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Header & Period Switcher */}
        <section className="card p-5 space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-2xl sm:text-3xl font-display font-semibold text-ink">
                Sales &amp; floor insights
              </h1>
              <p className="text-xs sm:text-sm text-ink-muted mt-1">
                {restaurant.name} · {monthly ? day.slice(0, 7) : day} (IST) ·{" "}
                {periodOrders.length} kitchen order
                {periodOrders.length === 1 ? "" : "s"} ({totalItemsOrdered} item
                {totalItemsOrdered === 1 ? "" : "s"})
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
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-line text-xs">
            <span className="text-ink-muted font-medium mr-1">Quick range:</span>
            <Link
              href={`/service/sales/${id}?period=day&date=${today}`}
              className={`px-3 py-1.5 rounded-lg border font-medium transition-colors ${
                !monthly && day === today
                  ? "bg-primary text-white border-transparent"
                  : "bg-canvas text-ink-muted border-line hover:text-ink"
              }`}
            >
              Today
            </Link>
            <Link
              href={`/service/sales/${id}?period=day&date=${yesterday}`}
              className={`px-3 py-1.5 rounded-lg border font-medium transition-colors ${
                !monthly && day === yesterday
                  ? "bg-primary text-white border-transparent"
                  : "bg-canvas text-ink-muted border-line hover:text-ink"
              }`}
            >
              Yesterday
            </Link>
            <Link
              href={`/service/sales/${id}?period=month&date=${today}`}
              className={`px-3 py-1.5 rounded-lg border font-medium transition-colors ${
                monthly && day.slice(0, 7) === today.slice(0, 7)
                  ? "bg-primary text-white border-transparent"
                  : "bg-canvas text-ink-muted border-line hover:text-ink"
              }`}
            >
              This month
            </Link>
          </div>
        </section>

        {/* Core Operational KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <KpiCard
            label="Total Collected"
            value={money(totalCollectedPaise)}
            sub={`${totalInvoices} settled table${totalInvoices === 1 ? "" : "s"}`}
            icon={IndianRupee}
            iconClassName="bg-primary text-white"
          />
          <KpiCard
            label="Average Bill"
            value={money(avgTicketPaise)}
            sub={totalInvoices > 0 ? "Per settled invoice" : "No bills closed yet"}
            icon={Wallet}
            iconClassName="bg-terracotta text-white"
          />
          <KpiCard
            label="Discounts Applied"
            value={money(totalDiscountPaise)}
            sub={`${discountedBillsCount} discounted bill${discountedBillsCount === 1 ? "" : "s"}`}
            icon={BadgePercent}
            iconClassName="bg-ink-muted text-white"
          />
          <KpiCard
            label="Live Open Tabs"
            value={money(openTabPaise)}
            sub={`${openSessions.length} active · ${billRequestedOpenCount} check req.`}
            icon={Receipt}
            iconClassName="bg-amber-600 text-white"
          />
        </div>

        {/* Row 1: Payment Reconciliation & Order Channels */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <section className="card overflow-hidden lg:col-span-2 min-w-0">
            <header className="px-5 py-4 border-b border-line flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-display font-semibold text-ink">
                  {monthly ? day.slice(0, 7) : day} · Payment Breakdown
                </h2>
                <p className="text-xs text-ink-muted mt-0.5">
                  Reconcile cash drawer, UPI, and card settlements.
                </p>
              </div>
              <Badge tone="neutral">{totalInvoices} invoices</Badge>
            </header>
            <div className="ui-table-wrap">
              <table className="ui-table">
                <thead>
                  <tr>
                    <th className="ui-th">Payment</th>
                    <th className="ui-th hidden sm:table-cell">Share</th>
                    <th className="ui-th text-right">Invoices</th>
                    <th className="ui-th text-right">Collected</th>
                  </tr>
                </thead>
                <tbody>
                  {["Cash", "UPI", "Card"].map((method) => {
                    const row = paymentMap.get(method);
                    const count = row?.count ?? 0;
                    const collected = row?.revenuePaise ?? 0;
                    const pct =
                      totalCollectedPaise > 0
                        ? Math.round((collected / totalCollectedPaise) * 100)
                        : 0;
                    return (
                      <tr key={method} className="ui-tr">
                        <th scope="row" className="ui-td font-semibold">
                          {method}
                        </th>
                        <td className="ui-td hidden sm:table-cell w-44">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-2 rounded-full bg-surface-muted overflow-hidden">
                              <div
                                className="h-full rounded-full bg-primary"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="text-xs text-ink-muted tabular-nums w-9 text-right">
                              {pct}%
                            </span>
                          </div>
                        </td>
                        <td className="ui-td text-right tabular-nums">{count}</td>
                        <td className="ui-td text-right font-semibold text-primary tabular-nums">
                          {money(collected)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-surface-muted/80 font-semibold">
                    <th className="ui-td">Total</th>
                    <td className="ui-td hidden sm:table-cell" />
                    <td className="ui-td text-right tabular-nums">{totalInvoices}</td>
                    <td className="ui-td text-right text-primary tabular-nums">
                      {money(totalCollectedPaise)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>

          {/* Order Source Split */}
          <section className="card p-5 flex flex-col justify-between gap-4 min-w-0">
            <div>
              <h2 className="text-base font-display font-semibold text-ink">
                Order Channels
              </h2>
              <p className="text-xs text-ink-muted mt-0.5">
                Guest QR self-orders vs staff floor entry.
              </p>
            </div>

            {periodOrders.length === 0 ? (
              <div className="py-10 text-center text-xs text-ink-muted">
                No orders placed in this period.
              </div>
            ) : (
              <div className="space-y-4">
                {(["guest", "waiter", "reception"] as const).map((srcKey) => {
                  const meta = SOURCE_LABELS[srcKey];
                  const stat = sourceStats.get(srcKey) ?? { orders: 0, items: 0 };
                  const pct =
                    periodOrders.length > 0
                      ? Math.round((stat.orders / periodOrders.length) * 100)
                      : 0;
                  return (
                    <div key={srcKey} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs sm:text-sm">
                        <span className="font-semibold text-ink">{meta.label}</span>
                        <span className="text-ink-muted tabular-nums">
                          {stat.orders} order{stat.orders === 1 ? "" : "s"} · {stat.items} item
                          {stat.items === 1 ? "" : "s"} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2.5 rounded-full bg-surface-muted overflow-hidden">
                        <div
                          className={`h-full rounded-full ${meta.tone}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <p className="text-[11px] text-ink-muted pt-3 border-t border-line">
              Total kitchen tickets: <strong className="text-ink">{periodOrders.length}</strong>
            </p>
          </section>
        </div>

        {/* Row 2: Most Ordered Dishes & Peak Service Hours */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Most Ordered Dishes */}
          <section className="card overflow-hidden min-w-0">
            <header className="px-5 py-4 border-b border-line flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Award className="w-4 h-4 text-terracotta flex-shrink-0" />
                <div>
                  <h2 className="text-base font-display font-semibold text-ink">
                    Most Ordered Dishes
                  </h2>
                  <p className="text-xs text-ink-muted mt-0.5">
                    Top moving items by quantity ordered in this period.
                  </p>
                </div>
              </div>
              {topDishes.length > 0 && (
                <Badge tone="primary">Top {topDishes.length}</Badge>
              )}
            </header>

            {topDishes.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <Utensils className="w-7 h-7 text-ink-soft mx-auto" />
                <p className="text-sm font-medium text-ink">No dishes ordered yet</p>
                <p className="text-xs text-ink-muted">
                  Top sellers will appear as soon as guests or staff submit orders.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-line/70">
                {topDishes.map((dish, idx) => {
                  const pct = Math.max(8, Math.round((dish.quantity / maxDishQty) * 100));
                  return (
                    <div
                      key={dish.dishName}
                      className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-surface-subtle/50 transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <span
                          className={`w-6 h-6 rounded-lg text-xs font-semibold flex items-center justify-center flex-shrink-0 ${
                            idx === 0
                              ? "bg-terracotta text-white"
                              : idx < 3
                                ? "bg-primary-soft text-primary-active"
                                : "bg-canvas text-ink-muted border border-line"
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="text-sm font-medium text-ink truncate">
                            {dish.dishName}
                          </p>
                          <div className="h-1.5 rounded-full bg-surface-muted overflow-hidden max-w-[200px]">
                            <div
                              className="h-full rounded-full bg-primary/80"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </div>

                      <div className="text-right flex-shrink-0">
                        <p className="text-sm font-semibold text-ink tabular-nums">
                          {dish.quantity} sold
                        </p>
                        <p className="text-xs text-ink-muted tabular-nums">
                          {money(dish.revenuePaise)}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Peak Service Hours */}
          <section className="card p-5 space-y-4 min-w-0">
            <header className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Clock className="w-4 h-4 text-primary flex-shrink-0" />
                <div>
                  <h2 className="text-base font-display font-semibold text-ink">
                    Peak Service Hours (IST)
                  </h2>
                  <p className="text-xs text-ink-muted mt-0.5">
                    Hourly kitchen ticket volume for floor staffing &amp; prep.
                  </p>
                </div>
              </div>
              {peakHour && peakHour.orders > 0 && (
                <Badge tone="warning">
                  Peak {peakHour.label} · {peakHour.orders}
                </Badge>
              )}
            </header>

            <PeakHoursChart hours={hourlyBuckets} />
          </section>
        </div>

        {/* Monthly Revenue Trend */}
        {monthly && (
          <section className="card p-5 space-y-4 min-w-0">
            <header className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-display font-semibold text-ink">
                  Daily Collection Trend · {day.slice(0, 7)}
                </h2>
                <p className="text-xs text-ink-muted mt-0.5">
                  Settled revenue per day across the selected month (IST).
                </p>
              </div>
              <Badge tone="primary">{money(totalCollectedPaise)}</Badge>
            </header>

            <DailyRevenueChart days={dailyTrend} />
          </section>
        )}
      </main>
    </div>
  );
}

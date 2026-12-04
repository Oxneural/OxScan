// app/dashboard/page.tsx
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Store,
  ScanLine,
  IndianRupee,
  ShoppingBag,
  Utensils,
  Receipt,
  RefreshCw,
  Activity,
  ArrowUpRight,
  Monitor,
  Smartphone,
  ChefHat,
  CreditCard,
} from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { KpiCard } from "@/components/ui/KpiCard";
import { Badge } from "@/components/ui/Badge";
import { DataTable, type DataColumn } from "@/components/ui/DataTable";
import { formatDateShort, formatPrice, formatTimeOnly } from "@/lib/utils";

type RestaurantOption = {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
};

type RestaurantRow = {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
  tablesCount: number;
  occupiedTablesCount: number;
  menuItemsCount: number;
  ordersCount: number;
  revenueRupees: number;
  scansCount: number;
};

type RecentOrder = {
  id: string;
  tableLabel: string;
  source: string;
  status: string;
  createdAt: string;
  restaurantName: string;
  restaurantSlug: string;
  totalPaise: number;
  itemsCount: number;
};

type RecentScan = {
  id: string;
  scannedAt: string;
  deviceType: string | null;
  browser: string | null;
  country: string | null;
  city: string | null;
  restaurant: { name: string; slug?: string };
};

type TopDish = {
  dishName: string;
  quantity: number;
  revenueRupees: number;
};

type DashboardData = {
  days: number;
  restaurants: RestaurantOption[];
  stats: {
    totalRestaurants: number;
    activeRestaurants: number;
    totalScans: number;
    dailyScans: number;
    weeklyScans: number;
    monthlyScans: number;
  };
  dining: {
    totalRevenuePaise: number;
    allTimePaidCount: number;
    periodRevenuePaise: number;
    todayRevenuePaise: number;
    paidSessionsCount: number;
    avgBillPaise: number;
    activeSessionsCount: number;
    billRequestedCount: number;
    totalTablesCount: number;
    openOrdersCount: number;
    periodOrdersCount: number;
    todayOrdersCount: number;
    periodScansCount: number;
    activeStaffCount: number;
  };
  recentScans: RecentScan[];
  recentOrders: RecentOrder[];
  restaurantSummary: RestaurantRow[];
  diningCharts: {
    dailyRevenueTrend: Array<{
      date: string;
      scans: number;
      orders: number;
      revenueRupees: number;
    }>;
    paymentMethods: Array<{ name: string; count: number; revenueRupees: number }>;
    orderSources: Array<{ name: string; count: number }>;
    topDishes: TopDish[];
  };
};

const sourceLabels: Record<string, string> = {
  guest: "QR Menu",
  waiter: "Waiter",
  reception: "Reception",
};

function orderStatusTone(status: string) {
  if (status === "Served") return "success";
  if (status === "Ready") return "primary";
  if (status === "Preparing") return "warning";
  return "info";
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [restaurantId, setRestaurantId] = useState("all");
  const [days, setDays] = useState(30);
  const [trendMetric, setTrendMetric] = useState<"revenueRupees" | "orders" | "scans">("revenueRupees");
  const [feedTab, setFeedTab] = useState<"orders" | "scans">("orders");
  const [lastRefresh, setLastRefresh] = useState<Date>(new Date());

  const fetchData = useCallback(async (signal: AbortSignal) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        restaurantId,
        days: String(days),
      });
      const res = await fetch(`/api/dashboard/stats?${params}`, {
        cache: "no-store",
        signal,
      });
      if (!res.ok) throw new Error("Could not load the overview.");
      const json = await res.json();
      if (signal.aborted) return;
      setData(json);
      setError("");
      setLastRefresh(new Date());
    } catch {
      if (!signal.aborted) setError("Could not load the overview. Check your connection and try again.");
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, [restaurantId, days]);

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      if (document.visibilityState === "visible") await fetchData(controller.signal);
      if (!controller.signal.aborted) timer = setTimeout(refresh, 30_000);
    }
    void refresh();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [fetchData, retry]);

  if (loading && !data) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="flex flex-col items-center gap-3">
          <div className="w-9 h-9 border-3 border-primary border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-ink-muted">Loading overview…</p>
        </div>
      </div>
    );
  }

  if (!data) return (
    <div className="card p-5">
      <p role="alert">{error}</p>
      <button type="button" className="btn-outline mt-3" onClick={() => setRetry((n) => n + 1)}>Try again</button>
    </div>
  );

  const { stats, dining, recentScans, recentOrders, restaurantSummary, diningCharts } = data;
  const trendData = diningCharts.dailyRevenueTrend.map((d) => ({
    ...d,
    label: new Date(d.date + "T00:00:00Z").toLocaleDateString("en-IN", {
      month: "short",
      day: "numeric",
    }),
  }));

  const metricLabel =
    trendMetric === "revenueRupees"
      ? "Revenue (₹)"
      : trendMetric === "orders"
        ? "Dining Orders"
        : "QR Scans";

  const restaurantColumns: DataColumn<RestaurantRow>[] = [
    {
      key: "name",
      header: "Restaurant",
      render: (r) => (
        <div className="min-w-0">
          <p className="font-semibold text-ink truncate">{r.name}</p>
          <p className="text-xs text-ink-muted truncate">/{r.slug}</p>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (r) => (
        <Badge tone={r.isActive ? "success" : "neutral"} dot>
          {r.isActive ? "Active" : "Inactive"}
        </Badge>
      ),
    },
    {
      key: "tables",
      header: "Floor (Occupied)",
      align: "right",
      render: (r) => (
        <span className="font-medium">
          {r.occupiedTablesCount} / {r.tablesCount}
        </span>
      ),
    },
    {
      key: "menu",
      header: "Menu Items",
      align: "right",
      render: (r) => r.menuItemsCount,
    },
    {
      key: "orders",
      header: `Orders (${days}d)`,
      align: "right",
      render: (r) => r.ordersCount.toLocaleString("en-IN"),
    },
    {
      key: "revenue",
      header: `Revenue (${days}d)`,
      align: "right",
      render: (r) => <span className="font-semibold text-primary">{formatPrice(r.revenueRupees)}</span>,
    },
    {
      key: "scans",
      header: `Scans (${days}d)`,
      align: "right",
      render: (r) => r.scansCount.toLocaleString("en-IN"),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (r) => (
        <div className="inline-flex items-center gap-1.5">
          <Link
            href={`/dashboard/restaurants/${r.id}/menu`}
            className="px-2.5 py-1 rounded-lg border border-line bg-canvas hover:bg-surface-subtle text-xs font-medium text-ink"
          >
            Menu
          </Link>
          <Link
            href={`/service?restaurant=${r.id}`}
            className="px-2.5 py-1 rounded-lg bg-primary-soft/70 hover:bg-primary-soft text-xs font-semibold text-primary-active"
          >
            Service
          </Link>
        </div>
      ),
    },
  ];

  const dishColumns: DataColumn<TopDish>[] = [
    {
      key: "dish",
      header: "Dish",
      render: (d) => <span className="font-medium text-ink">{d.dishName}</span>,
    },
    {
      key: "qty",
      header: "Qty Sold",
      align: "right",
      render: (d) => d.quantity,
    },
    {
      key: "rev",
      header: "Revenue",
      align: "right",
      render: (d) => <span className="font-semibold text-primary">{formatPrice(d.revenueRupees)}</span>,
    },
  ];

  const orderColumns: DataColumn<RecentOrder>[] = [
    {
      key: "table",
      header: "Table / Venue",
      render: (o) => (
        <div>
          <p className="font-semibold text-ink text-xs">
            Table {o.tableLabel} · #{o.id.slice(-6).toUpperCase()}
          </p>
          <p className="text-[11px] text-ink-muted">{o.restaurantName}</p>
        </div>
      ),
    },
    {
      key: "source",
      header: "Source",
      render: (o) => (
        <Badge tone="neutral">{sourceLabels[o.source] ?? o.source}</Badge>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (o) => <Badge tone={orderStatusTone(o.status)}>{o.status}</Badge>,
    },
    {
      key: "amount",
      header: "Amount",
      align: "right",
      render: (o) => (
        <div>
          <p className="font-semibold text-xs">{formatPrice(o.totalPaise / 100)}</p>
          <p className="text-[10px] text-ink-muted">{o.itemsCount} items</p>
        </div>
      ),
    },
    {
      key: "time",
      header: "Time",
      align: "right",
      render: (o) => (
        <span className="text-xs text-ink-muted">{formatTimeOnly(o.createdAt)}</span>
      ),
    },
  ];

  const scanColumns: DataColumn<RecentScan>[] = [
    {
      key: "venue",
      header: "Restaurant",
      render: (s) => <span className="font-medium text-xs">{s.restaurant.name}</span>,
    },
    {
      key: "device",
      header: "Device",
      render: (s) => (
        <span className="inline-flex items-center gap-1 text-xs capitalize text-ink-muted">
          {s.deviceType === "mobile" ? (
            <Smartphone className="w-3.5 h-3.5 text-primary" />
          ) : (
            <Monitor className="w-3.5 h-3.5 text-ink-soft" />
          )}
          {s.deviceType || "desktop"}
        </span>
      ),
    },
    {
      key: "browser",
      header: "Browser",
      render: (s) => <span className="text-xs text-ink-muted">{s.browser || "—"}</span>,
    },
    {
      key: "location",
      header: "Location",
      render: (s) => (
        <span className="text-xs text-ink-muted">
          {[s.city, s.country].filter(Boolean).join(", ") || "—"}
        </span>
      ),
    },
    {
      key: "when",
      header: "When",
      align: "right",
      render: (s) => (
        <span className="text-xs text-ink-muted">
          {formatDateShort(s.scannedAt)} · {formatTimeOnly(s.scannedAt)}
        </span>
      ),
    },
  ];

  const totalPayments = diningCharts.paymentMethods.reduce((s, p) => s + p.revenueRupees, 0);
  const totalOrdersSource = diningCharts.orderSources.reduce((s, o) => s + o.count, 0);

  return (
    <div className="space-y-6 max-w-7xl">
      {error && <p role="alert" className="text-sm text-danger">{error} Showing the last loaded data.</p>}
      {/* Toolbar: Venue filter, timeframe, refresh */}
      <div className="card p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter by restaurant"
            value={restaurantId}
            onChange={(e) => setRestaurantId(e.target.value)}
            className="input w-auto min-w-[180px] py-2 text-xs sm:text-sm"
          >
            <option value="all">All Restaurants ({stats.totalRestaurants})</option>
            {data.restaurants.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>

          <div className="ui-tabs" role="group" aria-label="Time range">
            {[7, 30, 90].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDays(d)}
                className={`ui-tab ${days === d ? "ui-tab-active" : ""}`}
              >
                {d}D
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs text-ink-muted">
          <span className="inline-flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-emerald-600" />
            <span>Updated {formatTimeOnly(lastRefresh)}</span>
          </span>
          <button
            type="button"
            onClick={() => setRetry((n) => n + 1)}
            disabled={loading}
            className="btn-outline px-3 py-1.5 min-h-[34px] text-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        <KpiCard
          label={`Revenue (${days}d)`}
          value={formatPrice(Math.round(dining.periodRevenuePaise / 100))}
          sub={`Today ${formatPrice(Math.round(dining.todayRevenuePaise / 100))}`}
          icon={IndianRupee}
          iconClassName="bg-primary text-white"
        />
        <KpiCard
          label={`Orders (${days}d)`}
          value={dining.periodOrdersCount}
          sub={`${dining.todayOrdersCount} placed today`}
          icon={ShoppingBag}
          iconClassName="bg-terracotta text-white"
        />
        <KpiCard
          label="Live Tables"
          value={`${dining.activeSessionsCount} / ${dining.totalTablesCount}`}
          sub={`${dining.openOrdersCount} open kitchen tickets`}
          badge={
            dining.billRequestedCount > 0 ? (
              <Badge tone="warning">{dining.billRequestedCount} bill req</Badge>
            ) : undefined
          }
          icon={Utensils}
          iconClassName="bg-primary-hover text-white"
          href="/service"
        />
        <KpiCard
          label="Avg Paid Bill"
          value={formatPrice(Math.round(dining.avgBillPaise / 100))}
          sub={`${dining.paidSessionsCount} settled tables`}
          icon={Receipt}
          iconClassName="bg-ink-muted text-white"
        />
        <KpiCard
          label={`QR Scans (${days}d)`}
          value={dining.periodScansCount}
          sub={`${stats.dailyScans} today · ${stats.totalScans.toLocaleString("en-IN")} total`}
          icon={ScanLine}
          iconClassName="bg-primary-soft text-primary-active"
          href="/dashboard/scans"
        />
        <KpiCard
          label="Active Venues"
          value={`${stats.activeRestaurants} / ${stats.totalRestaurants}`}
          sub={`${dining.activeStaffCount} active staff`}
          icon={Store}
          iconClassName="bg-surface-muted text-ink"
          href="/dashboard/restaurants"
        />
      </div>

      {/* Trend Chart + Payment & Source Split */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <section className="card p-5 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-display font-semibold text-ink">
                {metricLabel} Trend
              </h2>
              <p className="text-xs text-ink-muted">Daily performance (IST) over last {days} days</p>
            </div>
            <div className="ui-tabs">
              {[
                { key: "revenueRupees", label: "Revenue" },
                { key: "orders", label: "Orders" },
                { key: "scans", label: "Scans" },
              ].map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setTrendMetric(tab.key as typeof trendMetric)}
                  className={`ui-tab ${trendMetric === tab.key ? "ui-tab-active" : ""}`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <ResponsiveContainer width="100%" height={240}>
            <AreaChart data={trendData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#DCE4D5" strokeOpacity={0.7} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 10, fill: "#63715D" }}
                tickLine={false}
                interval="preserveStartEnd"
              />
              <YAxis tick={{ fontSize: 10, fill: "#63715D" }} tickLine={false} axisLine={false} />
              <Tooltip
                contentStyle={{
                  background: "#30352E",
                  border: "none",
                  borderRadius: "12px",
                  fontSize: "12px",
                  color: "#F7F6F2",
                }}
              />
              <Area
                type="monotone"
                dataKey={trendMetric}
                name={metricLabel}
                stroke={trendMetric === "orders" ? "#B8795B" : "#4D624B"}
                strokeWidth={2.5}
                fill={trendMetric === "orders" ? "#F5EAE4" : "#DCE4D5"}
              />
            </AreaChart>
          </ResponsiveContainer>
        </section>

        <section className="card p-5 flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="text-base font-display font-semibold text-ink">Payment Methods</h2>
                <p className="text-xs text-ink-muted">Settled bills ({days}d)</p>
              </div>
              <CreditCard className="w-4 h-4 text-ink-soft" />
            </div>
            <div className="space-y-3">
              {diningCharts.paymentMethods.map((pm) => {
                const pct = totalPayments > 0 ? Math.round((pm.revenueRupees / totalPayments) * 100) : 0;
                return (
                  <div key={pm.name}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium text-ink">
                        {pm.name} <span className="text-ink-muted">({pm.count})</span>
                      </span>
                      <span className="font-semibold text-ink tabular-nums">
                        {formatPrice(pm.revenueRupees)} · {pct}%
                      </span>
                    </div>
                    <div className="h-2 bg-surface-muted rounded-full overflow-hidden">
                      <div className="h-full bg-primary rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pt-4 border-t border-line">
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="text-sm font-semibold text-ink">Order Channels</h3>
              <ChefHat className="w-4 h-4 text-ink-soft" />
            </div>
            <div className="grid grid-cols-3 gap-2">
              {diningCharts.orderSources.map((src) => {
                const pct = totalOrdersSource > 0 ? Math.round((src.count / totalOrdersSource) * 100) : 0;
                return (
                  <div key={src.name} className="rounded-xl bg-canvas border border-line p-2.5 text-center">
                    <p className="text-[11px] text-ink-muted">{sourceLabels[src.name] ?? src.name}</p>
                    <p className="text-base font-display font-semibold text-ink tabular-nums mt-0.5">
                      {src.count}
                    </p>
                    <p className="text-[10px] text-primary font-medium">{pct}%</p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </div>

      {/* Restaurant Performance Table */}
      <DataTable
        title="Restaurant Performance"
        subtitle={`Live floor occupancy, ${days}-day orders, revenue, and QR scans`}
        toolbar={
          <Link href="/dashboard/restaurants" className="btn-outline px-3 py-1.5 min-h-[34px] text-xs">
            <span>Manage All</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        }
        columns={restaurantColumns}
        rows={restaurantSummary}
        rowKey={(r) => r.id}
        emptyTitle="No restaurants found"
        emptyDescription="Add your first restaurant to begin tracking orders and QR scans."
      />

      {/* Bottom Row: Top Dishes + Recent Orders / Scans */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        <DataTable
          className="lg:col-span-2"
          title="Top Selling Dishes"
          subtitle={`Most ordered items over last ${days} days`}
          toolbar={
            <Link href="/dashboard/analytics" className="text-xs font-semibold text-primary hover:underline">
              Full report
            </Link>
          }
          columns={dishColumns}
          rows={diningCharts.topDishes.slice(0, 6)}
          rowKey={(d) => d.dishName}
          emptyTitle="No orders yet"
          emptyDescription="Top dishes will appear once tables place orders."
        />

        <DataTable
          className="lg:col-span-3"
          title={feedTab === "orders" ? "Recent Orders" : "Recent QR Scans"}
          subtitle={feedTab === "orders" ? "Latest kitchen & table tickets" : "Latest customer QR scans"}
          toolbar={
            <div className="flex items-center gap-2">
              <div className="ui-tabs">
                <button
                  type="button"
                  onClick={() => setFeedTab("orders")}
                  className={`ui-tab py-1 ${feedTab === "orders" ? "ui-tab-active" : ""}`}
                >
                  Orders
                </button>
                <button
                  type="button"
                  onClick={() => setFeedTab("scans")}
                  className={`ui-tab py-1 ${feedTab === "scans" ? "ui-tab-active" : ""}`}
                >
                  Scans
                </button>
              </div>
              {feedTab === "scans" && (
                <Link
                  href="/dashboard/scans"
                  className="text-xs font-semibold text-primary hover:underline whitespace-nowrap"
                >
                  View all
                </Link>
              )}
            </div>
          }
          columns={
            (feedTab === "orders" ? orderColumns : scanColumns) as DataColumn<RecentOrder | RecentScan>[]
          }
          rows={(feedTab === "orders" ? recentOrders.slice(0, 8) : recentScans.slice(0, 8)) as (
            | RecentOrder
            | RecentScan
          )[]}
          rowKey={(row) => row.id}
          emptyTitle={feedTab === "orders" ? "No recent orders" : "No recent scans"}
        />
      </div>
    </div>
  );
}

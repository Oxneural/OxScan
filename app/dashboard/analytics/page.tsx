// app/dashboard/analytics/page.tsx
"use client";

import { useCallback, useEffect, useState } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";
import {
  TrendingUp,
  Smartphone,
  Clock,
  Percent,
  Globe,
} from "lucide-react";
import { KpiCard } from "@/components/ui/KpiCard";
import { DataTable, type DataColumn } from "@/components/ui/DataTable";
import { formatPrice } from "@/lib/utils";

const COLORS = ["#4D624B", "#B8795B", "#8D9B83", "#576B61", "#9C7655", "#64725D"];

type TopDish = {
  dishName: string;
  quantity: number;
  revenueRupees: number;
};

type AnalyticsData = {
  days: number;
  restaurants: Array<{ id: string; name: string }>;
  dining: {
    periodRevenuePaise: number;
    periodOrdersCount: number;
    periodScansCount: number;
    avgBillPaise: number;
  };
  charts: {
    deviceBreakdown: Array<{ name: string; value: number }>;
    browserBreakdown: Array<{ name: string; value: number }>;
    countryBreakdown: Array<{ name: string; value: number }>;
    topRestaurants: Array<{ name: string; scans: number }>;
  };
  diningCharts: {
    hourlyActivity: Array<{ hour: number; label: string; orders: number; scans: number }>;
    topDishes: TopDish[];
  };
};

export default function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [restaurantId, setRestaurantId] = useState("all");
  const [days, setDays] = useState(30);

  const load = useCallback(async (signal?: AbortSignal) => {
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
      if (!res.ok) throw new Error("Could not load analytics.");
      const nextData = await res.json();
      if (signal?.aborted) return;
      setData(nextData);
      setError("");
    } catch {
      if (!signal?.aborted) setError("Could not load analytics. Check your connection and try again.");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [restaurantId, days]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load, retry]);

  if (loading && !data) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-3 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!data) return (
    <div className="card p-5">
      <p role="alert">{error}</p>
      <button type="button" className="btn-outline mt-3" onClick={() => setRetry((n) => n + 1)}>Try again</button>
    </div>
  );

  const totalScans = data.dining.periodScansCount;
  const totalOrders = data.dining.periodOrdersCount;
  const totalRevenueRupees = Math.round(data.dining.periodRevenuePaise / 100);
  const avgDailyRevenue = Math.round(totalRevenueRupees / days);
  const scanToOrderPct =
    totalScans > 0 ? ((totalOrders / totalScans) * 100).toFixed(1) : "0.0";

  const mobileCount =
    data.charts.deviceBreakdown.find((d) => d.name === "mobile")?.value ?? 0;
  const totalDeviceCount = data.charts.deviceBreakdown.reduce((s, d) => s + d.value, 0);
  const mobilePct =
    totalDeviceCount > 0 ? Math.round((mobileCount / totalDeviceCount) * 100) : 0;

  const peakBucket = data.diningCharts.hourlyActivity.reduce(
    (best, cur) =>
      cur.orders + cur.scans > best.orders + best.scans ? cur : best,
    data.diningCharts.hourlyActivity[0] ?? { label: "—", orders: 0, scans: 0 },
  );

  const maxDishQty = data.diningCharts.topDishes[0]?.quantity || 1;
  const dishRows = data.diningCharts.topDishes.map((dish, index) => ({
    ...dish,
    rank: index + 1,
  }));

  const dishColumns: DataColumn<TopDish & { rank: number }>[] = [
    {
      key: "rank",
      header: "#",
      render: (d) => <span className="font-semibold text-ink-muted">{d.rank}</span>,
    },
    {
      key: "name",
      header: "Dish Name",
      render: (d) => <span className="font-semibold text-ink">{d.dishName}</span>,
    },
    {
      key: "qty",
      header: "Qty Sold",
      align: "right",
      render: (d) => d.quantity.toLocaleString("en-IN"),
    },
    {
      key: "revenue",
      header: "Revenue",
      align: "right",
      render: (d) => <span className="font-semibold text-primary">{formatPrice(d.revenueRupees)}</span>,
    },
    {
      key: "popularity",
      header: "Volume Share",
      render: (d) => (
        <div className="w-28 h-2 bg-surface-muted rounded-full overflow-hidden">
          <div
            className="h-full bg-primary rounded-full"
            style={{ width: `${Math.round((d.quantity / maxDishQty) * 100)}%` }}
          />
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6 max-w-7xl">
      {/* Toolbar */}
      <div className="card p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter analytics by restaurant"
            value={restaurantId}
            onChange={(e) => setRestaurantId(e.target.value)}
            className="input w-auto min-w-[180px] py-2 text-xs sm:text-sm"
          >
            <option value="all">All Restaurants</option>
            {data.restaurants.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>

          <div className="ui-tabs" role="group" aria-label="Timeframe">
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

        <p className="text-xs text-ink-muted">
          Showing last {days} days · India Standard Time
        </p>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Avg Daily Revenue"
          value={formatPrice(avgDailyRevenue)}
          sub={`Total ${formatPrice(totalRevenueRupees)} in ${days}d`}
          icon={TrendingUp}
          iconClassName="bg-primary text-white"
        />
        <KpiCard
          label="Order / Scan Ratio"
          value={`${scanToOrderPct}%`}
          sub={`${totalOrders} orders · ${totalScans} scans`}
          icon={Percent}
          iconClassName="bg-terracotta text-white"
        />
        <KpiCard
          label="Peak Hour (IST)"
          value={peakBucket.orders + peakBucket.scans > 0 ? peakBucket.label : "—"}
          sub={`${peakBucket.orders} orders · ${peakBucket.scans} scans`}
          icon={Clock}
          iconClassName="bg-primary-hover text-white"
        />
        <KpiCard
          label="Mobile Traffic"
          value={`${mobilePct}%`}
          sub={`${mobileCount} mobile scans · ${data.charts.countryBreakdown.length} countries`}
          icon={Smartphone}
          iconClassName="bg-ink-muted text-white"
        />
      </div>

      {/* Peak Hours Chart */}
      <section className="card p-5 sm:p-6">
        <div className="mb-4">
          <h2 className="text-base font-display font-semibold text-ink">
            Peak Dining & QR Scan Hours (IST)
          </h2>
          <p className="text-xs text-ink-muted">
            Hourly distribution over the last {days} days to help plan kitchen and waiter shifts
          </p>
        </div>
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={data.diningCharts.hourlyActivity}>
            <CartesianGrid strokeDasharray="3 3" stroke="#DCE4D5" strokeOpacity={0.7} />
            <XAxis
              dataKey="label"
              tick={{ fontSize: 10, fill: "#63715D" }}
              tickLine={false}
              interval={2}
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
            <Legend wrapperStyle={{ fontSize: "12px" }} />
            <Bar dataKey="orders" name="Orders" fill="#B8795B" radius={[4, 4, 0, 0]} />
            <Bar dataKey="scans" name="QR Scans" fill="#4D624B" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </section>

      {/* Top Selling Dishes Full Table */}
      <DataTable
        title="Dish Sales Leaderboard"
        subtitle={`Top performing menu items over last ${days} days`}
        columns={dishColumns}
        rows={dishRows}
        rowKey={(d) => d.dishName}
        emptyTitle="No dish sales recorded in this period"
        emptyDescription="Place and settle table orders to see menu item demand."
      />

      {/* Device + Browser Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="card p-5 sm:p-6">
          <h3 className="text-sm font-semibold text-ink mb-1">Device Breakdown</h3>
          <p className="text-xs text-ink-muted mb-4">Last {days} days</p>
          <ResponsiveContainer width="100%" height={210}>
            <PieChart>
              <Pie
                data={data.charts.deviceBreakdown}
                cx="50%"
                cy="50%"
                innerRadius={55}
                outerRadius={85}
                dataKey="value"
                paddingAngle={4}
              >
                {data.charts.deviceBreakdown.map((_, i) => (
                  <Cell key={i} fill={COLORS[i % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{
                  background: "#30352E",
                  border: "none",
                  borderRadius: "12px",
                  fontSize: "12px",
                  color: "#F7F6F2",
                }}
              />
              <Legend
                formatter={(value) => (
                  <span className="text-xs capitalize text-ink-muted">{value}</span>
                )}
              />
            </PieChart>
          </ResponsiveContainer>
        </section>

        <section className="card p-5 sm:p-6">
          <h3 className="text-sm font-semibold text-ink mb-1">Browser Breakdown</h3>
          <p className="text-xs text-ink-muted mb-4">Last {days} days</p>
          <ResponsiveContainer width="100%" height={210}>
            <BarChart data={data.charts.browserBreakdown}>
              <CartesianGrid strokeDasharray="3 3" stroke="#DCE4D5" strokeOpacity={0.7} />
              <XAxis dataKey="name" tick={{ fontSize: 10, fill: "#63715D" }} tickLine={false} />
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
              <Bar dataKey="value" name="Scans" radius={[6, 6, 0, 0]}>
                {data.charts.browserBreakdown.map((_, i) => (
                  <Cell key={i} fill={COLORS[i % COLORS.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </section>
      </div>

      {/* Country + Top Restaurants */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="card p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-ink">Country Distribution</h3>
              <p className="text-xs text-ink-muted">Scan origin by country</p>
            </div>
            <Globe className="w-4 h-4 text-ink-soft" />
          </div>
          {data.charts.countryBreakdown.length === 0 ? (
            <p className="text-xs text-ink-muted py-6 text-center">No geographic scan data yet.</p>
          ) : (
            <div className="space-y-3">
              {data.charts.countryBreakdown.map((c, i) => {
                const max = data.charts.countryBreakdown[0]?.value || 1;
                const pct = Math.round((c.value / max) * 100);
                return (
                  <div key={c.name}>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="text-ink font-medium">{c.name || "Unknown"}</span>
                      <span className="text-ink-muted tabular-nums">{c.value} scans</span>
                    </div>
                    <div className="h-2 bg-surface-muted rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${pct}%`, background: COLORS[i % COLORS.length] }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="card p-5 sm:p-6">
          <h3 className="text-sm font-semibold text-ink mb-1">Top Restaurants</h3>
          <p className="text-xs text-ink-muted mb-4">By total scan count</p>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={data.charts.topRestaurants} layout="vertical">
              <XAxis type="number" tick={{ fontSize: 10, fill: "#63715D" }} tickLine={false} axisLine={false} />
              <YAxis
                dataKey="name"
                type="category"
                tick={{ fontSize: 11, fill: "#63715D" }}
                tickLine={false}
                axisLine={false}
                width={120}
              />
              <Tooltip
                contentStyle={{
                  background: "#30352E",
                  border: "none",
                  borderRadius: "12px",
                  fontSize: "12px",
                  color: "#F7F6F2",
                }}
              />
              <Bar dataKey="scans" name="Total Scans" radius={[0, 6, 6, 0]} fill="#4D624B" />
            </BarChart>
          </ResponsiveContainer>
        </section>
      </div>
    </div>
  );
}

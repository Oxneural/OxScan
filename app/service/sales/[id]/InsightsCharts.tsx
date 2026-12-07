"use client";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { Clock, TrendingUp } from "lucide-react";

export type HourlyOrderBucket = {
  hour: number;
  label: string;
  orders: number;
};

export type DailySalesBucket = {
  date: string;
  label: string;
  revenueRupees: number;
  invoices: number;
};

export function PeakHoursChart({ hours }: { hours: HourlyOrderBucket[] }) {
  const hasOrders = hours.some((h) => h.orders > 0);

  if (!hasOrders) {
    return (
      <div className="h-56 flex flex-col items-center justify-center text-center px-4">
        <Clock className="w-7 h-7 text-ink-soft mb-2" />
        <p className="text-sm font-medium text-ink">No order traffic yet</p>
        <p className="text-xs text-ink-muted mt-1">
          Hourly service rush peaks will appear once orders arrive in this period.
        </p>
      </div>
    );
  }

  return (
    <div className="h-56 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={hours} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#DCE4D5" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11, fill: "#63715D" }}
            tickLine={false}
            axisLine={{ stroke: "#DCE4D5" }}
            minTickGap={18}
          />
          <YAxis
            allowDecimals={false}
            tick={{ fontSize: 11, fill: "#63715D" }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            cursor={{ fill: "rgba(77, 98, 75, 0.08)" }}
            contentStyle={{
              backgroundColor: "#ECEAE2",
              borderColor: "#DCE4D5",
              borderRadius: "12px",
              fontSize: "12px",
              color: "#30352E",
            }}
            formatter={(value: number) => [`${value} order${value === 1 ? "" : "s"}`, "Volume"]}
            labelFormatter={(label) => `${label} IST`}
          />
          <Bar dataKey="orders" fill="#B8795B" radius={[6, 6, 0, 0]} maxBarSize={24} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function DailyRevenueChart({ days }: { days: DailySalesBucket[] }) {
  const hasRevenue = days.some((d) => d.revenueRupees > 0);

  if (!hasRevenue) {
    return (
      <div className="h-56 flex flex-col items-center justify-center text-center px-4">
        <TrendingUp className="w-7 h-7 text-ink-soft mb-2" />
        <p className="text-sm font-medium text-ink">No settled bills in this month</p>
        <p className="text-xs text-ink-muted mt-1">
          Daily collection bars appear as dining bills are closed.
        </p>
      </div>
    );
  }

  return (
    <div className="h-60 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={days} margin={{ top: 8, right: 8, left: -6, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#DCE4D5" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11, fill: "#63715D" }}
            tickLine={false}
            axisLine={{ stroke: "#DCE4D5" }}
            minTickGap={20}
          />
          <YAxis
            tick={{ fontSize: 11, fill: "#63715D" }}
            tickLine={false}
            axisLine={false}
            tickFormatter={(v: number) => `₹${v}`}
          />
          <Tooltip
            cursor={{ fill: "rgba(77, 98, 75, 0.08)" }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const bucket = payload[0]?.payload as DailySalesBucket | undefined;
              if (!bucket) return null;
              return (
                <div className="rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink shadow-md">
                  <p className="font-semibold">{bucket.date}</p>
                  <p className="text-primary font-medium mt-0.5 tabular-nums">
                    ₹
                    {bucket.revenueRupees.toLocaleString("en-IN", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </p>
                  <p className="text-ink-muted">
                    {bucket.invoices} paid bill{bucket.invoices === 1 ? "" : "s"}
                  </p>
                </div>
              );
            }}
          />
          <Bar dataKey="revenueRupees" fill="#4D624B" radius={[6, 6, 0, 0]} maxBarSize={24} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

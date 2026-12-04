// app/dashboard/scans/page.tsx
"use client";

import { useEffect, useState, useCallback } from "react";
import {
  ScanLine,
  Monitor,
  Smartphone,
  Tablet,
  Search,
  Filter,
  RefreshCw,
  Globe,
  Clock,
  CalendarDays,
  Download,
} from "lucide-react";
import { KpiCard } from "@/components/ui/KpiCard";
import { DataTable, type DataColumn } from "@/components/ui/DataTable";
import { Badge } from "@/components/ui/Badge";
import { formatDateShort, formatTimeOnly } from "@/lib/utils";

type ScanLog = {
  id: string;
  scannedAt: string;
  deviceType: string | null;
  browser: string | null;
  os: string | null;
  country: string | null;
  city: string | null;
  ipAddress: string | null;
  visitorId: string;
  referrer: string | null;
  restaurant: { name: string; slug: string };
};

type RestaurantOption = {
  id: string;
  name: string;
};

function DeviceIcon({ type }: { type: string | null }) {
  if (type === "mobile") return <Smartphone className="w-3.5 h-3.5 text-primary" />;
  if (type === "tablet") return <Tablet className="w-3.5 h-3.5 text-terracotta" />;
  return <Monitor className="w-3.5 h-3.5 text-ink-soft" />;
}

export default function ScansPage() {
  const [scans, setScans] = useState<ScanLog[]>([]);
  const [restaurants, setRestaurants] = useState<RestaurantOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [deviceFilter, setDeviceFilter] = useState("all");
  const [restaurantFilter, setRestaurantFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const PAGE_SIZE = 25;

  useEffect(() => {
    fetch("/api/restaurants")
      .then((r) => (r.ok ? r.json() : { restaurants: [] }))
      .then((d) => setRestaurants(d.restaurants || []))
      .catch(() => {});
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(PAGE_SIZE),
        search,
        device: deviceFilter !== "all" ? deviceFilter : "",
        restaurantId: restaurantFilter,
      });
      const res = await fetch(`/api/scan/logs?${params}`);
      const data = await res.json();
      setScans(data.scans || []);
      setTotal(data.total || 0);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [page, search, deviceFilter, restaurantFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  function exportCsv() {
    const header = ["Restaurant", "Date", "Time", "Device", "Browser", "OS", "City", "Country", "IP", "VisitorId"];
    const lines = scans.map((s) =>
      [
        s.restaurant.name,
        formatDateShort(s.scannedAt),
        formatTimeOnly(s.scannedAt),
        s.deviceType || "desktop",
        s.browser || "",
        s.os || "",
        s.city || "",
        s.country || "",
        s.ipAddress || "",
        s.visitorId,
      ]
        .map((val) => `"${String(val).replaceAll('"', '""')}"`)
        .join(","),
    );
    const blob = new Blob([[header.join(","), ...lines].join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `scan-logs-page-${page}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const totalPages = Math.ceil(total / PAGE_SIZE);

  const columns: DataColumn<ScanLog>[] = [
    {
      key: "restaurant",
      header: "Restaurant",
      render: (scan) => (
        <a
          href={`/menu/${scan.restaurant.slug}`}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold text-ink hover:text-primary transition-colors text-xs"
        >
          {scan.restaurant.name}
        </a>
      ),
    },
    {
      key: "date",
      header: "Date",
      render: (scan) => (
        <span className="inline-flex items-center gap-1.5 text-xs text-ink-muted whitespace-nowrap">
          <CalendarDays className="w-3 h-3" />
          {formatDateShort(scan.scannedAt)}
        </span>
      ),
    },
    {
      key: "timing",
      header: "Time",
      render: (scan) => (
        <span className="inline-flex items-center gap-1.5 text-xs text-ink-muted whitespace-nowrap">
          <Clock className="w-3 h-3" />
          {formatTimeOnly(scan.scannedAt)}
        </span>
      ),
    },
    {
      key: "device",
      header: "Device",
      render: (scan) => (
        <Badge tone="neutral">
          <DeviceIcon type={scan.deviceType} />
          <span className="capitalize">{scan.deviceType || "desktop"}</span>
        </Badge>
      ),
    },
    {
      key: "browser",
      header: "Browser / OS",
      render: (scan) => (
        <span className="text-xs text-ink">
          <span className="font-medium">{scan.browser || "—"}</span>
          {scan.os && <span className="text-ink-muted ml-1">/ {scan.os}</span>}
        </span>
      ),
    },
    {
      key: "location",
      header: "Location",
      render: (scan) => (
        <span className="inline-flex items-center gap-1 text-xs text-ink-muted">
          <Globe className="w-3 h-3" />
          {[scan.city, scan.country].filter(Boolean).join(", ") || "—"}
        </span>
      ),
    },
    {
      key: "ip",
      header: "IP",
      render: (scan) => (
        <span className="text-xs text-ink-muted font-mono">{scan.ipAddress || "—"}</span>
      ),
    },
    {
      key: "visitor",
      header: "Visitor ID",
      render: (scan) => (
        <span className="text-xs text-ink-muted font-mono truncate max-w-24 block">
          {scan.visitorId.slice(0, 12)}…
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-5 max-w-7xl">
      {/* KPI summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <KpiCard
          label="Matching Scans"
          value={total}
          icon={ScanLine}
          iconClassName="bg-primary text-white"
        />
        <KpiCard
          label="Mobile (Page)"
          value={scans.filter((s) => s.deviceType === "mobile").length}
          icon={Smartphone}
          iconClassName="bg-terracotta text-white"
        />
        <KpiCard
          label="Desktop (Page)"
          value={scans.filter((s) => s.deviceType === "desktop").length}
          icon={Monitor}
          iconClassName="bg-primary-hover text-white"
        />
        <KpiCard
          label="Countries (Page)"
          value={[...new Set(scans.map((s) => s.country))].filter(Boolean).length}
          icon={Globe}
          iconClassName="bg-ink-muted text-white"
        />
      </div>

      {/* Filters */}
      <div className="card p-3.5 sm:p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-soft" />
          <input
            type="text"
            placeholder="Search by restaurant, country, browser..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="input pl-9 py-2 text-xs sm:text-sm"
          />
        </div>

        <select
          aria-label="Filter by restaurant"
          value={restaurantFilter}
          onChange={(e) => {
            setRestaurantFilter(e.target.value);
            setPage(1);
          }}
          className="input w-auto py-2 text-xs sm:text-sm"
        >
          <option value="all">All Restaurants</option>
          {restaurants.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-ink-soft" />
          <select
            aria-label="Filter by device"
            value={deviceFilter}
            onChange={(e) => {
              setDeviceFilter(e.target.value);
              setPage(1);
            }}
            className="input py-2 w-auto text-xs sm:text-sm"
          >
            <option value="all">All Devices</option>
            <option value="mobile">Mobile</option>
            <option value="desktop">Desktop</option>
            <option value="tablet">Tablet</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => void load()}
          className="btn-secondary text-xs py-2 px-3 min-h-[36px]"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>

        {scans.length > 0 && (
          <button
            type="button"
            onClick={exportCsv}
            className="btn-outline text-xs py-2 px-3 min-h-[36px]"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        )}
      </div>

      {/* Table */}
      <DataTable
        title="Scan Logs"
        subtitle={`${total.toLocaleString("en-IN")} total events`}
        columns={columns}
        rows={scans}
        rowKey={(s) => s.id}
        loading={loading}
        emptyIcon={<ScanLine className="w-9 h-9" />}
        emptyTitle="No scan logs found"
        emptyDescription="QR scans from customer phones will appear here."
        footer={
          totalPages > 1 ? (
            <>
              <p>
                Page {page} of {totalPages} · {total} total
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPage(Math.max(1, page - 1))}
                  disabled={page === 1}
                  className="btn-outline text-xs py-1.5 px-3 min-h-[32px]"
                >
                  Previous
                </button>
                {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                  const p = page <= 3 ? i + 1 : page - 2 + i;
                  if (p < 1 || p > totalPages) return null;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPage(p)}
                      className={`w-8 h-8 rounded-lg text-xs font-medium transition-all ${
                        p === page
                          ? "bg-primary text-white"
                          : "bg-surface border border-line text-ink-muted hover:bg-surface-muted"
                      }`}
                    >
                      {p}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setPage(Math.min(totalPages, page + 1))}
                  disabled={page === totalPages}
                  className="btn-outline text-xs py-1.5 px-3 min-h-[32px]"
                >
                  Next
                </button>
              </div>
            </>
          ) : undefined
        }
      />
    </div>
  );
}

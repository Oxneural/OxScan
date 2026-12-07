"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  UtensilsCrossed,
  BarChart3,
  History,
  QrCode,
  PlusCircle,
  Settings2,
  Receipt,
  AlertCircle,
  Play,
  XCircle,
  Search,
  Copy,
  Check,
  BellRing,
  Clock,
  Pencil,
  ChevronRight,
  ShoppingBag,
  ArrowRightLeft,
  Share2,
  Printer,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import BillShareActions from "@/components/BillShareActions";
import { bill, money } from "@/lib/bill";
import { consolidateBillItems, type BillSharePayload } from "@/lib/bill-share";

type OrderLine = {
  dishName?: string;
  quantity: number;
  unitPaise: number;
};

type TableOrder = {
  id?: string;
  source?: string;
  createdAt?: string;
  lines: OrderLine[];
};

type Session = {
  id: string;
  joinCode: string | null;
  taxBps: number;
  billRequested: boolean;
  openedAt?: string;
  orders: TableOrder[];
};

type Table = {
  id: string;
  label: string;
  token: string;
  active: boolean;
  sessions: Session[];
};

type FilterTab = "all" | "billRequested" | "occupied" | "vacant" | "inactive";
type Command = (data: Record<string, unknown>) => Promise<Record<string, unknown> | null>;

function formatIstTime(iso?: string) {
  if (!iso) return "";
  return new Intl.DateTimeFormat("en-IN", {
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(new Date(iso));
}

function summarizeSessionItems(orders: TableOrder[]) {
  const byDish = new Map<string, { dishName: string; quantity: number; totalPaise: number }>();
  let totalItems = 0;
  for (const order of orders) {
    for (const line of order.lines) {
      totalItems += line.quantity;
      const key = line.dishName || "Menu item";
      const prev = byDish.get(key) ?? { dishName: key, quantity: 0, totalPaise: 0 };
      prev.quantity += line.quantity;
      prev.totalPaise += line.unitPaise * line.quantity;
      byDish.set(key, prev);
    }
  }
  return {
    totalItems,
    items: Array.from(byDish.values()),
  };
}

function BillingDrawerForm({
  restaurant,
  tableLabel,
  session,
  busy,
  send,
  onSettled,
}: {
  restaurant: {
    name: string;
    address?: string | null;
    phone?: string | null;
    googleReviewUrl?: string | null;
  };
  tableLabel: string;
  session: Session;
  busy: boolean;
  send: Command;
  onSettled: (settled: BillSharePayload) => void;
}) {
  const [tax, setTax] = useState(String(session.taxBps / 100));
  const [discount, setDiscount] = useState("0");
  const [method, setMethod] = useState("Cash");
  const [confirming, setConfirming] = useState(false);
  const parsedTax = Number(tax);
  const parsedDiscount = Number(discount);
  const taxBps = Number.isFinite(parsedTax) ? Math.max(0, Math.round(parsedTax * 100)) : 0;
  const discountPaise = Number.isFinite(parsedDiscount)
    ? Math.max(0, Math.round(parsedDiscount * 100))
    : 0;
  const summary = bill(session.orders, taxBps, discountPaise);
  const { items, totalItems } = useMemo(
    () => summarizeSessionItems(session.orders),
    [session.orders],
  );

  async function submitSettle() {
    const res = await send({
      action: "settle",
      sessionId: session.id,
      taxBps,
      discountPaise,
      expectedTotal: summary.total,
      paymentMethod: method,
    });
    if (res) {
      const invoiceId =
        typeof res.invoiceId === "string" ? res.invoiceId : session.id;
      const receiptToken =
        typeof res.receiptToken === "string" ? res.receiptToken : "";
      onSettled({
        restaurantName: restaurant.name,
        address: restaurant.address,
        phone: restaurant.phone,
        invoiceId,
        tableLabel,
        dateLabel: `${formatIstTime(new Date().toISOString())} IST`,
        items: consolidateBillItems(session.orders),
        subtotalPaise: summary.subtotal,
        discountPaise: Math.min(discountPaise, summary.subtotal),
        taxBps,
        taxPaise: summary.tax,
        totalPaise: summary.total,
        paymentMethod: method,
        paid: true,
        receiptUrl: receiptToken
          ? `/bill/${invoiceId}?t=${receiptToken}`
          : `/service/invoice/${invoiceId}`,
        googleReviewUrl: restaurant.googleReviewUrl,
      });
    }
  }

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!confirming) {
          setConfirming(true);
          return;
        }
        void submitSettle();
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-canvas border border-line px-3.5 py-2.5 text-xs">
        <div className="flex items-center gap-2 text-ink-muted">
          <ShoppingBag className="w-3.5 h-3.5 text-primary" />
          <span>
            {session.orders.length} order{session.orders.length === 1 ? "" : "s"} · {totalItems}{" "}
            item{totalItems === 1 ? "" : "s"}
          </span>
        </div>
        {session.billRequested && (
          <Badge tone="warning" dot>
            Guest requested check
          </Badge>
        )}
      </div>

      {items.length > 0 && (
        <div className="rounded-xl border border-line bg-surface-subtle/40 overflow-hidden">
          <div className="px-3.5 py-2 border-b border-line bg-canvas/70 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            Ordered items · Table {tableLabel}
          </div>
          <ul className="divide-y divide-line/60 max-h-44 overflow-y-auto px-3.5">
            {items.map((item) => (
              <li
                key={item.dishName}
                className="py-2 flex items-center justify-between gap-3 text-xs sm:text-sm"
              >
                <span className="text-ink font-medium min-w-0 truncate">
                  {item.dishName}{" "}
                  <span className="text-ink-muted font-normal">× {item.quantity}</span>
                </span>
                <span className="font-medium text-ink tabular-nums flex-shrink-0">
                  {money(item.totalPaise)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Bill breakdown card */}
      <div className="rounded-xl border border-line bg-canvas/80 p-3.5 space-y-2 text-xs sm:text-sm">
        <div className="flex items-center justify-between text-ink-muted">
          <span>Subtotal {money(summary.subtotal)}</span>
          <span className="tabular-nums">{money(summary.subtotal)}</span>
        </div>
        {Math.min(discountPaise, summary.subtotal) > 0 && (
          <div className="flex items-center justify-between text-emerald-700">
            <span>Discount</span>
            <span className="tabular-nums">
              -{money(Math.min(discountPaise, summary.subtotal))}
            </span>
          </div>
        )}
        <div className="flex items-center justify-between text-ink-muted">
          <span>Tax ({(taxBps / 100).toFixed(taxBps % 100 === 0 ? 0 : 2)}%)</span>
          <span className="tabular-nums">+{money(summary.tax)}</span>
        </div>
        <div className="pt-2 border-t border-line flex items-center justify-between text-base font-display font-semibold text-ink">
          <span>Total payable</span>
          <span className="text-primary tabular-nums">{money(summary.total)}</span>
        </div>
      </div>

      {/* Settlement inputs */}
      <fieldset disabled={busy} className="space-y-3.5 min-w-0">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block text-xs font-medium text-ink-muted">
            Discount (₹)
            <input
              className="input mt-1 py-2"
              type="number"
              min="0"
              max={summary.subtotal / 100}
              step=".01"
              required
              value={discount}
              onChange={(e) => {
                setDiscount(e.target.value);
                setConfirming(false);
              }}
            />
          </label>
          <label className="block text-xs font-medium text-ink-muted">
            Tax (%)
            <input
              className="input mt-1 py-2"
              type="number"
              min="0"
              max="100"
              step=".01"
              required
              value={tax}
              onChange={(e) => {
                setTax(e.target.value);
                setConfirming(false);
              }}
            />
          </label>
        </div>

        <label className="block text-xs font-medium text-ink-muted">
          Payment method
          <select
            className="input mt-1 py-2"
            value={method}
            onChange={(e) => {
              setMethod(e.target.value);
              setConfirming(false);
            }}
          >
            {["Cash", "UPI", "Card"].map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </label>

        {confirming ? (
          <div
            role="alertdialog"
            aria-label="Confirm payment collection"
            className="rounded-2xl border border-amber-300 bg-amber-50/80 p-4 space-y-3"
          >
            <div className="space-y-1">
              <p className="text-sm font-semibold text-amber-950">
                Have you collected payment of {money(summary.total)} via {method}?
              </p>
              <p className="text-xs text-amber-900">
                Confirming closes Table {tableLabel} and clears its open orders from the kitchen board.
              </p>
            </div>
            <div className="flex gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirming(false)}
                className="btn-secondary flex-1 text-xs sm:text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="btn-primary flex-1 text-xs sm:text-sm"
              >
                <Check className="w-4 h-4" />
                <span>{busy ? "Closing…" : "Okay, confirm"}</span>
              </button>
            </div>
          </div>
        ) : (
          <button type="submit" className="btn-primary w-full text-sm">
            <Receipt className="w-4 h-4" />
            <span>Record payment and close</span>
          </button>
        )}
      </fieldset>
    </form>
  );
}

export default function Tables({
  tables,
  restaurant,
}: {
  tables: Table[];
  restaurant: {
    id: string;
    name: string;
    slug: string;
    taxBps: number;
    address?: string | null;
    phone?: string | null;
    googleReviewUrl?: string | null;
  };
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState<FilterTab>("all");
  const [search, setSearch] = useState("");
  const [setupOpen, setSetupOpen] = useState(false);
  const [billingTableId, setBillingTableId] = useState<string | null>(null);
  const [editingTableId, setEditingTableId] = useState<string | null>(null);
  const [transferTableId, setTransferTableId] = useState<string | null>(null);
  const [targetTableId, setTargetTableId] = useState("");
  const [lastSettled, setLastSettled] = useState<BillSharePayload | null>(null);
  const [shareSettledOpen, setShareSettledOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  async function send(
    data: Record<string, unknown>,
  ): Promise<Record<string, unknown> | null> {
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
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(body?.error || "Unable to save. Please try again.");
      }
      router.refresh();
      return (body as Record<string, unknown> | null) ?? { ok: true };
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  function copyCode(sessionId: string, code: string) {
    if (!navigator.clipboard) return;
    void navigator.clipboard.writeText(code).then(() => {
      setCopiedId(sessionId);
      setTimeout(() => {
        setCopiedId((curr) => (curr === sessionId ? null : curr));
      }, 1500);
    });
  }

  const counts = useMemo(() => {
    let billRequested = 0;
    let occupied = 0;
    let vacant = 0;
    let inactive = 0;
    for (const t of tables) {
      if (!t.active) {
        inactive += 1;
      } else if (t.sessions[0]) {
        occupied += 1;
        if (t.sessions[0].billRequested) billRequested += 1;
      } else {
        vacant += 1;
      }
    }
    return {
      all: tables.length,
      billRequested,
      occupied,
      vacant,
      inactive,
    };
  }, [tables]);

  const billRequestedTables = useMemo(
    () =>
      tables.filter((t) => {
        const s = t.sessions[0];
        return Boolean(t.active && s?.billRequested && s.orders.length > 0);
      }),
    [tables],
  );

  const visibleTables = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tables.filter((t) => {
      const session = t.sessions[0];
      if (filter === "billRequested" && !(t.active && session?.billRequested)) return false;
      if (filter === "occupied" && !(t.active && session)) return false;
      if (filter === "vacant" && !(t.active && !session)) return false;
      if (filter === "inactive" && t.active) return false;
      if (!q) return true;
      return (
        t.label.toLowerCase().includes(q) ||
        (session?.joinCode?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [tables, filter, search]);

  const billingTable = billingTableId ? tables.find((t) => t.id === billingTableId) : undefined;
  const billingSession = billingTable?.sessions[0];
  const editingTable = editingTableId ? tables.find((t) => t.id === editingTableId) : undefined;
  const transferTable = transferTableId ? tables.find((t) => t.id === transferTableId) : undefined;
  const transferSession = transferTable?.sessions[0];
  const vacantTables = useMemo(
    () => tables.filter((t) => t.active && t.sessions.length === 0),
    [tables],
  );

  return (
    <section className="card p-4 sm:p-6 space-y-5">
      {/* Header & Quick Links */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-line">
        <div className="min-w-0">
          <h2 className="text-lg sm:text-xl font-display font-semibold text-ink">
            Tables and billing
          </h2>
          <p className="text-xs text-ink-muted mt-0.5">
            Open sessions, share 4-digit seating codes, and settle table checks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSetupOpen((open) => !open)}
            aria-expanded={setupOpen}
            className={`px-3 py-2 min-h-[36px] text-xs rounded-xl border font-medium inline-flex items-center gap-1.5 transition-all ${
              setupOpen
                ? "bg-primary text-white border-transparent shadow-xs"
                : "bg-surface text-ink border-line-strong hover:bg-surface-subtle"
            }`}
          >
            <Settings2 className={`w-3.5 h-3.5 ${setupOpen ? "text-white" : "text-primary"}`} />
            <span>Table setup and tax</span>
          </button>
          <Link
            href={"/service/menu/" + restaurant.id}
            prefetch={false}
            className="btn-outline px-3 py-2 min-h-[36px] text-xs"
          >
            <UtensilsCrossed className="w-3.5 h-3.5 text-primary" />
            <span>Edit menu</span>
          </Link>
          <Link
            href={"/service/sales/" + restaurant.id}
            prefetch={false}
            className="btn-outline px-3 py-2 min-h-[36px] text-xs"
          >
            <BarChart3 className="w-3.5 h-3.5 text-primary" />
            <span>Sales report</span>
          </Link>
          <Link
            href={"/service/history/" + restaurant.id}
            prefetch={false}
            className="btn-outline px-3 py-2 min-h-[36px] text-xs"
          >
            <History className="w-3.5 h-3.5 text-primary" />
            <span>Order history and invoices</span>
          </Link>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Last Settled Bill Quick Actions */}
      {lastSettled && (
        <div className="rounded-2xl border border-emerald-300 bg-emerald-50/70 p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center flex-shrink-0">
              <Check className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-semibold text-emerald-950">
                Table {lastSettled.tableLabel} settled · {money(lastSettled.totalPaise)} ({lastSettled.paymentMethod})
              </p>
              <p className="text-xs text-emerald-800">
                Print receipt or share copy directly to guest WhatsApp.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/service/invoice/${lastSettled.invoiceId}`}
              className="btn-outline px-3 py-1.5 min-h-[34px] text-xs bg-surface"
            >
              <Printer className="w-3.5 h-3.5 text-primary" />
              <span>Invoice &amp; Print</span>
            </Link>
            <button
              type="button"
              onClick={() => setShareSettledOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 min-h-[34px] text-xs font-semibold shadow-xs transition-colors"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>WhatsApp / PNG Bill</span>
            </button>
            <button
              type="button"
              onClick={() => setLastSettled(null)}
              aria-label="Dismiss settled bill notice"
              className="p-1.5 rounded-lg text-emerald-800 hover:bg-emerald-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Priority Check Alert Strip */}
      {billRequestedTables.length > 0 && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50/70 p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center flex-shrink-0">
              <BellRing className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-semibold text-amber-950">
                {billRequestedTables.length === 1
                  ? `Table ${billRequestedTables[0].label} is waiting for settlement`
                  : `${billRequestedTables.length} tables waiting for settlement`}
              </p>
              <p className="text-xs text-amber-800">
                Click a table below to open the checkout drawer.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {billRequestedTables.map((t) => {
              const s = t.sessions[0];
              const summary = bill(s.orders, s.taxBps, 0);
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setBillingTableId(t.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white px-3 py-1.5 text-xs font-semibold shadow-xs transition-colors"
                >
                  <span>Table {t.label}</span>
                  <span className="opacity-90 tabular-nums">· {money(summary.total)}</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              );
            })}
          </div>
        </div>
      )}

      <fieldset disabled={busy} className="space-y-5 min-w-0">
        {/* Inline Non-blocking Table Setup & Default Tax Panel */}
        {setupOpen && (
          <div className="rounded-2xl border border-line bg-canvas/80 p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
            <form
              className="flex flex-wrap items-end gap-2.5"
              onSubmit={async (e) => {
                e.preventDefault();
                const form = e.currentTarget;
                const ok = await send({
                  action: "create",
                  label: new FormData(form).get("label"),
                });
                if (ok) form.reset();
              }}
            >
              <label className="flex-1 min-w-[160px] text-xs font-medium text-ink-muted">
                New table name
                <input
                  className="input mt-1"
                  name="label"
                  placeholder="e.g. Terrace 7"
                  required
                  maxLength={32}
                />
              </label>
              <button className="btn-primary text-xs sm:text-sm">
                <PlusCircle className="w-4 h-4" />
                <span>Add table</span>
              </button>
            </form>

            <form
              className="flex flex-wrap items-end gap-2.5"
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
              <label className="flex-1 min-w-[160px] text-xs font-medium text-ink-muted">
                Tax for new sessions (%)
                <input
                  className="input mt-1"
                  name="tax"
                  type="number"
                  min="0"
                  max="100"
                  step=".01"
                  required
                  defaultValue={restaurant.taxBps / 100}
                />
              </label>
              <button className="btn-secondary text-xs sm:text-sm">Save tax</button>
            </form>
          </div>
        )}

        {/* Filter Tabs & Search Toolbar */}
        {tables.length > 0 && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="ui-tabs max-w-full overflow-x-auto">
              {(
                [
                  { id: "all", label: "All", count: counts.all },
                  ...(counts.billRequested > 0
                    ? [{ id: "billRequested", label: "Bill Requested", count: counts.billRequested }]
                    : []),
                  { id: "occupied", label: "Occupied", count: counts.occupied },
                  { id: "vacant", label: "Vacant", count: counts.vacant },
                  ...(counts.inactive > 0
                    ? [{ id: "inactive", label: "Inactive", count: counts.inactive }]
                    : []),
                ] as { id: FilterTab; label: string; count: number }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`ui-tab whitespace-nowrap ${filter === tab.id ? "ui-tab-active" : ""}`}
                >
                  <span>{tab.label}</span>
                  <span className="text-[11px] px-1.5 py-0.5 rounded-md bg-canvas text-ink-muted tabular-nums">
                    {tab.count}
                  </span>
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-56 flex-shrink-0">
              <Search className="w-3.5 h-3.5 text-ink-soft absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Find table or code…"
                aria-label="Find table or seating code"
                className="input pl-8 py-2 text-xs"
              />
            </div>
          </div>
        )}

        {tables.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line-strong bg-canvas/50 p-10 text-center space-y-2">
            <p className="text-sm font-medium text-ink">No tables configured yet</p>
            <p className="text-xs text-ink-muted">
              Click &ldquo;Table setup and tax&rdquo; above to add your first table and permanent QR card.
            </p>
          </div>
        ) : visibleTables.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line-strong bg-canvas/50 p-8 text-center space-y-3">
            <p className="text-sm text-ink-muted">
              No tables match this filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setFilter("all");
                setSearch("");
              }}
              className="btn-outline text-xs px-3 py-1.5 min-h-[34px]"
            >
              Show all tables
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {visibleTables.map((t) => {
              const session = t.sessions[0];
              const summary = session ? bill(session.orders, session.taxBps, 0) : null;
              const itemCount = session
                ? session.orders.reduce(
                    (acc, o) => acc + o.lines.reduce((n, l) => n + l.quantity, 0),
                    0,
                  )
                : 0;
              const statusTone = !t.active
                ? "neutral"
                : session?.billRequested
                  ? "warning"
                  : session
                    ? "primary"
                    : "success";
              const statusLabel = !t.active
                ? "Inactive"
                : session?.billRequested
                  ? "Bill Requested"
                  : session
                    ? "Occupied"
                    : "Vacant";

              return (
                <article
                  key={t.id}
                  className={`rounded-2xl border p-4 flex flex-col justify-between gap-3.5 transition-all min-w-0 ${
                    session?.billRequested
                      ? "border-amber-300 bg-amber-50/40 shadow-xs"
                      : session
                        ? "border-primary/40 bg-surface shadow-xs"
                        : !t.active
                          ? "border-line bg-surface-muted/40 opacity-85"
                          : "border-line bg-surface hover:border-line-strong"
                  }`}
                >
                  <div className="space-y-3 min-w-0">
                    {/* Card Header */}
                    <header className="flex items-start justify-between gap-2 pb-3 border-b border-line">
                      <div className="min-w-0">
                        <h3 className="text-base font-display font-semibold text-ink truncate">
                          Table {t.label}
                        </h3>
                        {session ? (
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            <span className="text-xs text-ink-muted">
                              Seating code{" "}
                              <strong className="font-mono text-sm text-primary bg-primary-soft/70 px-2 py-0.5 rounded-md">
                                {session.joinCode}
                              </strong>
                            </span>
                            {session.joinCode && (
                              <button
                                type="button"
                                onClick={() => copyCode(session.id, session.joinCode!)}
                                title="Copy seating code"
                                aria-label={`Copy seating code for Table ${t.label}`}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[11px] text-ink-muted hover:text-ink hover:bg-canvas transition-colors"
                              >
                                {copiedId === session.id ? (
                                  <Check className="w-3 h-3 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </button>
                            )}
                          </div>
                        ) : (
                          <p className="text-xs text-ink-muted mt-1">
                            {t.active ? "Ready to seat guests" : "Deactivated from floor"}
                          </p>
                        )}
                      </div>

                      <Badge tone={statusTone} dot>
                        {statusLabel}
                      </Badge>
                    </header>

                    {/* Live Running Tab Metrics for Occupied Table */}
                    {session && summary && (
                      <div className="rounded-xl bg-canvas/80 border border-line px-3 py-2.5 flex items-center justify-between gap-2 text-xs">
                        <div className="space-y-0.5 min-w-0">
                          <p className="text-ink-muted truncate">
                            {session.orders.length === 0
                              ? "No orders placed yet"
                              : `${session.orders.length} order${session.orders.length === 1 ? "" : "s"} · ${itemCount} item${itemCount === 1 ? "" : "s"}`}
                          </p>
                          {session.openedAt && (
                            <p className="text-[11px] text-ink-soft inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              <span>Seated {formatIstTime(session.openedAt)}</span>
                            </p>
                          )}
                        </div>
                        <div className="text-right flex-shrink-0">
                          <span className="block text-[10px] uppercase tracking-wider text-ink-muted font-medium">
                            Est. total
                          </span>
                          <span className="text-sm font-display font-semibold text-ink tabular-nums">
                            {money(summary.total)}
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Primary Floor Actions */}
                    <div className="flex flex-wrap items-center gap-2">
                      {t.active && !session && (
                        <button
                          type="button"
                          onClick={() => void send({ action: "open", tableId: t.id })}
                          className="btn-primary text-xs px-3 py-2 min-h-[36px]"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>Open session</span>
                        </button>
                      )}

                      {session && (
                        <>
                          <Link
                            href={
                              "/menu/" +
                              restaurant.slug +
                              "?service=reception&table=" +
                              t.token
                            }
                            prefetch={false}
                            className="btn-primary text-xs px-3 py-2 min-h-[36px]"
                          >
                            New table order
                          </Link>
                          {!session.orders.length && (
                            <button
                              type="button"
                              onClick={() =>
                                void send({ action: "closeEmpty", sessionId: session.id })
                              }
                              className="btn-outline text-xs px-3 py-2 min-h-[36px]"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Close empty session</span>
                            </button>
                          )}
                        </>
                      )}

                      {session && session.orders.length > 0 && summary && (
                        <button
                          type="button"
                          onClick={() => setBillingTableId(t.id)}
                          className={`text-xs px-3 py-2 min-h-[36px] rounded-xl font-semibold inline-flex items-center gap-1.5 transition-all border ${
                            session.billRequested
                              ? "bg-amber-600 hover:bg-amber-700 text-white border-transparent shadow-xs"
                              : "bg-primary-soft hover:bg-primary/20 text-primary-active border-primary/25"
                          }`}
                        >
                          <Receipt className="w-3.5 h-3.5" />
                          <span>
                            Bill · {money(summary.total)}
                            {session.billRequested ? " · Requested" : ""}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Card Footer: QR Card & Edit Table */}
                  <footer className="pt-2.5 border-t border-line/70 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      {t.active && (
                        <Link
                          href={"/service/card/" + t.id}
                          prefetch={false}
                          className="inline-flex items-center gap-1.5 text-ink-muted hover:text-primary font-medium transition-colors"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                          <span>Print or download QR</span>
                        </Link>
                      )}
                      {!t.active && (
                        <span className="text-ink-soft">QR hidden while inactive</span>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      {t.active && session && vacantTables.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setTransferTableId(t.id);
                            setTargetTableId(vacantTables[0]?.id ?? "");
                          }}
                          className="inline-flex items-center gap-1 text-primary hover:bg-primary-soft/50 font-medium px-2 py-1 rounded-lg transition-colors"
                        >
                          <ArrowRightLeft className="w-3 h-3" />
                          <span>Move table</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setEditingTableId(t.id)}
                        className="inline-flex items-center gap-1 text-ink-muted hover:text-ink font-medium px-2 py-1 rounded-lg hover:bg-canvas transition-colors"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Edit table</span>
                      </button>
                    </div>
                  </footer>
                </article>
              );
            })}
          </div>
        )}
      </fieldset>

      {/* Slide-Over Settlement Drawer */}
      <Modal
        open={Boolean(billingTable && billingSession)}
        onClose={() => setBillingTableId(null)}
        variant="drawer"
        title={billingTable ? `Settle Table ${billingTable.label}` : "Settle bill"}
        subtitle={
          billingSession
            ? `Seating code ${billingSession.joinCode ?? "—"} · ${restaurant.name}`
            : undefined
        }
      >
        {billingTable && billingSession && (
          <BillingDrawerForm
            key={billingSession.id}
            restaurant={restaurant}
            tableLabel={billingTable.label}
            session={billingSession}
            busy={busy}
            send={send}
            onSettled={(settled) => {
              setBillingTableId(null);
              setLastSettled(settled);
            }}
          />
        )}
      </Modal>

      {/* Move Table Modal */}
      <Modal
        open={Boolean(transferTable && transferSession)}
        onClose={() => setTransferTableId(null)}
        title={transferTable ? `Move Table ${transferTable.label}` : "Move table"}
        subtitle="Transfer this active dining session and open kitchen tickets to a vacant table."
        maxWidthClass="max-w-md"
      >
        {transferTable && transferSession && (
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!targetTableId) return;
              const ok = await send({
                action: "transfer",
                sessionId: transferSession.id,
                targetTableId,
              });
              if (ok) setTransferTableId(null);
            }}
          >
            <label className="block text-xs font-medium text-ink-muted">
              Select destination vacant table
              <select
                className="input mt-1.5"
                value={targetTableId}
                onChange={(e) => setTargetTableId(e.target.value)}
                required
              >
                {vacantTables.map((vt) => (
                  <option key={vt.id} value={vt.id}>
                    Table {vt.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setTransferTableId(null)}
                className="btn-secondary flex-1 text-xs sm:text-sm"
              >
                Cancel
              </button>
              <button disabled={busy} className="btn-primary flex-1 text-xs sm:text-sm">
                <ArrowRightLeft className="w-4 h-4" />
                <span>Transfer table</span>
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Share Settled Bill Modal */}
      <Modal
        open={Boolean(lastSettled && shareSettledOpen)}
        onClose={() => setShareSettledOpen(false)}
        title={lastSettled ? `Share Table ${lastSettled.tableLabel} Bill` : "Share bill"}
        subtitle={
          lastSettled
            ? `${money(lastSettled.totalPaise)} paid via ${lastSettled.paymentMethod}`
            : undefined
        }
        maxWidthClass="max-w-md"
      >
        {lastSettled && (
          <BillShareActions
            payload={lastSettled}
            compact
          />
        )}
      </Modal>

      {/* Edit Table Modal */}
      <Modal
        open={Boolean(editingTable)}
        onClose={() => setEditingTableId(null)}
        title={editingTable ? `Edit Table ${editingTable.label}` : "Edit table"}
        subtitle="Rename this table or change its availability on the floor."
        maxWidthClass="max-w-md"
      >
        {editingTable && (
          <div className="space-y-4">
            <form
              className="space-y-3"
              onSubmit={async (e) => {
                e.preventDefault();
                const ok = await send({
                  action: "rename",
                  tableId: editingTable.id,
                  label: new FormData(e.currentTarget).get("label"),
                });
                if (ok) setEditingTableId(null);
              }}
            >
              <label className="block text-xs font-medium text-ink-muted">
                Table name
                <input
                  name="label"
                  className="input mt-1"
                  defaultValue={editingTable.label}
                  maxLength={32}
                  required
                />
              </label>
              <button disabled={busy} className="btn-primary w-full text-xs sm:text-sm">
                Save table name
              </button>
            </form>

            {editingTable.sessions.length === 0 ? (
              <div className="pt-3 border-t border-line">
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    const ok = await send({
                      action: editingTable.active ? "deactivate" : "activate",
                      tableId: editingTable.id,
                    });
                    if (ok) setEditingTableId(null);
                  }}
                  className="btn-outline w-full text-xs sm:text-sm"
                >
                  {editingTable.active ? "Deactivate table" : "Reactivate table"}
                </button>
              </div>
            ) : (
              <p className="text-xs text-ink-muted pt-2 border-t border-line">
                Close or settle the active dining session before deactivating this table.
              </p>
            )}
          </div>
        )}
      </Modal>
    </section>
  );
}

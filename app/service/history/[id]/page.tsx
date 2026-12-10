import { notFound } from "next/navigation";
import Link from "next/link";
import { Clock, FileText, Receipt } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { canServe, currentStaff } from "@/lib/staff";
import { bill, money } from "@/lib/bill";
import ServiceNav from "@/components/ServiceNav";
import { Badge } from "@/components/ui/Badge";

const SOURCE_LABELS: Record<string, string> = {
  guest: "QR menu",
  waiter: "Waiter",
  reception: "Reception",
};

function formatIstDateTime(date: Date) {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(date);
}

function formatIstTime(date: Date) {
  return new Intl.DateTimeFormat("en-IN", {
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(date);
}

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { id } = await params;
  const staff = await currentStaff();
  if (!staff || !canServe(staff, id, ["reception"])) notFound();
  const restaurant = await prisma.restaurant.findUnique({
    where: { id },
    select: { id: true, name: true, slug: true, isActive: true },
  });
  if (!restaurant) notFound();
  const page = Math.max(
    1,
    Math.min(100000, parseInt((await searchParams).page || "1") || 1),
  );
  const pageSize = 20;

  const [sessions, legacyOrders] = await Promise.all([
    prisma.diningSession.findMany({
      where: {
        table: { restaurantId: id },
        orders: { some: {} },
      },
      include: {
        table: { select: { label: true } },
        orders: {
          include: { lines: true },
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        },
      },
      orderBy: [{ openedAt: "desc" }, { id: "desc" }],
      take: pageSize + 1,
      skip: (page - 1) * pageSize,
    }),
    page === 1
      ? prisma.tableOrder.findMany({
          where: { restaurantId: id, sessionId: null },
          include: { lines: true },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: 30,
        })
      : Promise.resolve([]),
  ]);

  const visibleSessions = sessions.slice(0, pageSize);
  const hasNext = sessions.length > pageSize;

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <ServiceNav role={staff.role} restaurant={restaurant} />

      <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h1 className="text-2xl sm:text-3xl font-display font-semibold text-ink">
              Order history &amp; table bills
            </h1>
            <p className="text-xs sm:text-sm text-ink-muted mt-1">
              All orders placed during one table sitting are grouped together with a single consolidated invoice.
            </p>
          </div>
          <span className="text-xs text-ink-muted font-medium">Page {page}</span>
        </div>

        {visibleSessions.length === 0 && legacyOrders.length === 0 ? (
          <div className="card p-10 text-center text-sm text-ink-muted">
            No orders on this page.
          </div>
        ) : (
          <div className="space-y-4">
            {visibleSessions.map((s) => {
              const summary = bill(s.orders, s.taxBps, s.discountPaise);
              const activeCount = s.orders.filter((o) => o.status !== "Cancelled").length;
              const isPaid = s.paidPaise !== null;
              const isOpen = s.closedAt === null;
              const tableName = s.invoiceTable || s.table.label;

              return (
                <article
                  key={s.id}
                  className={`rounded-2xl border overflow-hidden shadow-xs bg-surface ${
                    isPaid
                      ? "border-line-strong"
                      : isOpen
                        ? "border-primary/45"
                        : "border-line"
                  }`}
                >
                  {/* Grouped Session Header */}
                  <header className="px-4 sm:px-5 py-3.5 bg-canvas/80 border-b border-line flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-display font-semibold text-ink text-base sm:text-lg">
                          Table {tableName}
                        </h2>
                        <span className="font-mono text-xs text-ink-muted bg-surface px-2 py-0.5 rounded-md border border-line">
                          #{s.id.slice(-6).toUpperCase()}
                        </span>
                        {isPaid ? (
                          <Badge tone="success" dot>
                            Paid · {s.paymentMethod || "Cash"} · {money(s.paidPaise!)}
                          </Badge>
                        ) : isOpen ? (
                          <Badge tone="primary" dot>
                            Open Tab · {money(summary.total)}
                          </Badge>
                        ) : (
                          <Badge tone="neutral">Closed · No charge</Badge>
                        )}
                      </div>

                      <p className="text-xs text-ink-muted flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          <span>
                            {formatIstDateTime(s.closedAt ?? s.openedAt)} IST
                          </span>
                        </span>
                        <span>·</span>
                        <span>
                          {s.orders.length} order{s.orders.length === 1 ? "" : "s"}
                          {activeCount < s.orders.length
                            ? ` (${s.orders.length - activeCount} cancelled)`
                            : ""}
                        </span>
                      </p>
                    </div>

                    {isPaid ? (
                      <Link
                        href={"/service/invoice/" + s.id}
                        className="btn-primary px-3.5 py-2 min-h-[38px] text-xs flex-shrink-0"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>View consolidated invoice</span>
                      </Link>
                    ) : isOpen ? (
                      <Link
                        href={"/service?restaurant=" + id + "#floor-tables"}
                        className="btn-outline px-3 py-1.5 min-h-[36px] text-xs flex-shrink-0"
                      >
                        <Receipt className="w-3.5 h-3.5 text-primary" />
                        <span>Settle on floor</span>
                      </Link>
                    ) : null}
                  </header>

                  {/* Individual Orders Grouped Under This Session */}
                  <div className="divide-y divide-line/60 px-4 sm:px-5">
                    {s.orders.map((o) => {
                      const orderTotal = bill([{ lines: o.lines }], 0, 0).total;
                      const isCancelled = o.status === "Cancelled";
                      return (
                        <div
                          key={o.id}
                          className={`py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                            isCancelled ? "opacity-65" : ""
                          }`}
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs font-semibold text-ink">
                                #{o.id.slice(-6).toUpperCase()}
                              </span>
                              <Badge
                                tone={
                                  o.status === "Served"
                                    ? "success"
                                    : isCancelled
                                      ? "danger"
                                      : "primary"
                                }
                              >
                                {o.status}
                              </Badge>
                              <Badge tone="neutral">
                                {SOURCE_LABELS[o.source] ?? o.source}
                              </Badge>
                              <span className="text-[11px] text-ink-muted">
                                {formatIstTime(o.createdAt)}
                              </span>
                            </div>
                            <p
                              className={`text-xs sm:text-sm text-ink ${
                                isCancelled ? "line-through text-ink-muted" : ""
                              }`}
                            >
                              {o.lines
                                .map((l) => l.quantity + " × " + l.dishName)
                                .join(", ")}
                            </p>
                          </div>

                          <span
                            className={`text-xs sm:text-sm font-semibold tabular-nums flex-shrink-0 ${
                              isCancelled ? "line-through text-ink-muted" : "text-ink"
                            }`}
                          >
                            {money(orderTotal)}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Consolidated Session Footer */}
                  {(isPaid || summary.subtotal > 0) && (
                    <footer className="px-4 sm:px-5 py-2.5 bg-surface-muted/50 border-t border-line flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span>Subtotal {money(summary.subtotal)}</span>
                        {s.discountPaise > 0 && (
                          <span className="text-emerald-700">
                            Discount -{money(s.discountPaise)}
                          </span>
                        )}
                        {s.taxBps > 0 && (
                          <span>
                            Tax ({s.taxBps / 100}%) +{money(summary.tax)}
                          </span>
                        )}
                      </div>
                      <strong className="text-ink font-semibold tabular-nums">
                        {isPaid
                          ? `Total paid: ${money(s.paidPaise!)}`
                          : `Est. total: ${money(summary.total)}`}
                      </strong>
                    </footer>
                  )}
                </article>
              );
            })}

            {legacyOrders.length > 0 && (
              <section className="space-y-3 pt-2">
                <h2 className="text-sm font-semibold text-ink-muted uppercase tracking-wider">
                  Earlier standalone tickets
                </h2>
                {legacyOrders.map((o) => (
                  <article
                    className="card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    key={o.id}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold text-ink text-sm">
                          Table {o.tableLabel} · #{o.id.slice(-6).toUpperCase()}
                        </h3>
                        <Badge tone={o.status === "Served" ? "success" : "neutral"}>
                          {o.status}
                        </Badge>
                        <Badge tone="neutral">{SOURCE_LABELS[o.source] ?? o.source}</Badge>
                      </div>
                      <p className="text-xs text-ink-muted">
                        {formatIstDateTime(o.createdAt)} IST ·{" "}
                        <strong className="text-ink font-semibold">
                          {money(bill([o], 0, 0).total)}
                        </strong>
                      </p>
                      <p className="text-xs text-ink">
                        {o.lines
                          .map((l) => l.quantity + " × " + l.dishName)
                          .join(", ")}
                      </p>
                    </div>
                  </article>
                ))}
              </section>
            )}
          </div>
        )}

        {(page > 1 || hasNext) && (
          <nav className="flex items-center justify-between pt-2">
            <div>
              {page > 1 && (
                <Link
                  href={"?page=" + (page - 1)}
                  className="btn-secondary text-xs px-4 py-2"
                >
                  Previous
                </Link>
              )}
            </div>
            <div>
              {hasNext && (
                <Link
                  href={"?page=" + (page + 1)}
                  className="btn-primary text-xs px-4 py-2"
                >
                  Next
                </Link>
              )}
            </div>
          </nav>
        )}
      </main>
    </div>
  );
}

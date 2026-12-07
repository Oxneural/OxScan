// app/menu/[slug]/page.tsx
import Link from "next/link";
import { FileText, Receipt, Star } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import { canServe, currentStaff } from "@/lib/staff";
import ScanVisit from "@/components/ScanVisit";
import LiveUpdates from "@/components/LiveUpdates";
import { DiningControls } from "@/components/DiningControls";
import GuestCancelOrderButton from "@/components/GuestCancelOrderButton";
import BillShareActions from "@/components/BillShareActions";
import { guestSession } from "@/lib/dining";
import { bill, money } from "@/lib/bill";
import { consolidateBillItems } from "@/lib/bill-share";
import { safeHttpUrl, signReceiptToken } from "@/lib/receipt";
import { Badge } from "@/components/ui/Badge";
import { cache } from "react";
import MenuClient from "./MenuClient";

const activeMenu = cache((slug: string) =>
  prisma.restaurant.findUnique({
    where: { slug, isActive: true },
    include: {
      categories: {
        include: {
          menuItems: {
            where: { archived: false, isAvailable: true },
            orderBy: [{ isFeatured: "desc" }, { name: "asc" }],
          },
        },
        orderBy: { sortOrder: "asc" },
      },
    },
  }),
);

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const restaurant = await activeMenu(slug);
  if (!restaurant) return { title: "Menu Not Found" };
  return {
    title: `${restaurant.name} — Menu`,
    description:
      restaurant.description || `View the full menu for ${restaurant.name}`,
  };
}

export default async function MenuPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ service?: string; table?: string }>;
}) {
  const { slug } = await params;

  const restaurant = await activeMenu(slug);

  if (!restaurant) notFound();

  const query = await searchParams;
  const table = query.table
    ? await prisma.diningTable.findFirst({
        where: { token: query.table, restaurantId: restaurant.id, active: true },
        select: {
          label: true,
          sessions: {
            where: { closedAt: null },
            take: 1,
            select: { id: true, codeDay: true },
          },
        },
      })
    : null;
  if (query.table && !table) notFound();
  const active = table?.sessions[0];
  const requestedSource =
    query.service === "waiter" || query.service === "reception"
      ? query.service
      : null;
  const source =
    active &&
    requestedSource &&
    canServe(await currentStaff(), restaurant.id, [requestedSource])
      ? requestedSource
      : "guest";
  const guestCookieSessionId = table ? await guestSession() : null;
  const joined =
    !!active && (source !== "guest" || guestCookieSessionId === active.id);
  const [session, recentClosedSession] = await Promise.all([
    joined && active
      ? prisma.diningSession.findUnique({
          where: { id: active.id, closedAt: null },
          include: {
            orders: { include: { lines: true }, orderBy: { createdAt: "asc" } },
          },
        })
      : null,
    !active && table && guestCookieSessionId
      ? prisma.diningSession.findFirst({
          where: {
            id: guestCookieSessionId,
            table: { restaurantId: restaurant.id },
            paidPaise: { not: null },
            closedAt: { gte: new Date(Date.now() - 6 * 60 * 60 * 1000) },
          },
          select: {
            id: true,
            paidPaise: true,
            paymentMethod: true,
            invoiceTable: true,
          },
        })
      : null,
  ]);

  const sessionSummary = session
    ? bill(session.orders, session.taxBps, session.discountPaise)
    : null;
  const billItems = session ? consolidateBillItems(session.orders) : [];
  const safeReviewUrl = safeHttpUrl(restaurant.googleReviewUrl);
  const recentReceiptPath = recentClosedSession
    ? `/bill/${recentClosedSession.id}?t=${signReceiptToken(recentClosedSession.id)}`
    : null;
  const needsCode = Boolean(table && active && source === "guest" && !session);
  const readyCount =
    session?.orders.filter((o) => o.status === "Ready").length ?? 0;
  const prepCount =
    session?.orders.filter((o) => o.status === "Preparing").length ?? 0;
  const receivedCount =
    session?.orders.filter((o) => o.status === "Received").length ?? 0;

  return (
    <>
      <ScanVisit slug={slug} reception={source !== "guest"} />
      {table && <LiveUpdates />}
      <section className="bg-surface border-b border-line shadow-2xs">
        <div className="max-w-[1200px] mx-auto px-4 py-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <strong className="font-display text-lg sm:text-xl font-semibold text-ink">
                {table ? "Table " + table.label : "Browse menu"}
              </strong>
              {!table && <Badge tone="neutral">View only</Badge>}
              {table && !active && <Badge tone="warning">Table closed</Badge>}
              {needsCode && (
                <Badge tone="warning" dot>
                  Code required
                </Badge>
              )}
              {table && active && session && (
                <Badge tone={readyCount > 0 ? "primary" : "success"} dot>
                  {source === "guest" ? "Joined" : `${source} order`}
                </Badge>
              )}
            </div>

            {!table && (
              <p className="text-xs sm:text-sm text-ink-muted">
                Scan the QR at your table to place an order.
              </p>
            )}
            {table && !active && (
              <p className="text-xs sm:text-sm text-ink-muted">
                Ask reception to open your table for ordering.
              </p>
            )}
          </div>

          {table && active && source === "guest" && (
            <DiningControls
              restaurantId={restaurant.id}
              token={query.table!}
              joined={!!session}
              requested={session?.billRequested ?? false}
              legacyCode={!active.codeDay}
            />
          )}

          {recentClosedSession && recentReceiptPath && (
            <div className="rounded-2xl border border-emerald-300 bg-emerald-50/70 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <p className="text-sm font-semibold text-emerald-950">
                  Your Table {recentClosedSession.invoiceTable || table?.label} bill is settled ·{" "}
                  {money(recentClosedSession.paidPaise ?? 0)} ({recentClosedSession.paymentMethod})
                </p>
                <p className="text-xs text-emerald-800">
                  Open your digital receipt to print, save PNG, or share on WhatsApp.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={recentReceiptPath}
                  className="btn-primary px-3.5 py-2 min-h-[36px] text-xs"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>View digital receipt</span>
                </Link>
                {safeReviewUrl && (
                  <a
                    href={safeReviewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white px-3.5 py-2 min-h-[36px] text-xs font-semibold shadow-xs transition-colors"
                  >
                    <Star className="w-3.5 h-3.5 fill-current" />
                    <span>Review on Google</span>
                  </a>
                )}
              </div>
            </div>
          )}

          {session && session.billRequested && sessionSummary && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50/60 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-amber-700" />
                  <h2 className="text-sm sm:text-base font-display font-semibold text-amber-950">
                    Your Table Bill Summary
                  </h2>
                </div>
                <Badge tone="warning" dot>
                  Awaiting payment settlement
                </Badge>
              </div>

              {billItems.length > 0 && (
                <div className="rounded-xl bg-surface border border-line divide-y divide-line/60 px-3.5">
                  {billItems.map((item) => (
                    <div
                      key={`${item.dishName}-${item.unitPaise}`}
                      className="py-2 flex items-center justify-between gap-3 text-xs sm:text-sm"
                    >
                      <span className="text-ink font-medium min-w-0 truncate">
                        {item.dishName}{" "}
                        <span className="text-ink-muted font-normal">
                          × {item.quantity}
                        </span>
                      </span>
                      <span className="font-semibold text-ink tabular-nums">
                        {money(item.totalPaise)}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="rounded-xl bg-surface/90 border border-line p-3 space-y-1 text-xs sm:text-sm">
                <div className="flex justify-between text-ink-muted">
                  <span>Subtotal</span>
                  <span className="tabular-nums">{money(sessionSummary.subtotal)}</span>
                </div>
                {session.discountPaise > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Discount</span>
                    <span className="tabular-nums">-{money(session.discountPaise)}</span>
                  </div>
                )}
                {session.taxBps > 0 && (
                  <div className="flex justify-between text-ink-muted">
                    <span>Tax ({session.taxBps / 100}%)</span>
                    <span className="tabular-nums">{money(sessionSummary.tax)}</span>
                  </div>
                )}
                <div className="pt-1.5 mt-1 border-t border-line flex justify-between font-display font-semibold text-base text-ink">
                  <span>Estimated Total</span>
                  <span className="text-primary tabular-nums">
                    {money(sessionSummary.total)}
                  </span>
                </div>
              </div>

              {billItems.length > 0 && (
                <BillShareActions
                  compact
                  showGoogleReview={Boolean(safeReviewUrl)}
                  payload={{
                    restaurantName: restaurant.name,
                    address: restaurant.address,
                    phone: restaurant.phone,
                    invoiceId: session.id,
                    tableLabel: table?.label ?? "",
                    dateLabel: `${new Intl.DateTimeFormat("en-IN", {
                      dateStyle: "medium",
                      timeStyle: "short",
                      timeZone: "Asia/Kolkata",
                    }).format(session.openedAt)} IST`,
                    items: billItems,
                    subtotalPaise: sessionSummary.subtotal,
                    discountPaise: session.discountPaise,
                    taxBps: session.taxBps,
                    taxPaise: sessionSummary.tax,
                    totalPaise: sessionSummary.total,
                    paid: false,
                    googleReviewUrl: safeReviewUrl,
                  }}
                />
              )}
            </div>
          )}

          {session && (
            <details className="rounded-2xl border border-line bg-canvas/80 px-3.5 py-3">
              <summary className="cursor-pointer list-none flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-semibold text-ink">
                <span>
                  Table orders ·{" "}
                  {money(bill(session.orders, session.taxBps, session.discountPaise).total)}
                </span>
                <span className="flex flex-wrap items-center gap-1.5">
                  {readyCount > 0 && (
                    <Badge tone="success" dot>
                      {readyCount} ready to serve
                    </Badge>
                  )}
                  {prepCount > 0 && (
                    <Badge tone="warning" dot>
                      {prepCount} preparing
                    </Badge>
                  )}
                  {receivedCount > 0 && (
                    <Badge tone="info" dot>
                      {receivedCount} received
                    </Badge>
                  )}
                  {session.orders.length > 0 && (
                    <span className="text-[11px] text-primary font-medium underline underline-offset-2">
                      View status
                    </span>
                  )}
                </span>
              </summary>
              <div className="mt-3 pt-3 border-t border-line space-y-2.5">
                {session.orders.length === 0 && (
                  <p className="text-xs text-ink-muted">
                    Your first order will appear here with live kitchen progress.
                  </p>
                )}
                {session.orders.map((o) => {
                  const stageIndex = ["Received", "Preparing", "Ready", "Served"].indexOf(
                    o.status,
                  );
                  return (
                    <div
                      key={o.id}
                      className={`rounded-xl bg-surface border border-line px-3.5 py-2.5 text-xs space-y-2 ${
                        o.status === "Cancelled" ? "opacity-70" : ""
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <strong className="font-semibold text-ink">
                          #{o.id.slice(-6).toUpperCase()} · {o.status}
                        </strong>
                        {o.status === "Received" && (
                          <GuestCancelOrderButton
                            orderId={o.id}
                            restaurantId={restaurant.id}
                          />
                        )}
                      </div>

                      {o.status !== "Cancelled" && stageIndex >= 0 && (
                        <div className="grid grid-cols-4 gap-1" aria-hidden="true">
                          {["Received", "Preparing", "Ready", "Served"].map((step, idx) => (
                            <div key={step} className="space-y-1">
                              <div
                                className={`h-1 rounded-full ${
                                  idx <= stageIndex ? "bg-primary" : "bg-line"
                                }`}
                              />
                              <span
                                className={`block text-[10px] truncate ${
                                  idx === stageIndex
                                    ? "font-semibold text-primary"
                                    : "text-ink-soft"
                                }`}
                              >
                                {step}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      <p
                        className={`text-ink-muted ${
                          o.status === "Cancelled" ? "line-through" : ""
                        }`}
                      >
                        {o.lines
                          .map((l) => l.quantity + " × " + l.dishName)
                          .join(", ")}
                      </p>
                    </div>
                  );
                })}
              </div>
            </details>
          )}
        </div>
      </section>

      <MenuClient
        key={session?.id ?? "browse"}
        restaurant={restaurant}
        source={source}
        needsCode={needsCode}
        seating={session && table ? { id: session.id, label: table.label } : null}
      />
    </>
  );
}

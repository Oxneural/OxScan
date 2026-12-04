// app/menu/[slug]/page.tsx
import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import { canServe, currentStaff } from "@/lib/staff";
import ScanVisit from "@/components/ScanVisit";
import LiveUpdates from "@/components/LiveUpdates";
import { DiningControls } from "@/components/DiningControls";
import { guestSession } from "@/lib/dining";
import { bill, money } from "@/lib/bill";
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
  const joined =
    !!active && (source !== "guest" || (await guestSession()) === active.id);
  const session =
    joined && active
      ? await prisma.diningSession.findUnique({
          where: { id: active.id, closedAt: null },
          include: {
            orders: { include: { lines: true }, orderBy: { createdAt: "asc" } },
          },
        })
      : null;

  return (
    <>
      <ScanVisit slug={slug} reception={source !== "guest"} />
      {table && <LiveUpdates />}
      <section className="bg-surface border-b border-line shadow-2xs">
        <div className="max-w-[1200px] mx-auto px-4 py-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 min-w-0">
              <strong className="font-display text-lg sm:text-xl font-semibold text-ink">
                {table ? "Table " + table.label : "Browse menu"}
              </strong>
              {!table && (
                <Badge tone="neutral">View only</Badge>
              )}
              {table && !active && (
                <Badge tone="warning">Table closed</Badge>
              )}
              {table && active && session && (
                <Badge tone="success" dot>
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

          {session && (
            <details className="rounded-xl border border-line bg-canvas/80 px-3.5 py-2.5">
              <summary className="cursor-pointer text-xs sm:text-sm font-semibold text-ink">
                Table orders ·{" "}
                {money(bill(session.orders, session.taxBps, session.discountPaise).total)}
              </summary>
              <div className="mt-2.5 pt-2.5 border-t border-line space-y-2">
                {session.orders.length === 0 && (
                  <p className="text-xs text-ink-muted">
                    Your first order will appear here.
                  </p>
                )}
                {session.orders.map((o) => (
                  <div
                    key={o.id}
                    className="rounded-lg bg-surface border border-line px-3 py-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <strong className="font-semibold text-ink">
                        #{o.id.slice(-6).toUpperCase()} · {o.status}
                      </strong>
                    </div>
                    <p className="text-ink-muted mt-1">
                      {o.lines
                        .map((l) => l.quantity + " × " + l.dishName)
                        .join(", ")}
                    </p>
                  </div>
                ))}
              </div>
            </details>
          )}
        </div>
      </section>

      <MenuClient
        key={session?.id ?? "browse"}
        restaurant={restaurant}
        source={source}
        seating={session && table ? { id: session.id, label: table.label } : null}
      />
    </>
  );
}

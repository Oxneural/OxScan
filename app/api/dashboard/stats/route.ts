// app/api/dashboard/stats/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAdminSession } from "@/lib/staff";

const IST_OFFSET_MS = 330 * 60_000;

function istDateKey(date: Date): string {
  return new Date(date.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

function istHour(date: Date): number {
  return new Date(date.getTime() + IST_OFFSET_MS).getUTCHours();
}

export async function GET(request: NextRequest) {
  const session = await getAdminSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const rawRestaurantId = searchParams.get("restaurantId") || "";
  const restaurantId = rawRestaurantId && rawRestaurantId !== "all" ? rawRestaurantId : null;
  const rawDays = parseInt(searchParams.get("days") || "30", 10);
  const days = [7, 30, 90].includes(rawDays) ? rawDays : 30;

  const now = new Date();
  const todayKey = istDateKey(now);
  const todayStart = new Date(Date.parse(todayKey + "T00:00:00Z") - IST_OFFSET_MS);
  const weekStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const monthStart = new Date(
    Date.parse(todayKey.slice(0, 7) + "-01T00:00:00Z") - IST_OFFSET_MS,
  );
  const periodStart = new Date(
    todayStart.getTime() - (days - 1) * 24 * 60 * 60 * 1000,
  );
  const scanFetchStart = new Date(Math.min(+periodStart, +monthStart, +weekStart));

  const scanScope = restaurantId ? { restaurantId } : {};
  const orderScope = restaurantId ? { restaurantId } : {};
  const sessionScope = restaurantId ? { table: { restaurantId } } : {};

  const restaurants = await prisma.restaurant.findMany({
    select: {
      id: true,
      name: true,
      slug: true,
      isActive: true,
      _count: { select: { scanLogs: true } },
    },
    orderBy: { name: "asc" },
  });

  const scopedRestaurants = restaurants.filter((restaurant) =>
    !restaurantId || restaurant.id === restaurantId,
  );
  const totalScans = scopedRestaurants.reduce((sum, restaurant) => sum + restaurant._count.scanLogs, 0);

  const [recentScans, periodAndMonthScans, activeStaffCount] = await Promise.all([
    prisma.scanLog.findMany({
      where: scanScope,
      take: 15,
      orderBy: { scannedAt: "desc" },
      select: {
        id: true,
        scannedAt: true,
        deviceType: true,
        browser: true,
        country: true,
        city: true,
        restaurant: { select: { name: true, slug: true } },
      },
    }),
    prisma.scanLog.findMany({
      where: { ...scanScope, scannedAt: { gte: scanFetchStart } },
      select: {
        scannedAt: true,
        deviceType: true,
        browser: true,
        country: true,
        restaurantId: true,
      },
    }),
    prisma.user.count({
      where: {
        isActive: true,
        role: { in: ["reception", "kitchen", "waiter"] },
        ...(restaurantId ? { restaurantId } : {}),
      },
    }),
  ]);

  const [activeTables, categoriesWithCounts, allTimePaidAgg] = await Promise.all([
    prisma.diningTable.findMany({
      where: { active: true, ...(restaurantId ? { restaurantId } : {}) },
      select: {
        id: true,
        restaurantId: true,
        sessions: {
          where: { closedAt: null },
          select: { id: true, billRequested: true },
        },
      },
    }),
    prisma.category.findMany({
      where: restaurantId ? { restaurantId } : {},
      select: {
        restaurantId: true,
        _count: { select: { menuItems: { where: { archived: false } } } },
      },
    }),
    prisma.diningSession.aggregate({
      where: { ...sessionScope, paidPaise: { not: null } },
      _sum: { paidPaise: true },
      _count: { _all: true },
    }),
  ]);

  const [periodPaidSessions, openOrdersCount, periodOrders] = await Promise.all([
    prisma.diningSession.findMany({
      where: {
        ...sessionScope,
        paidPaise: { not: null },
        closedAt: { gte: periodStart },
      },
      select: {
        paidPaise: true,
        paymentMethod: true,
        closedAt: true,
        table: { select: { restaurantId: true } },
      },
    }),
    prisma.tableOrder.count({
      where: {
        ...orderScope,
        status: { notIn: ["Served", "Cancelled"] },
        OR: [{ sessionId: null }, { session: { closedAt: null } }],
      },
    }),
    prisma.tableOrder.findMany({
      where: { ...orderScope, createdAt: { gte: periodStart }, status: { not: "Cancelled" } },
      select: {
        restaurantId: true,
        source: true,
        createdAt: true,
        lines: { select: { dishName: true, unitPaise: true, quantity: true } },
      },
    }),
  ]);

  const recentOrders = await prisma.tableOrder.findMany({
    where: orderScope,
    take: 15,
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      tableLabel: true,
      source: true,
      status: true,
      createdAt: true,
      restaurant: { select: { name: true, slug: true } },
      lines: { select: { unitPaise: true, quantity: true } },
    },
  });

  // Aggregate scans
  const dailyMap = new Map<string, { scans: number; revenuePaise: number; orders: number }>();
  for (let i = days - 1; i >= 0; i--) {
    const key = istDateKey(new Date(now.getTime() - i * 24 * 60 * 60 * 1000));
    dailyMap.set(key, { scans: 0, revenuePaise: 0, orders: 0 });
  }
  const hourlyBuckets = Array.from({ length: 24 }, (_, hour) => ({
    hour,
    label: `${String(hour).padStart(2, "0")}:00`,
    orders: 0,
    scans: 0,
  }));

  let dailyScans = 0;
  let weeklyScans = 0;
  let monthlyScans = 0;
  let periodScansCount = 0;
  const deviceMap = new Map<string, number>();
  const browserMap = new Map<string, number>();
  const countryMap = new Map<string, number>();
  const scanCountMap = new Map<string, number>();

  for (const scan of periodAndMonthScans) {
    if (scan.scannedAt >= todayStart) dailyScans += 1;
    if (scan.scannedAt >= weekStart) weeklyScans += 1;
    if (scan.scannedAt >= monthStart) monthlyScans += 1;
    if (scan.scannedAt >= periodStart) {
      periodScansCount += 1;
      const key = istDateKey(scan.scannedAt);
      const bucket = dailyMap.get(key);
      if (bucket) bucket.scans += 1;
      hourlyBuckets[istHour(scan.scannedAt)].scans += 1;

      const device = scan.deviceType || "unknown";
      deviceMap.set(device, (deviceMap.get(device) ?? 0) + 1);
      const browser = scan.browser || "unknown";
      browserMap.set(browser, (browserMap.get(browser) ?? 0) + 1);
      const country = scan.country || "unknown";
      countryMap.set(country, (countryMap.get(country) ?? 0) + 1);
      scanCountMap.set(scan.restaurantId, (scanCountMap.get(scan.restaurantId) ?? 0) + 1);
    }
  }

  // Aggregate paid sessions & revenue
  let periodRevenuePaise = 0;
  let todayRevenuePaise = 0;
  const paymentMap = new Map<string, { count: number; revenuePaise: number }>([
    ["Cash", { count: 0, revenuePaise: 0 }],
    ["UPI", { count: 0, revenuePaise: 0 }],
    ["Card", { count: 0, revenuePaise: 0 }],
  ]);
  const revenueByRestaurant = new Map<string, number>();

  for (const s of periodPaidSessions) {
    const paise = s.paidPaise ?? 0;
    periodRevenuePaise += paise;
    revenueByRestaurant.set(
      s.table.restaurantId,
      (revenueByRestaurant.get(s.table.restaurantId) ?? 0) + paise,
    );
    if (s.closedAt) {
      const key = istDateKey(s.closedAt);
      if (key === todayKey) todayRevenuePaise += paise;
      const bucket = dailyMap.get(key);
      if (bucket) bucket.revenuePaise += paise;
    }
    const method = s.paymentMethod && paymentMap.has(s.paymentMethod) ? s.paymentMethod : "Cash";
    const entry = paymentMap.get(method)!;
    entry.count += 1;
    entry.revenuePaise += paise;
  }

  // Aggregate orders & dishes
  const sourceMap = new Map<string, number>([
    ["guest", 0],
    ["reception", 0],
    ["waiter", 0],
  ]);
  const dishMap = new Map<string, { quantity: number; revenuePaise: number }>();
  const orderCountMap = new Map<string, number>();
  let todayOrdersCount = 0;

  for (const order of periodOrders) {
    const key = istDateKey(order.createdAt);
    if (key === todayKey) todayOrdersCount += 1;
    const bucket = dailyMap.get(key);
    if (bucket) bucket.orders += 1;
    hourlyBuckets[istHour(order.createdAt)].orders += 1;

    orderCountMap.set(order.restaurantId, (orderCountMap.get(order.restaurantId) ?? 0) + 1);
    sourceMap.set(order.source, (sourceMap.get(order.source) ?? 0) + 1);
    for (const line of order.lines) {
      const prev = dishMap.get(line.dishName) ?? { quantity: 0, revenuePaise: 0 };
      prev.quantity += line.quantity;
      prev.revenuePaise += line.unitPaise * line.quantity;
      dishMap.set(line.dishName, prev);
    }
  }

  // Aggregate tables & menu items per restaurant
  const tableCountMap = new Map<string, number>();
  const occupiedCountMap = new Map<string, number>();
  let activeSessionsCount = 0;
  let billRequestedCount = 0;

  for (const t of activeTables) {
    tableCountMap.set(t.restaurantId, (tableCountMap.get(t.restaurantId) ?? 0) + 1);
    if (t.sessions.length > 0) {
      occupiedCountMap.set(t.restaurantId, (occupiedCountMap.get(t.restaurantId) ?? 0) + 1);
      activeSessionsCount += t.sessions.length;
      billRequestedCount += t.sessions.filter((s) => s.billRequested).length;
    }
  }

  const menuCountMap = new Map<string, number>();
  for (const cat of categoriesWithCounts) {
    menuCountMap.set(
      cat.restaurantId,
      (menuCountMap.get(cat.restaurantId) ?? 0) + cat._count.menuItems,
    );
  }

  const dailyTrend = Array.from(dailyMap.entries()).map(([date, val]) => ({
    date,
    scans: val.scans,
  }));

  const dailyRevenueTrend = Array.from(dailyMap.entries()).map(([date, val]) => ({
    date,
    scans: val.scans,
    orders: val.orders,
    revenueRupees: Math.round(val.revenuePaise / 100),
  }));

  const topDishes = Array.from(dishMap.entries())
    .map(([dishName, val]) => ({
      dishName,
      quantity: val.quantity,
      revenueRupees: Math.round(val.revenuePaise / 100),
    }))
    .sort((a, b) => b.quantity - a.quantity || b.revenueRupees - a.revenueRupees)
    .slice(0, 12);

  const restaurantSummary = restaurants
    .filter((r) => !restaurantId || r.id === restaurantId)
    .map((r) => ({
      id: r.id,
      name: r.name,
      slug: r.slug,
      isActive: r.isActive,
      tablesCount: tableCountMap.get(r.id) ?? 0,
      occupiedTablesCount: occupiedCountMap.get(r.id) ?? 0,
      menuItemsCount: menuCountMap.get(r.id) ?? 0,
      ordersCount: orderCountMap.get(r.id) ?? 0,
      revenueRupees: Math.round((revenueByRestaurant.get(r.id) ?? 0) / 100),
      scansCount: scanCountMap.get(r.id) ?? 0,
    }))
    .sort((a, b) => b.revenueRupees - a.revenueRupees || b.ordersCount - a.ordersCount || b.scansCount - a.scansCount);

  const topRestaurants = [...restaurants]
    .filter((r) => !restaurantId || r.id === restaurantId)
    .sort((a, b) => b._count.scanLogs - a._count.scanLogs)
    .slice(0, 5)
    .map((r) => ({
      id: r.id,
      name: r.name,
      slug: r.slug,
      scans: r._count.scanLogs,
    }));

  const paidSessionsCount = periodPaidSessions.length;
  const avgBillPaise = paidSessionsCount > 0 ? Math.round(periodRevenuePaise / paidSessionsCount) : 0;

  return NextResponse.json({
    days,
    restaurants: restaurants.map(({ id, name, slug, isActive }) => ({ id, name, slug, isActive })),
    stats: {
      totalRestaurants: restaurants.length,
      activeRestaurants: restaurants.filter((r) => r.isActive).length,
      totalScans,
      dailyScans,
      weeklyScans,
      monthlyScans,
    },
    dining: {
      totalRevenuePaise: allTimePaidAgg._sum.paidPaise ?? 0,
      allTimePaidCount: allTimePaidAgg._count._all,
      periodRevenuePaise,
      todayRevenuePaise,
      paidSessionsCount,
      avgBillPaise,
      activeSessionsCount,
      billRequestedCount,
      totalTablesCount: activeTables.length,
      openOrdersCount,
      periodOrdersCount: periodOrders.length,
      todayOrdersCount,
      periodScansCount,
      activeStaffCount,
    },
    recentScans,
    recentOrders: recentOrders.map((o) => ({
      id: o.id,
      tableLabel: o.tableLabel,
      source: o.source,
      status: o.status,
      createdAt: o.createdAt,
      restaurantName: o.restaurant.name,
      restaurantSlug: o.restaurant.slug,
      totalPaise: o.lines.reduce((sum, l) => sum + l.unitPaise * l.quantity, 0),
      itemsCount: o.lines.reduce((sum, l) => sum + l.quantity, 0),
    })),
    restaurantSummary,
    charts: {
      dailyTrend,
      deviceBreakdown: Array.from(deviceMap.entries()).map(([name, value]) => ({ name, value })),
      browserBreakdown: Array.from(browserMap.entries()).map(([name, value]) => ({ name, value })),
      countryBreakdown: Array.from(countryMap.entries())
        .map(([name, value]) => ({ name, value }))
        .sort((a, b) => b.value - a.value),
      topRestaurants,
    },
    diningCharts: {
      dailyRevenueTrend,
      paymentMethods: Array.from(paymentMap.entries()).map(([name, val]) => ({
        name,
        count: val.count,
        revenueRupees: Math.round(val.revenuePaise / 100),
      })),
      orderSources: Array.from(sourceMap.entries()).map(([name, count]) => ({
        name,
        count,
      })),
      hourlyActivity: hourlyBuckets,
      topDishes,
    },
  });
}

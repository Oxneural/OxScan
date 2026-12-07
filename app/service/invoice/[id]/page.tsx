import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { canServe, currentStaff } from "@/lib/staff";
import { bill } from "@/lib/bill";
import { signReceiptToken } from "@/lib/receipt";
import InvoiceView from "@/components/InvoiceView";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const s = await prisma.diningSession.findUnique({
    where: { id: (await params).id },
    include: {
      table: {
        include: {
          restaurant: {
            select: {
              address: true,
              phone: true,
              logoUrl: true,
              googleReviewUrl: true,
            },
          },
        },
      },
      orders: {
        where: { status: { not: "Cancelled" } },
        include: { lines: true },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (
    !s ||
    s.paidPaise === null ||
    !canServe(await currentStaff(), s.table.restaurantId, ["reception"])
  )
    notFound();

  const summary = bill(s.orders, s.taxBps, s.discountPaise);
  const receiptToken = signReceiptToken(s.id);

  return (
    <div className="min-h-screen bg-canvas text-ink py-6 px-4">
      <div className="max-w-2xl mx-auto mb-4 no-print flex flex-wrap items-center justify-between gap-2">
        <Link
          href={"/service/history/" + s.table.restaurantId}
          className="btn-outline px-3 py-1.5 min-h-[36px] text-xs"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to history</span>
        </Link>
        <Link
          href={"/service?restaurant=" + s.table.restaurantId}
          className="text-xs font-medium text-primary hover:underline"
        >
          Go to floor &amp; tables
        </Link>
      </div>

      <InvoiceView
        invoiceId={s.id}
        restaurantName={s.invoiceRestaurant || "Restaurant"}
        address={s.table.restaurant.address}
        phone={s.table.restaurant.phone}
        logoUrl={s.table.restaurant.logoUrl}
        googleReviewUrl={s.table.restaurant.googleReviewUrl}
        tableLabel={s.invoiceTable || s.table.label}
        closedAtIso={(s.closedAt ?? new Date()).toISOString()}
        orders={s.orders}
        taxBps={s.taxBps}
        discountPaise={s.discountPaise}
        subtotalPaise={summary.subtotal}
        taxPaise={summary.tax}
        paidPaise={s.paidPaise}
        paymentMethod={s.paymentMethod || "Cash"}
        receiptPath={`/bill/${s.id}?t=${receiptToken}`}
      />
    </div>
  );
}

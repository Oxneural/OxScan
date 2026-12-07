import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { bill } from "@/lib/bill";
import { guestSession } from "@/lib/dining";
import { signReceiptToken, verifyReceiptToken } from "@/lib/receipt";
import InvoiceView from "@/components/InvoiceView";

export default async function PublicBillPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ t?: string }>;
}) {
  const { id } = await params;
  const { t } = await searchParams;
  const guestSid = await guestSession();
  const allowed = verifyReceiptToken(id, t) || guestSid === id;
  if (!allowed) notFound();

  const s = await prisma.diningSession.findUnique({
    where: { id },
    include: {
      table: {
        include: {
          restaurant: {
            select: {
              slug: true,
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

  if (!s || s.paidPaise === null) notFound();
  const summary = bill(s.orders, s.taxBps, s.discountPaise);
  const token = signReceiptToken(s.id);

  return (
    <div className="min-h-screen bg-canvas text-ink py-6 px-4">
      <div className="max-w-2xl mx-auto mb-4 no-print flex items-center justify-between gap-2">
        <Link
          href={`/menu/${s.table.restaurant.slug}`}
          className="btn-outline px-3 py-1.5 min-h-[36px] text-xs"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>View menu</span>
        </Link>
        <span className="text-xs text-ink-muted">Verified digital receipt</span>
      </div>

      <InvoiceView
        isGuestView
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
        receiptPath={`/bill/${s.id}?t=${token}`}
      />
    </div>
  );
}

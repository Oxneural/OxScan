import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { canServe, currentStaff } from "@/lib/staff";
import { bill, money } from "@/lib/bill";
import PrintButton from "@/components/PrintButton";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const s = await prisma.diningSession.findUnique({
    where: { id: (await params).id },
    include: {
      table: true,
      orders: { include: { lines: true }, orderBy: { createdAt: "asc" } },
    },
  });
  if (
    !s ||
    s.paidPaise === null ||
    !canServe(await currentStaff(), s.table.restaurantId, ["reception"])
  )
    notFound();
  const summary = bill(s.orders, s.taxBps, s.discountPaise);

  return (
    <div className="min-h-screen bg-canvas text-ink py-6 px-4">
      <div className="max-w-2xl mx-auto mb-4 no-print flex items-center justify-between">
        <Link
          href={"/service/history/" + s.table.restaurantId}
          className="btn-outline px-3 py-1.5 min-h-[36px] text-xs"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to history</span>
        </Link>
      </div>

      <main className="print-sheet card p-6 sm:p-10 shadow-sm">
        <header className="pb-4 border-b border-line flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-display font-semibold text-ink">
              {s.invoiceRestaurant}
            </h1>
            <h2 className="text-sm font-semibold uppercase tracking-wider text-primary mt-1">
              Paid invoice
            </h2>
          </div>
          <div className="text-left sm:text-right text-xs text-ink-muted">
            <p className="font-mono font-semibold text-ink">
              {s.id.toUpperCase()} · Table {s.invoiceTable}
            </p>
            <p className="mt-0.5">{s.closedAt?.toLocaleString("en-IN")}</p>
          </div>
        </header>

        <div className="ui-table-wrap my-5">
          <table className="ui-table">
            <thead>
              <tr>
                <th className="ui-th">Dish</th>
                <th className="ui-th text-right">Qty</th>
                <th className="ui-th text-right">Unit</th>
                <th className="ui-th text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {s.orders.flatMap((o) =>
                o.lines.map((l) => (
                  <tr key={l.id}>
                    <td className="ui-td font-medium">{l.dishName}</td>
                    <td className="ui-td text-right tabular-nums">{l.quantity}</td>
                    <td className="ui-td text-right tabular-nums">
                      {money(l.unitPaise)}
                    </td>
                    <td className="ui-td text-right font-semibold tabular-nums">
                      {money(l.quantity * l.unitPaise)}
                    </td>
                  </tr>
                )),
              )}
            </tbody>
          </table>
        </div>

        <div className="space-y-1.5 text-sm border-t border-line pt-4">
          <div className="flex justify-between text-ink-muted">
            <span>Subtotal</span>
            <span className="tabular-nums">{money(summary.subtotal)}</span>
          </div>
          <div className="flex justify-between text-ink-muted">
            <span>Discount</span>
            <span className="tabular-nums">{money(s.discountPaise)}</span>
          </div>
          <div className="flex justify-between text-ink-muted">
            <span>Tax ({s.taxBps / 100}%)</span>
            <span className="tabular-nums">{money(summary.tax)}</span>
          </div>
          <div className="flex justify-between items-baseline pt-3 border-t border-line mt-2">
            <h3 className="text-base sm:text-lg font-display font-semibold text-ink">
              Paid by {s.paymentMethod} · {money(s.paidPaise)}
            </h3>
          </div>
        </div>

        <div className="mt-6 no-print">
          <PrintButton />
        </div>
      </main>
    </div>
  );
}

import { notFound } from "next/navigation";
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
    <main className="print-sheet">
      <h1>{s.invoiceRestaurant}</h1>
      <h2>Paid invoice</h2>
      <p>
        {s.id.toUpperCase()} · Table {s.invoiceTable}
      </p>
      <p>{s.closedAt?.toLocaleString("en-IN")}</p>
      <table>
        <thead>
          <tr>
            <th>Dish</th>
            <th>Qty</th>
            <th>Unit</th>
            <th>Amount</th>
          </tr>
        </thead>
        <tbody>
          {s.orders.flatMap((o) =>
            o.lines.map((l) => (
              <tr key={l.id}>
                <td>{l.dishName}</td>
                <td>{l.quantity}</td>
                <td>{money(l.unitPaise)}</td>
                <td>{money(l.quantity * l.unitPaise)}</td>
              </tr>
            )),
          )}
        </tbody>
      </table>
      <p>Subtotal {money(summary.subtotal)}</p>
      <p>Discount {money(s.discountPaise)}</p>
      <p>
        Tax ({s.taxBps / 100}%) {money(summary.tax)}
      </p>
      <h3>
        Paid by {s.paymentMethod} · {money(s.paidPaise)}
      </h3>
      <PrintButton />
    </main>
  );
}

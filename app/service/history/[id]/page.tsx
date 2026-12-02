import { notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { canServe, currentStaff } from "@/lib/staff";
import { bill, money } from "@/lib/bill";
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { id } = await params;
  if (!canServe(await currentStaff(), id, ["reception"])) notFound();
  const page = Math.max(
    1,
    Math.min(100000, parseInt((await searchParams).page || "1") || 1),
  );
  const rows = await prisma.tableOrder.findMany({
    where: { restaurantId: id },
    include: { lines: true, session: { select: { paidPaise: true } } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 31,
    skip: (page - 1) * 30,
  });
  return (
    <main className="service-shell">
      <Link href={"/service?restaurant=" + id}>Back to service</Link>
      <h1>Order history</h1>
      {rows.length === 0 && <p>No orders on this page.</p>}
      {rows.slice(0, 30).map((o) => (
        <article className="table-row" key={o.id}>
          <h3>
            Table {o.tableLabel} · #{o.id.slice(-6).toUpperCase()}
          </h3>
          <p>
            {o.createdAt.toLocaleString("en-IN")} · {o.status} ·{" "}
            {money(bill([o], 0, 0).total)}
          </p>
          <p>
            {o.lines.map((l) => l.quantity + " × " + l.dishName).join(", ")}
          </p>
          {o.session && o.session.paidPaise !== null && (
            <Link href={"/service/invoice/" + o.sessionId}>
              View consolidated invoice
            </Link>
          )}
        </article>
      ))}
      <nav className="inline-form">
        {page > 1 && <Link href={"?page=" + (page - 1)}>Previous</Link>}
        {rows.length > 30 && <Link href={"?page=" + (page + 1)}>Next</Link>}
      </nav>
    </main>
  );
}

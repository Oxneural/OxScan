import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, FileText } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { canServe, currentStaff } from "@/lib/staff";
import { bill, money } from "@/lib/bill";
import { Badge } from "@/components/ui/Badge";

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
    <div className="min-h-screen bg-canvas text-ink">
      <header className="bg-surface border-b border-line px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <Link
          href={"/service?restaurant=" + id}
          className="btn-outline px-3 py-1.5 min-h-[36px] text-xs"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to service</span>
        </Link>
        <span className="text-xs text-ink-muted">Page {page}</span>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-display font-semibold text-ink">
            Order history
          </h1>
          <p className="text-xs sm:text-sm text-ink-muted mt-1">
            Review past tickets and open consolidated paid invoices.
          </p>
        </div>

        {rows.length === 0 ? (
          <div className="card p-10 text-center text-sm text-ink-muted">
            No orders on this page.
          </div>
        ) : (
          <div className="space-y-3">
            {rows.slice(0, 30).map((o) => (
              <article
                className="card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                key={o.id}
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-ink text-base">
                      Table {o.tableLabel} · #{o.id.slice(-6).toUpperCase()}
                    </h3>
                    <Badge
                      tone={
                        o.status === "Served"
                          ? "success"
                          : o.status === "Cancelled"
                            ? "danger"
                            : "primary"
                      }
                    >
                      {o.status}
                    </Badge>
                    <Badge tone="neutral">{o.source}</Badge>
                  </div>
                  <p className="text-xs text-ink-muted">
                    {o.createdAt.toLocaleString("en-IN")} ·{" "}
                    <strong className="text-ink font-semibold">
                      {money(bill([o], 0, 0).total)}
                    </strong>
                  </p>
                  <p className="text-xs sm:text-sm text-ink">
                    {o.lines
                      .map((l) => l.quantity + " × " + l.dishName)
                      .join(", ")}
                  </p>
                </div>

                {o.session && o.session.paidPaise !== null && (
                  <Link
                    href={"/service/invoice/" + o.sessionId}
                    className="btn-outline px-3 py-2 min-h-[38px] text-xs flex-shrink-0"
                  >
                    <FileText className="w-3.5 h-3.5 text-primary" />
                    <span>View consolidated invoice</span>
                  </Link>
                )}
              </article>
            ))}
          </div>
        )}

        {(page > 1 || rows.length > 30) && (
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
              {rows.length > 30 && (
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

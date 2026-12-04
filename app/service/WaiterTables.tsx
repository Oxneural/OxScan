import Link from "next/link";
import { Utensils } from "lucide-react";

type Table = {
  id: string;
  label: string;
  token: string;
  sessions: { joinCode: string | null }[];
};

export default function WaiterTables({
  slug,
  tables,
}: {
  slug: string;
  tables: Table[];
}) {
  return (
    <section className="card p-4 sm:p-6 space-y-4" aria-labelledby="waiter-tables">
      <div>
        <h2 id="waiter-tables" className="text-lg sm:text-xl font-display font-semibold text-ink">
          Take an order
        </h2>
        <p className="text-xs sm:text-sm text-ink-muted mt-0.5">
          Choose an occupied table to enter an order for its guests.
        </p>
      </div>

      {tables.length ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {tables.map((table) => (
            <article
              key={table.id}
              className="rounded-2xl border border-line bg-canvas/60 p-4 flex flex-col justify-between gap-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-display font-semibold text-ink text-base">
                  Table {table.label}
                </span>
                {table.sessions[0]?.joinCode && (
                  <p className="text-xs text-ink-muted">
                    Seating code{" "}
                    <strong className="font-mono text-sm text-primary bg-primary-soft/60 px-2 py-0.5 rounded-md">
                      {table.sessions[0].joinCode}
                    </strong>
                  </p>
                )}
              </div>

              <Link
                className="btn-primary min-h-11 text-xs sm:text-sm w-full"
                aria-label={"Take order for table " + table.label}
                href={{
                  pathname: "/menu/" + slug,
                  query: { service: "waiter", table: table.token },
                }}
              >
                <Utensils className="w-4 h-4" />
                <span>Table {table.label}</span>
              </Link>
            </article>
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-line-strong bg-canvas/50 p-6 text-center text-sm text-ink-muted">
          No tables are open. Ask Reception to open a table for the guests.
        </div>
      )}
    </section>
  );
}

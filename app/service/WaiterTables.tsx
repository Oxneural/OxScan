import Link from "next/link";

type Table = { id: string; label: string; token: string; sessions: { joinCode: string | null }[] };

export default function WaiterTables({ slug, tables }: { slug: string; tables: Table[] }) {
  return <section aria-labelledby="waiter-tables">
    <h2 id="waiter-tables">Take an order</h2>
    <p>Choose an occupied table to enter an order for its guests.</p>
    {tables.length ? (
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {tables.map(table => (
          <article key={table.id} className="table-row">
          <Link className="service-action min-h-11" aria-label={"Take order for table " + table.label}
            href={{ pathname: "/menu/" + slug, query: { service: "waiter", table: table.token } }}>
            Table {table.label}
          </Link>
          {table.sessions[0]?.joinCode && <p className="mt-2">Seating code <strong>{table.sessions[0].joinCode}</strong></p>}
          </article>
        ))}
      </div>
    ) : <p className="mt-4">No tables are open. Ask Reception to open a table for the guests.</p>}
  </section>;
}

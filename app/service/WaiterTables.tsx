import Link from "next/link";

type Table = { id: string; label: string; token: string };

export default function WaiterTables({ slug, tables }: { slug: string; tables: Table[] }) {
  return <section aria-labelledby="waiter-tables">
    <h2 id="waiter-tables">Take an order</h2>
    <p>Choose an occupied table to enter an order for its guests.</p>
    {tables.length ? (
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {tables.map(table => (
          <Link key={table.id} className="service-action min-h-11" aria-label={"Take order for table " + table.label}
            href={{ pathname: "/menu/" + slug, query: { service: "waiter", table: table.token } }}>
            Table {table.label}
          </Link>
        ))}
      </div>
    ) : <p className="mt-4">No tables are open. Ask Reception to open a table for the guests.</p>}
  </section>;
}

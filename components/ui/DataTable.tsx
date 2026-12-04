import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type DataColumn<T> = {
  key: string;
  header: string;
  align?: "left" | "right" | "center";
  className?: string;
  render: (row: T) => ReactNode;
};

/** Formatted responsive data table with header toolbar, empty state, and footer slot. */
export function DataTable<T>({
  title,
  subtitle,
  toolbar,
  columns,
  rows,
  rowKey,
  loading = false,
  emptyTitle = "No records found",
  emptyDescription,
  emptyIcon,
  footer,
  className,
}: {
  title?: string;
  subtitle?: string;
  toolbar?: ReactNode;
  columns: DataColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  loading?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyIcon?: ReactNode;
  footer?: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("card overflow-hidden", className)}>
      {(title || subtitle || toolbar) && (
        <header className="px-5 py-4 border-b border-line flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            {title && <h3 className="text-sm font-semibold text-ink truncate">{title}</h3>}
            {subtitle && <p className="text-xs text-ink-muted mt-0.5 truncate">{subtitle}</p>}
          </div>
          {toolbar && <div className="flex flex-wrap items-center gap-2">{toolbar}</div>}
        </header>
      )}

      <div className="ui-table-wrap">
        <table className="ui-table">
          <thead>
            <tr>
              {columns.map((column) => (
                <th
                  key={column.key}
                  className={cn(
                    "ui-th",
                    column.align === "right" && "text-right",
                    column.align === "center" && "text-center",
                    column.className,
                  )}
                >
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading && rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-4 py-14 text-center text-sm text-ink-muted">
                  Loading records…
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-4 py-14 text-center">
                  {emptyIcon && <div className="mb-2 flex justify-center text-ink-soft">{emptyIcon}</div>}
                  <p className="text-sm font-medium text-ink">{emptyTitle}</p>
                  {emptyDescription && (
                    <p className="text-xs text-ink-muted mt-1">{emptyDescription}</p>
                  )}
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={rowKey(row)} className="ui-tr">
                  {columns.map((column) => (
                    <td
                      key={column.key}
                      className={cn(
                        "ui-td",
                        column.align === "right" && "text-right tabular-nums",
                        column.align === "center" && "text-center",
                        column.className,
                      )}
                    >
                      {column.render(row)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {footer && (
        <footer className="px-5 py-3.5 border-t border-line bg-canvas/50 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
          {footer}
        </footer>
      )}
    </section>
  );
}

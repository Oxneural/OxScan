import { CheckCircle2, MapPin, Phone, Star } from "lucide-react";
import { money } from "@/lib/bill";
import { consolidateBillItems, type BillOrderInput } from "@/lib/bill-share";
import { Badge } from "@/components/ui/Badge";
import BillShareActions from "@/components/BillShareActions";

export default function InvoiceView({
  invoiceId,
  restaurantName,
  address,
  phone,
  logoUrl,
  googleReviewUrl,
  tableLabel,
  closedAtIso,
  orders,
  taxBps,
  discountPaise,
  subtotalPaise,
  taxPaise,
  paidPaise,
  paymentMethod,
  receiptPath,
  isGuestView = false,
}: {
  invoiceId: string;
  restaurantName: string;
  address?: string | null;
  phone?: string | null;
  logoUrl?: string | null;
  googleReviewUrl?: string | null;
  tableLabel: string;
  closedAtIso: string;
  orders: BillOrderInput[];
  taxBps: number;
  discountPaise: number;
  subtotalPaise: number;
  taxPaise: number;
  paidPaise: number;
  paymentMethod: string;
  receiptPath: string;
  isGuestView?: boolean;
}) {
  const items = consolidateBillItems(orders);
  const dateLabel = new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  }).format(new Date(closedAtIso));
  const safeLogo =
    logoUrl && (/^\/(?!\/)|^https?:\/\//i.test(logoUrl)) ? logoUrl : null;

  return (
    <div className="space-y-5">
      <main className="print-sheet card max-w-2xl mx-auto overflow-hidden shadow-md">
        <div className="h-2 bg-primary w-full" />

        <div className="p-6 sm:p-9 space-y-6">
          {/* Header */}
          <header className="pb-5 border-b border-line flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              {safeLogo && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={safeLogo}
                  alt={restaurantName}
                  width={52}
                  height={52}
                  className="w-12 h-12 rounded-xl object-cover border border-line flex-shrink-0"
                />
              )}
              <div className="min-w-0 space-y-1">
                <h1 className="text-2xl sm:text-3xl font-display font-semibold text-ink break-words">
                  {restaurantName}
                </h1>
                {address && (
                  <p className="text-xs text-ink-muted inline-flex items-start gap-1">
                    <MapPin className="w-3.5 h-3.5 text-primary flex-shrink-0 mt-0.5" />
                    <span>{address}</span>
                  </p>
                )}
                {phone && (
                  <p className="text-xs text-ink-muted flex items-center gap-1">
                    <Phone className="w-3.5 h-3.5 text-primary flex-shrink-0" />
                    <span>{phone}</span>
                  </p>
                )}
              </div>
            </div>

            <div className="sm:text-right space-y-1.5 flex-shrink-0">
              <Badge tone="success">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Paid invoice</span>
              </Badge>
              <p className="font-mono text-xs font-semibold text-ink">
                #{invoiceId.slice(-8).toUpperCase()} · Table {tableLabel}
              </p>
              <p className="text-xs text-ink-muted">{dateLabel} IST</p>
            </div>
          </header>

          {/* Consolidated Dish Rows */}
          <div className="ui-table-wrap">
            <table className="ui-table">
              <thead>
                <tr>
                  <th className="ui-th">Dish</th>
                  <th className="ui-th text-right">Qty</th>
                  <th className="ui-th text-right">Rate</th>
                  <th className="ui-th text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={`${item.dishName}-${item.unitPaise}`}>
                    <td className="ui-td font-medium text-ink">{item.dishName}</td>
                    <td className="ui-td text-right tabular-nums">{item.quantity}</td>
                    <td className="ui-td text-right tabular-nums text-ink-muted">
                      {money(item.unitPaise)}
                    </td>
                    <td className="ui-td text-right font-semibold tabular-nums">
                      {money(item.totalPaise)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Totals Box */}
          <div className="rounded-2xl bg-canvas/80 border border-line p-4 sm:p-5 space-y-2 text-sm">
            <div className="flex justify-between text-ink-muted">
              <span>Subtotal</span>
              <span className="tabular-nums font-medium text-ink">
                {money(subtotalPaise)}
              </span>
            </div>
            {discountPaise > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Discount</span>
                <span className="tabular-nums font-medium">
                  -{money(discountPaise)}
                </span>
              </div>
            )}
            <div className="flex justify-between text-ink-muted">
              <span>Tax ({taxBps / 100}%)</span>
              <span className="tabular-nums font-medium text-ink">
                {money(taxPaise)}
              </span>
            </div>

            <div className="pt-3 mt-1 border-t border-line flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-base sm:text-lg font-display font-semibold text-ink">
                Paid by {paymentMethod} · {money(paidPaise)}
              </h3>
              <span className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                Settled
              </span>
            </div>
          </div>

          {googleReviewUrl && isGuestView && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 flex flex-wrap items-center justify-between gap-3 no-print">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-amber-950">
                  Enjoyed dining at {restaurantName}?
                </p>
                <p className="text-xs text-amber-800 mt-0.5">
                  Share your experience directly on Google Maps — takes 10 seconds!
                </p>
              </div>
              <a
                href={googleReviewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-semibold px-4 py-2 text-xs sm:text-sm shadow-xs transition-colors"
              >
                <Star className="w-4 h-4 fill-current" />
                <span>Review on Google</span>
              </a>
            </div>
          )}

          {/* Share & Print Actions */}
          <div className="pt-4 border-t border-line no-print space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Share or print copy
            </p>
            <BillShareActions
              showPrint
              showGoogleReview={!isGuestView}
              payload={{
                restaurantName,
                address,
                phone,
                invoiceId,
                tableLabel,
                dateLabel: `${dateLabel} IST`,
                items,
                subtotalPaise,
                discountPaise,
                taxBps,
                taxPaise,
                totalPaise: paidPaise,
                paymentMethod,
                paid: true,
                receiptUrl: receiptPath,
                googleReviewUrl,
              }}
            />
          </div>

          <p className="text-center text-xs text-ink-muted pt-2">
            Thank you for dining with {restaurantName}!
          </p>
        </div>
      </main>
    </div>
  );
}

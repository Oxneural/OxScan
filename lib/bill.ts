export function bill(
  orders: { status?: string; lines: { unitPaise: number; quantity: number }[] }[],
  taxBps: number,
  discountPaise: number,
) {
  const subtotal = orders.reduce((sum, order) => {
    if (order.status === "Cancelled") return sum;
    return (
      sum +
      order.lines.reduce((n, line) => n + line.unitPaise * line.quantity, 0)
    );
  }, 0);
  const taxable = Math.max(0, subtotal - discountPaise);
  const tax = Math.round((taxable * taxBps) / 10000);
  return { subtotal, tax, total: taxable + tax };
}
export const money = (paise: number) =>
  (paise / 100).toLocaleString("en-IN", { style: "currency", currency: "INR" });

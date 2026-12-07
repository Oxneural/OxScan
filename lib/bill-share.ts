import { money } from "@/lib/bill";

export type BillOrderInput = {
  status?: string;
  lines: { dishName?: string; quantity: number; unitPaise: number }[];
};

export type ConsolidatedBillItem = {
  dishName: string;
  quantity: number;
  unitPaise: number;
  totalPaise: number;
};

/** Consolidates non-cancelled order lines into crisp invoice line items. */
export function consolidateBillItems(orders: BillOrderInput[]): ConsolidatedBillItem[] {
  const byDish = new Map<string, ConsolidatedBillItem>();
  for (const order of orders) {
    if (order.status === "Cancelled") continue;
    for (const line of order.lines) {
      const dishName = line.dishName || "Menu item";
      const key = `${dishName}::${line.unitPaise}`;
      const prev = byDish.get(key) ?? {
        dishName,
        quantity: 0,
        unitPaise: line.unitPaise,
        totalPaise: 0,
      };
      prev.quantity += line.quantity;
      prev.totalPaise += line.unitPaise * line.quantity;
      byDish.set(key, prev);
    }
  }
  return Array.from(byDish.values());
}

export type BillSharePayload = {
  restaurantName: string;
  address?: string | null;
  phone?: string | null;
  invoiceId: string;
  tableLabel: string;
  dateLabel: string;
  items: ConsolidatedBillItem[];
  subtotalPaise: number;
  discountPaise: number;
  taxBps: number;
  taxPaise: number;
  totalPaise: number;
  paymentMethod?: string | null;
  paid: boolean;
  receiptUrl?: string;
  googleReviewUrl?: string | null;
};

/** Formats an itemized bill text message and wa.me / api.whatsapp.com share link. */
export function buildWhatsAppBillUrl(
  data: BillSharePayload,
  customerPhone?: string,
): string {
  const lines: string[] = [
    `*${data.restaurantName}*`,
    `Table ${data.tableLabel} · #${data.invoiceId.slice(-8).toUpperCase()}`,
    data.dateLabel,
    "------------------------------",
  ];

  for (const item of data.items) {
    lines.push(`${item.quantity} x ${item.dishName} - ${money(item.totalPaise)}`);
  }

  lines.push("------------------------------");
  lines.push(`Subtotal: ${money(data.subtotalPaise)}`);
  if (data.discountPaise > 0) {
    lines.push(`Discount: -${money(data.discountPaise)}`);
  }
  if (data.taxPaise > 0) {
    lines.push(`Tax (${data.taxBps / 100}%): ${money(data.taxPaise)}`);
  }
  lines.push(
    `*${data.paid ? `Paid (${data.paymentMethod ?? "Cash"})` : "Total Payable"}: ${money(data.totalPaise)}*`,
  );

  if (data.receiptUrl) {
    lines.push("");
    lines.push(`Digital receipt: ${data.receiptUrl}`);
  }
  if (data.googleReviewUrl) {
    lines.push(`Loved dining with us? Leave a review: ${data.googleReviewUrl}`);
  }
  lines.push("");
  lines.push("Thank you for dining with us!");

  const text = encodeURIComponent(lines.join("\n"));
  const digits = (customerPhone ?? "").replace(/\D/g, "");
  if (digits.length === 10) {
    return `https://wa.me/91${digits}?text=${text}`;
  }
  if (digits.length > 10 && digits.length <= 15) {
    return `https://wa.me/${digits}?text=${text}`;
  }
  return `https://api.whatsapp.com/send?text=${text}`;
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.split(/\s+/);
  const rows: string[] = [];
  let line = "";
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      rows.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) rows.push(line);
  return rows;
}

/** Renders a clean high-DPI PNG receipt card on HTML5 Canvas for download or native share. */
export async function renderBillImageBlob(data: BillSharePayload): Promise<Blob | null> {
  if (typeof document === "undefined") return null;

  const width = 720;
  const padX = 48;
  const contentW = width - padX * 2;
  const headerHeight = 170 + (data.address ? 26 : 0) + (data.phone ? 24 : 0);
  const rowHeight = 42;
  const itemsHeight = Math.max(1, data.items.length) * rowHeight + 48;
  const totalsHeight =
    170 + (data.discountPaise > 0 ? 32 : 0) + (data.taxPaise > 0 ? 32 : 0);
  const footerHeight = 90;
  const height = headerHeight + itemsHeight + totalsHeight + footerHeight;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // Background paper
  ctx.fillStyle = "#F7F6F2";
  ctx.fillRect(0, 0, width, height);

  // Inner card surface
  ctx.fillStyle = "#FFFFFF";
  ctx.strokeStyle = "#DCE4D5";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(20, 20, width - 40, height - 40, 24);
  ctx.fill();
  ctx.stroke();

  // Top accent bar
  ctx.fillStyle = "#4D624B";
  ctx.beginPath();
  ctx.roundRect(20, 20, width - 40, 12, [24, 24, 0, 0]);
  ctx.fill();

  let y = 76;
  ctx.fillStyle = "#30352E";
  ctx.font = "700 32px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText(data.restaurantName, width / 2, y, contentW);

  y += 28;
  ctx.fillStyle = "#63715D";
  ctx.font = "500 17px system-ui, -apple-system, sans-serif";
  if (data.address) {
    const wrapped = wrapText(ctx, data.address, contentW)[0] ?? data.address;
    ctx.fillText(wrapped, width / 2, y, contentW);
    y += 24;
  }
  if (data.phone) {
    ctx.fillText(`Tel: ${data.phone}`, width / 2, y, contentW);
    y += 24;
  }

  // Status badge & invoice ref
  y += 10;
  ctx.fillStyle = data.paid ? "#ECFDF5" : "#FFFBEB";
  ctx.beginPath();
  ctx.roundRect(width / 2 - 140, y - 22, 280, 32, 16);
  ctx.fill();
  ctx.fillStyle = data.paid ? "#047857" : "#B45309";
  ctx.font = "700 14px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    data.paid
      ? `PAID · ${(data.paymentMethod ?? "CASH").toUpperCase()}`
      : "BILL ESTIMATE",
    width / 2,
    y - 1,
  );

  y += 32;
  ctx.fillStyle = "#63715D";
  ctx.font = "500 15px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(`Table ${data.tableLabel}`, padX, y);
  ctx.textAlign = "right";
  ctx.fillText(`#${data.invoiceId.slice(-8).toUpperCase()} · ${data.dateLabel}`, width - padX, y);

  // Divider
  y += 22;
  ctx.strokeStyle = "#DCE4D5";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padX, y);
  ctx.lineTo(width - padX, y);
  ctx.stroke();

  // Table headers
  y += 26;
  ctx.fillStyle = "#63715D";
  ctx.font = "700 13px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("ITEM", padX, y);
  ctx.textAlign = "right";
  ctx.fillText("QTY", width - padX - 135, y);
  ctx.fillText("AMOUNT", width - padX, y);

  y += 14;
  ctx.strokeStyle = "#ECEAE2";
  ctx.beginPath();
  ctx.moveTo(padX, y);
  ctx.lineTo(width - padX, y);
  ctx.stroke();

  // Dish rows
  y += 30;
  ctx.font = "500 17px system-ui, -apple-system, sans-serif";
  for (const item of data.items) {
    ctx.fillStyle = "#30352E";
    ctx.textAlign = "left";
    ctx.fillText(item.dishName, padX, y, contentW - 190);
    ctx.fillStyle = "#63715D";
    ctx.textAlign = "right";
    ctx.fillText(String(item.quantity), width - padX - 135, y);
    ctx.fillStyle = "#30352E";
    ctx.font = "600 17px system-ui, -apple-system, sans-serif";
    ctx.fillText(money(item.totalPaise), width - padX, y);
    ctx.font = "500 17px system-ui, -apple-system, sans-serif";
    y += rowHeight;
  }

  // Totals Divider
  ctx.strokeStyle = "#DCE4D5";
  ctx.beginPath();
  ctx.moveTo(padX, y - 10);
  ctx.lineTo(width - padX, y - 10);
  ctx.stroke();

  y += 24;
  ctx.font = "500 17px system-ui, -apple-system, sans-serif";
  ctx.fillStyle = "#63715D";
  ctx.textAlign = "left";
  ctx.fillText("Subtotal", padX, y);
  ctx.textAlign = "right";
  ctx.fillText(money(data.subtotalPaise), width - padX, y);

  if (data.discountPaise > 0) {
    y += 32;
    ctx.fillStyle = "#047857";
    ctx.textAlign = "left";
    ctx.fillText("Discount", padX, y);
    ctx.textAlign = "right";
    ctx.fillText(`-${money(data.discountPaise)}`, width - padX, y);
  }

  if (data.taxPaise > 0) {
    y += 32;
    ctx.fillStyle = "#63715D";
    ctx.textAlign = "left";
    ctx.fillText(`Tax (${data.taxBps / 100}%)`, padX, y);
    ctx.textAlign = "right";
    ctx.fillText(money(data.taxPaise), width - padX, y);
  }

  y += 42;
  ctx.fillStyle = "#ECEAE2";
  ctx.beginPath();
  ctx.roundRect(padX - 10, y - 34, contentW + 20, 54, 14);
  ctx.fill();

  ctx.fillStyle = "#30352E";
  ctx.font = "700 22px Georgia, serif";
  ctx.textAlign = "left";
  ctx.fillText(data.paid ? "Total Paid" : "Total Payable", padX + 4, y);
  ctx.fillStyle = "#4D624B";
  ctx.textAlign = "right";
  ctx.fillText(money(data.totalPaise), width - padX - 4, y);

  y += 58;
  ctx.fillStyle = "#63715D";
  ctx.font = "500 15px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("Thank you for dining with us!", width / 2, y);

  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), "image/png"));
}

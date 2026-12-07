"use client";

import { useEffect, useState } from "react";
import {
  Check,
  Download,
  Image as ImageIcon,
  MessageCircle,
  Printer,
  Share2,
  Star,
} from "lucide-react";
import {
  buildWhatsAppBillUrl,
  renderBillImageBlob,
  type BillSharePayload,
} from "@/lib/bill-share";

export default function BillShareActions({
  payload,
  compact = false,
  showPrint = false,
  showGoogleReview = false,
}: {
  payload: BillSharePayload;
  compact?: boolean;
  showPrint?: boolean;
  showGoogleReview?: boolean;
}) {
  const [phone, setPhone] = useState("");
  const [imageBusy, setImageBusy] = useState(false);
  const [imageStatus, setImageStatus] = useState("");
  const [canNativeShare, setCanNativeShare] = useState(false);

  useEffect(() => {
    setCanNativeShare(
      typeof navigator !== "undefined" && typeof navigator.share === "function",
    );
  }, []);

  function fullSharePayload(): BillSharePayload {
    if (!payload.receiptUrl || payload.receiptUrl.startsWith("http")) {
      return payload;
    }
    const origin =
      typeof window !== "undefined" ? window.location.origin : "";
    return {
      ...payload,
      receiptUrl: origin ? `${origin}${payload.receiptUrl}` : payload.receiptUrl,
    };
  }

  function handleWhatsApp() {
    const url = buildWhatsAppBillUrl(fullSharePayload(), phone);
    window.open(url, "_blank", "noopener,noreferrer");
  }

  async function handleImageShare(forceDownload = false) {
    setImageBusy(true);
    setImageStatus("");
    try {
      const full = fullSharePayload();
      const blob = await renderBillImageBlob(full);
      if (!blob) {
        setImageStatus("Unable to generate bill image in this browser.");
        return;
      }
      const safeTable = full.tableLabel.replace(/[^a-zA-Z0-9_-]+/g, "-");
      const filename = `bill-table-${safeTable || "receipt"}.png`;
      const file = new File([blob], filename, { type: "image/png" });

      if (
        !forceDownload &&
        typeof navigator !== "undefined" &&
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          title: `${full.restaurantName} · Table ${full.tableLabel} Bill`,
          text: `${full.restaurantName} receipt (${full.dateLabel})`,
          files: [file],
        });
        setImageStatus("Bill image shared.");
        return;
      }

      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      setImageStatus("Bill PNG downloaded.");
    } catch (err) {
      if ((err as { name?: string })?.name !== "AbortError") {
        setImageStatus("Could not share bill image.");
      }
    } finally {
      setImageBusy(false);
    }
  }

  return (
    <div className="space-y-3 no-print">
      <div className={compact ? "flex flex-col sm:flex-row gap-2" : "flex flex-col sm:flex-row gap-2.5"}>
        <div className="flex-1 min-w-0">
          <label className="sr-only" htmlFor={`wa-phone-${payload.invoiceId}`}>
            Customer WhatsApp number (optional)
          </label>
          <input
            id={`wa-phone-${payload.invoiceId}`}
            type="tel"
            inputMode="numeric"
            placeholder="Guest WhatsApp number (optional, 10 digits)"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="input py-2 text-xs sm:text-sm"
          />
        </div>
        <button
          type="button"
          onClick={handleWhatsApp}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-4 py-2 min-h-[40px] text-xs sm:text-sm shadow-xs transition-all flex-shrink-0"
        >
          <MessageCircle className="w-4 h-4" />
          <span>Send on WhatsApp</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={imageBusy}
          onClick={() => void handleImageShare(false)}
          className="btn-outline px-3.5 py-2 min-h-[38px] text-xs sm:text-sm"
        >
          {canNativeShare ? (
            <Share2 className="w-4 h-4 text-primary" />
          ) : (
            <ImageIcon className="w-4 h-4 text-primary" />
          )}
          <span>{imageBusy ? "Preparing PNG…" : "Share bill image"}</span>
        </button>

        <button
          type="button"
          disabled={imageBusy}
          onClick={() => void handleImageShare(true)}
          className="btn-secondary px-3.5 py-2 min-h-[38px] text-xs sm:text-sm"
        >
          <Download className="w-4 h-4 text-ink-muted" />
          <span>Download PNG</span>
        </button>

        {showPrint && (
          <button
            type="button"
            onClick={() => window.print()}
            className="btn-primary px-4 py-2 min-h-[38px] text-xs sm:text-sm"
          >
            <Printer className="w-4 h-4" />
            <span>Print receipt</span>
          </button>
        )}

        {showGoogleReview && payload.googleReviewUrl && (
          <a
            href={payload.googleReviewUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-semibold px-4 py-2 min-h-[38px] text-xs sm:text-sm shadow-xs transition-all"
          >
            <Star className="w-4 h-4 fill-current" />
            <span>Leave a Google review</span>
          </a>
        )}
      </div>

      {imageStatus && (
        <p className="inline-flex items-center gap-1.5 text-xs text-emerald-700 font-medium">
          <Check className="w-3.5 h-3.5" />
          <span>{imageStatus}</span>
        </p>
      )}
    </div>
  );
}

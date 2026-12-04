"use client";
import { useState, useEffect } from "react";
import { Download, Printer } from "lucide-react";
import { generateQRCode } from "@/lib/qrcode";

export default function Card({
  name,
  label,
  path,
  origin,
}: {
  name: string;
  label: string;
  path: string;
  origin?: string;
}) {
  const [image, setImage] = useState("");
  const [failure, setFailure] = useState(false);
  useEffect(() => {
    generateQRCode(new URL(path, origin || location.origin).href)
      .then(setImage)
      .catch(() => setFailure(true));
  }, [path, origin]);

  return (
    <div className="min-h-screen bg-canvas text-ink py-8 px-4 flex items-center justify-center">
      <main className="print-sheet card max-w-md w-full p-8 text-center space-y-5 shadow-md">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-display font-semibold text-ink">
            {name}
          </h1>
          <h2 className="inline-block px-4 py-1 rounded-full bg-primary-soft text-primary-active text-sm font-semibold">
            Table {label}
          </h2>
        </div>

        <div className="bg-canvas border border-line rounded-2xl p-6 flex items-center justify-center min-h-[260px]">
          {image ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              width="280"
              height="280"
              src={image}
              alt={"Order at table " + label}
              className="mx-auto rounded-lg"
            />
          ) : (
            <p className="text-sm text-ink-muted">
              {failure ? "QR generation failed. Reload to retry." : "Preparing QR…"}
            </p>
          )}
        </div>

        <p className="text-sm text-ink-muted">
          Scan to view the menu and order at this table.
        </p>

        {image && (
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2 no-print">
            <a
              href={image}
              download={"table-" + label + ".png"}
              className="btn-primary text-xs sm:text-sm"
            >
              <Download className="w-4 h-4" />
              <span>Download QR</span>
            </a>
            <button
              type="button"
              onClick={() => window.print()}
              className="btn-outline text-xs sm:text-sm"
            >
              <Printer className="w-4 h-4" />
              <span>Print table card</span>
            </button>
          </div>
        )}
      </main>
    </div>
  );
}

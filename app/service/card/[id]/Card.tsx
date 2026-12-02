"use client";
import { useState, useEffect } from "react";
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
    generateQRCode(
      new URL(path, origin || location.origin).href,
    )
      .then(setImage)
      .catch(() => setFailure(true));
  }, [path, origin]);
  return (
    <main className="print-sheet">
      <h1>{name}</h1>
      <h2>Table {label}</h2>
      {image ? (
        <img
          width="320"
          height="320"
          src={image}
          alt={"Order at table " + label}
        />
      ) : (
        <p>
          {failure ? "QR generation failed. Reload to retry." : "Preparing QR…"}
        </p>
      )}
      <p>Scan to view the menu and order at this table.</p>
      <div className="inline-form no-print">
        {image && (
          <>
            <a href={image} download={"table-" + label + ".png"}>
              Download QR
            </a>
            <button onClick={() => window.print()}>Print table card</button>
          </>
        )}
      </div>
    </main>
  );
}

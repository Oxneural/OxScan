"use client";
export default function PrintButton() {
  return (
    <button className="service-action no-print" onClick={() => window.print()}>
      Print invoice
    </button>
  );
}

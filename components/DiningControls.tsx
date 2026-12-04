"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { KeyRound, Receipt } from "lucide-react";

export function DiningControls({
  restaurantId,
  token,
  joined,
  requested,
  legacyCode,
}: {
  restaurantId: string;
  token: string;
  joined: boolean;
  requested: boolean;
  legacyCode: boolean;
}) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <form
      className="flex flex-wrap items-end gap-2.5 rounded-xl bg-canvas border border-line p-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        try {
          const res = await fetch(
            "/api/dining/" + (joined ? "request" : "join"),
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ restaurantId, token, code }),
            },
          );
          if (!res.ok) {
            const body = await res.json().catch(() => null);
            throw new Error(body?.error || "Try again.");
          }
          router.refresh();
        } catch (err) {
          setError(err instanceof Error ? err.message : "Try again.");
        } finally {
          setBusy(false);
        }
      }}
    >
      {!joined && (
        <label className="flex-1 min-w-[180px] text-xs font-medium text-ink-muted">
          <span className="inline-flex items-center gap-1.5 mb-1">
            <KeyRound className="w-3.5 h-3.5 text-primary" />
            <span>Seating code from reception or waiter</span>
          </span>
          <input
            autoComplete="off"
            required
            inputMode={legacyCode ? "text" : "numeric"}
            pattern={legacyCode ? "[0-9A-Fa-f]{10}" : "[0-9]{4}"}
            maxLength={legacyCode ? 10 : 4}
            placeholder={legacyCode ? "10-character code" : "4-digit code"}
            className="input py-2 font-mono tracking-widest"
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
        </label>
      )}

      <button
        className="btn-primary text-xs sm:text-sm min-h-[42px]"
        disabled={busy || requested}
      >
        {joined && <Receipt className="w-4 h-4" />}
        <span>
          {joined
            ? requested
              ? "Bill requested"
              : "Request bill"
            : "Join table"}
        </span>
      </button>

      {error && (
        <p role="alert" className="w-full text-xs font-medium text-red-600">
          {error}
        </p>
      )}
    </form>
  );
}

"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CheckCircle2, KeyRound, Receipt, Sparkles } from "lucide-react";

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
      className="rounded-2xl bg-canvas border border-line p-3.5 sm:p-4 space-y-2.5"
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
      {!joined ? (
        <div className="flex flex-col sm:flex-row sm:items-end gap-3">
          <div className="flex-1 min-w-0">
            <label
              htmlFor="seating-otp-input"
              className="block text-xs font-semibold text-ink"
            >
              <span className="inline-flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-primary" />
                <span>Seating code from reception or waiter</span>
              </span>
            </label>
            <p className="text-[11px] text-ink-muted mt-0.5 mb-2">
              Enter the {legacyCode ? "table code" : "4-digit PIN"} to unlock direct ordering to your table.
            </p>
            <input
              id="seating-otp-input"
              autoComplete="one-time-code"
              required
              inputMode={legacyCode ? "text" : "numeric"}
              pattern={legacyCode ? "[0-9A-Fa-f]{10}" : "[0-9]{4}"}
              maxLength={legacyCode ? 10 : 4}
              placeholder={legacyCode ? "10-character code" : "• • • •"}
              className="input py-2.5 font-mono text-base font-bold tracking-[0.35em] text-center sm:max-w-[200px]"
              value={code}
              onChange={(e) => {
                const raw = e.target.value;
                setCode(legacyCode ? raw : raw.replace(/\D/g, "").slice(0, 4));
              }}
            />
          </div>

          <button
            className="btn-primary text-xs sm:text-sm min-h-[44px] sm:px-6 flex-shrink-0"
            disabled={busy || (!legacyCode && code.length > 0 && code.length < 4)}
          >
            <span>{busy ? "Checking…" : "Join table"}</span>
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 text-xs sm:text-sm text-ink min-w-0">
            {requested ? (
              <Sparkles className="w-4 h-4 text-amber-600 flex-shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            )}
            <span className="font-medium truncate">
              {requested
                ? "Bill requested · Reception is preparing your check"
                : "Table unlocked · Tap + Add on any dish to order"}
            </span>
          </div>

          <button
            className={`text-xs sm:text-sm min-h-[40px] flex-shrink-0 ${
              requested
                ? "btn-secondary opacity-85"
                : "btn-primary"
            }`}
            disabled={busy || requested}
          >
            <Receipt className="w-4 h-4" />
            <span>
              {busy
                ? "Sending…"
                : requested
                  ? "Bill requested"
                  : "Request bill"}
            </span>
          </button>
        </div>
      )}

      {error && (
        <p role="alert" className="text-xs font-medium text-red-600">
          {error}
        </p>
      )}
    </form>
  );
}

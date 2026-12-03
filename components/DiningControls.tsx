"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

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
      className="inline-form"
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
          if (!res.ok) throw new Error((await res.json()).error);
          router.refresh();
        } catch (err) {
          setError(err instanceof Error ? err.message : "Try again.");
        } finally {
          setBusy(false);
        }
      }}
    >
      {!joined && (
        <label>
          Seating code from reception or waiter
          <input
            autoComplete="off"
            required
            inputMode={legacyCode ? "text" : "numeric"}
            pattern={legacyCode ? "[0-9A-Fa-f]{10}" : "[0-9]{4}"}
            maxLength={legacyCode ? 10 : 4}
            className="input"
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
        </label>
      )}
      <button className="service-action" disabled={busy || requested}>
        {joined
          ? requested
            ? "Bill requested"
            : "Request bill"
          : "Join table"}
      </button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}

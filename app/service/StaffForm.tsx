"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Users, UserPlus, Shield } from "lucide-react";
import { Badge } from "@/components/ui/Badge";

type StaffAccount = {
  id: string;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
};

const roleLabels: Record<string, string> = {
  reception: "Reception",
  kitchen: "Kitchen",
  waiter: "Waiter",
};

export default function StaffForm({
  restaurantId,
  name,
  accounts,
}: {
  restaurantId: string;
  name: string;
  accounts: StaffAccount[];
}) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function update(method: "POST" | "PATCH", details: object) {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/staff", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...details, restaurantId }),
      });
      if (!response.ok) throw new Error((await response.json()).error);
      setMessage(
        method === "POST" ? "Staff account created." : "Staff access updated.",
      );
      router.refresh();
      return true;
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Could not update staff access.",
      );
      return false;
    } finally {
      setBusy(false);
    }
  }

  const activeCount = accounts.filter((account) => account.isActive).length;

  return (
    <details className="card p-4 sm:p-5">
      <summary className="cursor-pointer font-semibold text-sm sm:text-base text-ink flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2.5">
          <span className="w-8 h-8 rounded-xl bg-primary-soft/70 text-primary-active flex items-center justify-center">
            <Users className="w-4 h-4" />
          </span>
          <span>
            Staff at {name} · {activeCount} active
          </span>
        </span>
      </summary>

      <section className="mt-4 pt-4 border-t border-line space-y-4" aria-label={"Staff at " + name}>
        {accounts.length ? (
          <div className="divide-y divide-line rounded-xl border border-line bg-canvas/50 overflow-hidden">
            {accounts.map((account) => (
              <div
                key={account.id}
                className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-surface/60"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-full bg-surface-muted border border-line flex items-center justify-center font-semibold text-xs text-primary flex-shrink-0">
                    {account.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-sm text-ink break-words">
                      {account.name}
                    </p>
                    <p className="text-xs text-ink-muted break-all">{account.email}</p>
                    <div className="mt-1">
                      <Badge tone={account.isActive ? "success" : "neutral"} dot>
                        <Shield className="w-3 h-3" />
                        <span>
                          {roleLabels[account.role] ?? account.role} ·{" "}
                          {account.isActive ? "Active" : "Inactive"}
                        </span>
                      </Badge>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  className="btn-outline px-3 py-2 min-h-[44px] text-xs"
                  disabled={busy}
                  aria-label={(account.isActive ? "Deactivate " : "Reactivate ") + account.name}
                  onClick={() =>
                    void update("PATCH", {
                      staffId: account.id,
                      isActive: !account.isActive,
                    })
                  }
                >
                  {account.isActive ? "Deactivate" : "Reactivate"}
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-ink-muted">No staff accounts for this restaurant.</p>
        )}

        <details className="rounded-xl border border-line bg-canvas/70 p-3.5">
          <summary className="cursor-pointer text-sm font-semibold text-ink inline-flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-primary" />
            <span>Add staff to {name}</span>
          </summary>

          <form
            className="mt-4 pt-3 border-t border-line grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-2xl"
            onSubmit={async (event) => {
              event.preventDefault();
              const form = event.currentTarget;
              if (await update("POST", Object.fromEntries(new FormData(form)))) {
                form.reset();
              }
            }}
          >
            <label className="block text-xs font-medium text-ink-muted">
              Name
              <input className="input mt-1" name="name" required />
            </label>
            <label className="block text-xs font-medium text-ink-muted">
              Email
              <input className="input mt-1" name="email" type="email" required suppressHydrationWarning />
            </label>
            <label className="block text-xs font-medium text-ink-muted">
              Password
              <input
                className="input mt-1"
                name="password"
                type="password"
                minLength={10}
                maxLength={72}
                autoComplete="new-password"
                required
              />
            </label>
            <label className="block text-xs font-medium text-ink-muted">
              Role
              <select className="input mt-1" name="role">
                {Object.entries(roleLabels).map(([role, label]) => (
                  <option key={role} value={role}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <div className="sm:col-span-2 pt-1">
              <button className="btn-primary text-xs sm:text-sm" disabled={busy}>
                Create staff account
              </button>
            </div>
          </form>
        </details>

        {message && (
          <p className="text-xs font-medium text-primary" role="status">
            {message}
          </p>
        )}
      </section>
    </details>
  );
}

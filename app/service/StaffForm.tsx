"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Users, UserPlus, Shield, KeyRound, Copy, Check, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";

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
  const [resetTarget, setResetTarget] = useState<StaffAccount | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [copiedPwd, setCopiedPwd] = useState(false);

  function generateStrongPassword() {
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$";
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    const pwd = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
    setNewPassword(pwd);
    setCopiedPwd(false);
  }

  async function update(
    method: "POST" | "PATCH",
    details: object,
    successText?: string,
  ) {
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
        successText ??
          (method === "POST" ? "Staff account created." : "Staff access updated."),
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

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    className="btn-secondary px-3 py-2 min-h-[44px] text-xs"
                    disabled={busy}
                    aria-label={"Reset password for " + account.name}
                    onClick={() => {
                      setResetTarget(account);
                      setNewPassword("");
                      setCopiedPwd(false);
                    }}
                  >
                    <KeyRound className="w-3.5 h-3.5 text-primary" />
                    <span>Reset password</span>
                  </button>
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

      <Modal
        open={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        title={resetTarget ? `Reset password · ${resetTarget.name}` : "Reset password"}
        subtitle={
          resetTarget
            ? `${resetTarget.email} (${roleLabels[resetTarget.role] ?? resetTarget.role})`
            : undefined
        }
        maxWidthClass="max-w-md"
      >
        {resetTarget && (
          <form
            className="space-y-4"
            onSubmit={async (event) => {
              event.preventDefault();
              const ok = await update(
                "PATCH",
                {
                  action: "resetPassword",
                  staffId: resetTarget.id,
                  password: newPassword,
                },
                `Password updated for ${resetTarget.name}. Active sessions revoked.`,
              );
              if (ok) {
                setResetTarget(null);
                setNewPassword("");
              }
            }}
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="reset-staff-password"
                  className="text-xs font-medium text-ink-muted"
                >
                  New password (min 10 characters)
                </label>
                <button
                  type="button"
                  onClick={generateStrongPassword}
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Generate</span>
                </button>
              </div>
              <div className="flex items-center gap-2">
                <input
                  id="reset-staff-password"
                  type="text"
                  minLength={10}
                  maxLength={72}
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter at least 10 characters"
                  className="input font-mono text-xs sm:text-sm"
                />
                {newPassword && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!navigator.clipboard) return;
                      void navigator.clipboard.writeText(newPassword).then(() => {
                        setCopiedPwd(true);
                        setTimeout(() => setCopiedPwd(false), 1500);
                      });
                    }}
                    aria-label="Copy generated password"
                    className="btn-outline px-3 py-2 min-h-[40px]"
                  >
                    {copiedPwd ? (
                      <Check className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                )}
              </div>
            </div>

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="btn-secondary flex-1 text-xs sm:text-sm"
              >
                Cancel
              </button>
              <button disabled={busy} className="btn-primary flex-1 text-xs sm:text-sm">
                <KeyRound className="w-4 h-4" />
                <span>Save password</span>
              </button>
            </div>
          </form>
        )}
      </Modal>
    </details>
  );
}

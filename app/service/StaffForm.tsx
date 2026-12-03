"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type StaffAccount = { id: string; name: string; email: string; role: string; isActive: boolean };
const roleLabels: Record<string, string> = { reception: "Reception", kitchen: "Kitchen", waiter: "Waiter" };

export default function StaffForm({ restaurantId, name, accounts }: {
  restaurantId: string; name: string; accounts: StaffAccount[];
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
      setMessage(method === "POST" ? "Staff account created." : "Staff access updated.");
      router.refresh();
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not update staff access.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  return <details className="mb-5 border-t border-slate-200 pt-4">
    <summary className="cursor-pointer">Staff at {name} · {accounts.filter(account => account.isActive).length} active</summary>
    <section className="mt-4" aria-label={"Staff at " + name}>
      {accounts.length ? <ul className="divide-y divide-slate-200">
        {accounts.map(account => <li key={account.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div className="min-w-0">
            <p className="font-medium break-words">{account.name}</p>
            <p className="text-sm break-all">{account.email}</p>
            <p className="text-sm text-slate-600">{roleLabels[account.role] ?? account.role} · {account.isActive ? "Active" : "Inactive"}</p>
          </div>
          <button className="btn-secondary min-h-11" disabled={busy}
            aria-label={(account.isActive ? "Deactivate " : "Reactivate ") + account.name}
            onClick={() => void update("PATCH", { staffId: account.id, isActive: !account.isActive })}>
            {account.isActive ? "Deactivate" : "Reactivate"}
          </button>
        </li>)}
      </ul> : <p>No staff accounts for this restaurant.</p>}
      <details className="mt-4">
        <summary className="cursor-pointer">Add staff to {name}</summary>
        <form className="mt-4 grid gap-3 max-w-sm" onSubmit={async event => {
          event.preventDefault();
          const form = event.currentTarget;
          if (await update("POST", Object.fromEntries(new FormData(form)))) form.reset();
        }}>
          <label>Name<input className="input" name="name" required /></label>
          <label>Email<input className="input" name="email" type="email" required /></label>
          <label>Password<input className="input" name="password" type="password" minLength={10} maxLength={72} autoComplete="new-password" required /></label>
          <label>Role<select className="input" name="role">
            {Object.entries(roleLabels).map(([role, label]) => <option key={role} value={role}>{label}</option>)}
          </select></label>
          <button className="service-action" disabled={busy}>Create staff account</button>
        </form>
      </details>
      <p className="mt-2 text-sm" role="status">{message}</p>
    </section>
  </details>;
}

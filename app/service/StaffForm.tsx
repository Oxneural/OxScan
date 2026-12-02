"use client";
import { useState } from "react";
export default function StaffForm({ restaurantId, name }: { restaurantId: string; name: string }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  return <details className="mt-8 border-t pt-4"><summary className="cursor-pointer">Add staff to {name}</summary>
    <form className="mt-4 grid gap-3 max-w-sm" onSubmit={async e => {
      e.preventDefault(); const form = e.currentTarget; setBusy(true); setMessage("");
      try {
        const res = await fetch("/api/staff", { method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...Object.fromEntries(new FormData(form)), restaurantId }) });
        setMessage(res.ok ? "Staff account created." : (await res.json()).error);
        if (res.ok) form.reset();
      } catch { setMessage("Connection failed. Try again."); } finally { setBusy(false); }
    }}>
      <label>Name<input className="input" name="name" required /></label>
      <label>Email<input className="input" name="email" type="email" required /></label>
      <label>Password<input className="input" name="password" type="password" minLength={10} maxLength={72} autoComplete="new-password" required /></label>
      <label>Role<select className="input" name="role"><option value="reception">Reception</option><option value="kitchen">Kitchen</option></select></label>
      <button className="service-action" disabled={busy}>Create staff account</button>
      <p role="status">{message}</p>
    </form></details>;
}

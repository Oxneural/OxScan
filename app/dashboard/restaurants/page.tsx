// app/dashboard/restaurants/page.tsx
"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Plus,
  Store,
  QrCode,
  Trash2,
  Edit2,
  ScanLine,
  Eye,
  Download,
  Check,
  AlertCircle,
  UtensilsCrossed,
  Search,
  LayoutList,
  LayoutGrid,
  ConciergeBell,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { DataTable, type DataColumn } from "@/components/ui/DataTable";
import { Modal } from "@/components/ui/Modal";

type Restaurant = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  googleReviewUrl?: string | null;
  isActive: boolean;
  logoUrl: string | null;
  _count: {
    scanLogs: number;
    categories?: number;
    tables?: number;
    orders?: number;
  };
  qrCodes: Array<{ qrDataUrl: string; menuUrl: string; totalScans: number }>;
};

type FormData = {
  name: string;
  description: string;
  address: string;
  phone: string;
  email: string;
  logoUrl: string;
  googleReviewUrl: string;
  restaurantType: "family" | "chinese";
};

const defaultForm: FormData = {
  name: "",
  description: "",
  address: "",
  phone: "",
  email: "",
  logoUrl: "",
  googleReviewUrl: "",
  restaurantType: "family",
};

function QRModal({
  restaurant,
  onClose,
}: {
  restaurant: Restaurant;
  onClose: () => void;
}) {
  const qr = restaurant.qrCodes[0];
  const [generating, setGenerating] = useState(!qr?.qrDataUrl);
  const [qrData, setQrData] = useState(qr?.qrDataUrl || "");

  useEffect(() => {
    const currentOrigin = typeof window !== "undefined" ? window.location.origin : "";
    const isLocalhost = (url: string) =>
      url.includes("localhost") || url.includes("127.0.0.1") || url.includes("0.0.0.0");

    const storedIsLocal = qr?.menuUrl ? isLocalhost(qr.menuUrl) : false;
    const currentIsLocal = isLocalhost(currentOrigin);

    let needsRegen = !qrData;
    if (qr?.menuUrl) {
      if (storedIsLocal) {
        needsRegen = true;
      } else if (!currentIsLocal && !qr.menuUrl.startsWith(currentOrigin)) {
        needsRegen = true;
      }
    }

    if (needsRegen) {
      setGenerating(true);
      fetch(`/api/restaurants/${restaurant.id}/qrcode`, { method: "POST" })
        .then((r) => r.json())
        .then((d) => {
          setQrData(d.qrCode?.qrDataUrl || "");
          setGenerating(false);
        });
    }
  }, [restaurant.id, qrData, qr?.menuUrl]);

  const currentOrigin = typeof window !== "undefined" ? window.location.origin : "";
  const isLocalhost = (url: string) =>
    url.includes("localhost") || url.includes("127.0.0.1") || url.includes("0.0.0.0");
  const menuUrl =
    qr?.menuUrl && (!isLocalhost(qr.menuUrl) || isLocalhost(currentOrigin))
      ? qr.menuUrl
      : `${currentOrigin}/menu/${restaurant.slug}`;

  return (
    <Modal
      open
      onClose={onClose}
      title={`${restaurant.name} · QR Code`}
      subtitle="Share or download the public menu QR code"
      maxWidthClass="max-w-sm"
      footer={
        <>
          <a
            href={`/menu/${restaurant.slug}`}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-secondary flex-1 text-sm"
          >
            <Eye className="w-4 h-4" />
            <span>Preview</span>
          </a>
          {qrData && (
            <a
              href={qrData}
              download={`qr-${restaurant.slug}.png`}
              className="btn-primary flex-1 text-sm"
            >
              <Download className="w-4 h-4" />
              <span>Download</span>
            </a>
          )}
        </>
      }
    >
      <div className="bg-canvas border border-line rounded-xl p-5 flex items-center justify-center min-h-[220px]">
        {generating ? (
          <div className="flex flex-col items-center gap-2">
            <div className="w-8 h-8 border-3 border-primary border-t-transparent rounded-full animate-spin" />
            <p className="text-sm text-ink-muted">Generating QR code…</p>
          </div>
        ) : qrData ? (
          <Image src={qrData} alt="QR Code" width={200} height={200} />
        ) : (
          <p className="text-sm text-ink-muted">Failed to generate</p>
        )}
      </div>

      <div className="mt-4 p-3 bg-canvas border border-line rounded-xl">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted mb-1">
          Menu URL
        </p>
        <p className="text-xs text-primary break-all">{menuUrl}</p>
      </div>
    </Modal>
  );
}

function RestaurantForm({
  initial,
  onSave,
  onClose,
}: {
  initial?: Partial<FormData & { id: string }>;
  onSave: () => void;
  onClose: () => void;
}) {
  const [form, setForm] = useState<FormData>({ ...defaultForm, ...initial });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const url = initial?.id ? `/api/restaurants/${initial.id}` : "/api/restaurants";
      const method = initial?.id ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (!res.ok) {
        const d = await res.json();
        setError(d.error || "Failed to save");
        return;
      }
      onSave();
      onClose();
    } catch {
      setError("Network error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={initial?.id ? "Edit Restaurant" : "Add Restaurant"}
      subtitle={
        initial?.id
          ? "Update restaurant profile details"
          : "Create a new restaurant with default categories"
      }
      maxWidthClass="max-w-md"
    >
      {error && (
        <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-sm mb-4">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {!initial?.id && (
          <div>
            <label className="block text-xs font-medium text-ink-muted mb-1.5">
              Restaurant Type *
            </label>
            <div className="grid grid-cols-2 gap-3">
              {(["family", "chinese"] as const).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setForm({ ...form, restaurantType: type })}
                  className={`py-3 px-3 rounded-xl text-xs sm:text-sm font-medium transition-all border-2 ${
                    form.restaurantType === type
                      ? "border-primary bg-primary-soft/60 text-primary-active"
                      : "border-line text-ink-muted hover:border-line-strong"
                  }`}
                >
                  {type === "family" ? "🍛 Family Restaurant" : "🥢 Chinese Restaurant"}
                </button>
              ))}
            </div>
          </div>
        )}

        {[
          { key: "name", label: "Restaurant Name *", placeholder: "Spice Garden" },
          { key: "description", label: "Description", placeholder: "Authentic Indian cuisine..." },
          { key: "address", label: "Address", placeholder: "12, MG Road, Mumbai" },
          { key: "phone", label: "Phone", placeholder: "+91 98765 43210" },
          { key: "email", label: "Email", placeholder: "hello@restaurant.com" },
          { key: "logoUrl", label: "Logo URL", placeholder: "https://..." },
          {
            key: "googleReviewUrl",
            label: "Google Review Link (Optional)",
            placeholder: "https://g.page/r/.../review",
          },
        ].map(({ key, label, placeholder }) => (
          <div key={key}>
            <label className="block text-xs font-medium text-ink-muted mb-1.5">
              {label}
            </label>
            <input
              type={key === "email" ? "email" : "text"}
              value={form[key as keyof FormData] as string}
              onChange={(e) => setForm({ ...form, [key]: e.target.value })}
              placeholder={placeholder}
              required={key === "name"}
              className="input"
            />
          </div>
        ))}

        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className="flex-1 btn-secondary text-sm">
            Cancel
          </button>
          <button type="submit" disabled={saving} className="flex-1 btn-primary text-sm">
            {saving ? (
              <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <Check className="w-4 h-4" />
            )}
            <span>{initial?.id ? "Save Changes" : "Create"}</span>
          </button>
        </div>
      </form>
    </Modal>
  );
}

function RestaurantLogo({ src, name }: { src: string | null; name: string }) {
  const [error, setError] = useState(false);
  const safeSrc = src && (/^\/(?!\/)|^https?:\/\//i.test(src)) ? src : null;

  if (!safeSrc || error) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-surface-muted">
        <Store className="w-5 h-5 text-ink-soft" />
      </div>
    );
  }

  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src={safeSrc}
      alt={name}
      width={48}
      height={48}
      className="object-cover w-full h-full"
      onError={() => setError(true)}
    />
  );
}

export default function RestaurantsPage() {
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [viewMode, setViewMode] = useState<"table" | "cards">("table");
  const [showForm, setShowForm] = useState(false);
  const [editTarget, setEditTarget] = useState<Restaurant | null>(null);
  const [qrTarget, setQrTarget] = useState<Restaurant | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch("/api/restaurants");
      const data = await res.json();
      setRestaurants(data.restaurants || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function handleDelete(id: string) {
    if (!confirm("Delete this restaurant? This cannot be undone.")) return;
    setDeleting(id);
    await fetch(`/api/restaurants/${id}`, { method: "DELETE" });
    await load();
    setDeleting(null);
  }

  const filtered = restaurants.filter((r) => {
    const q = search.trim().toLowerCase();
    const matchesQuery =
      !q ||
      r.name.toLowerCase().includes(q) ||
      r.slug.toLowerCase().includes(q) ||
      (r.address?.toLowerCase().includes(q) ?? false);
    const matchesStatus =
      statusFilter === "all" ||
      (statusFilter === "active" ? r.isActive : !r.isActive);
    return matchesQuery && matchesStatus;
  });

  const columns: DataColumn<Restaurant>[] = [
    {
      key: "restaurant",
      header: "Restaurant",
      render: (r) => (
        <div className="flex items-center gap-3 min-w-[180px]">
          <div className="w-10 h-10 rounded-xl bg-surface-muted overflow-hidden flex-shrink-0 border border-line">
            <RestaurantLogo src={r.logoUrl} name={r.name} />
          </div>
          <div className="min-w-0">
            <p className="font-semibold text-ink truncate">{r.name}</p>
            <p className="text-xs text-ink-muted truncate">
              {r.address || `/${r.slug}`}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (r) => (
        <Badge tone={r.isActive ? "success" : "neutral"} dot>
          {r.isActive ? "Active" : "Inactive"}
        </Badge>
      ),
    },
    {
      key: "tables",
      header: "Tables",
      align: "right",
      render: (r) => r._count.tables ?? 0,
    },
    {
      key: "orders",
      header: "Orders",
      align: "right",
      render: (r) => (r._count.orders ?? 0).toLocaleString("en-IN"),
    },
    {
      key: "scans",
      header: "Scans",
      align: "right",
      render: (r) => r._count.scanLogs.toLocaleString("en-IN"),
    },
    {
      key: "manage",
      header: "Operations",
      render: (r) => (
        <div className="inline-flex items-center gap-1.5">
          <Link
            href={`/dashboard/restaurants/${r.id}/menu`}
            prefetch={false}
            className="px-2.5 py-1.5 rounded-lg border border-line bg-canvas hover:bg-surface-subtle text-xs font-medium text-ink inline-flex items-center gap-1"
          >
            <UtensilsCrossed className="w-3.5 h-3.5 text-primary" />
            <span>Menu</span>
          </Link>
          <Link
            href={`/service?restaurant=${r.id}`}
            prefetch={false}
            className="px-2.5 py-1.5 rounded-lg bg-primary-soft/70 hover:bg-primary-soft text-xs font-semibold text-primary-active inline-flex items-center gap-1"
          >
            <ConciergeBell className="w-3.5 h-3.5" />
            <span>Service</span>
          </Link>
        </div>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      render: (r) => (
        <div className="inline-flex items-center gap-1.5">
          <a
            href={`/menu/${r.slug}`}
            target="_blank"
            rel="noopener noreferrer"
            className="w-8 h-8 rounded-lg flex items-center justify-center border border-line bg-canvas hover:bg-surface-muted text-ink-muted"
            title="View Menu"
          >
            <Eye className="w-3.5 h-3.5" />
          </a>
          <button
            type="button"
            onClick={() => setQrTarget(r)}
            className="w-8 h-8 rounded-lg flex items-center justify-center bg-primary-soft/70 hover:bg-primary-soft text-primary-active"
            title="QR Code"
          >
            <QrCode className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setEditTarget(r)}
            className="w-8 h-8 rounded-lg flex items-center justify-center border border-line bg-canvas hover:bg-surface-muted text-ink-muted"
            title="Edit"
          >
            <Edit2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void handleDelete(r.id)}
            disabled={deleting === r.id}
            className="w-8 h-8 rounded-lg flex items-center justify-center bg-red-50 hover:bg-red-100 text-red-600 disabled:opacity-50"
            title="Delete"
          >
            {deleting === r.id ? (
              <span className="w-3 h-3 border-2 border-red-400 border-t-transparent rounded-full animate-spin" />
            ) : (
              <Trash2 className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5 max-w-7xl">
      {/* Toolbar */}
      <div className="card p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[200px]">
          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-soft" />
            <input
              type="text"
              placeholder="Search restaurants..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="input pl-9 py-2 text-xs sm:text-sm"
            />
          </div>

          <div className="ui-tabs" role="group" aria-label="Status filter">
            {(["all", "active", "inactive"] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`ui-tab capitalize ${statusFilter === status ? "ui-tab-active" : ""}`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="ui-tabs hidden sm:inline-flex" role="group" aria-label="View mode">
            <button
              type="button"
              onClick={() => setViewMode("table")}
              aria-label="Table view"
              className={`ui-tab px-2.5 ${viewMode === "table" ? "ui-tab-active" : ""}`}
            >
              <LayoutList className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode("cards")}
              aria-label="Cards view"
              className={`ui-tab px-2.5 ${viewMode === "cards" ? "ui-tab-active" : ""}`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowForm(true)}
            className="btn-primary text-xs sm:text-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Add Restaurant</span>
          </button>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="flex items-center justify-center h-48">
          <div className="w-8 h-8 border-3 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      ) : restaurants.length === 0 ? (
        <div className="card p-12 text-center">
          <Store className="w-12 h-12 text-ink-soft mx-auto mb-3" />
          <p className="text-ink font-medium">No restaurants yet</p>
          <p className="text-ink-muted text-sm mt-1">Create your first one to get started</p>
          <button type="button" onClick={() => setShowForm(true)} className="btn-primary mt-4 text-sm">
            Create Restaurant
          </button>
        </div>
      ) : viewMode === "table" ? (
        <DataTable
          title="All Restaurants"
          subtitle={`${filtered.length} of ${restaurants.length} venues shown`}
          columns={columns}
          rows={filtered}
          rowKey={(r) => r.id}
          emptyTitle="No matching restaurants"
          emptyDescription="Try clearing your search or status filter."
        />
      ) : (
        <div className="grid gap-3.5">
          {filtered.map((r) => (
            <div
              key={r.id}
              className="card p-5 flex flex-col sm:flex-row sm:items-center gap-4"
            >
              <div className="flex items-center gap-4 flex-1 min-w-0">
                <div className="w-12 h-12 rounded-xl bg-surface-muted overflow-hidden flex-shrink-0 border border-line">
                  <RestaurantLogo src={r.logoUrl} name={r.name} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-semibold text-ink text-sm">{r.name}</h3>
                    <Badge tone={r.isActive ? "success" : "neutral"} dot>
                      {r.isActive ? "Active" : "Inactive"}
                    </Badge>
                  </div>
                  {r.description && (
                    <p className="text-xs text-ink-muted mt-0.5 line-clamp-1">{r.description}</p>
                  )}
                  <div className="flex flex-wrap items-center gap-3 mt-1.5 text-xs text-ink-muted">
                    <span className="inline-flex items-center gap-1">
                      <ScanLine className="w-3 h-3" />
                      {r._count.scanLogs} scans
                    </span>
                    <span>{r._count.tables ?? 0} tables</span>
                    <span>{r._count.orders ?? 0} orders</span>
                    {r.address && <span className="truncate max-w-48">{r.address}</span>}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
                <a
                  href={`/menu/${r.slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-8 h-8 rounded-xl flex items-center justify-center bg-canvas border border-line hover:bg-surface-muted text-ink-muted"
                  title="View Menu"
                >
                  <Eye className="w-4 h-4" />
                </a>
                <Link
                  href={`/dashboard/restaurants/${r.id}/menu`}
                  className="w-8 h-8 rounded-xl flex items-center justify-center bg-canvas border border-line hover:bg-surface-muted text-ink-muted"
                  title="Manage Menu Items"
                >
                  <UtensilsCrossed className="w-4 h-4" />
                </Link>
                <button
                  type="button"
                  onClick={() => setQrTarget(r)}
                  className="w-8 h-8 rounded-xl flex items-center justify-center bg-primary-soft/70 hover:bg-primary-soft text-primary-active"
                  title="QR Code"
                >
                  <QrCode className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setEditTarget(r)}
                  className="w-8 h-8 rounded-xl flex items-center justify-center bg-canvas border border-line hover:bg-surface-muted text-ink-muted"
                  title="Edit"
                >
                  <Edit2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(r.id)}
                  disabled={deleting === r.id}
                  className="w-8 h-8 rounded-xl flex items-center justify-center bg-red-50 hover:bg-red-100 text-red-600 disabled:opacity-50"
                  title="Delete"
                >
                  {deleting === r.id ? (
                    <span className="w-3 h-3 border-2 border-red-400 border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <Trash2 className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {(showForm || editTarget) && (
        <RestaurantForm
          initial={
            editTarget
              ? {
                  ...editTarget,
                  description: editTarget.description ?? "",
                  address: editTarget.address ?? "",
                  phone: editTarget.phone ?? "",
                  email: editTarget.email ?? "",
                  logoUrl: editTarget.logoUrl ?? "",
                  googleReviewUrl: editTarget.googleReviewUrl ?? "",
                }
              : undefined
          }
          onSave={() => void load()}
          onClose={() => {
            setShowForm(false);
            setEditTarget(null);
          }}
        />
      )}
      {qrTarget && <QRModal restaurant={qrTarget} onClose={() => setQrTarget(null)} />}
    </div>
  );
}

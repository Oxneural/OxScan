// app/dashboard/restaurants/[id]/menu/page.tsx
"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import Image from "@/components/FoodPhoto";
import {
  Plus,
  ArrowLeft,
  Pencil,
  Trash2,
  Check,
  AlertCircle,
  UtensilsCrossed,
  Search,
  RotateCcw,
} from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Modal } from "@/components/ui/Modal";
import { formatPrice } from "@/lib/utils";

type Category = {
  id: string;
  name: string;
  icon: string | null;
  menuItems: MenuItem[];
};

type MenuItem = {
  id: string;
  name: string;
  description: string | null;
  price: number;
  imageUrl: string | null;
  isVeg: boolean;
  isAvailable: boolean;
  archived: boolean;
  isFeatured: boolean;
};

type Restaurant = {
  id: string;
  name: string;
  categories: Category[];
};

const emptyItem = {
  name: "",
  description: "",
  price: "",
  imageUrl: "",
  isVeg: true,
  isAvailable: true,
  isFeatured: false,
  categoryId: "",
};

function ItemForm({
  categoryId,
  categories,
  initial,
  onSave,
  onClose,
}: {
  categoryId: string;
  categories: Category[];
  initial?: MenuItem & { categoryId: string };
  onSave: () => void;
  onClose: () => void;
}) {
  const { id: restaurantId } = useParams();
  const [form, setForm] = useState({
    ...emptyItem,
    categoryId,
    ...(initial
      ? {
          ...initial,
          price: String(initial.price),
          categoryId: initial.categoryId || categoryId,
        }
      : {}),
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const payload = {
        ...form,
        description: form.description ?? "",
        imageUrl: form.imageUrl ?? "",
        price: parseFloat(form.price),
      };
      const url = initial?.id ? `/api/menu/${initial.id}` : "/api/menu";
      const method = initial?.id ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const d = await res.json();
        setError(d.error || "Save failed");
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
      title={initial ? "Edit Item" : "Add Menu Item"}
      subtitle="Configure dish details, photo, and availability"
      maxWidthClass="max-w-md"
    >
      {error && (
        <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-sm mb-4">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-medium text-ink-muted mb-1.5">
            Category *
          </label>
          <select
            value={form.categoryId}
            onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
            className="input"
            required
          >
            <option value="">Select category</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.icon} {c.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-ink-muted mb-1.5">
            Item Name *
          </label>
          <input
            type="text"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="Butter Chicken"
            required
            className="input"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-ink-muted mb-1.5">
            Description
          </label>
          <textarea
            value={form.description ?? ""}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="Tender chicken in rich, creamy tomato-based sauce..."
            rows={2}
            className="input resize-none"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-ink-muted mb-1.5">
            Price (₹) *
          </label>
          <input
            type="number"
            value={form.price}
            onChange={(e) => setForm({ ...form, price: e.target.value })}
            placeholder="280"
            min="0"
            step="0.01"
            required
            className="input"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-ink-muted mb-1.5">
            Image URL
          </label>
          <input
            type="text"
            value={form.imageUrl ?? ""}
            onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
            placeholder="https://images.unsplash.com/..."
            className="input"
          />
        </div>

        <label className="block text-xs font-medium text-ink-muted">
          Upload food photo
          <input
            className="input mt-1.5"
            type="file"
            accept="image/png,image/webp,image/jpeg"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              setSaving(true);
              setError("");
              try {
                const res = await fetch("/api/images?restaurant=" + restaurantId, {
                  method: "POST",
                  body: file,
                });
                const result = await res.json();
                if (!res.ok) throw new Error(result.error);
                setForm((prev) => ({ ...prev, imageUrl: result.url }));
              } catch (err) {
                setError(err instanceof Error ? err.message : "Upload failed.");
              } finally {
                setSaving(false);
              }
            }}
          />
        </label>

        <div className="grid grid-cols-3 gap-2.5">
          {[
            { key: "isVeg", label: "Veg", activeClass: "bg-emerald-600 text-white border-transparent" },
            { key: "isAvailable", label: "Available", activeClass: "bg-primary text-white border-transparent" },
            { key: "isFeatured", label: "Featured", activeClass: "bg-terracotta text-white border-transparent" },
          ].map(({ key, label, activeClass }) => (
            <button
              key={key}
              type="button"
              onClick={() => setForm({ ...form, [key]: !form[key as keyof typeof form] })}
              className={`py-2 px-3 rounded-xl text-xs font-semibold transition-all border ${
                form[key as keyof typeof form]
                  ? activeClass
                  : "bg-canvas text-ink-muted border-line"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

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
            <span>{initial ? "Save Changes" : "Add Item"}</span>
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default function MenuManagePage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;

  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editItem, setEditItem] = useState<(MenuItem & { categoryId: string }) | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/restaurants/${id}`);
      const data = await res.json();
      setRestaurant(data.restaurant);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleDelete(itemId: string, archived: boolean) {
    setDeleting(itemId);
    await fetch(`/api/menu/${itemId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ archived: !archived }),
    });
    await load();
    setDeleting(null);
  }

  async function toggleAvailability(item: MenuItem) {
    setDeleting(item.id);
    await fetch(`/api/menu/${item.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isAvailable: !item.isAvailable }),
    });
    await load();
    setDeleting(null);
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-3 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!restaurant) return <div className="text-sm text-ink-muted">Restaurant not found</div>;

  const q = search.trim().toLowerCase();
  const allCategories = restaurant.categories.map((cat) => ({
    ...cat,
    menuItems: cat.menuItems.filter(
      (item) =>
        !q ||
        item.name.toLowerCase().includes(q) ||
        (item.description?.toLowerCase().includes(q) ?? false),
    ),
  }));

  const displayCategories =
    activeCategory === "all"
      ? allCategories
      : allCategories.filter((c) => c.id === activeCategory);

  const totalItems = restaurant.categories.reduce((s, c) => s + c.menuItems.length, 0);
  const defaultCategoryId = restaurant.categories[0]?.id || "";

  return (
    <div className="space-y-5 max-w-6xl">
      {/* Header Toolbar */}
      <div className="card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => router.back()}
            aria-label="Go back"
            className="w-9 h-9 rounded-xl flex items-center justify-center bg-canvas border border-line hover:bg-surface-muted transition-colors flex-shrink-0"
          >
            <ArrowLeft className="w-4 h-4 text-ink" />
          </button>
          <div className="min-w-0">
            <h2 className="font-display font-semibold text-ink text-lg truncate">
              {restaurant.name}
            </h2>
            <p className="text-xs text-ink-muted">
              {totalItems} menu items across {restaurant.categories.length} categories
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[180px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-soft" />
            <input
              type="text"
              placeholder="Search dishes..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="input pl-9 py-2 text-xs sm:text-sm"
            />
          </div>

          <button
            type="button"
            onClick={() => setShowForm(true)}
            className="btn-primary text-xs sm:text-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Add Item</span>
          </button>
        </div>
      </div>

      {/* Category tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setActiveCategory("all")}
          className={`flex-shrink-0 px-4 py-2 rounded-xl text-xs sm:text-sm font-medium transition-all border ${
            activeCategory === "all"
              ? "bg-primary text-white border-transparent shadow-sm"
              : "bg-surface text-ink-muted border-line hover:bg-surface-subtle"
          }`}
        >
          All ({totalItems})
        </button>
        {restaurant.categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setActiveCategory(cat.id)}
            className={`flex-shrink-0 flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-medium transition-all border ${
              activeCategory === cat.id
                ? "bg-primary text-white border-transparent shadow-sm"
                : "bg-surface text-ink-muted border-line hover:bg-surface-subtle"
            }`}
          >
            {cat.icon && <span>{cat.icon}</span>}
            <span>{cat.name}</span>
            <span className="opacity-75 text-xs">({cat.menuItems.length})</span>
          </button>
        ))}
      </div>

      {/* Items by category */}
      {displayCategories.map((cat) => (
        <section key={cat.id} className="space-y-3">
          <div className="flex items-center gap-2 px-1 pt-1">
            {cat.icon && <span className="text-lg">{cat.icon}</span>}
            <h3 className="font-display font-semibold text-ink text-base">{cat.name}</h3>
            <Badge tone="neutral">{cat.menuItems.length} items</Badge>
          </div>

          {cat.menuItems.length === 0 ? (
            <div className="card p-8 text-center text-ink-muted text-sm">
              No items in this category
            </div>
          ) : (
            <div className="grid gap-3">
              {cat.menuItems.map((item) => (
                <div
                  key={item.id}
                  className="card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-line-strong transition-all"
                >
                  <div className="flex items-center gap-4 flex-1 min-w-0">
                    {item.imageUrl ? (
                      <div className="relative w-14 h-14 rounded-xl overflow-hidden bg-surface-muted flex-shrink-0 border border-line">
                        <Image
                          src={item.imageUrl}
                          alt={item.name}
                          fill
                          className="object-cover"
                          sizes="56px"
                        />
                      </div>
                    ) : (
                      <div className="w-14 h-14 rounded-xl bg-surface-muted overflow-hidden flex-shrink-0 flex items-center justify-center border border-line">
                        <UtensilsCrossed className="w-6 h-6 text-ink-soft" />
                      </div>
                    )}

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`w-4 h-4 rounded border flex items-center justify-center flex-shrink-0 ${
                            item.isVeg
                              ? "border-emerald-500 bg-emerald-50"
                              : "border-red-500 bg-red-50"
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              item.isVeg ? "bg-emerald-500" : "bg-red-500"
                            }`}
                          />
                        </span>
                        <h4 className="font-semibold text-ink text-sm">{item.name}</h4>
                        {item.isFeatured && <Badge tone="warning">Featured</Badge>}
                        {item.archived && <Badge tone="neutral">Archived</Badge>}
                        {!item.isAvailable && <Badge tone="danger">Unavailable</Badge>}
                      </div>
                      {item.description && (
                        <p className="text-xs text-ink-muted mt-1 line-clamp-1">
                          {item.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 flex-shrink-0 pt-3 sm:pt-0 border-t sm:border-0 border-line">
                    <span className="font-semibold text-primary text-sm tabular-nums sm:mr-1">
                      {formatPrice(item.price)}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void toggleAvailability(item)}
                        disabled={deleting === item.id}
                        className="px-2.5 py-1.5 rounded-lg border border-line bg-canvas hover:bg-surface-subtle text-xs font-medium text-ink"
                      >
                        {item.isAvailable ? "Mark Sold Out" : "Mark Available"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditItem({ ...item, categoryId: cat.id })}
                        className="w-8 h-8 rounded-lg flex items-center justify-center border border-line bg-canvas hover:bg-surface-muted text-ink-muted"
                        title="Edit"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(item.id, item.archived)}
                        disabled={deleting === item.id}
                        className="w-8 h-8 rounded-lg flex items-center justify-center bg-red-50 hover:bg-red-100 text-red-600 disabled:opacity-50"
                        title={item.archived ? "Restore" : "Archive"}
                      >
                        {deleting === item.id ? (
                          <span className="w-3 h-3 border-2 border-red-400 border-t-transparent rounded-full animate-spin" />
                        ) : item.archived ? (
                          <RotateCcw className="w-3.5 h-3.5" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      ))}

      {(showForm || editItem) && (
        <ItemForm
          categoryId={editItem?.categoryId || defaultCategoryId}
          categories={restaurant.categories}
          initial={editItem || undefined}
          onSave={() => void load()}
          onClose={() => {
            setShowForm(false);
            setEditItem(null);
          }}
        />
      )}
    </div>
  );
}

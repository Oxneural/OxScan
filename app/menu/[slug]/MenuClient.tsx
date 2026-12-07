"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import {
  Search,
  X,
  Leaf,
  Phone,
  MapPin,
  ChevronUp,
  UtensilsCrossed,
  Flame,
  Sparkles,
  QrCode,
  ArrowLeft,
  Plus,
  Minus,
  KeyRound,
} from "lucide-react";
import Checkout from "@/components/Checkout";
import Image from "@/components/FoodPhoto";
import { generateQRCode } from "@/lib/qrcode";

type MenuItem = {
  id: string;
  name: string;
  description: string | null;
  price: number;
  imageUrl: string | null;
  isVeg: boolean;
  isFeatured: boolean;
  spiceLevel: number | null;
};

type Category = {
  id: string;
  name: string;
  slug: string;
  icon: string | null;
  menuItems: MenuItem[];
};

type Restaurant = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  address: string | null;
  phone: string | null;
  logoUrl: string | null;
  coverUrl: string | null;
  categories: Category[];
};

function VegDot({ isVeg }: { isVeg: boolean }) {
  return (
    <span
      className={`inline-flex items-center justify-center w-4 h-4 rounded border flex-shrink-0 ${
        isVeg
          ? "border-emerald-600/50 bg-emerald-50 text-emerald-600"
          : "border-red-600/50 bg-red-50 text-red-600"
      }`}
      title={isVeg ? "Vegetarian" : "Non-Vegetarian"}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full ${
          isVeg ? "bg-emerald-600" : "bg-red-600"
        }`}
      />
    </span>
  );
}

function MenuRow({
  item,
  onImageClick,
  onAdd,
  onRemove,
  quantity,
}: {
  quantity: number;
  onAdd?: () => void;
  onRemove?: () => void;
  item: MenuItem;
  onImageClick: (item: MenuItem) => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const displayPrice = `₹${item.price.toLocaleString("en-IN")}`;
  const hasPhoto = Boolean(
    item.imageUrl &&
      !imgFailed &&
      (/^\/(?!\/)|^https?:\/\//i.test(item.imageUrl)),
  );

  return (
    <div
      onClick={() => onImageClick(item)}
      className={`flex gap-3.5 sm:gap-4 p-3.5 sm:p-4 rounded-2xl border shadow-2xs hover:shadow-sm transition-all duration-200 group relative overflow-hidden items-center cursor-pointer ${
        quantity > 0
          ? "border-primary/60 bg-primary-soft/20"
          : "bg-surface border-line hover:border-line-strong"
      }`}
    >
      {hasPhoto && (
        <div className="w-[90px] h-[90px] sm:w-[108px] sm:h-[108px] rounded-xl overflow-hidden relative flex-shrink-0 bg-surface-muted border border-line self-center">
          <Image
            src={item.imageUrl!}
            alt={item.name}
            fill
            sizes="(max-width: 640px) 90px, 108px"
            className="object-cover transition-transform duration-500 group-hover:scale-105"
            loading="lazy"
            onError={() => setImgFailed(true)}
          />
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col justify-between gap-2.5">
        <div>
          <div className="flex items-start gap-2 flex-wrap">
            <div className="pt-0.5">
              <VegDot isVeg={item.isVeg} />
            </div>
            <h3 className="font-semibold text-ink text-[15px] sm:text-base leading-snug group-hover:text-primary transition-colors flex-1 min-w-[120px] break-words">
              {item.name}
            </h3>
            {item.isFeatured && (
              <span className="inline-flex items-center gap-0.5 text-[10px] bg-terracotta text-white font-semibold px-2 py-0.5 rounded-full flex-shrink-0">
                <Sparkles className="w-2.5 h-2.5" />
                <span>Chef&apos;s Pick</span>
              </span>
            )}
          </div>

          {item.description && (
            <p className="text-xs text-ink-muted mt-1 leading-relaxed line-clamp-2">
              {item.description}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <span className="text-primary text-sm sm:text-base font-bold tabular-nums">
              {displayPrice}
            </span>
            {item.spiceLevel !== null && item.spiceLevel > 0 && (
              <div className="flex gap-0.5 items-center" title={`Spice level ${item.spiceLevel}/3`}>
                {Array.from({ length: 3 }, (_, i) => (
                  <Flame
                    key={i}
                    className={`w-3 h-3 ${
                      i < item.spiceLevel!
                        ? "text-terracotta fill-terracotta"
                        : "text-line-strong"
                    }`}
                  />
                ))}
              </div>
            )}
          </div>

          {onAdd && (
            quantity > 0 && onRemove ? (
              <div
                className="inline-flex items-center rounded-xl border border-primary bg-primary text-white shadow-xs overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  aria-label={"Remove " + item.name}
                  onClick={onRemove}
                  className="px-2.5 py-2 hover:bg-primary-hover transition-colors min-h-[38px] flex items-center justify-center"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="px-2 text-xs font-bold tabular-nums">{quantity}</span>
                <button
                  type="button"
                  aria-label={"Add " + item.name}
                  onClick={onAdd}
                  className="px-2.5 py-2 hover:bg-primary-hover transition-colors min-h-[38px] flex items-center justify-center"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-primary/40 bg-surface-subtle hover:bg-primary hover:text-white text-primary-active text-xs font-semibold transition-colors min-h-[38px]"
                aria-label={"Add " + item.name}
                onClick={(e) => {
                  e.stopPropagation();
                  onAdd();
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            )
          )}
        </div>
      </div>
    </div>
  );
}

function RestaurantLogo({ src, name }: { src: string | null; name: string }) {
  const [error, setError] = useState(false);

  if (!src || error) {
    return (
      <div className="w-16 h-16 rounded-2xl bg-primary flex items-center justify-center flex-shrink-0 shadow-sm">
        <span className="text-white text-2xl font-display font-bold">
          {name[0]?.toUpperCase()}
        </span>
      </div>
    );
  }

  return (
    <div className="relative w-16 h-16 rounded-2xl overflow-hidden border border-line flex-shrink-0 shadow-sm bg-surface-muted">
      <Image
        src={src}
        alt={name}
        fill
        className="object-cover"
        onError={() => setError(true)}
      />
    </div>
  );
}

export default function MenuClient({
  restaurant,
  source,
  seating,
  needsCode = false,
}: {
  restaurant: Restaurant;
  source: "guest" | "reception" | "waiter";
  seating: { id: string; label: string } | null;
  needsCode?: boolean;
}) {
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  function change(id: string, delta: number) {
    setQuantities((previous) => ({
      ...previous,
      [id]: Math.max(0, Math.min(99, (previous[id] || 0) + delta)),
    }));
  }
  const [activeCategory, setActiveCategory] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [vegOnly, setVegOnly] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [selectedItem, setSelectedItem] = useState<MenuItem | null>(null);
  const [modalImgFailed, setModalImgFailed] = useState(false);

  const [showQrModal, setShowQrModal] = useState(false);
  const [currentUrl, setCurrentUrl] = useState("");
  const [qrImage, setQrImage] = useState("");
  useEffect(() => {
    if (showQrModal && currentUrl) {
      void generateQRCode(currentUrl).then(setQrImage);
    }
  }, [showQrModal, currentUrl]);
  const [copied, setCopied] = useState(false);

  const catRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    if (typeof window !== "undefined") {
      setCurrentUrl(window.location.origin + window.location.pathname);
    }
  }, []);

  const handleCopyLink = () => {
    if (currentUrl) {
      navigator.clipboard.writeText(currentUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  useEffect(() => {
    const handler = () => setShowScrollTop(window.scrollY > 300);
    window.addEventListener("scroll", handler);
    return () => window.removeEventListener("scroll", handler);
  }, []);

  const allItems = restaurant.categories.flatMap((c) => c.menuItems);

  const filteredCategories = restaurant.categories
    .map((cat) => ({
      ...cat,
      menuItems: cat.menuItems.filter((item) => {
        const matchSearch =
          !search ||
          item.name.toLowerCase().includes(search.toLowerCase()) ||
          (item.description?.toLowerCase().includes(search.toLowerCase()) ??
            false);
        return matchSearch && (!vegOnly || item.isVeg);
      }),
    }))
    .filter((cat) => cat.menuItems.length > 0);

  const displayCategories =
    activeCategory === "all"
      ? filteredCategories
      : filteredCategories.filter((cat) => cat.slug === activeCategory);

  const scrollToCategory = (slug: string) => {
    setActiveCategory(slug);
    setTimeout(() => {
      const el = catRefs.current[slug];
      if (el) {
        const y = el.getBoundingClientRect().top + window.scrollY - 130;
        window.scrollTo({ top: y, behavior: "smooth" });
      }
    }, 50);
  };

  const vegCount = allItems.filter((i) => i.isVeg).length;
  const nonVegCount = allItems.filter((i) => !i.isVeg).length;
  const featuredItems = allItems.filter(
    (item) => item.isFeatured && (!vegOnly || item.isVeg),
  );

  function openDishDetail(item: MenuItem) {
    setModalImgFailed(false);
    setSelectedItem(item);
  }

  function focusOtpPrompt() {
    const input = document.getElementById("seating-otp-input");
    if (!input) return;
    input.scrollIntoView({ behavior: "smooth", block: "center" });
    setTimeout(() => (input as HTMLInputElement).focus(), 250);
  }

  return (
    <div className="min-h-screen bg-canvas text-ink pb-28 relative overflow-x-hidden font-sans">
      <div className="max-w-[1200px] mx-auto px-4 pt-6 relative z-10">
        {source !== "guest" && (
          <Link
            className="btn-outline px-3 py-1.5 min-h-[36px] text-xs mb-4"
            href={"/service?restaurant=" + restaurant.id}
            prefetch={false}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to restaurant service</span>
          </Link>
        )}

        {/* Restaurant Header Card */}
        <div className="card p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <RestaurantLogo src={restaurant.logoUrl} name={restaurant.name} />
            <div className="min-w-0">
              <h1 className="text-2xl sm:text-3xl font-display font-semibold text-ink leading-tight">
                {restaurant.name}
              </h1>
              {restaurant.description && (
                <p className="text-xs sm:text-sm text-ink-muted mt-1 leading-relaxed max-w-xl">
                  {restaurant.description}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-2.5 text-xs text-ink-muted font-medium">
                {restaurant.address && (
                  <span className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-ink-soft flex-shrink-0" />
                    <span>{restaurant.address}</span>
                  </span>
                )}
                {restaurant.phone && (
                  <a
                    href={`tel:${restaurant.phone}`}
                    className="flex items-center gap-1.5 text-primary font-semibold hover:underline"
                  >
                    <Phone className="w-3.5 h-3.5 flex-shrink-0" />
                    <span>{restaurant.phone}</span>
                  </a>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 flex-shrink-0 self-end md:self-center">
            <div className="text-xs font-semibold hidden sm:flex items-center gap-2 bg-canvas px-3 py-2 rounded-xl border border-line">
              <span className="text-ink">{allItems.length} Dishes</span>
              <span className="text-line-strong">•</span>
              <span className="text-emerald-700">{vegCount} Veg</span>
              <span className="text-line-strong">•</span>
              <span className="text-red-600">{nonVegCount} Non-Veg</span>
            </div>

            <button
              type="button"
              onClick={() => setShowQrModal(true)}
              className="btn-outline px-3.5 py-2 min-h-[38px] text-xs"
              title="Show Menu QR Code"
            >
              <QrCode className="w-4 h-4 text-primary" />
              <span>Share QR</span>
            </button>
          </div>
        </div>

        {/* Sticky Search & Category Bar */}
        <div className="sticky top-0 z-30 bg-canvas/95 backdrop-blur-md pt-4 pb-3 border-b border-line mt-4">
          <div className="flex flex-col md:flex-row md:items-center gap-3 justify-between">
            <div className="relative max-w-sm w-full">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-soft" />
              <input
                type="text"
                placeholder="Search delicious dishes..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="input pl-10 pr-9 py-2.5"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink bg-surface-muted rounded-full p-1"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex gap-2 overflow-x-auto pb-1 scroll-smooth flex-1">
              <button
                type="button"
                onClick={() => setActiveCategory("all")}
                className={`flex-shrink-0 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all border ${
                  activeCategory === "all"
                    ? "bg-primary text-white border-transparent shadow-xs"
                    : "bg-surface text-ink-muted border-line hover:bg-surface-subtle"
                }`}
              >
                All Menu
              </button>

              {restaurant.categories.map((cat) => (
                <button
                  type="button"
                  key={cat.id}
                  onClick={() => scrollToCategory(cat.slug)}
                  className={`flex-shrink-0 flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all border ${
                    activeCategory === cat.slug
                      ? "bg-primary text-white border-transparent shadow-xs"
                      : "bg-surface text-ink-muted border-line hover:bg-surface-subtle"
                  }`}
                >
                  {cat.icon && <span className="text-sm">{cat.icon}</span>}
                  <span>{cat.name}</span>
                </button>
              ))}

              <button
                type="button"
                onClick={() => setVegOnly(!vegOnly)}
                className={`flex-shrink-0 flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all border ${
                  vegOnly
                    ? "bg-emerald-600 text-white border-transparent shadow-xs"
                    : "bg-surface text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                }`}
              >
                <Leaf className="w-3.5 h-3.5" />
                <span>Veg Only</span>
              </button>
            </div>
          </div>

          {needsCode && (
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-amber-950">
                <KeyRound className="w-3.5 h-3.5 text-amber-700 flex-shrink-0" />
                <span>Unlock your table with the 4-digit code to add items.</span>
              </span>
              <button
                type="button"
                onClick={focusOtpPrompt}
                className="font-semibold text-primary hover:underline flex-shrink-0"
              >
                Enter code ↑
              </button>
            </div>
          )}
        </div>

        {/* Menu Items */}
        <div className="py-6">
          {activeCategory === "all" && !search && featuredItems.length > 0 && (
            <section className="mb-8 space-y-3" aria-label="Chef picks">
              <div className="flex items-center gap-2 pb-2 border-b border-line">
                <Sparkles className="w-4 h-4 text-terracotta" />
                <h2 className="font-display font-semibold text-ink text-lg sm:text-xl">
                  Chef&apos;s Picks
                </h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {featuredItems.map((item) => (
                  <MenuRow
                    key={`featured-${item.id}`}
                    item={item}
                    quantity={quantities[item.id] || 0}
                    onAdd={seating ? () => change(item.id, 1) : undefined}
                    onRemove={seating ? () => change(item.id, -1) : undefined}
                    onImageClick={openDishDetail}
                  />
                ))}
              </div>
            </section>
          )}

          {displayCategories.length === 0 ? (
            <div className="card text-center py-20 px-6">
              <UtensilsCrossed className="w-11 h-11 text-ink-soft mx-auto mb-3" />
              <h3 className="text-ink font-display font-semibold text-lg">
                No dishes found
              </h3>
              <p className="text-ink-muted text-sm mt-1 max-w-xs mx-auto">
                We couldn&apos;t find any dishes matching your preference. Try
                adjusting your filters.
              </p>
              {(search || vegOnly || activeCategory !== "all") && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setVegOnly(false);
                    setActiveCategory("all");
                  }}
                  className="btn-secondary mt-4 text-xs"
                >
                  Reset all filters
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-8">
              {displayCategories.map((cat) => (
                <div
                  key={cat.id}
                  ref={(el) => {
                    catRefs.current[cat.slug] = el;
                  }}
                  className="scroll-mt-32"
                >
                  <div className="flex items-center gap-2 mb-3 pb-2 border-b border-line">
                    {cat.icon && <span className="text-xl">{cat.icon}</span>}
                    <h2 className="font-display font-semibold text-ink text-lg sm:text-xl">
                      {cat.name}{" "}
                      <span className="text-sm font-sans text-ink-muted font-normal">
                        ({cat.menuItems.length})
                      </span>
                    </h2>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {cat.menuItems.map((item) => (
                      <MenuRow
                        key={item.id}
                        item={item}
                        quantity={quantities[item.id] || 0}
                        onAdd={seating ? () => change(item.id, 1) : undefined}
                        onRemove={seating ? () => change(item.id, -1) : undefined}
                        onImageClick={openDishDetail}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Dish Detail Modal */}
      {selectedItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/55 backdrop-blur-xs"
          onClick={() => setSelectedItem(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-lg bg-surface rounded-2xl overflow-hidden shadow-2xl border border-line max-h-[90vh] flex flex-col"
          >
            <button
              type="button"
              onClick={() => setSelectedItem(null)}
              aria-label="Close dish preview"
              className="absolute right-3.5 top-3.5 z-10 bg-surface/90 hover:bg-surface text-ink rounded-full p-2 border border-line shadow-sm"
            >
              <X className="w-4 h-4" />
            </button>

            {selectedItem.imageUrl &&
            !modalImgFailed &&
            /^\/(?!\/)|^https?:\/\//i.test(selectedItem.imageUrl) ? (
              <div className="relative aspect-video w-full overflow-hidden bg-surface-muted flex-shrink-0 border-b border-line">
                <Image
                  src={selectedItem.imageUrl}
                  alt={selectedItem.name}
                  fill
                  className="object-cover"
                  onError={() => setModalImgFailed(true)}
                />
                <div className="absolute bottom-3 left-3 flex items-center gap-1.5">
                  <VegDot isVeg={selectedItem.isVeg} />
                  {selectedItem.isFeatured && (
                    <span className="inline-flex items-center gap-1 text-[10px] bg-terracotta text-white font-semibold px-2.5 py-0.5 rounded-full shadow-md">
                      <Sparkles className="w-2.5 h-2.5" />
                      <span>Chef&apos;s Pick</span>
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <div className="px-5 sm:px-6 pt-5 pb-3 border-b border-line bg-canvas/70 flex items-center gap-2 pr-14">
                <VegDot isVeg={selectedItem.isVeg} />
                <span className="text-xs font-medium text-ink-muted">
                  {selectedItem.isVeg ? "Vegetarian" : "Non-Vegetarian"}
                </span>
                {selectedItem.isFeatured && (
                  <span className="inline-flex items-center gap-1 text-[10px] bg-terracotta text-white font-semibold px-2.5 py-0.5 rounded-full">
                    <Sparkles className="w-2.5 h-2.5" />
                    <span>Chef&apos;s Pick</span>
                  </span>
                )}
              </div>
            )}

            <div className="p-5 sm:p-6 overflow-y-auto flex-1 bg-surface space-y-4">
              <div className="flex items-start justify-between gap-4">
                <h2 className="text-xl font-display font-semibold text-ink leading-snug">
                  {selectedItem.name}
                </h2>
                <span className="text-xl font-bold text-primary whitespace-nowrap tabular-nums">
                  ₹{selectedItem.price.toLocaleString("en-IN")}
                </span>
              </div>

              {selectedItem.spiceLevel !== null && selectedItem.spiceLevel > 0 && (
                <div className="inline-flex items-center gap-1.5 bg-terracotta-soft border border-terracotta/20 px-2.5 py-1 rounded-lg">
                  <span className="text-xs font-semibold text-terracotta">
                    Spice Level:
                  </span>
                  <div className="flex gap-0.5">
                    {Array.from({ length: 3 }, (_, i) => (
                      <Flame
                        key={i}
                        className={`w-3.5 h-3.5 ${
                          i < selectedItem.spiceLevel!
                            ? "text-terracotta fill-terracotta"
                            : "text-line-strong"
                        }`}
                      />
                    ))}
                  </div>
                </div>
              )}

              {selectedItem.description && (
                <div>
                  <h4 className="text-[11px] font-semibold text-ink-soft uppercase tracking-wider">
                    About this dish
                  </h4>
                  <p className="text-sm text-ink-muted mt-1 leading-relaxed">
                    {selectedItem.description}
                  </p>
                </div>
              )}

              {seating && (
                <div className="pt-2 border-t border-line flex items-center justify-between gap-3">
                  <span className="text-xs text-ink-muted">
                    Table {seating.label}
                  </span>
                  {(quantities[selectedItem.id] || 0) > 0 ? (
                    <div className="inline-flex items-center rounded-xl border border-primary bg-primary text-white overflow-hidden">
                      <button
                        type="button"
                        onClick={() => change(selectedItem.id, -1)}
                        className="px-3 py-2 hover:bg-primary-hover"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <span className="px-3 text-sm font-bold tabular-nums">
                        {quantities[selectedItem.id]}
                      </span>
                      <button
                        type="button"
                        onClick={() => change(selectedItem.id, 1)}
                        className="px-3 py-2 hover:bg-primary-hover"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => change(selectedItem.id, 1)}
                      className="btn-primary text-xs sm:text-sm"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add to order</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Share QR Modal */}
      {showQrModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/55 backdrop-blur-xs"
          onClick={() => setShowQrModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-sm bg-surface rounded-2xl p-6 shadow-2xl border border-line"
          >
            <button
              type="button"
              onClick={() => setShowQrModal(false)}
              aria-label="Close QR modal"
              className="absolute right-4 top-4 bg-canvas hover:bg-surface-muted text-ink-muted rounded-full p-2 border border-line"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="text-center mt-1">
              <h3 className="text-lg font-display font-semibold text-ink">
                Share QR Menu
              </h3>
              <p className="text-xs text-ink-muted mt-1">
                Scan to view the live digital menu
              </p>
            </div>

            <div className="bg-canvas rounded-2xl p-4 my-5 flex items-center justify-center min-h-[220px] border border-line">
              {qrImage ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={qrImage}
                  alt="Restaurant Menu QR Code"
                  className="w-48 h-48 object-contain"
                />
              ) : (
                <div className="w-8 h-8 border-3 border-primary border-t-transparent rounded-full animate-spin" />
              )}
            </div>

            <div className="p-2.5 bg-canvas border border-line rounded-xl flex items-center justify-between gap-2.5">
              <span className="text-xs text-ink-muted font-medium truncate flex-1">
                {currentUrl}
              </span>
              <button
                type="button"
                onClick={handleCopyLink}
                className="btn-primary px-3 py-1.5 min-h-[34px] text-xs flex-shrink-0"
              >
                {copied ? "Copied!" : "Copy Link"}
              </button>
            </div>
          </div>
        </div>
      )}

      {seating && (
        <Checkout
          sessionId={seating.id}
          table={seating.label}
          dishes={allItems}
          quantities={quantities}
          change={change}
          restaurantId={restaurant.id}
          source={source}
          clear={() => setQuantities({})}
        />
      )}

      {showScrollTop && !Object.values(quantities).some(Boolean) && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          aria-label="Scroll to top"
          className="fixed bottom-6 right-4 z-40 bg-primary hover:bg-primary-hover text-white w-11 h-11 rounded-full shadow-md transition-all flex items-center justify-center"
        >
          <ChevronUp className="w-5 h-5" />
        </button>
      )}
    </div>
  );
}

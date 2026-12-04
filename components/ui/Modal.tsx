"use client";

import { useEffect, type ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

/** Accessible dialog supporting centered modal and right slide-over drawer variants. */
export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  variant = "modal",
  maxWidthClass = "max-w-lg",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  variant?: "modal" | "drawer";
  maxWidthClass?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className={cn(
        "fixed inset-0 z-50 bg-ink/50 backdrop-blur-[2px] flex",
        variant === "drawer" ? "justify-end" : "items-center justify-center p-4",
      )}
      onClick={onClose}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
        className={cn(
          "bg-surface border border-line shadow-2xl flex flex-col w-full",
          variant === "drawer"
            ? cn("h-full max-w-md border-y-0 border-r-0 rounded-none sm:rounded-l-2xl", maxWidthClass)
            : cn("rounded-2xl max-h-[90dvh]", maxWidthClass),
        )}
      >
        <header className="px-5 py-4 border-b border-line flex items-start justify-between gap-3 flex-shrink-0">
          <div className="min-w-0">
            <h2 className="text-lg font-display font-semibold text-ink leading-snug truncate">
              {title}
            </h2>
            {subtitle && <p className="text-xs text-ink-muted mt-0.5 truncate">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface-muted transition-colors flex-shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <div className="p-5 overflow-y-auto flex-1 min-h-0">{children}</div>

        {footer && (
          <footer className="px-5 py-4 border-t border-line bg-canvas/60 flex flex-wrap items-center justify-end gap-2.5 flex-shrink-0">
            {footer}
          </footer>
        )}
      </section>
    </div>
  );
}

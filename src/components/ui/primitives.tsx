"use client";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import clsx from "clsx";
import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger";

export function Button({ variant = "secondary", size = "md", className, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md" }) {
  return (
    <button
      {...props}
      className={clsx(
        "ca-press inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg font-medium disabled:cursor-not-allowed disabled:opacity-50",
        size === "md" ? "min-h-11 px-4 text-[15px]" : "min-h-9 px-3 text-sm",
        variant === "primary" && "bg-accent text-accent-ink shadow-[0_6px_16px_-8px_var(--accent-glow)] hover:bg-accent-strong",
        variant === "secondary" && "border border-line-2 bg-surface text-ink hover:bg-sunk",
        variant === "ghost" && "text-ink-2 hover:bg-sunk hover:text-ink",
        variant === "danger" && "bg-danger text-white hover:brightness-95",
        className,
      )}
    />
  );
}

export function Chip({ className, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={clsx(
        "ca-press min-h-10 cursor-pointer rounded-full border border-line-2 bg-surface px-3.5 py-1.5 text-left text-sm text-ink hover:border-accent hover:bg-accent-soft hover:text-accent",
        className,
      )}
    />
  );
}

/** Bottom sheet on phones, right-hand drawer on laptops. Always has a visible close button (WCAG 2.5.7). */
export function Sheet({ open, onOpenChange, title, description, children, wide }: { open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: string; children: ReactNode; wide?: boolean }) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/35" />
        <Dialog.Content
          className={clsx(
            "ca-sheet fixed z-50 flex flex-col bg-surface text-ink shadow-xl",
            "inset-x-0 bottom-0 max-h-[88dvh] rounded-t-2xl",
            "md:inset-y-0 md:right-0 md:left-auto md:max-h-none md:rounded-none md:border-l md:border-line",
            wide ? "md:w-[560px]" : "md:w-[440px]",
          )}
        >
          <div className="flex items-start justify-between gap-3 border-b border-line px-5 pt-4 pb-3">
            <div>
              <Dialog.Title className="text-[17px] font-semibold leading-snug">{title}</Dialog.Title>
              {description ? <Dialog.Description className="mt-0.5 text-sm text-ink-2">{description}</Dialog.Description> : <Dialog.Description className="sr-only">{title}</Dialog.Description>}
            </div>
            <Dialog.Close className="-mr-2 grid size-10 shrink-0 place-items-center rounded-lg text-ink-2 hover:bg-sunk" aria-label="Close">
              <X className="size-5" />
            </Dialog.Close>
          </div>
          <div className="overflow-y-auto px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-ink">{label}</span>
      {hint ? <span className="mt-0.5 block text-[13px] text-ink-3">{hint}</span> : null}
      <span className="mt-1.5 block">{children}</span>
    </label>
  );
}

export const inputClass =
  "w-full rounded-lg border border-line-2 bg-surface px-3 py-2.5 text-[15px] text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25";

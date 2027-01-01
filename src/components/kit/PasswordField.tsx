"use client";
import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { inputClass } from "@/components/ui/primitives";

export function PasswordField({ id, name, autoComplete = "current-password" }: { id: string; name: string; autoComplete?: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input id={id} name={name} type={show ? "text" : "password"} autoComplete={autoComplete} required className={`${inputClass} pr-12`} />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? "Hide password" : "Show password"}
        aria-pressed={show}
        className="absolute inset-y-0 right-1 my-auto grid size-10 cursor-pointer place-items-center rounded-md text-ink-3 hover:text-ink"
      >
        <span className="ca-swap" data-on={show}>
          <Eye className="size-4" aria-hidden />
          <EyeOff className="size-4" aria-hidden />
        </span>
      </button>
    </div>
  );
}

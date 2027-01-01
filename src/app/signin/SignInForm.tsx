"use client";
import { PasswordField } from "@/components/kit/PasswordField";
import { useActionState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { signInWithEmail, type SignInState } from "@/app/actions/persona";
import { inputClass } from "@/components/ui/primitives";

export function SignInForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState<SignInState, FormData>(signInWithEmail, {});
  return (
    <form action={action} className="grid gap-4" noValidate>
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <div className="grid gap-1.5">
        <label htmlFor="email" className="text-sm font-medium">Work email</label>
        <input id="email" name="email" type="email" autoComplete="username" required defaultValue={state.email} className={inputClass} aria-describedby={state.error ? "signin-error" : undefined} />
      </div>
      <div className="grid gap-1.5">
        <label htmlFor="password" className="text-sm font-medium">Password</label>
        <PasswordField id="password" name="password" />
      </div>
      {state.error ? (
        <p id="signin-error" role="alert" className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden /> {state.error}
        </p>
      ) : null}
      <button type="submit" disabled={pending} className="ca-press inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg bg-accent px-4 font-semibold text-accent-ink hover:bg-[color-mix(in_srgb,var(--accent)_88%,black)] disabled:opacity-60">
        {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}

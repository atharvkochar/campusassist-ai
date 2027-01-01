"use client";
import { PasswordField } from "@/components/kit/PasswordField";
import { useActionState, useState } from "react";
import { AlertCircle, Check, Loader2 } from "lucide-react";
import { campusForEmail } from "@/lib/campusEmail";
import { signInWithEmail, type SignInState } from "@/app/actions/persona";
import { inputClass } from "@/components/ui/primitives";

export function SignInForm({ next, student }: { next?: string; student?: boolean }) {
  const [state, action, pending] = useActionState<SignInState, FormData>(signInWithEmail, {});
  const [email, setEmail] = useState(state.email ?? "");
  const campus = student ? campusForEmail(email) : null;
  return (
    <form action={action} className="grid gap-4" noValidate>
      {next ? <input type="hidden" name="next" value={next} /> : null}
      {student ? <input type="hidden" name="kind" value="student" /> : null}
      <div className="grid gap-1.5">
        <label htmlFor="email" className="text-sm font-medium">{student ? "College email" : "Work email"}</label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder={student ? "yourname@north.kestrel.example" : undefined}
          className={inputClass}
          aria-describedby={[student ? "campus-hint" : "", state.error ? "signin-error" : ""].filter(Boolean).join(" ") || undefined}
        />
        {student ? (
          <p id="campus-hint" aria-live="polite" className={`flex min-h-5 items-center gap-1.5 text-[13px] ${campus ? "font-medium text-ok" : "text-ink-3"}`}>
            {campus ? (
              <>
                <Check className="size-3.5" aria-hidden /> {campus.name}: you&apos;ll land on its help page
              </>
            ) : (
              "Your email tells us your campus."
            )}
          </p>
        ) : null}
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

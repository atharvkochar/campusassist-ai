import clsx from "clsx";

/**
 * Kestrel University crest: a charcoal shield with a kestrel's head in profile (hooked crimson beak,
 * the dark "tear" stripe under the eye) and a crimson chevron. Reads from 16 px to poster size.
 */
export function Crest({ className, title }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={clsx("shrink-0", className)} role={title ? "img" : undefined} aria-hidden={title ? undefined : true}>
      {title ? <title>{title}</title> : null}
      <path d="M32 2.5 57 10.5v21c0 14.2-10.2 24.4-25 30-14.8-5.6-25-15.8-25-30v-21z" fill="var(--crest, #23262b)" />
      <path d="M32 6.2 53.4 13v18.4c0 12-8.5 20.8-21.4 26-12.9-5.2-21.4-14-21.4-26V13z" fill="none" stroke="#fff" strokeOpacity=".18" strokeWidth="1.2" />
      <path d="M20 50c-1-10-1-20 3-26 3-4.5 7.5-6.5 12-6.5 4 0 7.5 1.5 9.5 4.3l1.5 1.8c2.6.6 4.6 2.8 4.8 5.6.1 1.4-.5 2.8-1.4 3.6-.1-1.4-.9-2.4-2.2-2.6l-3.2-.6c-.8 2-2 3.6-2.8 5 2.4 3.8 3.8 9 3.8 15.4z" fill="#fff" />
      <path d="M44.5 21.8l1.5 1.8c2.6.6 4.6 2.8 4.8 5.6.1 1.4-.5 2.8-1.4 3.6-.1-1.4-.9-2.4-2.2-2.6l-3.2-.6c.8-2.6 1-5.2.5-7.8z" fill="#a3162e" />
      <path d="M34.6 21.4l8.2 1.3" stroke="#23262b" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="39" cy="25" r="2.1" fill="#23262b" />
      <circle cx="39.7" cy="24.3" r=".7" fill="#fff" />
      <path d="M38.3 27.6c-.4 2.8-1.4 5.4-3 7.6" fill="none" stroke="#23262b" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M22 51.5 32 55.6l10-4.1" fill="none" stroke="#a3162e" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

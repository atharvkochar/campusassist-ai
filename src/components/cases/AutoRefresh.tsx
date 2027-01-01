"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Re-render the server component every `ms` while the tab is visible; refresh at once when it becomes visible again. */
export function AutoRefresh({ ms = 10_000 }: { ms?: number }) {
  const router = useRouter();
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    const start = () => {
      clearInterval(timer);
      if (!document.hidden) timer = setInterval(() => router.refresh(), ms);
    };
    const onVisible = () => {
      if (!document.hidden) router.refresh();
      start();
    };
    start();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [router, ms]);
  return null;
}

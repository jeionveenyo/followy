"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";

type Fbq = {
  (...args: unknown[]): void;
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[][];
  push: Fbq;
  loaded: boolean;
  version: string;
  disablePushState: boolean;
};
declare global {
  interface Window { fbq?: Fbq; _fbq?: Fbq }
}

const PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID ?? "";

/** Meta's loader stub: queues calls until fbevents.js arrives. Null when no pixel is configured. */
function pixel(): Fbq | null {
  if (!/^\d+$/.test(PIXEL_ID)) return null;
  if (window.fbq) return window.fbq;
  const fbq = ((...args: unknown[]) => {
    if (fbq.callMethod) fbq.callMethod(...args);
    else fbq.queue.push(args);
  }) as Fbq;
  fbq.queue = [];
  fbq.push = fbq;
  fbq.loaded = true;
  fbq.version = "2.0";
  // We send PageView ourselves on each route change.
  fbq.disablePushState = true;
  window.fbq = window._fbq = fbq;
  const script = document.createElement("script");
  script.async = true;
  script.src = "https://connect.facebook.net/en_US/fbevents.js";
  document.head.appendChild(script);
  // No automatic button-click or form collection: only the events sent here.
  fbq("set", "autoConfig", false, PIXEL_ID);
  fbq("init", PIXEL_ID);
  return fbq;
}

/** PageView on the first load and on every client-side navigation. */
export function MetaPixel() {
  const pathname = usePathname();
  useEffect(() => {
    pixel()?.("track", "PageView");
  }, [pathname]);
  return null;
}

/** CompleteRegistration, once per signup even if the thank-you page is reloaded. */
export function MetaSignupComplete({ signupId }: { signupId: string }) {
  useEffect(() => {
    const key = `followy-signup-${signupId}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch { /* storage blocked: Meta still de-duplicates by eventID */ }
    pixel()?.("track", "CompleteRegistration", {}, { eventID: signupId });
  }, [signupId]);
  return null;
}

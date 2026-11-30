"use client";

import { useEffect } from "react";
import { APP_VERSION } from "@/lib/app-version";

/**
 * Registers the offline service worker in production builds. In development
 * it removes any worker left over from a production run, so cached pages
 * never hide code changes.
 */
export function ServiceWorkerRegistration() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV !== "production") {
      void navigator.serviceWorker.getRegistrations().then((registrations) => {
        for (const registration of registrations) void registration.unregister();
      });
      return;
    }
    // Registration failing (e.g. blocked by the browser) only disables offline support.
    const register = () => {
      navigator.serviceWorker.register(`/sw.js?v=${encodeURIComponent(APP_VERSION)}`, { scope: "/" }).catch(() => undefined);
    };
    // After the page has loaded: installing downloads the whole app, and on a first visit that shouldn't compete
    // with the page's own files.
    if (document.readyState === "complete") {
      register();
      return;
    }
    window.addEventListener("load", register, { once: true });
    return () => window.removeEventListener("load", register);
  }, []);

  return null;
}

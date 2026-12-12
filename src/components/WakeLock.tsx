"use client";

import { useEffect } from "react";

// Keeps the screen on while mounted (Screen Wake Lock API, where supported).
// The browser drops the lock when the tab is hidden, so it is re-requested
// when the page becomes visible again.
export function WakeLock() {
  useEffect(() => {
    if (!("wakeLock" in navigator)) return;
    let sentinel: WakeLockSentinel | null = null;
    let active = true;

    const request = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const lock = await navigator.wakeLock.request("screen");
        if (active) sentinel = lock;
        else await lock.release();
      } catch {
        // denied (e.g. low battery mode): the screen just behaves normally
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible" && (!sentinel || sentinel.released)) void request();
    };

    void request();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", onVisibility);
      void sentinel?.release().catch(() => {});
    };
  }, []);

  return null;
}

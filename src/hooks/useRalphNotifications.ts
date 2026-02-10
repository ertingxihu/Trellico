import {
  isPermissionGranted,
  requestPermission,
  sendNotification,
} from "@tauri-apps/plugin-notification";
import { useCallback, useEffect, useRef } from "react";

async function ensurePermission(): Promise<boolean> {
  try {
    let granted = await isPermissionGranted();
    if (!granted) {
      const permission = await requestPermission();
      granted = permission === "granted";
    }
    return granted;
  } catch {
    // Notification permission not available (e.g., missing Tauri capability)
    return false;
  }
}

async function notify(title: string, body: string): Promise<void> {
  // Only send when window is not focused
  if (document.hasFocus()) return;

  const granted = await ensurePermission();
  if (!granted) return;

  sendNotification({ title, body });
}

export function useRalphNotifications() {
  const permissionChecked = useRef(false);

  // Pre-check permission on mount
  useEffect(() => {
    if (!permissionChecked.current) {
      permissionChecked.current = true;
      ensurePermission().catch(() => {});
    }
  }, []);

  const notifyCompletion = useCallback((prdName: string) => {
    notify("Ralph Complete", `Completed all stories for ${prdName}`);
  }, []);

  const notifyCircuitBreak = useCallback((prdName: string, reason: string) => {
    notify("Ralph Paused", `${prdName}: ${reason}`);
  }, []);

  const notifyRateLimit = useCallback((prdName: string) => {
    notify("Ralph Paused", `${prdName}: rate limit reached`);
  }, []);

  const notifyTimeout = useCallback((prdName: string) => {
    notify("Ralph Stopped", `${prdName}: iteration timeout`);
  }, []);

  const notifyError = useCallback((prdName: string, error: string) => {
    notify("Ralph Error", `${prdName}: ${error}`);
  }, []);

  return {
    notifyCompletion,
    notifyCircuitBreak,
    notifyRateLimit,
    notifyTimeout,
    notifyError,
  };
}

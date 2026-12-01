import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

/** Refresh visible data without polling while the app is in the background. */
export function useForegroundRefresh(refresh: () => void | Promise<unknown>, { enabled = true, intervalMs = 15000 }: { enabled?: boolean; intervalMs?: number } = {}) {
  const latest = useRef(refresh);
  latest.current = refresh;
  useEffect(() => {
    if (!enabled) return;
    let alive = true, running = false, foreground = AppState.currentState === 'active';
    let timer: ReturnType<typeof setInterval> | undefined;
    const run = async () => {
      if (!alive || !foreground || running) return;
      running = true;
      try { await latest.current(); } catch { /* Screens retain their own error and retry state. */ }
      finally { running = false; }
    };
    const schedule = () => {
      if (timer) clearInterval(timer);
      timer = foreground && intervalMs > 0 ? setInterval(() => void run(), intervalMs) : undefined;
    };
    schedule();
    const subscription = AppState.addEventListener('change', state => {
      const resumed = !foreground && state === 'active';
      foreground = state === 'active';
      schedule();
      if (resumed) void run();
    });
    return () => { alive = false; if (timer) clearInterval(timer); subscription.remove(); };
  }, [enabled, intervalMs]);
}

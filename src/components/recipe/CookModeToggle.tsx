import { useEffect, useState } from 'react';
import { Switch } from '@/components/ui/switch';
import { useHydrated } from '@/hooks/use-hydrated';
import styles from './CookModeToggle.module.css';

/**
 * Keeps the screen on while cooking through the Screen Wake Lock API. Rendered
 * only where the browser has it; a refused request turns the switch back off.
 */
export function CookModeToggle() {
  const hydrated = useHydrated();
  const [on, setOn] = useState(false);

  useEffect(() => {
    if (!on) return;
    let active = true;
    let sentinel: WakeLockSentinel | null = null;
    const request = () =>
      navigator.wakeLock.request('screen').then(
        (granted) => {
          if (active) sentinel = granted;
          else void granted.release();
        },
        () => {
          if (active) setOn(false);
        },
      );
    // The browser releases the lock whenever the tab is hidden.
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void request();
    };
    void request();
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      void sentinel?.release();
    };
  }, [on]);

  if (!hydrated || !('wakeLock' in navigator)) return null;
  return (
    <label
      className={styles.root}
      data-print="hide"
    >
      <Switch
        checked={on}
        onCheckedChange={setOn}
      />
      Kochmodus
    </label>
  );
}

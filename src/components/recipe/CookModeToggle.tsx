import { useEffect, useState } from 'react';
import { Switch } from '@/components/ui/switch';
import { useHydrated } from '@/hooks/use-hydrated';
import styles from './CookModeToggle.module.css';

/**
 * Keeps the screen on while cooking through the Screen Wake Lock API. Rendered
 * only where the browser has it; a refused request turns the switch back off
 * and says so.
 */
export function CookModeToggle() {
  const hydrated = useHydrated();
  const [on, setOn] = useState(false);
  const [refused, setRefused] = useState(false);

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
          if (!active) return;
          setOn(false);
          setRefused(true);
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
    <div
      className={styles.root}
      data-print="hide"
    >
      <label className={styles.label}>
        <Switch
          checked={on}
          onCheckedChange={(checked) => {
            setOn(checked);
            setRefused(false);
          }}
        />
        Kochmodus
      </label>
      <p
        role="status"
        className={styles.message}
      >
        {refused ? 'Dein Browser lässt den Bildschirm gerade nicht wach halten.' : null}
      </p>
    </div>
  );
}

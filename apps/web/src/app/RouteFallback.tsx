import { Graticule, Label } from "~/components";

import styles from "./RouteFallback.module.css";

/**
 * Shown while a lazily loaded screen arrives.
 *
 * Reads as an instrument warming up rather than as a spinner, so a slow
 * connection feels like part of the game instead of a stall.
 */
export function RouteFallback() {
  return (
    <div className={styles.fallback}>
      <Graticule />
      <div className={styles.inner}>
        <div className={styles.rose} aria-hidden="true">
          <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="1">
            <circle cx="32" cy="32" r="26" />
            <circle cx="32" cy="32" r="18" opacity="0.5" />
            <path d="M32 2v12M32 50v12M2 32h12M50 32h12" />
            <path d="M32 12 36 32l-4 20-4-20z" className={styles.needle} />
          </svg>
        </div>
        <Label>Taking a bearing</Label>
      </div>
    </div>
  );
}

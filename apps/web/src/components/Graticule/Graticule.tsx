import clsx from "clsx";

import styles from "./Graticule.module.css";

export interface GraticuleProps {
  /** Runs a slow light sweep down the meridian. Landing screen only. */
  sweep?: boolean;
  /** Hides the vignette where content already sits on a dark panel. */
  flat?: boolean;
  className?: string;
}

/**
 * The fixed background layer: a latitude and longitude grid, a marked prime
 * meridian, a vignette and a film grain.
 *
 * Purely decorative and never interactive, so it stays out of the accessibility
 * tree entirely and cannot swallow a click.
 */
export function Graticule({ sweep = false, flat = false, className }: GraticuleProps) {
  return (
    <div className={clsx(styles.graticule, className)} aria-hidden="true">
      <div className={styles.grid} />
      <div className={styles.meridian} />
      {sweep ? <div className={styles.sweep} /> : null}
      {flat ? null : <div className={styles.vignette} />}
      <div className={styles.grain} />
    </div>
  );
}

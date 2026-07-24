import clsx from "clsx";
import type { ReactNode } from "react";

import styles from "./Meter.module.css";

export type MeterTone = "brass" | "near" | "far" | "bone";

export interface MeterProps {
  /** 0 to 1. Values outside the range are clamped. */
  value: number;
  label?: ReactNode;
  /** Right aligned reading, usually the raw number the bar represents. */
  reading?: ReactNode;
  tone?: MeterTone;
  tall?: boolean;
  /** Draws n evenly spaced divisions across the track. */
  ticks?: number;
  className?: string;
  /** Accessible description when there is no visible label. */
  ariaLabel?: string;
}

export function Meter({
  value,
  label,
  reading,
  tone = "brass",
  tall = false,
  ticks = 0,
  className,
  ariaLabel,
}: MeterProps) {
  const clamped = Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
  const percent = clamped * 100;

  return (
    <div className={clsx(styles.meter, className)}>
      {label || reading ? (
        <div className={styles.head}>
          {label}
          {reading}
        </div>
      ) : null}
      <div
        className={clsx(styles.track, tall && styles.tall)}
        role="meter"
        aria-valuenow={Math.round(percent)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={ariaLabel}
      >
        <div
          className={clsx(styles.fill, tone !== "brass" && styles[tone])}
          style={{ width: `${percent}%` }}
        />
        {ticks > 1 ? (
          <div className={styles.ticks} aria-hidden="true">
            {Array.from({ length: ticks + 1 }, (_, index) => (
              <span key={index} className={styles.tick} />
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

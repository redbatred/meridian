import clsx from "clsx";
import type { ReactNode } from "react";

import { Data, Label, type DataSize, type DataTone } from "../Text/Text";
import styles from "./Stat.module.css";

export interface StatProps {
  label: ReactNode;
  value: ReactNode;
  /** Small trailing unit, set apart from the value. */
  unit?: ReactNode;
  size?: DataSize;
  tone?: DataTone;
  /** Puts the label and value on one line, pushed apart. */
  inline?: boolean;
  className?: string;
}

/** A labelled reading. The core unit of every summary and scoreboard. */
export function Stat({
  label,
  value,
  unit,
  size = "lg",
  tone = "default",
  inline = false,
  className,
}: StatProps) {
  return (
    <div className={clsx(styles.stat, inline && styles.inline, className)}>
      <Label>{label}</Label>
      <span className={styles.value}>
        <Data size={size} tone={tone}>
          {value}
        </Data>
        {unit ? <span className={styles.unit}>{unit}</span> : null}
      </span>
    </div>
  );
}

export interface StatGroupProps {
  /** Lays stats out across a row instead of down a column. */
  row?: boolean;
  /** Separates each stat with a hairline. */
  bordered?: boolean;
  className?: string;
  children: ReactNode;
}

export function StatGroup({ row = false, bordered = false, className, children }: StatGroupProps) {
  return (
    <div
      className={clsx(
        styles.group,
        row && styles.groupRow,
        bordered && styles.groupBordered,
        className,
      )}
    >
      {children}
    </div>
  );
}

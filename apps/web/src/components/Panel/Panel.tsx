import clsx from "clsx";
import type { HTMLAttributes, ReactNode } from "react";

import styles from "./Panel.module.css";

export type PanelTone = "default" | "flush" | "raised" | "glass";
export type PanelPadding = "none" | "sm" | "md" | "lg";

export interface PanelProps extends HTMLAttributes<HTMLDivElement> {
  tone?: PanelTone;
  padding?: PanelPadding;
  as?: "div" | "section" | "aside" | "article";
}

export function Panel({
  tone = "default",
  padding = "md",
  as: Tag = "div",
  className,
  children,
  ...rest
}: PanelProps) {
  return (
    <Tag
      {...rest}
      className={clsx(
        styles.panel,
        tone !== "default" && styles[tone],
        styles[`pad-${padding}`],
        className,
      )}
    >
      {children}
    </Tag>
  );
}

export interface PanelHeaderProps {
  title: ReactNode;
  /** Secondary text set to the right, usually a count or a reading. */
  aside?: ReactNode;
  /** Removes the rule beneath the header. */
  bare?: boolean;
  className?: string;
}

export function PanelHeader({ title, aside, bare = false, className }: PanelHeaderProps) {
  return (
    <div className={clsx(styles.header, bare && styles.headerBare, className)}>
      <span className={styles.headerTitle}>{title}</span>
      {aside ? <span className={clsx(styles.headerAside, "tabular")}>{aside}</span> : null}
    </div>
  );
}

export function Divider({ tight = false, className }: { tight?: boolean; className?: string }) {
  return <hr className={clsx(styles.divider, tight && styles.dividerTight, className)} />;
}

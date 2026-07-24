import clsx from "clsx";
import type { ElementType, HTMLAttributes, ReactNode } from "react";

import styles from "./Text.module.css";

/* -------------------------------------------------------------------- Label */

export interface LabelProps extends HTMLAttributes<HTMLElement> {
  tone?: "default" | "bright" | "brass";
  /** Draws a hairline out from the label to the end of its container. */
  rule?: boolean;
  as?: ElementType;
}

export function Label({
  tone = "default",
  rule = false,
  as: Tag = "span",
  className,
  children,
  ...rest
}: LabelProps) {
  const content = (
    <Tag
      {...rest}
      className={clsx(
        styles.label,
        tone === "bright" && styles.labelBright,
        tone === "brass" && styles.labelBrass,
        !rule && className,
      )}
    >
      {children}
    </Tag>
  );

  if (!rule) return content;
  return <div className={clsx(styles.eyebrow, className)}>{content}</div>;
}

/* ------------------------------------------------------------------ Display */

export type DisplaySize = "xl" | "lg" | "md" | "sm";

const DISPLAY_CLASS: Record<DisplaySize, string> = {
  xl: styles.displayXl as string,
  lg: styles.displayLg as string,
  md: styles.displayMd as string,
  sm: styles.displaySm as string,
};

export interface DisplayProps extends HTMLAttributes<HTMLElement> {
  size?: DisplaySize;
  as?: ElementType;
}

export function Display({
  size = "lg",
  as: Tag = "h2",
  className,
  children,
  ...rest
}: DisplayProps) {
  return (
    <Tag {...rest} className={clsx(styles.display, DISPLAY_CLASS[size], className)}>
      {children}
    </Tag>
  );
}

/** A single emphasised word inside a display title, set in brass italic. */
export function Accent({ children }: { children: ReactNode }) {
  return <em className={styles.accent}>{children}</em>;
}

/* --------------------------------------------------------------------- Data */

export type DataSize = "xs" | "sm" | "base" | "lg" | "xl";
export type DataTone = "default" | "brass" | "near" | "far" | "dim";

const DATA_SIZE_CLASS: Record<DataSize, string> = {
  xs: styles.dataXs as string,
  sm: styles.dataSm as string,
  base: styles.dataBase as string,
  lg: styles.dataLg as string,
  xl: styles.dataXl as string,
};

const DATA_TONE_CLASS: Record<DataTone, string | undefined> = {
  default: undefined,
  brass: styles.dataBrass,
  near: styles.dataNear,
  far: styles.dataFar,
  dim: styles.dataDim,
};

export interface DataProps extends HTMLAttributes<HTMLElement> {
  size?: DataSize;
  tone?: DataTone;
  as?: ElementType;
}

/**
 * Every number the player reads comes through here: scores, distances,
 * coordinates, timers. One monospaced, tabular face for all of them means
 * digits never shift position as values change.
 */
export function Data({
  size = "base",
  tone = "default",
  as: Tag = "span",
  className,
  children,
  ...rest
}: DataProps) {
  return (
    <Tag
      {...rest}
      className={clsx(styles.data, DATA_SIZE_CLASS[size], DATA_TONE_CLASS[tone], className)}
    >
      {children}
    </Tag>
  );
}

/* -------------------------------------------------------------------- Prose */

export interface ProseProps extends HTMLAttributes<HTMLParagraphElement> {
  size?: "sm" | "base";
  tight?: boolean;
}

export function Prose({ size = "base", tight = false, className, children, ...rest }: ProseProps) {
  return (
    <p
      {...rest}
      className={clsx(
        styles.prose,
        size === "sm" && styles.proseSm,
        tight && styles.proseTight,
        className,
      )}
    >
      {children}
    </p>
  );
}

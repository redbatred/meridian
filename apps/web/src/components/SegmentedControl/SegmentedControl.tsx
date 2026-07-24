import clsx from "clsx";
import type { ReactNode } from "react";

import styles from "./SegmentedControl.module.css";

export interface SegmentedOption<T extends string | number> {
  value: T;
  label: ReactNode;
  /** Shown under the label in the stacked layout. */
  description?: ReactNode;
  disabled?: boolean;
  /** Announced to screen readers when the visible label is an abbreviation. */
  title?: string;
}

export interface SegmentedControlProps<T extends string | number> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Stacks options vertically with room for a description. */
  stacked?: boolean;
  wrap?: boolean;
  /** Accessible name for the group. */
  label: string;
  className?: string;
}

/**
 * A row of mutually exclusive cells. Used for every discrete setting in the
 * game: round count, timer, movement rules, units.
 *
 * Rendered as a radio group rather than buttons so arrow keys move between
 * options and the current choice is announced properly.
 */
export function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  stacked = false,
  wrap = false,
  label,
  className,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={clsx(styles.group, stacked && styles.stacked, wrap && styles.wrap, className)}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={String(option.value)}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={option.disabled}
            title={option.title}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => handleArrowKeys(event, options, value, onChange)}
            className={clsx(styles.option, selected && styles.selected)}
          >
            <span>{option.label}</span>
            {stacked && option.description ? (
              <span className={styles.optionDescription}>{option.description}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/** Arrow keys move to the next or previous enabled option, wrapping around. */
function handleArrowKeys<T extends string | number>(
  event: React.KeyboardEvent,
  options: readonly SegmentedOption<T>[],
  value: T,
  onChange: (value: T) => void,
): void {
  const forward = event.key === "ArrowRight" || event.key === "ArrowDown";
  const backward = event.key === "ArrowLeft" || event.key === "ArrowUp";
  if (!forward && !backward) return;

  event.preventDefault();
  const enabled = options.filter((option) => !option.disabled);
  if (enabled.length === 0) return;

  const current = enabled.findIndex((option) => option.value === value);
  const step = forward ? 1 : -1;
  const next = enabled[(current + step + enabled.length) % enabled.length];
  if (next) onChange(next.value);
}

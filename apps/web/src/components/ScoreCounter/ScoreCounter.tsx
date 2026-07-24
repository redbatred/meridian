import { useEffect, useRef, useState } from "react";

import { Data, type DataSize, type DataTone } from "../Text/Text";

export interface ScoreCounterProps {
  value: number;
  /** Milliseconds the count takes to travel from its old value to the new one. */
  duration?: number;
  size?: DataSize;
  tone?: DataTone;
  /** Formats the animated number. Defaults to a grouped integer. */
  format?: (value: number) => string;
  className?: string;
}

const defaultFormat = (value: number): string => Math.round(value).toLocaleString("en-US");

/**
 * A number that counts up to its value.
 *
 * The reveal is the emotional beat of a round, so the count is eased rather
 * than linear: fast at first, then slowing as it lands. Screen readers get the
 * final value immediately instead of a stream of intermediate numbers.
 */
export function ScoreCounter({
  value,
  duration = 1100,
  size = "xl",
  tone = "brass",
  format = defaultFormat,
  className,
}: ScoreCounterProps) {
  const [displayed, setDisplayed] = useState(value);
  const fromRef = useRef(value);
  const frameRef = useRef(0);

  useEffect(() => {
    const from = fromRef.current;
    const to = value;

    if (from === to) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion || duration <= 0) {
      fromRef.current = to;
      setDisplayed(to);
      return;
    }

    const start = performance.now();

    const step = (now: number): void => {
      const progress = Math.min(1, (now - start) / duration);
      // Quintic ease out: a long, decelerating settle onto the final figure.
      const eased = 1 - Math.pow(1 - progress, 5);
      setDisplayed(from + (to - from) * eased);

      if (progress < 1) {
        frameRef.current = requestAnimationFrame(step);
      } else {
        fromRef.current = to;
      }
    };

    frameRef.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameRef.current);
  }, [value, duration]);

  return (
    <Data size={size} tone={tone} className={className}>
      <span aria-hidden="true">{format(displayed)}</span>
      <span className="srOnly">{format(value)}</span>
    </Data>
  );
}

import clsx from "clsx";

import styles from "./PlayerMark.module.css";

/**
 * Twelve hairline glyphs used to tell players apart.
 *
 * A single accent palette cannot give twelve players twelve colours without
 * turning into confetti, so identity is carried by shape instead. Every mark is
 * drawn in the same bone stroke, with only the current player's rendered in
 * brass. No plate, no fill, no coloured disc.
 */
const MARKS: readonly string[] = [
  "M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0", // ring
  "M5 5h14v14H5z", // square
  "M12 4 20 19H4z", // triangle
  "M12 3l8 9-8 9-8-9z", // diamond
  "M12 3.5 19.5 8v8L12 20.5 4.5 16V8z", // hexagon
  "M12 4v16M4 12h16", // cross
  "M12 3.5l2.3 5.7 6.2.4-4.8 4 1.6 6-5.3-3.3L6.7 19.6l1.6-6-4.8-4 6.2-.4z", // star
  "M6 4l8 8-8 8M14 4l6 8-6 8", // double chevron
  "M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 1 0 0-5", // ring with core
  "M12 4a8 8 0 0 1 0 16zM12 4a8 8 0 0 0 0 16", // split disc
  "M6 5v14M12 5v14M18 5v14", // bars
  "M4 19h16M4 14h11M4 9h6M4 4h2", // steps
];

export interface PlayerMarkProps {
  /** Index into the glyph set. Values outside the range wrap around. */
  mark: number;
  size?: number;
  /** Renders in brass. Reserved for the player holding the keyboard. */
  self?: boolean;
  /** Dims the glyph, for players who have dropped or been eliminated. */
  muted?: boolean;
  title?: string;
  className?: string;
}

export function PlayerMark({
  mark,
  size = 16,
  self = false,
  muted = false,
  title,
  className,
}: PlayerMarkProps) {
  const path = MARKS[((mark % MARKS.length) + MARKS.length) % MARKS.length];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      role={title ? "img" : "presentation"}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      focusable="false"
      className={clsx(styles.mark, self && styles.self, muted && styles.muted, className)}
    >
      {title ? <title>{title}</title> : null}
      <path d={path} />
    </svg>
  );
}

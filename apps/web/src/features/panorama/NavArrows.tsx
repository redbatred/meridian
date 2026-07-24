import { useEffect, useState } from "react";

import type { MoveOption, PanoramaHandle, Pov } from "./types";
import styles from "./NavArrows.module.css";

export interface NavArrowsProps {
  handle: PanoramaHandle | null;
  /** The live camera orientation. A change re-projects every arrow. */
  pov: Pov;
  /** Hidden entirely when movement is turned off for the round. */
  enabled: boolean;
}

/**
 * On-panorama navigation arrows, pinned to the road.
 *
 * Each arrow is projected from a ground point in its move's direction through
 * the live camera, so it sits on the road at that bearing and stays there as
 * the player looks around, exactly like Street View. An arrow rotates to point
 * away from the viewer, and hides when its spot falls behind the camera.
 *
 * Only sphere-based providers supply moves. Google Street View returns none and
 * draws its own native arrows.
 */
export function NavArrows({ handle, pov, enabled }: NavArrowsProps) {
  const [moves, setMoves] = useState<MoveOption[]>([]);

  useEffect(() => {
    if (!handle) {
      setMoves([]);
      return;
    }
    setMoves(handle.getMoves());
    return handle.onMovesChanged(setMoves);
  }, [handle]);

  if (!enabled || !handle || moves.length === 0) return null;

  return (
    <div className={styles.layer} aria-hidden="true">
      {moves.map((move) => {
        const spot = handle.projectBearing(move.bearing);
        if (!spot.visible) return null;

        // Point the chevron the way the move leads, relative to the view. A move
        // straight ahead points up; one to the right leans right.
        const lean = signedDelta(move.bearing, pov.heading);

        return (
          <button
            key={move.key}
            type="button"
            className={styles.arrow}
            data-kind={move.kind}
            style={{
              left: `${spot.x}px`,
              top: `${spot.y}px`,
              transform: `translate(-50%, -50%) rotate(${lean}deg)`,
            }}
            onPointerDown={(event) => {
              // Claim the press before the panorama treats it as a drag.
              event.stopPropagation();
            }}
            onClick={() => handle.move(move.key)}
            aria-label={`Move ${move.kind}`}
          >
            <svg viewBox="0 0 60 66" fill="none" aria-hidden="true">
              <ellipse cx="30" cy="60" rx="20" ry="5" className={styles.shadow} />
              <path
                d="M30 6 L52 40 L40 40 L40 54 L20 54 L20 40 L8 40 Z"
                className={styles.chevron}
              />
            </svg>
          </button>
        );
      })}
    </div>
  );
}

/** Signed smallest rotation from `from` to `to`, in [-180, 180]. */
function signedDelta(to: number, from: number): number {
  return ((to - from + 540) % 360) - 180;
}

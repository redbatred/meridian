import {
  findMap,
  formatBearing,
  formatDuration,
  formatPoints,
  movementShorthand,
  type GameSettings,
} from "@meridian/shared";

import { Data, Icon, Label } from "~/components";
import type { PanoramaHandle, Pov } from "~/features/panorama/types";

import styles from "./GameHud.module.css";

export interface GameHudProps {
  settings: GameSettings;
  roundNumber: number;
  /** Null in endless modes, where there is no total to count toward. */
  totalRounds: number | null;
  score: number;
  /** Seconds left, or null when untimed. */
  timeRemaining: number | null;
  pov: Pov;
  handle: PanoramaHandle | null;
  /** Extra reading shown beside the score, used for the streak counter. */
  extraLabel?: string;
  extraValue?: string;
  onExit: () => void;
}

/**
 * Everything overlaid on the panorama while a round is live.
 *
 * Three clusters and nothing else: where you are in the game, how long you
 * have, and how to move the camera. Anything more competes with the imagery,
 * which is the only thing a player is actually meant to be reading.
 */
export function GameHud({
  settings,
  roundNumber,
  totalRounds,
  score,
  timeRemaining,
  pov,
  handle,
  extraLabel,
  extraValue,
  onExit,
}: GameHudProps) {
  const map = findMap(settings.mapId);
  const urgent = timeRemaining !== null && timeRemaining <= 15;
  const restricted = !settings.movement.canMove || !settings.movement.canPan || !settings.movement.canZoom;

  return (
    <>
      <div className={`${styles.cluster} ${styles.topLeft}`}>
        <button type="button" className={styles.exit} onClick={onExit}>
          <Icon name="chevron-left" size={14} />
          Leave
        </button>

        <span className={styles.divider} aria-hidden="true" />

        <div className={styles.reading}>
          <Label>Round</Label>
          <Data size="sm">
            {roundNumber}
            {totalRounds === null ? "" : ` / ${totalRounds}`}
          </Data>
        </div>

        <span className={styles.divider} aria-hidden="true" />

        <div className={styles.reading}>
          <Label>Map</Label>
          <Data size="sm">{map.name}</Data>
        </div>
      </div>

      <div className={`${styles.cluster} ${styles.topRight}`}>
        {extraLabel ? (
          <>
            <div className={styles.reading}>
              <Label>{extraLabel}</Label>
              <Data size="sm" tone="brass">
                {extraValue}
              </Data>
            </div>
            <span className={styles.divider} aria-hidden="true" />
          </>
        ) : null}

        <div className={styles.reading}>
          <Label>Score</Label>
          <Data size="sm" tone="brass">
            {formatPoints(score)}
          </Data>
        </div>

        {timeRemaining !== null ? (
          <>
            <span className={styles.divider} aria-hidden="true" />
            <div className={styles.reading}>
              <Label>Time</Label>
              <Data size="sm" className={urgent ? styles.timerUrgent : undefined}>
                {formatDuration(timeRemaining)}
              </Data>
            </div>
          </>
        ) : null}
      </div>

      <div className={styles.controls}>
        <Compass heading={pov.heading} />

        <div className={styles.controlStack}>
          <button
            type="button"
            className={styles.control}
            onClick={() => handle?.reset()}
            title="Return to where the round started"
            aria-label="Return to the starting position"
          >
            <Icon name="refresh" size={15} />
          </button>
          <button
            type="button"
            className={styles.control}
            disabled={!settings.movement.canZoom}
            onClick={() => handle?.setPov({ zoom: pov.zoom + 1 })}
            title="Zoom in"
            aria-label="Zoom in"
          >
            <Icon name="expand" size={15} />
          </button>
          <button
            type="button"
            className={styles.control}
            disabled={!settings.movement.canZoom}
            onClick={() => handle?.setPov({ zoom: Math.max(0, pov.zoom - 1) })}
            title="Zoom out"
            aria-label="Zoom out"
          >
            <Icon name="collapse" size={15} />
          </button>
        </div>

        {restricted ? (
          <div className={styles.restrictions} title={`Movement: ${movementShorthand(settings.movement)}`}>
            {settings.movement.canMove ? null : (
              <span className={styles.restriction}>
                <Icon name="move" size={12} /> No move
              </span>
            )}
            {settings.movement.canPan ? null : (
              <span className={styles.restriction}>
                <Icon name="eye" size={12} /> No pan
              </span>
            )}
            {settings.movement.canZoom ? null : (
              <span className={styles.restriction}>
                <Icon name="zoom" size={12} /> No zoom
              </span>
            )}
          </div>
        ) : null}
      </div>
    </>
  );
}

/**
 * A compass showing which way the camera faces.
 *
 * The dial turns and the needle stays put, exactly like the real instrument.
 * Knowing which way is north is genuinely useful: sun position against heading
 * tells a player which hemisphere they are in.
 */
function Compass({ heading }: { heading: number }) {
  return (
    <div className={styles.compass} title={`Facing ${Math.round(heading)} degrees`}>
      <svg
        className={styles.compassDial}
        viewBox="0 0 64 64"
        fill="none"
        stroke="currentColor"
        strokeWidth="1"
        style={{ transform: `rotate(${-heading}deg)` }}
        aria-hidden="true"
      >
        <circle cx="32" cy="32" r="27" opacity="0.6" />
        <path d="M32 5v6M32 53v6M5 32h6M53 32h6" />
        <path d="M32 8 35 30l-3 4-3-4z" className={styles.compassNeedle} stroke="none" />
      </svg>
      <span className={styles.compassReading}>{formatBearing(heading)}</span>
    </div>
  );
}

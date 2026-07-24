import {
  boundsOf,
  countryName,
  formatDistance,
  formatDms,
  MAX_ROUND_SCORE,
  scoreBand,
  scoreBandLabel,
  type DistanceUnit,
  type RoundResult as RoundResultData,
} from "@meridian/shared";
import { useMemo } from "react";

import { Button, Data, Icon, Label, Meter, ScoreCounter } from "~/components";
import { GuessMap } from "~/features/guess-map/GuessMap";
import type { MapConnection, MapMarker } from "~/features/guess-map/types";

import styles from "./RoundResult.module.css";

export interface RoundResultProps {
  result: RoundResultData;
  units: DistanceUnit;
  /** Label for the button that moves on, since the last round says something else. */
  continueLabel: string;
  onContinue: () => void;
  /** Streak mode shows a verdict rather than a distance. */
  isStreak?: boolean;
}

/**
 * The reveal.
 *
 * The map opens on the answer and the line back to the guess, and the score
 * counts up beneath it. This is the moment the whole round exists for, so it
 * gets the full screen and an unhurried animation rather than a small panel.
 */
export function RoundResult({
  result,
  units,
  continueLabel,
  onContinue,
  isStreak = false,
}: RoundResultProps) {
  const answer = result.location.position;
  const guess = result.guess?.position ?? null;

  const markers = useMemo<MapMarker[]>(() => {
    const list: MapMarker[] = [{ position: answer, kind: "answer" }];
    if (guess) list.push({ position: guess, kind: "guess" });
    return list;
  }, [answer, guess]);

  const connections = useMemo<MapConnection[]>(
    () => (guess ? [{ from: guess, to: answer, self: true }] : []),
    [answer, guess],
  );

  const bounds = useMemo(
    () => boundsOf(guess ? [guess, answer] : [answer], guess ? 6 : 12),
    [answer, guess],
  );

  const band = scoreBand(result.score);
  const timedOut = result.guess?.timedOut ?? result.guess === null;

  return (
    <div className={styles.overlay}>
      <div className={styles.map}>
        <GuessMap
          className={styles.mapCanvas}
          markers={markers}
          connections={connections}
          fitBounds={bounds}
          readonly
        />
      </div>

      <div className={styles.plate}>
        <div className={styles.verdict}>
          {isStreak ? (
            <span className={styles.streakVerdict}>
              <Icon
                name={result.countryCorrect ? "check" : "close"}
                size={22}
                className={result.countryCorrect ? styles.correct : styles.wrong}
              />
              <span className={styles.verdictLine}>
                {result.countryCorrect ? "Correct" : "Not quite"}
              </span>
            </span>
          ) : (
            <span className={styles.verdictLine}>
              {timedOut && !result.guess ? "Out of time" : scoreBandLabel(band)}
            </span>
          )}

          <span className={styles.place}>
            <Icon name="pin" size={13} />
            {result.location.title ??
              countryName(result.location.countryCode) ??
              "Unknown territory"}
          </span>
        </div>

        <div className={styles.readings}>
          <div className={styles.readingRow}>
            {isStreak ? (
              <>
                <Reading label="The answer" value={countryName(result.location.countryCode)} />
                {result.guessedCountryCode ? (
                  <Reading
                    label="You said"
                    value={countryName(result.guessedCountryCode)}
                    tone={result.countryCorrect ? "near" : "far"}
                  />
                ) : null}
              </>
            ) : (
              <>
                <Reading
                  label="Distance"
                  value={
                    Number.isFinite(result.distanceKm)
                      ? formatDistance(result.distanceKm, units)
                      : "No guess"
                  }
                  tone={band === "bullseye" || band === "excellent" ? "near" : "default"}
                />
                <Reading label="Coordinates" value={formatDms(answer)} />
              </>
            )}
          </div>

          {isStreak ? null : (
            <Meter
              value={result.accuracy}
              tone={result.accuracy > 0.6 ? "near" : result.accuracy > 0.2 ? "brass" : "far"}
              ticks={5}
              ariaLabel="Share of the maximum score earned"
            />
          )}
        </div>

        <div className={styles.actions}>
          <div className={styles.scoreBlock}>
            <Label>{isStreak ? "Streak" : "Points"}</Label>
            <ScoreCounter
              value={result.score}
              tone={result.score >= MAX_ROUND_SCORE ? "near" : "brass"}
            />
          </div>

          <Button variant="primary" size="lg" onClick={onContinue} autoFocus hint="Space">
            {continueLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

function Reading({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: string;
  tone?: "default" | "near" | "far";
}) {
  return (
    <div>
      <Label>{label}</Label>
      <Data size="base" tone={tone}>
        {value}
      </Data>
    </div>
  );
}

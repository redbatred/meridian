import {
  countryName,
  findMap,
  formatDistance,
  formatDms,
  formatDuration,
  formatPoints,
  MAX_ROUND_SCORE,
  type DistanceUnit,
  type GameSummary as GameSummaryData,
} from "@meridian/shared";
import { useNavigate } from "react-router-dom";

import {
  Accent,
  Button,
  Data,
  Display,
  Graticule,
  Icon,
  Label,
  Meter,
  Panel,
  ScoreCounter,
  Stat,
} from "~/components";

import styles from "./GameSummary.module.css";

export interface GameSummaryProps {
  summary: GameSummaryData;
  units: DistanceUnit;
  onPlayAgain: () => void;
  /** Shown when a run can be shared, such as the daily challenge. */
  onShare?: () => void;
  /** Ends the game and returns to the mode list. */
  onExit: () => void;
}

/**
 * The end of a game.
 *
 * Every round is listed with what it was worth, because the interesting part of
 * a finished game is which one went wrong, not the total. The total still gets
 * the largest type on the screen.
 */
export function GameSummary({ summary, units, onPlayAgain, onShare, onExit }: GameSummaryProps) {
  const navigate = useNavigate();
  const isStreak = summary.settings.mode === "streak";
  const map = findMap(summary.settings.mapId);
  const maximum = summary.results.length * MAX_ROUND_SCORE;

  const bullseyes = summary.results.filter((result) => result.score >= MAX_ROUND_SCORE).length;
  const best = summary.results.reduce(
    (top, result) => (result.score > top ? result.score : top),
    0,
  );
  const closest = summary.results.reduce(
    (nearest, result) => (result.distanceKm < nearest ? result.distanceKm : nearest),
    Number.POSITIVE_INFINITY,
  );

  return (
    <div className={styles.screen}>
      <Graticule flat />

      <div className={styles.content}>
        <header className={styles.crown}>
          <div className={styles.headline}>
            <Label rule>{map.name}</Label>
            <Display size="lg" as="h1">
              {isStreak ? (
                <>
                  A run of <Accent>{summary.streak ?? 0}</Accent>
                </>
              ) : (
                <>
                  That is <Accent>{verdictFor(summary.totalScore, maximum)}</Accent>
                </>
              )}
            </Display>
          </div>

          <div className={styles.total}>
            <Label>{isStreak ? "Countries named" : "Total"}</Label>
            <ScoreCounter
              value={isStreak ? summary.streak ?? 0 : summary.totalScore}
              duration={1500}
            />
            {isStreak ? null : (
              <span className={styles.outOf}>out of {formatPoints(maximum)}</span>
            )}
          </div>
        </header>

        <div className={styles.summaryStats}>
          <Stat
            className={styles.summaryStat}
            label="Rounds"
            value={summary.results.length}
            size="lg"
          />
          <Stat
            className={styles.summaryStat}
            label="Best round"
            value={formatPoints(best)}
            size="lg"
            tone="brass"
          />
          <Stat
            className={styles.summaryStat}
            label="Closest"
            value={Number.isFinite(closest) ? formatDistance(closest, units) : "None"}
            size="lg"
          />
          <Stat
            className={styles.summaryStat}
            label="Bullseyes"
            value={bullseyes}
            size="lg"
            tone={bullseyes > 0 ? "near" : "dim"}
          />
          <Stat
            className={styles.summaryStat}
            label="Time played"
            value={formatDuration(summary.durationMs / 1000)}
            size="lg"
          />
        </div>

        <section>
          <Label rule>Round by round</Label>
          <ol className={styles.rounds}>
            {summary.results.map((result, index) => (
              <li key={result.roundIndex} className={styles.round}>
                <span className={styles.roundIndex}>{String(index + 1).padStart(2, "0")}</span>

                <div className={styles.roundPlace}>
                  <span className={styles.roundName}>
                    {result.location.title ?? countryName(result.location.countryCode)}
                  </span>
                  <span className={styles.roundCoords}>{formatDms(result.location.position)}</span>
                </div>

                <div className={styles.roundMeter}>
                  <Meter
                    value={result.accuracy}
                    tone={result.accuracy > 0.6 ? "near" : result.accuracy > 0.2 ? "brass" : "far"}
                  />
                  <Data size="xs" tone="dim">
                    {isStreak
                      ? result.countryCorrect
                        ? "Named it"
                        : `Said ${countryName(result.guessedCountryCode ?? "")}`
                      : Number.isFinite(result.distanceKm)
                        ? formatDistance(result.distanceKm, units)
                        : "No guess"}
                  </Data>
                </div>

                <Data
                  size="base"
                  tone={result.score >= MAX_ROUND_SCORE ? "near" : "brass"}
                  className={styles.roundScore}
                >
                  {formatPoints(result.score)}
                </Data>
              </li>
            ))}
          </ol>
        </section>

        <Panel tone="flush" padding="none">
          <div className={styles.actions}>
            <Button variant="primary" size="lg" onClick={onPlayAgain} autoFocus>
              <Icon name="refresh" size={16} />
              Play again
            </Button>

            {onShare ? (
              <Button variant="secondary" size="lg" onClick={onShare}>
                <Icon name="copy" size={16} />
                Copy result
              </Button>
            ) : null}

            <Button variant="ghost" size="lg" onClick={() => navigate("/stats")}>
              See your record
            </Button>

            <Button variant="ghost" size="lg" onClick={onExit}>
              Back to modes
            </Button>
          </div>
        </Panel>
      </div>
    </div>
  );
}

/** A one word verdict, scaled to the share of the maximum earned. */
function verdictFor(score: number, maximum: number): string {
  if (maximum <= 0) return "done";
  const share = score / maximum;

  if (share >= 0.96) return "extraordinary";
  if (share >= 0.88) return "excellent";
  if (share >= 0.72) return "strong";
  if (share >= 0.52) return "respectable";
  if (share >= 0.3) return "rough";
  return "a learning round";
}

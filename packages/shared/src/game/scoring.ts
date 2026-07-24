import { boundsDiagonalKm, WORLD_BOUNDS, type BoundingBox } from "../geo/bounds.js";
import { haversineDistanceKm, type LatLng } from "../geo/coordinates.js";

/** Points awarded for a pin dropped exactly on the answer. */
export const MAX_ROUND_SCORE = 5000;

/**
 * Steepness of the score decay. At `k = 10`, a guess one tenth of a map away
 * keeps about 37 percent of the points, and a guess a quarter of a map away
 * keeps about 8 percent. That curve is what makes the difference between
 * "right country" and "right street" feel meaningful.
 */
const DECAY = 10;

/** Distance under which a guess counts as a bullseye and takes the full 5000. */
export const PERFECT_RADIUS_KM = 0.15;

export const WORLD_DIAGONAL_KM = boundsDiagonalKm(WORLD_BOUNDS);

export interface ScoreBreakdown {
  readonly distanceKm: number;
  readonly score: number;
  /** 0 to 1, the raw share of the maximum. Drives meters and result colouring. */
  readonly accuracy: number;
  readonly isPerfect: boolean;
}

/**
 * The score curve: `5000 * e^(-10 * distance / mapDiagonal)`.
 *
 * Scaling by the map diagonal rather than a constant is what lets a Japan-only
 * game and a whole-world game share one scale. Being 50 km off inside Japan is
 * a far worse guess than being 50 km off across the planet, and the curve says
 * so without any per-map tuning.
 */
export function scoreGuess(
  guess: LatLng,
  answer: LatLng,
  mapDiagonalKm: number = WORLD_DIAGONAL_KM,
): ScoreBreakdown {
  const distanceKm = haversineDistanceKm(guess, answer);
  return scoreFromDistance(distanceKm, mapDiagonalKm);
}

export function scoreFromDistance(
  distanceKm: number,
  mapDiagonalKm: number = WORLD_DIAGONAL_KM,
): ScoreBreakdown {
  if (distanceKm <= PERFECT_RADIUS_KM) {
    return { distanceKm, score: MAX_ROUND_SCORE, accuracy: 1, isPerfect: true };
  }

  const safeDiagonal = mapDiagonalKm > 0 ? mapDiagonalKm : WORLD_DIAGONAL_KM;
  const raw = MAX_ROUND_SCORE * Math.exp((-DECAY * distanceKm) / safeDiagonal);
  const score = Math.round(Math.max(0, Math.min(MAX_ROUND_SCORE, raw)));

  return {
    distanceKm,
    score,
    accuracy: score / MAX_ROUND_SCORE,
    isPerfect: false,
  };
}

/** Score a player would have earned had they not run out of time. */
export function scoreForMissedGuess(): ScoreBreakdown {
  return { distanceKm: Number.POSITIVE_INFINITY, score: 0, accuracy: 0, isPerfect: false };
}

export function mapDiagonalFor(bounds: BoundingBox | null | undefined): number {
  return bounds ? boundsDiagonalKm(bounds) : WORLD_DIAGONAL_KM;
}

/**
 * Qualitative band for a result, used for copy and for the two semantic colours
 * the interface permits itself. Thresholds are shares of the maximum, not raw
 * distances, so they hold on every map size.
 */
export type ScoreBand = "bullseye" | "excellent" | "strong" | "fair" | "distant" | "lost";

export function scoreBand(score: number): ScoreBand {
  if (score >= MAX_ROUND_SCORE) return "bullseye";
  if (score >= 4500) return "excellent";
  if (score >= 3000) return "strong";
  if (score >= 1500) return "fair";
  if (score >= 250) return "distant";
  return "lost";
}

const BAND_COPY: Record<ScoreBand, string> = {
  bullseye: "Dead on the mark",
  excellent: "Within the block",
  strong: "Right neighbourhood",
  fair: "Correct region",
  distant: "Wrong corner of the map",
  lost: "Nowhere close",
};

export function scoreBandLabel(band: ScoreBand): string {
  return BAND_COPY[band];
}

/** Total across a set of rounds, tolerant of rounds not yet played. */
export function totalScore(scores: readonly number[]): number {
  return scores.reduce((sum, value) => sum + (Number.isFinite(value) ? value : 0), 0);
}

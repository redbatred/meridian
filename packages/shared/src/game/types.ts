import type { BoundingBox } from "../geo/bounds.js";
import type { LatLng } from "../geo/coordinates.js";

/**
 * Where panorama imagery comes from.
 *
 * `street` is Google Street View, which needs a billing enabled key.
 * `mapillary` is real crowdsourced street level photography, free with a token
 * that costs nothing and needs no card.
 * `expedition` is the generated world, which needs nothing at all.
 */
export type PanoramaSource = "street" | "mapillary" | "expedition";

export type GameMode =
  | "classic"
  | "daily"
  | "streak"
  | "duel"
  | "party"
  | "royale";

/** Movement affordances a map can take away to raise difficulty. */
export interface MovementRules {
  /** Walking along the road network. */
  readonly canMove: boolean;
  /** Turning the camera. */
  readonly canPan: boolean;
  /** Changing the field of view. */
  readonly canZoom: boolean;
}

export const FREE_MOVEMENT: MovementRules = { canMove: true, canPan: true, canZoom: true };

export interface GameSettings {
  readonly mode: GameMode;
  readonly mapId: string;
  readonly rounds: number;
  /** Seconds allowed per round. `null` removes the timer entirely. */
  readonly roundTimeSeconds: number | null;
  readonly movement: MovementRules;
  readonly source: PanoramaSource;
}

/** A place the game can drop a player. */
export interface GameLocation {
  readonly id: string;
  readonly position: LatLng;
  /** ISO 3166-1 alpha-2, lowercase. Empty when the country is unknown. */
  readonly countryCode: string;
  readonly countryName: string;
  /** Set for curated landmarks, absent for procedurally sampled points. */
  readonly title?: string;
  /** Provider specific panorama handle, resolved lazily by the client. */
  readonly panoId?: string;
  /** Initial camera heading in degrees, when the provider suggests one. */
  readonly heading?: number;
}

export interface Guess {
  readonly position: LatLng;
  /** Milliseconds from round start to pin drop. */
  readonly elapsedMs: number;
  /** True when the timer expired before a pin was placed. */
  readonly timedOut: boolean;
}

export interface RoundResult {
  readonly roundIndex: number;
  readonly location: GameLocation;
  readonly guess: Guess | null;
  readonly distanceKm: number;
  readonly score: number;
  readonly accuracy: number;
  /** Set in streak mode: whether the guessed country matched. */
  readonly countryCorrect?: boolean;
  readonly guessedCountryCode?: string;
}

export type GamePhase =
  | "idle"
  | "loading"
  | "playing"
  | "round-result"
  | "summary"
  | "error";

export interface GameSummary {
  readonly settings: GameSettings;
  readonly results: readonly RoundResult[];
  readonly totalScore: number;
  readonly totalDistanceKm: number;
  readonly durationMs: number;
  readonly finishedAt: number;
  /** Streak mode only: consecutive correct countries. */
  readonly streak?: number;
}

/** A selectable map: the world, a continent, a country or a curated set. */
export interface GameMap {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly bounds: BoundingBox;
  /** Country codes eligible for sampling. Empty means every covered country. */
  readonly countryCodes: readonly string[];
  /** Sorting hint on the map picker. */
  readonly group: "world" | "continent" | "country" | "curated";
  /** Rough share of locations that sit in a recognisable place. */
  readonly difficulty: "gentle" | "balanced" | "punishing";
}

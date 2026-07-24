import type { GameLocation, LocationCandidate, MovementRules, PanoramaSource } from "@meridian/shared";

/** Camera orientation, in the same units Street View uses. */
export interface Pov {
  /** Compass degrees, 0 is true north. */
  heading: number;
  /** Degrees above the horizon, negative looks down. */
  pitch: number;
  /** 0 is the widest field of view, higher numbers zoom in. */
  zoom: number;
}

/**
 * A direction the player can step in from where they currently stand.
 *
 * The on-screen arrow for a move is placed by comparing its `bearing` to the
 * camera heading, so an arrow for the road ahead sits ahead of the viewer and
 * swings around as they turn, exactly like the arrows in Street View.
 */
export interface MoveOption {
  /** Opaque id for the target node, passed back to `move`. */
  key: string;
  /** Compass degrees from here toward the target. */
  bearing: number;
  /** Along the capture path, or a branch off it. Chooses the arrow shape. */
  kind: "forward" | "back" | "turn";
  /** True once the target image is preloaded, so the step will be instant. */
  ready: boolean;
}

/** A mounted, running panorama. Owned by whoever called `mount`. */
export interface PanoramaHandle {
  getPov(): Pov;
  setPov(pov: Partial<Pov>): void;
  /** Returns the camera to the position and heading the round started at. */
  reset(): void;
  /** Applies new movement restrictions without remounting. */
  applyRules(rules: MovementRules): void;
  /** Fires whenever the camera moves, for the compass readout. */
  onPovChanged(listener: (pov: Pov) => void): () => void;

  /**
   * Directions the player can step in right now.
   *
   * Empty when the provider handles movement itself (Google Street View draws
   * its own arrows) or when moving is disabled. The set changes as the player
   * walks, so consumers should also subscribe with `onMovesChanged`.
   */
  getMoves(): MoveOption[];
  /** Steps to the node named by a move key. A no-op if the key is unknown. */
  move(key: string): void;
  onMovesChanged(listener: (moves: MoveOption[]) => void): () => void;

  /**
   * Where an arrow for a compass bearing should sit on screen.
   *
   * The bearing is placed on an imaginary ground plane and projected through
   * the live camera, so the arrow is pinned to that spot on the road and moves
   * with the view rather than floating. `visible` is false when the spot is
   * behind the camera or off screen. Coordinates are CSS pixels within the
   * panorama element. Providers with native arrows return `visible: false`.
   */
  projectBearing(bearing: number): ProjectedPoint;

  destroy(): void;
}

export interface ProjectedPoint {
  x: number;
  y: number;
  visible: boolean;
}

/**
 * How a sphere-based provider supplies and applies movement.
 *
 * The provider owns the map of keys to captures and all the prefetching; the
 * viewer only renders the arrows and forwards clicks. Keeping it here means the
 * viewer never needs to know whether it is showing photographs or a generated
 * world.
 */
export interface MovementController {
  /**
   * Finds the moves available from the node currently shown. Runs at mount and
   * again after each step, may hit the network, and returns an empty list where
   * there is nowhere to walk.
   */
  discover(): Promise<MoveOption[]>;
  /**
   * Steps to the node named by a key and returns just its image and heading, so
   * the picture can swap the instant it is ready. The arrows for the new spot
   * come from a `discover` that follows, keeping the move itself free of any
   * wait on the next lookup. Null means the step could not be taken.
   */
  step(key: string): Promise<StepResult | null>;
}

export interface StepResult {
  source: import("./sphere/SphereViewer").SphereSource;
  /** Compass bearing the new image's centre faces, used to keep it north-up. */
  compass?: number;
}

/**
 * A source of street level imagery.
 *
 * Two exist: Google Street View, and a fully offline procedural world. They are
 * interchangeable because the game only ever talks to this interface, which is
 * also what lets the game be playable before anyone has configured an API key.
 */
export interface PanoramaProvider {
  readonly id: PanoramaSource;
  readonly name: string;

  /** Whether this provider can run right now, given the current configuration. */
  isAvailable(): boolean;

  /**
   * Turns a proposed point into a real, playable location, or returns null when
   * this provider has no imagery anywhere near it.
   */
  resolve(candidate: LocationCandidate): Promise<GameLocation | null>;

  mount(
    container: HTMLElement,
    location: GameLocation,
    rules: MovementRules,
  ): Promise<PanoramaHandle>;
}

export const DEFAULT_POV: Pov = { heading: 0, pitch: 0, zoom: 0 };

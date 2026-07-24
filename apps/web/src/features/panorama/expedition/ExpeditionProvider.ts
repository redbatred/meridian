import {
  destination,
  guessCountryCode,
  resolveCountryName,
  type GameLocation,
  type LatLng,
  type LocationCandidate,
  type MovementRules,
} from "@meridian/shared";

import { createSphereViewer } from "../sphere/SphereViewer";
import type { MoveOption, MovementController, PanoramaHandle, PanoramaProvider, StepResult } from "../types";
import { generateScene } from "./generateTexture";

/** Metres travelled by one step down the road. */
const STEP_METRES = 30;

/**
 * A world that needs no account, no key and no network.
 *
 * Every location is generated from its own coordinates, so the game is fully
 * playable, and fully shareable in a multiplayer room, before anyone has signed
 * up for anything. It is also the only mode that works on a plane.
 */
export class ExpeditionProvider implements PanoramaProvider {
  readonly id = "expedition" as const;
  readonly name = "Expedition";

  isAvailable(): boolean {
    return typeof document !== "undefined";
  }

  /**
   * Always succeeds. There is no coverage to check, because coverage is
   * generated on demand, which is exactly why this mode exists.
   */
  async resolve(candidate: LocationCandidate): Promise<GameLocation> {
    const countryCode = candidate.countryCode || guessCountryCode(candidate.position);

    return {
      id: `expedition:${candidate.position.lat.toFixed(5)}:${candidate.position.lng.toFixed(5)}`,
      position: candidate.position,
      countryCode,
      countryName: resolveCountryName(countryCode) || candidate.countryName,
    };
  }

  async mount(
    container: HTMLElement,
    location: GameLocation,
    rules: MovementRules,
  ): Promise<PanoramaHandle> {
    const first = generateScene(location.position, { seedSuffix: "0" });

    return createSphereViewer({
      container,
      source: first.canvas,
      startHeading: first.roadHeading,
      rules,
      movement: new ExpeditionNavigator(location.position, first.roadHeading),
    });
  }
}

/**
 * Movement through the generated world.
 *
 * The generated world has one straight road, so movement is simply forward and
 * back along it. The road heading is held constant across steps, so walking
 * feels continuous rather than dropping into a fresh randomly-oriented scene
 * each time. Generation is a few tens of milliseconds, so there is nothing to
 * preload; every step is effectively instant.
 */
class ExpeditionNavigator implements MovementController {
  private steps = 0;

  constructor(
    private position: LatLng,
    private readonly roadHeading: number,
  ) {}

  async discover(): Promise<MoveOption[]> {
    return this.moves();
  }

  async step(key: string): Promise<StepResult | null> {
    const bearing = key === "back" ? (this.roadHeading + 180) % 360 : this.roadHeading;
    this.steps += 1;
    this.position = destination(this.position, bearing, STEP_METRES / 1000);

    const scene = generateScene(this.position, {
      seedSuffix: String(this.steps),
      roadHeading: this.roadHeading,
    });

    // Heading stays put, so walking the generated road keeps the same view.
    return { source: scene.canvas };
  }

  private moves(): MoveOption[] {
    return [
      { key: "forward", bearing: this.roadHeading, kind: "forward", ready: true },
      { key: "back", bearing: (this.roadHeading + 180) % 360, kind: "back", ready: true },
    ];
  }
}

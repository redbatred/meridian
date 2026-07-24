import {
  createCandidateStream,
  createRandom,
  type GameLocation,
  type GameMap,
} from "@meridian/shared";

import type { PanoramaProvider } from "~/features/panorama/types";

/** Candidates tried per round before giving up on that round. */
const MAX_ATTEMPTS_PER_ROUND = 40;

/**
 * Candidates tried in parallel per round.
 *
 * A coverage probe is a network round trip and most of them miss, so the batch
 * width sets how long a round takes to resolve far more than anything else.
 * Eight keeps a five round game to a couple of seconds without hammering the
 * provider.
 */
const BATCH_SIZE = 8;

export class NoCoverageError extends Error {
  constructor(map: GameMap) {
    super(
      `Could not find street level imagery anywhere in ${map.name} after many attempts. ` +
        `The map may be too narrow, or the imagery provider may be unreachable.`,
    );
    this.name = "NoCoverageError";
  }
}

export interface RoundBuildProgress {
  /** Rounds confirmed so far. */
  readonly resolved: number;
  readonly total: number;
  /** Candidates examined so far, across all rounds. */
  readonly attempts: number;
}

export interface BuildRoundsOptions {
  readonly map: GameMap;
  readonly seed: string;
  readonly count: number;
  readonly provider: PanoramaProvider;
  readonly signal?: AbortSignal;
  readonly onProgress?: (progress: RoundBuildProgress) => void;
}

/**
 * Turns a map and a seed into a confirmed list of playable locations.
 *
 * Sampling proposes points; the provider decides whether any of them actually
 * have imagery. Candidates go out in small parallel batches because a coverage
 * check is a network round trip, and doing forty of them one after another is
 * the difference between a two second load and a twenty second one.
 *
 * Locations are deduplicated so a five round game never sends anyone to the
 * same street twice.
 */
export async function buildRounds({
  map,
  seed,
  count,
  provider,
  signal,
  onProgress,
}: BuildRoundsOptions): Promise<GameLocation[]> {
  const random = createRandom(seed);
  const nextCandidate = createCandidateStream(map, random);

  const resolved: GameLocation[] = [];
  const seen = new Set<string>();
  let attempts = 0;

  for (let round = 0; round < count; round += 1) {
    let found: GameLocation | null = null;

    for (let attempt = 0; attempt < MAX_ATTEMPTS_PER_ROUND && !found; attempt += BATCH_SIZE) {
      throwIfAborted(signal);

      const batch = Array.from({ length: BATCH_SIZE }, () => nextCandidate());
      attempts += batch.length;

      const results = await Promise.all(
        batch.map((candidate) =>
          provider.resolve(candidate).catch(() => null),
        ),
      );

      throwIfAborted(signal);

      // Take the first hit in batch order rather than whichever settled first,
      // so a given seed always produces the same game.
      for (const result of results) {
        if (!result) continue;
        const key = result.panoId ?? result.id;
        if (seen.has(key)) continue;

        seen.add(key);
        found = result;
        break;
      }

      onProgress?.({ resolved: resolved.length, total: count, attempts });
    }

    if (!found) throw new NoCoverageError(map);

    resolved.push(found);
    onProgress?.({ resolved: resolved.length, total: count, attempts });
  }

  return resolved;
}

/**
 * Resolves one more location, for modes that never end.
 *
 * Streak, duel and royale all keep going until somebody loses, so they pull
 * locations one at a time instead of building a fixed list up front.
 */
export async function buildOneMore(
  map: GameMap,
  seed: string,
  index: number,
  provider: PanoramaProvider,
  signal?: AbortSignal,
): Promise<GameLocation> {
  const [location] = await buildRounds({
    map,
    seed: `${seed}:${index}`,
    count: 1,
    provider,
    ...(signal ? { signal } : {}),
  });

  if (!location) throw new NoCoverageError(map);
  return location;
}

function throwIfAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted) throw new DOMException("Round loading was cancelled", "AbortError");
}

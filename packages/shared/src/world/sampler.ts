import { destination, type LatLng } from "../geo/coordinates.js";
import type { RandomSource } from "../game/random.js";
import type { GameMap } from "../game/types.js";
import { COUNTRIES, countryAnchors, countryRegions, findCountry, type Country } from "./countries.js";

/** A place the sampler proposes. Coverage is not verified at this stage. */
export interface LocationCandidate {
  readonly position: LatLng;
  readonly countryCode: string;
  readonly countryName: string;
  /** Metres of slack the coverage probe should allow around this point. */
  readonly searchRadiusM: number;
}

/**
 * How far from an anchor a candidate may fall, in kilometres.
 *
 * The stream widens this as attempts go on. Early candidates cluster near known
 * roads for a fast hit; later ones range further so a long run does not keep
 * proposing the same handful of streets.
 */
const MIN_SPREAD_KM = 1.5;
const MAX_SPREAD_KM = 55;

/** Metres the provider may wander to find a panorama near a candidate. */
const MIN_SEARCH_RADIUS_M = 200;
const MAX_SEARCH_RADIUS_M = 24_000;

function eligibleCountries(map: GameMap): readonly Country[] {
  if (map.countryCodes.length === 0) return COUNTRIES;

  const allowed = new Set(map.countryCodes);
  const filtered = COUNTRIES.filter((country) => allowed.has(country.code));
  return filtered.length > 0 ? filtered : COUNTRIES;
}

/**
 * An endless supply of candidate locations for one map.
 *
 * Consumers pull candidates until the panorama provider confirms one has
 * imagery. Sampling around populated anchors rather than uniformly over a
 * bounding box is what keeps that loop short: uniform sampling of a country
 * like Australia lands in the outback almost every time.
 */
export function createCandidateStream(
  map: GameMap,
  random: RandomSource,
): () => LocationCandidate {
  const countries = eligibleCountries(map);
  const weights = countries.map((country) => country.weight);

  // Territories are folded in here so an anchor on Maui is as reachable as one
  // in Ohio, without the caller needing to know the United States is not one
  // contiguous box.
  const anchorsByCode = new Map(
    countries.map((country) => [country.code, countryAnchors(country)] as const),
  );
  let attempt = 0;

  return function nextCandidate(): LocationCandidate {
    const country = countries[random.weightedIndex(weights)] ?? (COUNTRIES[0] as Country);
    const anchors = anchorsByCode.get(country.code) ?? country.anchors;
    const anchor = anchors[random.int(0, anchors.length - 1)] ?? [0, 0];

    // Widen the search as the attempt count climbs, then reset every cycle so a
    // long run keeps alternating between tight urban shots and open road.
    const progress = (attempt % 12) / 11;
    attempt += 1;

    const spreadKm = MIN_SPREAD_KM + (MAX_SPREAD_KM - MIN_SPREAD_KM) * progress * progress;
    const searchRadiusM = Math.round(
      MIN_SEARCH_RADIUS_M + (MAX_SEARCH_RADIUS_M - MIN_SEARCH_RADIUS_M) * progress,
    );

    // Uniform over the disc, not over the radius, so points do not bunch up in
    // the middle of every anchor.
    const distanceKm = spreadKm * Math.sqrt(random.next());
    const bearing = random.range(0, 360);

    const position = destination(
      { lat: anchor[0], lng: anchor[1] },
      bearing,
      distanceKm,
    );

    return {
      position,
      countryCode: country.code,
      countryName: country.name,
      searchRadiusM,
    };
  };
}

/**
 * Best guess at which country a point sits in, using bounding boxes.
 *
 * This is a fallback only. When Street View resolves a panorama it reports the
 * real country, and when the geocoder is available that answer wins. Bounding
 * boxes overlap badly around Europe, so the smallest containing box is chosen
 * as the least wrong option.
 */
export function guessCountryCode(point: LatLng): string {
  let best: Country | undefined;
  let bestArea = Number.POSITIVE_INFINITY;

  for (const country of COUNTRIES) {
    for (const region of countryRegions(country)) {
      const { south, west, north, east } = region.bounds;
      if (point.lat < south || point.lat > north || point.lng < west || point.lng > east) continue;

      const area = (north - south) * (east - west);
      if (area < bestArea) {
        bestArea = area;
        best = country;
      }
    }
  }

  return best?.code ?? "";
}

export function resolveCountryName(code: string): string {
  return findCountry(code)?.name ?? "";
}

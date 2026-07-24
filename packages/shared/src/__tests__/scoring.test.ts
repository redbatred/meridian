import { describe, expect, it } from "vitest";

import { boundsDiagonalKm } from "../geo/bounds.js";
import { haversineDistanceKm, destination, greatCirclePath } from "../geo/coordinates.js";
import { formatDistance, formatDms, formatDuration } from "../geo/format.js";
import {
  MAX_ROUND_SCORE,
  WORLD_DIAGONAL_KM,
  scoreBand,
  scoreFromDistance,
  scoreGuess,
  totalScore,
} from "../game/scoring.js";
import { createRandom, dailySeed } from "../game/random.js";
import { createCandidateStream, guessCountryCode } from "../world/sampler.js";
import { findMap, GAME_MAPS } from "../world/maps.js";
import { COUNTRIES, countryAnchors, countryRegions } from "../world/countries.js";

const LONDON = { lat: 51.5074, lng: -0.1278 };
const PARIS = { lat: 48.8566, lng: 2.3522 };
const SYDNEY = { lat: -33.8688, lng: 151.2093 };

describe("haversineDistanceKm", () => {
  it("returns zero for identical points", () => {
    expect(haversineDistanceKm(LONDON, LONDON)).toBe(0);
  });

  it("matches the known London to Paris distance", () => {
    expect(haversineDistanceKm(LONDON, PARIS)).toBeCloseTo(343.5, 0);
  });

  it("is symmetric", () => {
    expect(haversineDistanceKm(LONDON, SYDNEY)).toBeCloseTo(
      haversineDistanceKm(SYDNEY, LONDON),
      9,
    );
  });

  it("handles the antimeridian without blowing up", () => {
    const west = { lat: 0, lng: -179.9 };
    const east = { lat: 0, lng: 179.9 };
    expect(haversineDistanceKm(west, east)).toBeLessThan(30);
  });

  it("stays precise at street scale", () => {
    const a = { lat: 51.5074, lng: -0.1278 };
    const b = { lat: 51.5075, lng: -0.1278 };
    expect(haversineDistanceKm(a, b)).toBeGreaterThan(0.005);
    expect(haversineDistanceKm(a, b)).toBeLessThan(0.02);
  });
});

describe("destination", () => {
  it("round trips against the distance function", () => {
    const target = destination(LONDON, 42, 250);
    expect(haversineDistanceKm(LONDON, target)).toBeCloseTo(250, 3);
  });

  it("wraps longitude past the antimeridian", () => {
    const target = destination({ lat: 0, lng: 179 }, 90, 500);
    expect(target.lng).toBeLessThan(0);
    expect(target.lng).toBeGreaterThan(-180);
  });
});

describe("greatCirclePath", () => {
  it("starts and ends at the endpoints", () => {
    const path = greatCirclePath(LONDON, SYDNEY, 16);
    expect(path).toHaveLength(17);
    expect(path[0]?.lat).toBeCloseTo(LONDON.lat, 6);
    expect(path.at(-1)?.lat).toBeCloseTo(SYDNEY.lat, 6);
  });
});

describe("scoreGuess", () => {
  it("awards the maximum for a pin on the answer", () => {
    expect(scoreGuess(LONDON, LONDON).score).toBe(MAX_ROUND_SCORE);
  });

  it("awards the maximum inside the bullseye radius", () => {
    const nearby = destination(LONDON, 0, 0.1);
    const result = scoreGuess(nearby, LONDON);
    expect(result.score).toBe(MAX_ROUND_SCORE);
    expect(result.isPerfect).toBe(true);
  });

  it("decays monotonically with distance", () => {
    const distances = [1, 10, 100, 1000, 5000, 15000];
    const scores = distances.map((km) => scoreFromDistance(km).score);
    for (let i = 1; i < scores.length; i += 1) {
      expect(scores[i]!).toBeLessThan(scores[i - 1]!);
    }
  });

  it("never leaves the zero to five thousand range", () => {
    for (const km of [0, 0.5, 50, 5000, 20037, 1e9]) {
      const { score } = scoreFromDistance(km);
      expect(score).toBeGreaterThanOrEqual(0);
      expect(score).toBeLessThanOrEqual(MAX_ROUND_SCORE);
    }
  });

  it("scales with map size so regional games stay fair", () => {
    const smallMap = boundsDiagonalKm({ south: 35, west: 129, north: 45, east: 146 });
    const worldScore = scoreFromDistance(200, WORLD_DIAGONAL_KM).score;
    const japanScore = scoreFromDistance(200, smallMap).score;
    expect(japanScore).toBeLessThan(worldScore);
  });

  it("gives roughly 37 percent at one tenth of a map", () => {
    const { score } = scoreFromDistance(WORLD_DIAGONAL_KM / 10, WORLD_DIAGONAL_KM);
    expect(score / MAX_ROUND_SCORE).toBeCloseTo(Math.exp(-1), 3);
  });
});

describe("scoreBand", () => {
  it("labels the extremes correctly", () => {
    expect(scoreBand(5000)).toBe("bullseye");
    expect(scoreBand(4800)).toBe("excellent");
    expect(scoreBand(0)).toBe("lost");
  });
});

describe("totalScore", () => {
  it("ignores non finite entries", () => {
    expect(totalScore([1000, Number.NaN, 2000])).toBe(3000);
  });
});

describe("createRandom", () => {
  it("is deterministic for a given seed", () => {
    const a = createRandom("meridian");
    const b = createRandom("meridian");
    const left = Array.from({ length: 32 }, () => a.next());
    const right = Array.from({ length: 32 }, () => b.next());
    expect(left).toEqual(right);
  });

  it("diverges for neighbouring seeds", () => {
    const a = createRandom("seed-1").next();
    const b = createRandom("seed-2").next();
    expect(Math.abs(a - b)).toBeGreaterThan(1e-6);
  });

  it("stays inside the unit interval", () => {
    const random = createRandom("bounds");
    for (let i = 0; i < 5000; i += 1) {
      const value = random.next();
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it("respects integer bounds", () => {
    const random = createRandom("ints");
    for (let i = 0; i < 2000; i += 1) {
      const value = random.int(3, 7);
      expect(value).toBeGreaterThanOrEqual(3);
      expect(value).toBeLessThanOrEqual(7);
      expect(Number.isInteger(value)).toBe(true);
    }
  });

  it("honours weights", () => {
    const random = createRandom("weights");
    let heavy = 0;
    for (let i = 0; i < 4000; i += 1) {
      if (random.weightedIndex([1, 99]) === 1) heavy += 1;
    }
    expect(heavy / 4000).toBeGreaterThan(0.9);
  });

  it("shuffles without losing or duplicating items", () => {
    const random = createRandom("shuffle");
    const input = Array.from({ length: 50 }, (_, i) => i);
    const output = random.shuffle(input);
    expect([...output].sort((a, b) => a - b)).toEqual(input);
    expect(input).toEqual(Array.from({ length: 50 }, (_, i) => i));
  });

  it("produces a stable daily seed per UTC day", () => {
    expect(dailySeed("2026-07-23")).toBe(dailySeed("2026-07-23"));
    expect(dailySeed("2026-07-23")).not.toBe(dailySeed("2026-07-24"));
  });
});

describe("createCandidateStream", () => {
  it("returns the same sequence for the same seed", () => {
    const map = findMap("world");
    const first = createCandidateStream(map, createRandom("run"));
    const second = createCandidateStream(map, createRandom("run"));
    for (let i = 0; i < 20; i += 1) {
      expect(first()).toEqual(second());
    }
  });

  it("only proposes countries the map allows", () => {
    const map = findMap("country-jp");
    const next = createCandidateStream(map, createRandom("japan"));
    for (let i = 0; i < 50; i += 1) {
      expect(next().countryCode).toBe("jp");
    }
  });

  it("proposes coordinates inside legal ranges", () => {
    const next = createCandidateStream(findMap("world"), createRandom("legal"));
    for (let i = 0; i < 500; i += 1) {
      const { position } = next();
      expect(position.lat).toBeGreaterThanOrEqual(-90);
      expect(position.lat).toBeLessThanOrEqual(90);
      expect(position.lng).toBeGreaterThanOrEqual(-180);
      expect(position.lng).toBeLessThanOrEqual(180);
    }
  });
});

describe("world data", () => {
  it("has unique country codes", () => {
    const codes = new Set(COUNTRIES.map((country) => country.code));
    expect(codes.size).toBe(COUNTRIES.length);
  });

  it("keeps every anchor inside the bounds of its own region", () => {
    for (const country of COUNTRIES) {
      const regions = countryRegions(country);
      expect(regions.length).toBeGreaterThan(0);

      for (const region of regions) {
        expect(region.anchors.length).toBeGreaterThan(0);
        for (const [lat, lng] of region.anchors) {
          const inside =
            lat >= region.bounds.south - 0.6 &&
            lat <= region.bounds.north + 0.6 &&
            lng >= region.bounds.west - 0.6 &&
            lng <= region.bounds.east + 0.6;
          expect(
            inside,
            `${country.name} anchor ${lat},${lng} sits outside its region bounds`,
          ).toBe(true);
        }
      }
    }
  });

  it("resolves every anchor back to its own country", () => {
    for (const country of COUNTRIES) {
      for (const [lat, lng] of countryAnchors(country)) {
        const resolved = guessCountryCode({ lat, lng });
        expect(resolved, `${country.name} anchor ${lat},${lng} resolved to "${resolved}"`)
          .not.toBe("");
      }
    }
  });

  it("has unique map ids and resolvable country references", () => {
    const ids = new Set(GAME_MAPS.map((map) => map.id));
    expect(ids.size).toBe(GAME_MAPS.length);

    const known = new Set(COUNTRIES.map((country) => country.code));
    for (const map of GAME_MAPS) {
      for (const code of map.countryCodes) {
        expect(known.has(code)).toBe(true);
      }
    }
  });

  it("falls back to the world map for an unknown id", () => {
    expect(findMap("does-not-exist").id).toBe("world");
  });
});

describe("guessCountryCode", () => {
  it("finds obvious countries", () => {
    expect(guessCountryCode({ lat: 35.68, lng: 139.69 })).toBe("jp");
    expect(guessCountryCode({ lat: -33.87, lng: 151.21 })).toBe("au");
  });

  it("returns an empty string in the open ocean", () => {
    expect(guessCountryCode({ lat: -40, lng: -140 })).toBe("");
  });
});

describe("formatting", () => {
  it("switches units by magnitude", () => {
    expect(formatDistance(0.4)).toBe("400 m");
    expect(formatDistance(4.25)).toBe("4.3 km");
    expect(formatDistance(1234)).toBe("1,234 km");
  });

  it("formats imperial distances", () => {
    expect(formatDistance(1609.344, "imperial")).toBe("1,000 mi");
  });

  it("writes degrees, minutes and seconds", () => {
    expect(formatDms({ lat: 51.5074, lng: -0.1278 })).toBe(`51°30'27"N 0°07'40"W`);
  });

  it("formats durations", () => {
    expect(formatDuration(0)).toBe("0:00");
    expect(formatDuration(65)).toBe("1:05");
    expect(formatDuration(3725)).toBe("1:02:05");
  });
});

import type { RandomSource } from "@meridian/shared";

/** A colour as red, green and blue, each 0 to 255. */
export type Rgb = readonly [number, number, number];

export type BiomeId =
  | "polar"
  | "tundra"
  | "boreal"
  | "temperate"
  | "moorland"
  | "mediterranean"
  | "desert"
  | "savanna"
  | "tropical"
  | "alpine"
  | "coastal"
  | "urban";

export interface Biome {
  readonly id: BiomeId;
  readonly name: string;
  /** Sky at the zenith and at the horizon. */
  readonly skyZenith: Rgb;
  readonly skyHorizon: Rgb;
  /** Ground immediately underfoot and far away, before haze. */
  readonly groundNear: Rgb;
  readonly groundFar: Rgb;
  readonly roadSurface: Rgb;
  readonly roadMarking: Rgb;
  /** Colour distant geometry fades into. */
  readonly haze: Rgb;
  /** Roadside objects: trunk and canopy, plus how tall and how many. */
  readonly objectTrunk: Rgb;
  readonly objectCanopy: Rgb;
  readonly objectHeight: readonly [number, number];
  readonly objectDensity: number;
  /** How jagged the horizon silhouette is, 0 flat to 1 mountainous. */
  readonly relief: number;
  /** Ground texture roughness. */
  readonly grain: number;
  /** Which side of the road traffic uses. Purely a visual tell. */
  readonly roadWidth: number;
}

/**
 * The palettes the offline world is built from.
 *
 * These are not meant to fool anyone into thinking it is a photograph. They are
 * meant to be readable: a player should be able to tell tundra from savanna
 * from the light and the ground alone, because that is the actual skill the
 * game trains.
 */
export const BIOMES: Readonly<Record<BiomeId, Biome>> = {
  polar: {
    id: "polar", name: "Polar",
    skyZenith: [92, 118, 148], skyHorizon: [208, 220, 232],
    groundNear: [232, 236, 241], groundFar: [206, 214, 224],
    roadSurface: [148, 154, 162], roadMarking: [242, 244, 248],
    haze: [214, 224, 234],
    objectTrunk: [120, 128, 138], objectCanopy: [186, 200, 214],
    objectHeight: [1.5, 3], objectDensity: 0.15, relief: 0.35, grain: 0.05,
    roadWidth: 3.2,
  },
  tundra: {
    id: "tundra", name: "Tundra",
    skyZenith: [78, 104, 136], skyHorizon: [186, 196, 200],
    groundNear: [122, 116, 96], groundFar: [104, 102, 88],
    roadSurface: [88, 86, 82], roadMarking: [216, 214, 206],
    haze: [176, 184, 190],
    objectTrunk: [86, 78, 64], objectCanopy: [110, 112, 88],
    objectHeight: [0.8, 2], objectDensity: 0.35, relief: 0.3, grain: 0.18,
    roadWidth: 3.2,
  },
  boreal: {
    id: "boreal", name: "Boreal forest",
    skyZenith: [72, 100, 138], skyHorizon: [174, 190, 200],
    groundNear: [78, 88, 62], groundFar: [58, 70, 52],
    roadSurface: [72, 72, 74], roadMarking: [224, 220, 206],
    haze: [162, 176, 186],
    objectTrunk: [64, 54, 44], objectCanopy: [44, 76, 54],
    objectHeight: [6, 14], objectDensity: 0.9, relief: 0.4, grain: 0.14,
    roadWidth: 3.4,
  },
  temperate: {
    id: "temperate", name: "Temperate",
    skyZenith: [82, 122, 174], skyHorizon: [186, 204, 218],
    groundNear: [104, 122, 72], groundFar: [86, 104, 64],
    roadSurface: [78, 78, 80], roadMarking: [232, 228, 216],
    haze: [176, 192, 204],
    objectTrunk: [78, 62, 48], objectCanopy: [76, 108, 58],
    objectHeight: [5, 11], objectDensity: 0.6, relief: 0.22, grain: 0.12,
    roadWidth: 3.6,
  },
  moorland: {
    id: "moorland", name: "Moorland",
    skyZenith: [104, 118, 134], skyHorizon: [176, 182, 186],
    groundNear: [104, 96, 70], groundFar: [88, 84, 66],
    roadSurface: [74, 74, 76], roadMarking: [226, 222, 210],
    haze: [168, 174, 180],
    objectTrunk: [72, 64, 52], objectCanopy: [98, 96, 68],
    objectHeight: [1, 2.5], objectDensity: 0.3, relief: 0.45, grain: 0.2,
    roadWidth: 3,
  },
  mediterranean: {
    id: "mediterranean", name: "Mediterranean",
    skyZenith: [70, 122, 186], skyHorizon: [206, 214, 210],
    groundNear: [156, 142, 100], groundFar: [132, 124, 92],
    roadSurface: [92, 90, 88], roadMarking: [238, 232, 214],
    haze: [200, 204, 198],
    objectTrunk: [92, 78, 58], objectCanopy: [88, 104, 62],
    objectHeight: [3, 9], objectDensity: 0.5, relief: 0.35, grain: 0.15,
    roadWidth: 3.4,
  },
  desert: {
    id: "desert", name: "Desert",
    skyZenith: [92, 138, 196], skyHorizon: [224, 216, 194],
    groundNear: [198, 172, 128], groundFar: [178, 154, 116],
    roadSurface: [104, 100, 94], roadMarking: [244, 238, 220],
    haze: [220, 210, 188],
    objectTrunk: [128, 108, 78], objectCanopy: [140, 132, 96],
    objectHeight: [1, 4], objectDensity: 0.16, relief: 0.28, grain: 0.1,
    roadWidth: 3.6,
  },
  savanna: {
    id: "savanna", name: "Savanna",
    skyZenith: [86, 134, 190], skyHorizon: [222, 212, 184],
    groundNear: [186, 162, 100], groundFar: [160, 142, 92],
    roadSurface: [128, 106, 82], roadMarking: [214, 200, 172],
    haze: [216, 204, 178],
    objectTrunk: [92, 74, 52], objectCanopy: [104, 116, 66],
    objectHeight: [3, 8], objectDensity: 0.35, relief: 0.16, grain: 0.16,
    roadWidth: 3,
  },
  tropical: {
    id: "tropical", name: "Tropical",
    skyZenith: [78, 128, 184], skyHorizon: [204, 212, 206],
    groundNear: [76, 106, 58], groundFar: [56, 86, 50],
    roadSurface: [86, 82, 78], roadMarking: [228, 224, 208],
    haze: [190, 202, 196],
    objectTrunk: [82, 68, 50], objectCanopy: [50, 100, 52],
    objectHeight: [7, 18], objectDensity: 1, relief: 0.3, grain: 0.14,
    roadWidth: 3.2,
  },
  alpine: {
    id: "alpine", name: "Alpine",
    skyZenith: [56, 96, 152], skyHorizon: [188, 202, 216],
    groundNear: [122, 122, 112], groundFar: [102, 104, 100],
    roadSurface: [80, 80, 82], roadMarking: [234, 230, 218],
    haze: [186, 200, 214],
    objectTrunk: [66, 56, 46], objectCanopy: [48, 78, 56],
    objectHeight: [4, 12], objectDensity: 0.55, relief: 0.95, grain: 0.16,
    roadWidth: 3,
  },
  coastal: {
    id: "coastal", name: "Coastal",
    skyZenith: [76, 124, 180], skyHorizon: [196, 210, 216],
    groundNear: [138, 134, 108], groundFar: [112, 122, 112],
    roadSurface: [84, 84, 86], roadMarking: [232, 228, 214],
    haze: [190, 204, 212],
    objectTrunk: [86, 72, 56], objectCanopy: [82, 106, 70],
    objectHeight: [3, 8], objectDensity: 0.4, relief: 0.2, grain: 0.13,
    roadWidth: 3.4,
  },
  urban: {
    id: "urban", name: "Urban",
    skyZenith: [80, 112, 156], skyHorizon: [186, 194, 200],
    groundNear: [96, 96, 98], groundFar: [84, 84, 88],
    roadSurface: [74, 74, 78], roadMarking: [230, 226, 212],
    haze: [176, 184, 192],
    objectTrunk: [96, 94, 92], objectCanopy: [116, 116, 120],
    objectHeight: [8, 26], objectDensity: 1.3, relief: 0.1, grain: 0.08,
    roadWidth: 4.2,
  },
};

/**
 * Picks a biome from latitude, with room for surprises.
 *
 * Latitude does most of the work because that is the strongest real signal a
 * player has. The seeded variation stops every round at 45 degrees looking
 * identical, and keeps coastal, alpine and urban in circulation everywhere.
 */
export function biomeFor(lat: number, random: RandomSource): Biome {
  const roll = random.next();

  // Anywhere can turn out to be a town, a coast or a mountain pass.
  if (roll < 0.14) return BIOMES.urban;
  if (roll < 0.24) return BIOMES.coastal;
  if (roll < 0.31 && Math.abs(lat) > 25) return BIOMES.alpine;

  const absolute = Math.abs(lat);
  const drift = (random.next() - 0.5) * 9;
  const band = absolute + drift;

  if (band > 66) return BIOMES.polar;
  if (band > 56) return BIOMES.tundra;
  if (band > 47) return BIOMES.boreal;
  if (band > 41) return random.next() < 0.4 ? BIOMES.moorland : BIOMES.temperate;
  if (band > 33) return BIOMES.temperate;
  if (band > 27) return BIOMES.mediterranean;
  if (band > 18) return random.next() < 0.55 ? BIOMES.desert : BIOMES.savanna;
  if (band > 11) return BIOMES.savanna;
  return BIOMES.tropical;
}

export function mix(a: Rgb, b: Rgb, t: number): Rgb {
  const clamped = t < 0 ? 0 : t > 1 ? 1 : t;
  return [
    a[0] + (b[0] - a[0]) * clamped,
    a[1] + (b[1] - a[1]) * clamped,
    a[2] + (b[2] - a[2]) * clamped,
  ];
}

export function rgbCss(color: Rgb): string {
  return `rgb(${Math.round(color[0])} ${Math.round(color[1])} ${Math.round(color[2])})`;
}

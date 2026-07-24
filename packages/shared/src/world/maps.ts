import { boundsOf, WORLD_BOUNDS, type BoundingBox } from "../geo/bounds.js";
import type { GameMap } from "../game/types.js";
import { CONTINENT_NAMES, COUNTRIES, countriesIn, countryRegions, type Continent } from "./countries.js";

const CONTINENT_BLURBS: Record<Continent, string> = {
  africa: "Coastal cities, highlands and long red roads.",
  asia: "The densest and the emptiest places on the planet, side by side.",
  europe: "Bollards, plate fonts and a hundred road markings to learn.",
  "north-america": "Wide grids, wider shoulders, and one very recognisable sky.",
  "south-america": "Andes to Atlantic, with the road surface changing under you.",
  oceania: "Two big islands, a lot of ocean, and driving on the left.",
};

const CONTINENT_DIFFICULTY: Record<Continent, GameMap["difficulty"]> = {
  africa: "punishing",
  asia: "punishing",
  europe: "balanced",
  "north-america": "gentle",
  "south-america": "balanced",
  oceania: "gentle",
};

function continentBounds(continent: Continent): BoundingBox {
  const corners = countriesIn(continent)
    .flatMap(countryRegions)
    .flatMap((region) => [
      { lat: region.bounds.south, lng: region.bounds.west },
      { lat: region.bounds.north, lng: region.bounds.east },
    ]);
  return boundsOf(corners, 1) ?? WORLD_BOUNDS;
}

const WORLD_MAP: GameMap = {
  id: "world",
  name: "The World",
  description: "Every mapped road on Earth is in play. The full twenty five thousand.",
  bounds: WORLD_BOUNDS,
  countryCodes: [],
  group: "world",
  difficulty: "balanced",
};

const CONTINENT_MAPS: readonly GameMap[] = (Object.keys(CONTINENT_NAMES) as Continent[]).map(
  (continent) => ({
    id: `continent-${continent}`,
    name: CONTINENT_NAMES[continent],
    description: CONTINENT_BLURBS[continent],
    bounds: continentBounds(continent),
    countryCodes: countriesIn(continent).map((country) => country.code),
    group: "continent" as const,
    difficulty: CONTINENT_DIFFICULTY[continent],
  }),
);

/** Single country maps, offered for the countries people actually train on. */
const FEATURED_COUNTRY_CODES = [
  "us", "jp", "fr", "br", "au", "it", "gb", "de", "za", "in",
  "no", "nz", "mx", "es", "ca", "ru", "tr", "id", "se", "ar",
] as const;

const COUNTRY_MAPS: readonly GameMap[] = FEATURED_COUNTRY_CODES.flatMap((code) => {
  const country = COUNTRIES.find((candidate) => candidate.code === code);
  if (!country) return [];
  return [
    {
      id: `country-${country.code}`,
      name: country.name,
      description: `Every round lands inside ${country.name}.`,
      bounds: country.bounds,
      countryCodes: [country.code],
      group: "country" as const,
      difficulty: "balanced" as const,
    },
  ];
});

/** Curated sets built from country groups rather than a fixed location list. */
const CURATED_MAPS: readonly GameMap[] = [
  {
    id: "curated-urban",
    name: "City Limits",
    description: "Large cities only. Read the signage, the traffic lights and the skyline.",
    bounds: WORLD_BOUNDS,
    countryCodes: ["us", "gb", "jp", "fr", "de", "br", "in", "mx", "kr", "tr", "es", "it", "ca", "au", "th", "za", "ar", "pl", "nl", "id"],
    group: "curated",
    difficulty: "gentle",
  },
  {
    id: "curated-nordic",
    name: "The North",
    description: "Long light, short roads, and very few people to ask.",
    bounds: { south: 54, west: -25, north: 72, east: 32 },
    countryCodes: ["no", "se", "fi", "is", "dk", "ee", "lv", "lt", "fo"],
    group: "curated",
    difficulty: "punishing",
  },
  {
    id: "curated-tropics",
    name: "Between the Tropics",
    description: "Everything inside 23 degrees of the equator. Vegetation is your only clue.",
    bounds: { south: -23.5, west: -180, north: 23.5, east: 180 },
    countryCodes: ["br", "id", "ke", "th", "my", "co", "ec", "pe", "ph", "gh", "ug", "tz", "lk", "sg", "cr", "pa", "gt", "do", "jm", "bd"],
    group: "curated",
    difficulty: "punishing",
  },
  {
    id: "curated-drive-left",
    name: "Keep Left",
    description: "Only countries that drive on the left. Half the world is already ruled out.",
    bounds: WORLD_BOUNDS,
    countryCodes: ["gb", "au", "nz", "jp", "in", "za", "ie", "th", "my", "sg", "lk", "ke", "tz", "ug", "jm", "bw", "na", "mt", "bd", "np", "bt", "hk", "mo", "ls", "sz", "bm"],
    group: "curated",
    difficulty: "balanced",
  },
  {
    id: "curated-islands",
    name: "Island Life",
    description: "Coastlines, ferries and volcanic rock. No land borders to help you.",
    bounds: WORLD_BOUNDS,
    countryCodes: ["is", "ie", "jp", "nz", "lk", "mt", "jm", "do", "pr", "id", "ph", "tw", "mg", "re", "fo", "bm", "gu", "sg", "hk"],
    group: "curated",
    difficulty: "balanced",
  },
];

export const GAME_MAPS: readonly GameMap[] = [
  WORLD_MAP,
  ...CONTINENT_MAPS,
  ...CURATED_MAPS,
  ...COUNTRY_MAPS,
];

const MAPS_BY_ID = new Map(GAME_MAPS.map((map) => [map.id, map]));

export function findMap(id: string): GameMap {
  return MAPS_BY_ID.get(id) ?? WORLD_MAP;
}

export const DEFAULT_MAP_ID = WORLD_MAP.id;

export const MAP_GROUP_LABELS: Record<GameMap["group"], string> = {
  world: "The whole planet",
  continent: "By continent",
  curated: "Curated sets",
  country: "Single country",
};

export const MAP_GROUP_ORDER: readonly GameMap["group"][] = [
  "world",
  "continent",
  "curated",
  "country",
];

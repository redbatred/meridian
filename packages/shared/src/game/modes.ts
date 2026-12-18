import type { GameMode, GameSettings, MovementRules, PanoramaSource } from "./types.js";

export interface ModeDefinition {
  readonly id: GameMode;
  readonly name: string;
  /** One line, shown on the mode card. */
  readonly tagline: string;
  /** Two or three lines, shown when the card is focused. */
  readonly description: string;
  readonly multiplayer: boolean;
  readonly defaultRounds: number;
  readonly defaultTimeSeconds: number | null;
  /** Whether the player may change rounds, timer and movement before playing. */
  readonly configurable: boolean;
}

export const MODES: readonly ModeDefinition[] = [
  {
    id: "classic",
    name: "Classic",
    tagline: "Five rounds, anywhere on Earth",
    description:
      "The full game. Five locations, twenty five thousand points on the table, and every setting under your control.",
    multiplayer: false,
    defaultRounds: 5,
    defaultTimeSeconds: null,
    configurable: true,
  },
  {
    id: "daily",
    name: "Daily",
    tagline: "One shared set of five, every day",
    description:
      "Everyone on Earth plays the same five locations today. One attempt, then compare against the field.",
    multiplayer: false,
    defaultRounds: 5,
    defaultTimeSeconds: 120,
    configurable: false,
  },
  {
    id: "streak",
    name: "Streak",
    tagline: "Name the country, keep going",
    description:
      "Forget precision. Name the country you are standing in and you advance. Miss once and the run is over.",
    multiplayer: false,
    defaultRounds: Number.POSITIVE_INFINITY,
    defaultTimeSeconds: null,
    configurable: true,
  },
  {
    id: "party",
    name: "Party",
    tagline: "A room, a code, a live scoreboard",
    description:
      "Share a six character code. Everyone plays the same locations at the same time and the board updates on every pin.",
    multiplayer: true,
    defaultRounds: 5,
    defaultTimeSeconds: 120,
    configurable: true,
  },
  {
    id: "duel",
    name: "Duel",
    tagline: "Head to head, health on the line",
    description:
      "Two players, one location. The worse guess loses health equal to the gap between you. Last one standing wins.",
    multiplayer: true,
    defaultRounds: Number.POSITIVE_INFINITY,
    defaultTimeSeconds: 90,
    configurable: false,
  },
  {
    id: "royale",
    name: "Royale",
    tagline: "Run out of distance and you are out",
    description:
      "A full room drops into the same place. Everyone starts with 15,000 km, every guess spends the distance it missed by, and running out eliminates you. Last one standing wins.",
    multiplayer: true,
    defaultRounds: Number.POSITIVE_INFINITY,
    defaultTimeSeconds: 75,
    configurable: true,
  },
];

export function getMode(id: GameMode): ModeDefinition {
  const mode = MODES.find((candidate) => candidate.id === id);
  if (!mode) throw new Error(`Unknown mode: ${id}`);
  return mode;
}

/** Named movement presets, matching the shorthand players already use. */
export interface MovementPreset {
  readonly id: string;
  readonly name: string;
  readonly shorthand: string;
  readonly rules: MovementRules;
}

export const MOVEMENT_PRESETS: readonly MovementPreset[] = [
  {
    id: "moving",
    name: "Moving",
    shorthand: "Move",
    rules: { canMove: true, canPan: true, canZoom: true },
  },
  {
    id: "no-move",
    name: "No moving",
    shorthand: "NM",
    rules: { canMove: false, canPan: true, canZoom: true },
  },
  {
    id: "no-move-pan",
    name: "No moving or panning",
    shorthand: "NMP",
    rules: { canMove: false, canPan: false, canZoom: true },
  },
  {
    id: "frozen",
    name: "Frozen",
    shorthand: "NMPZ",
    rules: { canMove: false, canPan: false, canZoom: false },
  },
];

export function movementPresetId(rules: MovementRules): string {
  const match = MOVEMENT_PRESETS.find(
    (preset) =>
      preset.rules.canMove === rules.canMove &&
      preset.rules.canPan === rules.canPan &&
      preset.rules.canZoom === rules.canZoom,
  );
  return match?.id ?? "custom";
}

export function movementShorthand(rules: MovementRules): string {
  const match = MOVEMENT_PRESETS.find((preset) => preset.id === movementPresetId(rules));
  return match?.shorthand ?? "Custom";
}

/** Timer options offered in the setup panel, in seconds. `null` is untimed. */
export const TIME_OPTIONS: readonly (number | null)[] = [null, 300, 180, 120, 60, 30, 10];

export const ROUND_OPTIONS: readonly number[] = [3, 5, 10];

export function defaultSettings(
  mode: GameMode,
  mapId: string,
  source: PanoramaSource,
): GameSettings {
  const definition = getMode(mode);
  return {
    mode,
    mapId,
    rounds: Number.isFinite(definition.defaultRounds) ? definition.defaultRounds : 5,
    roundTimeSeconds: definition.defaultTimeSeconds,
    movement: { canMove: true, canPan: true, canZoom: true },
    source,
  };
}

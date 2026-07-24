/**
 * The guess map's palette.
 *
 * The map is the one light surface in the whole game, and deliberately so. A
 * player spends a round reading a dark photograph and then has to find a place
 * on a chart; making that chart a paper plate rather than another dark panel is
 * what lets coastlines and borders actually be read. It also gives the round a
 * beat, because the reveal opens onto something bright.
 */
export const MAP_COLORS = {
  ocean: "#c4d0d6",
  oceanDeep: "#b3c2ca",
  land: "#f3f0e7",
  landShade: "#e7e2d5",
  coast: "rgba(30, 34, 40, 0.45)",
  border: "rgba(30, 34, 40, 0.2)",
  graticule: "rgba(30, 34, 40, 0.085)",

  /** The player's own pin, dark enough to read against paper. */
  guess: "#8a6a24",
  /** Another player's pin. */
  guessOther: "rgba(30, 34, 40, 0.55)",
  /** The answer. */
  answer: "#2f6b34",

  line: "rgba(30, 34, 40, 0.5)",
  lineSelf: "#8a6a24",

  /** Outline drawn under marker geometry so pins read on any ground colour. */
  halo: "rgba(255, 253, 248, 0.9)",
} as const;

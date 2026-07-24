/**
 * Deterministic pseudo-randomness.
 *
 * The daily challenge has to hand the same five locations to every player in
 * the world, and a shared party room has to hand the same five to everyone who
 * joins, without either of them storing a location list anywhere. Both fall out
 * of seeding a small, fast, well-distributed generator with a string.
 */

export interface RandomSource {
  /** Uniform in [0, 1). */
  next(): number;
  /** Uniform integer in [min, max], inclusive. */
  int(min: number, max: number): number;
  /** Uniform in [min, max). */
  range(min: number, max: number): number;
  pick<T>(items: readonly T[]): T;
  /** Index chosen in proportion to `weights`. */
  weightedIndex(weights: readonly number[]): number;
  /** A new array, shuffled. The input is left alone. */
  shuffle<T>(items: readonly T[]): T[];
}

/** cyrb128: spreads a string into four well-mixed 32 bit words. */
function hashString(input: string): [number, number, number, number] {
  let h1 = 1779033703;
  let h2 = 3144134277;
  let h3 = 1013904242;
  let h4 = 2773480762;

  for (let i = 0; i < input.length; i += 1) {
    const k = input.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }

  return [
    (h1 ^ h2 ^ h3 ^ h4) >>> 0,
    (h2 ^ h1) >>> 0,
    (h3 ^ h1) >>> 0,
    (h4 ^ h1) >>> 0,
  ];
}

/** sfc32: four word state, passes PractRand, and is a handful of operations. */
function sfc32(a: number, b: number, c: number, d: number): () => number {
  let s0 = a >>> 0;
  let s1 = b >>> 0;
  let s2 = c >>> 0;
  let s3 = d >>> 0;

  return function next(): number {
    s0 >>>= 0;
    s1 >>>= 0;
    s2 >>>= 0;
    s3 >>>= 0;

    let t = (s0 + s1) | 0;
    s0 = s1 ^ (s1 >>> 9);
    s1 = (s2 + (s2 << 3)) | 0;
    s2 = (s2 << 21) | (s2 >>> 11);
    s3 = (s3 + 1) | 0;
    t = (t + s3) | 0;
    s2 = (s2 + t) | 0;

    return (t >>> 0) / 4294967296;
  };
}

export function createRandom(seed: string): RandomSource {
  const [a, b, c, d] = hashString(seed);
  const next = sfc32(a, b, c, d);

  // Discard the first values so closely related seeds diverge immediately.
  for (let i = 0; i < 16; i += 1) next();

  const source: RandomSource = {
    next,
    range: (min, max) => min + next() * (max - min),
    int: (min, max) => Math.floor(min + next() * (max - min + 1)),
    pick<T>(items: readonly T[]): T {
      if (items.length === 0) throw new Error("Cannot pick from an empty list");
      return items[Math.floor(next() * items.length)] as T;
    },
    weightedIndex(weights) {
      let total = 0;
      for (const weight of weights) total += Math.max(0, weight);
      if (total <= 0) return 0;

      let threshold = next() * total;
      for (let i = 0; i < weights.length; i += 1) {
        threshold -= Math.max(0, weights[i] ?? 0);
        if (threshold <= 0) return i;
      }
      return weights.length - 1;
    },
    shuffle<T>(items: readonly T[]): T[] {
      const copy = [...items];
      for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(next() * (i + 1));
        const swap = copy[i] as T;
        copy[i] = copy[j] as T;
        copy[j] = swap;
      }
      return copy;
    },
  };

  return source;
}

/** ISO date in UTC. The daily challenge rolls over at midnight UTC everywhere. */
export function utcDateKey(at: Date = new Date()): string {
  return at.toISOString().slice(0, 10);
}

export function dailySeed(dateKey: string = utcDateKey()): string {
  return `meridian-daily-${dateKey}`;
}

/** Short, unambiguous room code. Excludes characters that look alike. */
export function generateRoomCode(random: RandomSource = createRandom(String(Math.random()))): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i += 1) code += alphabet[random.int(0, alphabet.length - 1)];
  return code;
}

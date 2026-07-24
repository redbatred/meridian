import { utcDateKey } from "@meridian/shared";

export interface DailyEntry {
  readonly name: string;
  readonly score: number;
  readonly totalDistanceKm: number;
  readonly durationMs: number;
  readonly at: number;
}

export interface DailyStanding extends DailyEntry {
  readonly rank: number;
}

export interface DailySubmission {
  dateKey: string;
  name: string;
  score: number;
  totalDistanceKm: number;
  durationMs: number;
}

const MAX_ENTRIES_PER_DAY = 5_000;
const DAYS_RETAINED = 14;

/**
 * The daily challenge leaderboard.
 *
 * Deliberately unauthenticated and in memory. It exists so a player can see
 * where today's run lands against everyone else's, not as a record of truth, so
 * it is not worth a database or an account system. Scores are clamped to the
 * legal range on the way in, which is the only guard that actually matters.
 */
export class DailyBoard {
  private readonly byDate = new Map<string, DailyEntry[]>();

  submit(submission: DailySubmission): DailyStanding {
    const dateKey = submission.dateKey || utcDateKey();
    const entry: DailyEntry = {
      name: submission.name.trim().slice(0, 20) || "Anonymous",
      score: clampScore(submission.score),
      totalDistanceKm: Math.max(0, Math.round(submission.totalDistanceKm)),
      durationMs: Math.max(0, Math.round(submission.durationMs)),
      at: Date.now(),
    };

    const entries = this.byDate.get(dateKey) ?? [];
    entries.push(entry);
    entries.sort(compareEntries);

    if (entries.length > MAX_ENTRIES_PER_DAY) entries.length = MAX_ENTRIES_PER_DAY;
    this.byDate.set(dateKey, entries);
    this.prune();

    return { ...entry, rank: entries.indexOf(entry) + 1 };
  }

  top(dateKey: string = utcDateKey(), limit = 25): DailyStanding[] {
    const entries = this.byDate.get(dateKey) ?? [];
    return entries.slice(0, limit).map((entry, index) => ({ ...entry, rank: index + 1 }));
  }

  summary(dateKey: string = utcDateKey()): {
    players: number;
    averageScore: number;
    bestScore: number;
  } {
    const entries = this.byDate.get(dateKey) ?? [];
    if (entries.length === 0) return { players: 0, averageScore: 0, bestScore: 0 };

    const total = entries.reduce((sum, entry) => sum + entry.score, 0);
    return {
      players: entries.length,
      averageScore: Math.round(total / entries.length),
      bestScore: entries[0]?.score ?? 0,
    };
  }

  private prune(): void {
    if (this.byDate.size <= DAYS_RETAINED) return;
    const keys = [...this.byDate.keys()].sort();
    while (keys.length > DAYS_RETAINED) {
      const oldest = keys.shift();
      if (oldest) this.byDate.delete(oldest);
    }
  }
}

function compareEntries(a: DailyEntry, b: DailyEntry): number {
  // Score first, then the tighter total distance, then the faster run.
  if (b.score !== a.score) return b.score - a.score;
  if (a.totalDistanceKm !== b.totalDistanceKm) return a.totalDistanceKm - b.totalDistanceKm;
  return a.durationMs - b.durationMs;
}

function clampScore(score: number): number {
  if (!Number.isFinite(score)) return 0;
  return Math.max(0, Math.min(25_000, Math.round(score)));
}

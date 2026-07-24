import {
  DEFAULT_MAP_ID,
  MAX_ROUND_SCORE,
  utcDateKey,
  type DistanceUnit,
  type GameMode,
  type GameSummary,
  type MovementRules,
  type PanoramaSource,
} from "@meridian/shared";
import { create } from "zustand";
import { persist } from "zustand/middleware";

import { defaultSource } from "~/features/panorama/providers";

export interface Preferences {
  name: string;
  units: DistanceUnit;
  source: PanoramaSource;
  mapId: string;
  rounds: number;
  roundTimeSeconds: number | null;
  movement: MovementRules;
  /** Keeps the guess map open rather than expanding it on hover. */
  pinnedMap: boolean;
  soundEnabled: boolean;
  /** Shows the coordinate readout during play. Off by default; it is a spoiler. */
  showCoordinates: boolean;
}

export interface ModeRecord {
  gamesPlayed: number;
  bestScore: number;
  totalScore: number;
  totalDistanceKm: number;
  roundsPlayed: number;
  bullseyes: number;
}

export interface HistoryEntry {
  id: string;
  mode: GameMode;
  mapId: string;
  score: number;
  rounds: number;
  totalDistanceKm: number;
  durationMs: number;
  finishedAt: number;
}

interface ProfileState {
  preferences: Preferences;
  records: Partial<Record<GameMode, ModeRecord>>;
  history: HistoryEntry[];
  /** Country code to correct and total counts, for the accuracy breakdown. */
  countryStats: Record<string, { correct: number; seen: number }>;
  bestStreak: number;
  /** UTC date keys of daily challenges already completed. */
  dailyPlayed: string[];

  setPreferences: (patch: Partial<Preferences>) => void;
  recordGame: (summary: GameSummary) => void;
  markDailyPlayed: (dateKey?: string) => void;
  hasPlayedDaily: (dateKey?: string) => boolean;
  clearHistory: () => void;
}

const MAX_HISTORY = 60;

function emptyRecord(): ModeRecord {
  return {
    gamesPlayed: 0,
    bestScore: 0,
    totalScore: 0,
    totalDistanceKm: 0,
    roundsPlayed: 0,
    bullseyes: 0,
  };
}

/**
 * Everything about a player that outlives a single game.
 *
 * All of it lives in this browser. There are no accounts, so there is nothing
 * to sign into, nothing to leak, and nothing that stops someone playing the
 * moment the page loads.
 */
export const useProfileStore = create<ProfileState>()(
  persist(
    (set, get) => ({
      preferences: {
        name: "",
        units: "metric",
        source: defaultSource(),
        mapId: DEFAULT_MAP_ID,
        rounds: 5,
        roundTimeSeconds: null,
        movement: { canMove: true, canPan: true, canZoom: true },
        pinnedMap: false,
        soundEnabled: true,
        showCoordinates: false,
      },
      records: {},
      history: [],
      countryStats: {},
      bestStreak: 0,
      dailyPlayed: [],

      setPreferences: (patch) =>
        set((state) => ({ preferences: { ...state.preferences, ...patch } })),

      recordGame: (summary) =>
        set((state) => {
          const mode = summary.settings.mode;
          const previous = state.records[mode] ?? emptyRecord();

          const bullseyes = summary.results.filter(
            (result) => result.score >= MAX_ROUND_SCORE,
          ).length;

          const record: ModeRecord = {
            gamesPlayed: previous.gamesPlayed + 1,
            bestScore: Math.max(previous.bestScore, summary.totalScore),
            totalScore: previous.totalScore + summary.totalScore,
            totalDistanceKm: previous.totalDistanceKm + summary.totalDistanceKm,
            roundsPlayed: previous.roundsPlayed + summary.results.length,
            bullseyes: previous.bullseyes + bullseyes,
          };

          const countryStats = { ...state.countryStats };
          for (const result of summary.results) {
            const code = result.location.countryCode;
            if (!code) continue;

            const entry = countryStats[code] ?? { correct: 0, seen: 0 };

            // Streak mode knows outright whether the country was named. Every
            // other mode infers it: a round scoring this well means the player
            // must have known roughly where they were standing.
            const recognised = result.countryCorrect ?? result.score >= 3000;

            countryStats[code] = {
              seen: entry.seen + 1,
              correct: entry.correct + (recognised ? 1 : 0),
            };
          }

          const entry: HistoryEntry = {
            id: `${summary.finishedAt}-${mode}`,
            mode,
            mapId: summary.settings.mapId,
            score: summary.totalScore,
            rounds: summary.results.length,
            totalDistanceKm: summary.totalDistanceKm,
            durationMs: summary.durationMs,
            finishedAt: summary.finishedAt,
          };

          return {
            records: { ...state.records, [mode]: record },
            history: [entry, ...state.history].slice(0, MAX_HISTORY),
            countryStats,
            bestStreak: Math.max(state.bestStreak, summary.streak ?? 0),
          };
        }),

      markDailyPlayed: (dateKey = utcDateKey()) =>
        set((state) =>
          state.dailyPlayed.includes(dateKey)
            ? state
            : { dailyPlayed: [dateKey, ...state.dailyPlayed].slice(0, 90) },
        ),

      hasPlayedDaily: (dateKey = utcDateKey()) => get().dailyPlayed.includes(dateKey),

      clearHistory: () =>
        set({ history: [], records: {}, countryStats: {}, bestStreak: 0, dailyPlayed: [] }),
    }),
    {
      name: "meridian.profile",
      version: 1,
      // Preferences merge rather than replace, so a stored profile written by
      // an older build does not arrive missing keys added since.
      merge: (persisted, current) => {
        const saved = persisted as Partial<ProfileState> | undefined;
        return {
          ...current,
          ...saved,
          preferences: { ...current.preferences, ...saved?.preferences },
        };
      },
    },
  ),
);

/** Career totals across every mode, for the header on the stats screen. */
export function selectCareer(state: ProfileState): {
  games: number;
  rounds: number;
  bestScore: number;
  averageScore: number;
  bullseyes: number;
} {
  const records = Object.values(state.records).filter(Boolean) as ModeRecord[];

  const games = records.reduce((sum, record) => sum + record.gamesPlayed, 0);
  const rounds = records.reduce((sum, record) => sum + record.roundsPlayed, 0);
  const totalScore = records.reduce((sum, record) => sum + record.totalScore, 0);

  return {
    games,
    rounds,
    bestScore: records.reduce((best, record) => Math.max(best, record.bestScore), 0),
    averageScore: rounds > 0 ? Math.round(totalScore / rounds) : 0,
    bullseyes: records.reduce((sum, record) => sum + record.bullseyes, 0),
  };
}

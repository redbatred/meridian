import {
  dailySeed,
  findMap,
  guessCountryCode,
  haversineDistanceKm,
  mapDiagonalFor,
  scoreGuess,
  utcDateKey,
  type GameLocation,
  type GameSettings,
  type GameSummary,
  type LatLng,
  type RoundResult,
} from "@meridian/shared";
import { create } from "zustand";

import { getProvider } from "~/features/panorama/providers";
import { useProfileStore } from "~/features/profile/profileStore";

import { buildOneMore, buildRounds, NoCoverageError, type RoundBuildProgress } from "./locationService";

export type SoloPhase = "idle" | "loading" | "playing" | "round-result" | "summary" | "error";

interface GameState {
  phase: SoloPhase;
  settings: GameSettings | null;
  seed: string;

  locations: GameLocation[];
  roundIndex: number;
  results: RoundResult[];

  /** Pin the player has placed but not yet committed. */
  pendingGuess: LatLng | null;
  /** Country picked in streak mode, before committing. */
  pendingCountry: string | null;

  roundStartedAt: number;
  /** Seconds left, or null when the game is untimed. */
  timeRemaining: number | null;

  streak: number;
  progress: RoundBuildProgress | null;
  error: string | null;
  summary: GameSummary | null;

  startGame: (settings: GameSettings, options?: { seed?: string }) => Promise<void>;
  placePin: (position: LatLng) => void;
  clearPin: () => void;
  selectCountry: (code: string) => void;
  submitGuess: () => void;
  nextRound: () => Promise<void>;
  abandon: () => void;
}

/** How long the timer may run before a round is closed out automatically. */
let tickHandle: number | null = null;
let loadController: AbortController | null = null;

function stopTimer(): void {
  if (tickHandle !== null) {
    clearInterval(tickHandle);
    tickHandle = null;
  }
}

/** Modes that keep producing rounds until the player fails. */
function isEndless(settings: GameSettings): boolean {
  return settings.mode === "streak";
}

/**
 * The single player game.
 *
 * Holds one game at a time and owns its timer. Everything that decides a score
 * comes from the shared package rather than from here, so the number a solo
 * player sees is computed by the same code the multiplayer server runs.
 */
export const useGameStore = create<GameState>((set, get) => ({
  phase: "idle",
  settings: null,
  seed: "",
  locations: [],
  roundIndex: 0,
  results: [],
  pendingGuess: null,
  pendingCountry: null,
  roundStartedAt: 0,
  timeRemaining: null,
  streak: 0,
  progress: null,
  error: null,
  summary: null,

  startGame: async (settings, options) => {
    stopTimer();
    loadController?.abort();

    const controller = new AbortController();
    loadController = controller;

    const seed =
      options?.seed ??
      (settings.mode === "daily"
        ? dailySeed()
        : `meridian:${Date.now()}:${Math.random().toString(36).slice(2)}`);

    set({
      phase: "loading",
      settings,
      seed,
      locations: [],
      roundIndex: 0,
      results: [],
      pendingGuess: null,
      pendingCountry: null,
      streak: 0,
      progress: null,
      error: null,
      summary: null,
      timeRemaining: settings.roundTimeSeconds,
    });

    try {
      const map = findMap(settings.mapId);
      const provider = getProvider(settings.source);

      // Endless modes load one round at a time; everything else loads the whole
      // game up front so there is no pause between rounds.
      const count = isEndless(settings) ? 1 : settings.rounds;

      const locations = await buildRounds({
        map,
        seed,
        count,
        provider,
        signal: controller.signal,
        onProgress: (progress) => set({ progress }),
      });

      if (controller.signal.aborted) return;

      set({ locations, progress: null });
      beginRound(set, get);
    } catch (error) {
      if (controller.signal.aborted || (error instanceof DOMException && error.name === "AbortError")) {
        return;
      }

      set({
        phase: "error",
        progress: null,
        error:
          error instanceof NoCoverageError
            ? error.message
            : "Something went wrong loading this game. Try again, or switch imagery source in settings.",
      });
    }
  },

  placePin: (position) => {
    if (get().phase !== "playing") return;
    set({ pendingGuess: position });
  },

  clearPin: () => set({ pendingGuess: null }),

  selectCountry: (code) => {
    if (get().phase !== "playing") return;
    set({ pendingCountry: code });
  },

  submitGuess: () => {
    const state = get();
    if (state.phase !== "playing" || !state.settings) return;

    const location = state.locations[state.roundIndex];
    if (!location) return;

    const isStreak = state.settings.mode === "streak";
    if (isStreak ? !state.pendingCountry : !state.pendingGuess) return;

    stopTimer();
    commitRound(set, get, {
      position: state.pendingGuess,
      countryCode: state.pendingCountry,
      timedOut: false,
    });
  },

  nextRound: async () => {
    const state = get();
    if (!state.settings) return;

    const isStreak = state.settings.mode === "streak";
    const lastResult = state.results.at(-1);

    // A streak ends the moment a country is called wrong.
    if (isStreak && lastResult?.countryCorrect === false) {
      finishGame(set, get);
      return;
    }

    const nextIndex = state.roundIndex + 1;

    if (!isStreak && nextIndex >= state.settings.rounds) {
      finishGame(set, get);
      return;
    }

    if (isStreak && nextIndex >= state.locations.length) {
      set({ phase: "loading", progress: null });

      try {
        const controller = new AbortController();
        loadController = controller;

        const location = await buildOneMore(
          findMap(state.settings.mapId),
          state.seed,
          nextIndex,
          getProvider(state.settings.source),
          controller.signal,
        );

        if (controller.signal.aborted) return;
        set((current) => ({ locations: [...current.locations, location] }));
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        set({ phase: "error", error: "Could not load the next location." });
        return;
      }
    }

    set({ roundIndex: nextIndex, pendingGuess: null, pendingCountry: null });
    beginRound(set, get);
  },

  abandon: () => {
    stopTimer();
    loadController?.abort();
    loadController = null;
    set({
      phase: "idle",
      settings: null,
      locations: [],
      roundIndex: 0,
      results: [],
      pendingGuess: null,
      pendingCountry: null,
      progress: null,
      error: null,
      summary: null,
      streak: 0,
    });
  },
}));

type SetState = (partial: Partial<GameState> | ((state: GameState) => Partial<GameState>)) => void;
type GetState = () => GameState;

/** Starts the clock for the current round. */
function beginRound(set: SetState, get: GetState): void {
  const { settings } = get();
  if (!settings) return;

  stopTimer();

  set({
    phase: "playing",
    roundStartedAt: Date.now(),
    timeRemaining: settings.roundTimeSeconds,
    pendingGuess: null,
    pendingCountry: null,
  });

  if (settings.roundTimeSeconds === null) return;

  const deadline = Date.now() + settings.roundTimeSeconds * 1000;

  // Driving the countdown from a deadline rather than by decrementing a counter
  // keeps it honest when the tab is backgrounded and timers are throttled.
  tickHandle = window.setInterval(() => {
    const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    set({ timeRemaining: remaining });

    if (remaining > 0) return;

    stopTimer();
    const state = get();
    if (state.phase !== "playing") return;

    // Out of time. A pin already on the map still counts; nothing does not.
    commitRound(set, get, {
      position: state.pendingGuess,
      countryCode: state.pendingCountry,
      timedOut: true,
    });
  }, 250);
}

interface CommitInput {
  position: LatLng | null;
  countryCode: string | null;
  timedOut: boolean;
}

function commitRound(set: SetState, get: GetState, input: CommitInput): void {
  const state = get();
  const settings = state.settings;
  const location = state.locations[state.roundIndex];
  if (!settings || !location) return;

  const elapsedMs = Date.now() - state.roundStartedAt;
  const isStreak = settings.mode === "streak";

  if (isStreak) {
    const guessedCountryCode = input.countryCode ?? "";
    const countryCorrect = guessedCountryCode === location.countryCode;

    const result: RoundResult = {
      roundIndex: state.roundIndex,
      location,
      guess: input.position
        ? { position: input.position, elapsedMs, timedOut: input.timedOut }
        : null,
      distanceKm: input.position ? haversineDistanceKm(input.position, location.position) : Number.POSITIVE_INFINITY,
      score: countryCorrect ? 1000 : 0,
      accuracy: countryCorrect ? 1 : 0,
      countryCorrect,
      guessedCountryCode,
    };

    set({
      phase: "round-result",
      results: [...state.results, result],
      streak: countryCorrect ? state.streak + 1 : state.streak,
    });
    return;
  }

  const diagonal = mapDiagonalFor(findMap(settings.mapId).bounds);

  const result: RoundResult = input.position
    ? (() => {
        const { score, accuracy, distanceKm } = scoreGuess(input.position, location.position, diagonal);
        return {
          roundIndex: state.roundIndex,
          location,
          guess: { position: input.position, elapsedMs, timedOut: input.timedOut },
          distanceKm,
          score,
          accuracy,
          guessedCountryCode: guessCountryCode(input.position),
        };
      })()
    : {
        roundIndex: state.roundIndex,
        location,
        guess: null,
        distanceKm: Number.POSITIVE_INFINITY,
        score: 0,
        accuracy: 0,
      };

  set({ phase: "round-result", results: [...state.results, result] });
}

function finishGame(set: SetState, get: GetState): void {
  const state = get();
  if (!state.settings) return;

  stopTimer();

  const totalScore = state.results.reduce((sum, result) => sum + result.score, 0);
  const totalDistanceKm = state.results.reduce(
    (sum, result) => sum + (Number.isFinite(result.distanceKm) ? result.distanceKm : 0),
    0,
  );
  const durationMs = state.results.reduce(
    (sum, result) => sum + (result.guess?.elapsedMs ?? 0),
    0,
  );

  const summary: GameSummary = {
    settings: state.settings,
    results: state.results,
    totalScore,
    totalDistanceKm,
    durationMs,
    finishedAt: Date.now(),
    ...(state.settings.mode === "streak" ? { streak: state.streak } : {}),
  };

  useProfileStore.getState().recordGame(summary);
  if (state.settings.mode === "daily") {
    useProfileStore.getState().markDailyPlayed(utcDateKey());
  }

  set({ phase: "summary", summary });
}

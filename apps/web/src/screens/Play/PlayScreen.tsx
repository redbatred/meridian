import { formatDistance, formatPoints, utcDateKey } from "@meridian/shared";
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import { Button, Display, Graticule, Icon, Label, Meter, Prose, toast } from "~/components";
import { GameHud } from "~/features/game/GameHud";
import { GameSummary } from "~/features/game/GameSummary";
import { useGameStore } from "~/features/game/gameStore";
import { CountryPicker, GuessPanel } from "~/features/game/GuessPanel";
import { RoundResult } from "~/features/game/RoundResult";
import { PanoramaStage } from "~/features/panorama/PanoramaStage";
import type { PanoramaHandle, Pov } from "~/features/panorama/types";
import { useProfileStore } from "~/features/profile/profileStore";

import styles from "./PlayScreen.module.css";

/**
 * The game.
 *
 * Holds no state of its own beyond the live panorama handle. Everything that
 * decides what happens lives in the game store, which means the screen can be
 * read top to bottom as "what does this phase look like" rather than as a
 * tangle of interacting effects.
 */
export function PlayScreen() {
  const navigate = useNavigate();

  const phase = useGameStore((state) => state.phase);
  const settings = useGameStore((state) => state.settings);
  const locations = useGameStore((state) => state.locations);
  const roundIndex = useGameStore((state) => state.roundIndex);
  const results = useGameStore((state) => state.results);
  const pendingGuess = useGameStore((state) => state.pendingGuess);
  const pendingCountry = useGameStore((state) => state.pendingCountry);
  const timeRemaining = useGameStore((state) => state.timeRemaining);
  const streak = useGameStore((state) => state.streak);
  const progress = useGameStore((state) => state.progress);
  const error = useGameStore((state) => state.error);
  const summary = useGameStore((state) => state.summary);

  const placePin = useGameStore((state) => state.placePin);
  const selectCountry = useGameStore((state) => state.selectCountry);
  const submitGuess = useGameStore((state) => state.submitGuess);
  const nextRound = useGameStore((state) => state.nextRound);
  const startGame = useGameStore((state) => state.startGame);
  const abandon = useGameStore((state) => state.abandon);

  const preferences = useProfileStore((state) => state.preferences);
  const setPreferences = useProfileStore((state) => state.setPreferences);

  const [handle, setHandle] = useState<PanoramaHandle | null>(null);
  const [pov, setPov] = useState<Pov>({ heading: 0, pitch: 0, zoom: 0 });

  // Nothing to play. Someone reached this URL directly, so send them back.
  useEffect(() => {
    if (phase === "idle") navigate("/", { replace: true });
  }, [phase, navigate]);

  /**
   * Leaving is an explicit act, not a side effect of unmounting.
   *
   * Tearing the game down in an unmount cleanup looks tidy and is wrong: React
   * mounts, cleans up and remounts in development, which would abort the game
   * the instant it started. It also means wandering off to the stats screen
   * mid game silently destroys the run. So the game lives in the store until
   * somebody actually says they are done with it.
   */
  const leave = useCallback(() => {
    abandon();
    navigate("/");
  }, [abandon, navigate]);

  const isStreak = settings?.mode === "streak";
  const currentResult = results.at(-1);
  const score = results.reduce((sum, result) => sum + result.score, 0);

  const lastRound =
    settings !== null && !isStreak && roundIndex >= settings.rounds - 1;

  /* ---------------------------------------------------------- shortcuts */

  const handleKey = useCallback(
    (event: KeyboardEvent) => {
      // Never steal a key from a field the player is typing in.
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;

      if (event.code === "Space") {
        event.preventDefault();
        if (phase === "playing") submitGuess();
        if (phase === "round-result") void nextRound();
        return;
      }

      if (phase !== "playing") return;

      switch (event.key) {
        case "r":
        case "R":
          handle?.reset();
          break;
        case "m":
        case "M":
          setPreferences({ pinnedMap: !preferences.pinnedMap });
          break;
        case "+":
        case "=":
          handle?.setPov({ zoom: pov.zoom + 1 });
          break;
        case "-":
        case "_":
          handle?.setPov({ zoom: Math.max(0, pov.zoom - 1) });
          break;
        default:
          break;
      }
    },
    [handle, nextRound, phase, pov.zoom, preferences.pinnedMap, setPreferences, submitGuess],
  );

  useEffect(() => {
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [handleKey]);

  /* ------------------------------------------------------------- sharing */

  const shareResult = useCallback(() => {
    if (!summary) return;

    const grid = summary.results
      .map((result) => {
        const share = result.accuracy;
        if (share >= 0.98) return "█";
        if (share >= 0.8) return "▓";
        if (share >= 0.5) return "▒";
        if (share >= 0.2) return "░";
        return "·";
      })
      .join("");

    const text =
      `Meridian ${utcDateKey()}\n` +
      `${grid}  ${formatPoints(summary.totalScore)}\n` +
      `Closest ${formatDistance(
        summary.results.reduce(
          (best, result) => Math.min(best, result.distanceKm),
          Number.POSITIVE_INFINITY,
        ),
        preferences.units,
      )}`;

    void navigator.clipboard
      .writeText(text)
      .then(() => toast.good("Result copied to the clipboard"))
      .catch(() => toast.problem("Could not reach the clipboard"));
  }, [preferences.units, summary]);

  /* ---------------------------------------------------------------- views */

  if (phase === "loading") {
    return (
      <div className={styles.screen}>
        <Graticule />
        <div className={styles.loading}>
          <div className={styles.loadingInner}>
            <Label rule>Preparing the world</Label>
            <p className={styles.loadingTitle}>Finding somewhere worth standing</p>
            <Meter
              className={styles.loadingMeter}
              value={progress ? progress.resolved / Math.max(1, progress.total) : 0.05}
              tall
              ariaLabel="Loading progress"
            />
            <p className={styles.loadingNote}>
              {progress
                ? `${progress.resolved} of ${progress.total} located, ${progress.attempts} candidates checked.`
                : "Sampling the planet for somewhere with imagery."}
            </p>
            <Button variant="ghost" onClick={() => navigate("/")}>
              Cancel
            </Button>
          </div>
        </div>
      </div>
    );
  }

  if (phase === "error") {
    return (
      <div className={styles.screen}>
        <Graticule />
        <div className={styles.error}>
          <div className={styles.errorInner}>
            <Icon name="info" size={28} />
            <Display size="md" as="h1">
              That did not work
            </Display>
            <Prose>{error}</Prose>
            <div className={styles.errorActions}>
              <Button
                variant="primary"
                onClick={() => settings && void startGame(settings)}
                disabled={!settings}
              >
                Try again
              </Button>
              <Button variant="secondary" onClick={() => navigate("/setup")}>
                Open setup
              </Button>
              <Button variant="ghost" onClick={() => navigate("/")}>
                Back
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (phase === "summary" && summary) {
    return (
      <div className={styles.screen}>
        <GameSummary
          summary={summary}
          units={preferences.units}
          onPlayAgain={() => settings && void startGame(settings)}
          onShare={shareResult}
          onExit={leave}
        />
      </div>
    );
  }

  if (!settings) return null;

  const location = locations[roundIndex];
  if (!location) return null;

  return (
    <div className={styles.screen}>
      <PanoramaStage
        location={location}
        source={settings.source}
        rules={settings.movement}
        onReady={setHandle}
        onPovChange={setPov}
      />

      {phase === "playing" ? (
        <>
          <GameHud
            settings={settings}
            roundNumber={roundIndex + 1}
            totalRounds={isStreak ? null : settings.rounds}
            score={score}
            timeRemaining={timeRemaining}
            pov={pov}
            handle={handle}
            {...(isStreak ? { extraLabel: "Streak", extraValue: String(streak) } : {})}
            onExit={leave}
          />

          {isStreak ? (
            <CountryPicker
              selected={pendingCountry}
              onSelect={selectCountry}
              onSubmit={submitGuess}
            />
          ) : (
            <GuessPanel
              mapId={settings.mapId}
              guess={pendingGuess}
              onPick={placePin}
              onSubmit={submitGuess}
              pinned={preferences.pinnedMap}
              onPinnedChange={(pinned) => setPreferences({ pinnedMap: pinned })}
            />
          )}

          <div className={styles.shortcuts}>
            <span className={styles.shortcut}>
              <kbd className={styles.key}>Space</kbd> Guess
            </span>
            <span className={styles.shortcut}>
              <kbd className={styles.key}>R</kbd> Reset view
            </span>
            <span className={styles.shortcut}>
              <kbd className={styles.key}>M</kbd> Pin map
            </span>
          </div>
        </>
      ) : null}

      {phase === "round-result" && currentResult ? (
        <RoundResult
          result={currentResult}
          units={preferences.units}
          isStreak={isStreak}
          continueLabel={
            isStreak
              ? currentResult.countryCorrect
                ? "Keep going"
                : "See the run"
              : lastRound
                ? "See the summary"
                : "Next round"
          }
          onContinue={() => void nextRound()}
        />
      ) : null}
    </div>
  );
}

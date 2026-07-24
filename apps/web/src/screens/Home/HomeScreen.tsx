import {
  defaultSettings,
  findMap,
  getMode,
  MODES,
  utcDateKey,
  type GameMode,
  type GameSettings,
} from "@meridian/shared";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import {
  Accent,
  Button,
  Data,
  Dialog,
  Display,
  Graticule,
  Icon,
  Label,
  Prose,
} from "~/components";
import { GameSetupPanel } from "~/features/game/GameSetupPanel";
import { useGameStore } from "~/features/game/gameStore";
import { defaultSource, isSourceAvailable, SOURCE_LABELS } from "~/features/panorama/providers";
import { useProfileStore } from "~/features/profile/profileStore";

import { CoordinateReadout } from "./CoordinateReadout";
import styles from "./HomeScreen.module.css";

/** Which named cell of the mode grid each mode occupies. */
const MODE_AREA: Record<GameMode, string> = {
  classic: styles.areaClassic as string,
  daily: styles.areaDaily as string,
  streak: styles.areaStreak as string,
  party: styles.areaParty as string,
  duel: styles.areaDuel as string,
  royale: styles.areaRoyale as string,
};

export function HomeScreen() {
  const navigate = useNavigate();
  const preferences = useProfileStore((state) => state.preferences);
  const setPreferences = useProfileStore((state) => state.setPreferences);
  const hasPlayedDaily = useProfileStore((state) => state.hasPlayedDaily);
  const startGame = useGameStore((state) => state.startGame);

  const [configuring, setConfiguring] = useState<GameMode | null>(null);
  const [draft, setDraft] = useState<GameSettings | null>(null);

  const dailyDone = hasPlayedDaily(utcDateKey());

  const openMode = (mode: GameMode): void => {
    const definition = getMode(mode);

    if (definition.multiplayer) {
      navigate(`/party?mode=${mode}`);
      return;
    }

    if (mode === "daily") {
      void startGame({
        mode: "daily",
        mapId: "world",
        rounds: 5,
        roundTimeSeconds: definition.defaultTimeSeconds,
        movement: { canMove: true, canPan: true, canZoom: true },
        source: preferences.source,
      });
      navigate("/play");
      return;
    }

    // Classic and streak open the setup panel, seeded from saved preferences.
    const base = defaultSettings(mode, preferences.mapId, preferences.source);
    setDraft({
      ...base,
      rounds: mode === "streak" ? 1 : preferences.rounds,
      roundTimeSeconds: preferences.roundTimeSeconds,
      movement: preferences.movement,
    });
    setConfiguring(mode);
  };

  const beginConfigured = (): void => {
    if (!draft) return;

    setPreferences({
      mapId: draft.mapId,
      rounds: draft.rounds,
      roundTimeSeconds: draft.roundTimeSeconds,
      movement: draft.movement,
      source: draft.source,
    });

    setConfiguring(null);
    void startGame(draft);
    navigate("/play");
  };

  // A saved preference for a source whose key has since been removed falls back
  // rather than leaving the footer claiming something that will not load.
  const source = isSourceAvailable(preferences.source) ? preferences.source : defaultSource();
  const hasPhotography = source !== "expedition";

  return (
    <div className={styles.screen}>
      <Graticule sweep />

      <div className={styles.content}>
        <header className={styles.masthead} style={{ animationDelay: "0ms" }}>
          <div className={styles.wordmark}>
            <span className={styles.wordmarkText}>Meridian</span>
            <span className={styles.wordmarkRule}>0°00&#39;00&quot;</span>
          </div>

          <nav className={styles.nav}>
            <Link to="/stats" className={styles.navLink}>
              <Icon name="chart" size={14} />
              Record
            </Link>
            <Link to="/setup" className={styles.navLink}>
              <Icon name="settings" size={14} />
              Setup
            </Link>
          </nav>
        </header>

        <section className={styles.hero}>
          <Display
            as="h1"
            className={`${styles.heroTitle} ${styles.reveal}`}
            style={{ animationDelay: "80ms" }}
          >
            You are standing
            <br />
            <Accent>somewhere</Accent> on Earth.
          </Display>

          <div className={`${styles.heroAside} ${styles.reveal}`} style={{ animationDelay: "180ms" }}>
            <Prose>
              No map, no label, no help. Read the road surface, the plants, the light and the
              writing on the signs, then put a pin where you think you are. The closer you land,
              the more it is worth.
            </Prose>
            <CoordinateReadout className={styles.readout} />
          </div>
        </section>

        {hasPhotography ? null : (
          <div className={`${styles.notice} ${styles.reveal}`} style={{ animationDelay: "220ms" }}>
            <Icon name="info" size={18} className={styles.noticeIcon} />
            <span className={styles.noticeText}>
              <span className={styles.noticeTitle}>
                You are about to play the generated world, not real photographs.
              </span>
              <span className={styles.noticeNote}>
                Real street photography needs a provider. Mapillary is free and takes about two
                minutes, with no payment card. Paste a token and every round becomes a real place.
              </span>
            </span>
            <Button variant="primary" size="sm" onClick={() => navigate("/setup")}>
              Connect real streets
            </Button>
          </div>
        )}

        <section className={styles.modes} aria-label="Game modes">
          {MODES.map((mode, index) => {
            const featured = mode.id === "classic";
            const locked = mode.id === "daily" && dailyDone;

            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => openMode(mode.id)}
                className={`${styles.mode} ${MODE_AREA[mode.id]} ${styles.reveal}`}
                style={{ animationDelay: `${260 + index * 55}ms` }}
              >
                <div className={styles.modeHead}>
                  <span className={styles.modeName}>{mode.name}</span>
                  <span className={styles.modeIndex}>
                    {String(index + 1).padStart(2, "0")}
                  </span>
                </div>

                <span className={styles.modeTagline}>{mode.tagline}</span>
                {featured ? <span className={styles.modeDescription}>{mode.description}</span> : null}

                <div className={styles.modeFoot}>
                  {mode.multiplayer ? (
                    <>
                      <Icon name="users" size={13} />
                      Multiplayer
                    </>
                  ) : mode.id === "daily" ? (
                    <>
                      <Icon name="calendar" size={13} />
                      {utcDateKey()}
                    </>
                  ) : (
                    <>
                      <Icon name="target" size={13} />
                      {mode.id === "streak" ? "Endless" : `${mode.defaultRounds} rounds`}
                    </>
                  )}

                  {locked ? (
                    <span className={styles.modeBadge}>Played today</span>
                  ) : (
                    <Icon name="arrow-right" size={14} className={styles.modeBadge} />
                  )}
                </div>
              </button>
            );
          })}
        </section>

        <footer className={styles.footer}>
          <div className={styles.source}>
            <span
              className={`${styles.sourceDot} ${hasPhotography ? "" : styles.sourceDotOffline}`}
              aria-hidden="true"
            />
            <Data size="xs" tone="dim">
              Imagery: {SOURCE_LABELS[source]}
            </Data>
          </div>

          <div className={styles.footerActions}>
            {hasPhotography ? null : (
              <Button size="sm" variant="ghost" onClick={() => navigate("/setup")}>
                Use real photography
              </Button>
            )}
            <Button size="sm" variant="secondary" onClick={() => openMode("classic")}>
              Play
            </Button>
          </div>
        </footer>
      </div>

      <Dialog
        open={configuring !== null}
        onClose={() => setConfiguring(null)}
        title={configuring ? getMode(configuring).name : ""}
        description={configuring ? getMode(configuring).description : undefined}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfiguring(null)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={beginConfigured}>
              Begin
            </Button>
          </>
        }
      >
        {draft ? (
          <>
            <GameSetupPanel
              settings={draft}
              onChange={setDraft}
              showRounds={configuring !== "streak"}
            />
            <div className={styles.readout} style={{ marginTop: "var(--space-5)" }}>
              <Label>Selected</Label>
              <Data size="sm">
                {findMap(draft.mapId).name}
                {configuring === "streak" ? " · endless" : ` · ${draft.rounds} rounds`}
              </Data>
            </div>
          </>
        ) : null}
      </Dialog>
    </div>
  );
}

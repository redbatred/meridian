import {
  boundsOf,
  countryName,
  formatDistance,
  formatDuration,
  formatPoints,
  getMode,
  type GameLocation,
  type LatLng,
} from "@meridian/shared";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  Accent,
  Button,
  Data,
  Display,
  Graticule,
  Icon,
  Label,
  Panel,
  PanelHeader,
  PlayerMark,
  Prose,
} from "~/components";
import { GuessPanel } from "~/features/game/GuessPanel";
import { GuessMap } from "~/features/guess-map/GuessMap";
import type { MapConnection, MapMarker } from "~/features/guess-map/types";
import { DuelBars } from "~/features/multiplayer/DuelBars";
import {
  selectIsHost,
  selectSelf,
  useMultiplayerStore,
} from "~/features/multiplayer/multiplayerStore";
import { Scoreboard } from "~/features/multiplayer/Scoreboard";
import { PanoramaStage } from "~/features/panorama/PanoramaStage";
import { useProfileStore } from "~/features/profile/profileStore";

import styles from "./PartyGame.module.css";

/**
 * A multiplayer game in progress.
 *
 * The server owns the round, the clock and the scores; this renders whatever it
 * last said. The one piece of local state is the pin a player has placed but
 * not yet committed, which is nobody else's business until they lock it in.
 */
export function PartyGame() {
  const navigate = useNavigate();

  const room = useMultiplayerStore((state) => state.room);
  const playerId = useMultiplayerStore((state) => state.playerId);
  const isHost = useMultiplayerStore(selectIsHost);
  const self = useMultiplayerStore(selectSelf);
  const submitGuess = useMultiplayerStore((state) => state.submitGuess);
  const advanceRound = useMultiplayerStore((state) => state.advanceRound);
  const returnToLobby = useMultiplayerStore((state) => state.returnToLobby);
  const leaveRoom = useMultiplayerStore((state) => state.leaveRoom);

  const preferences = useProfileStore((state) => state.preferences);
  const setPreferences = useProfileStore((state) => state.setPreferences);

  const [pin, setPin] = useState<LatLng | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const roundStartRef = useRef(Date.now());

  // A local clock drives the countdown between server updates, so the timer
  // ticks smoothly rather than jumping whenever a state snapshot arrives.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, []);

  const roundIndex = room?.roundIndex ?? 0;
  const phase = room?.phase;

  // A new round clears the previous pin and restarts the local stopwatch.
  useEffect(() => {
    setPin(null);
    roundStartRef.current = Date.now();
  }, [roundIndex, phase]);

  const commit = useCallback(() => {
    if (!room || !pin || room.phase !== "playing") return;
    submitGuess(room.roundIndex, pin, Date.now() - roundStartRef.current);
  }, [pin, room, submitGuess]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      if (event.code !== "Space") return;

      event.preventDefault();
      if (room?.phase === "playing" && !self?.hasGuessed) commit();
      if (room?.phase === "round-result" && isHost) advanceRound();
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [advanceRound, commit, isHost, room?.phase, self?.hasGuessed]);

  if (!room) return null;

  const secondsLeft =
    room.deadline === null ? null : Math.max(0, Math.ceil((room.deadline - now) / 1000));

  /* ------------------------------------------------------------- finished */

  if (room.phase === "finished") {
    const winner = room.players.find((player) => player.status !== "eliminated") ?? room.players[0];

    return (
      <div className={styles.screen}>
        <div className={styles.finished}>
          <Graticule flat />
          <div className={styles.finishedContent}>
            <Label rule>{getMode(room.settings.mode).name} complete</Label>

            <div className={styles.winner}>
              {winner ? <PlayerMark mark={winner.mark} size={32} self={winner.id === playerId} /> : null}
              <Display size="lg" as="h1">
                <Accent>{winner?.name ?? "Nobody"}</Accent> takes it
              </Display>
            </div>

            <Panel>
              <PanelHeader title="Final standings" aside={`${room.players.length} players`} />
              <Scoreboard players={room.players} mode={room.settings.mode} selfId={playerId} />
            </Panel>

            <div className={styles.resultsActions}>
              {isHost ? (
                <Button variant="primary" size="lg" onClick={returnToLobby}>
                  <Icon name="refresh" size={15} />
                  Back to the lobby
                </Button>
              ) : (
                <Prose size="sm">Waiting for the host to set up another game.</Prose>
              )}
              <Button
                variant="ghost"
                size="lg"
                onClick={() => {
                  leaveRoom();
                  navigate("/");
                }}
              >
                Leave room
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* -------------------------------------------------------- round result */

  if (room.phase === "round-result" && room.answer) {
    return (
      <RoundResultView
        answer={room.answer}
        onAdvance={advanceRound}
        canAdvance={isHost}
        secondsLeft={secondsLeft}
      />
    );
  }

  /* --------------------------------------------------------------- loading */

  const location = room.location;
  if (!location || room.phase === "loading") {
    return (
      <div className={styles.screen}>
        <Graticule />
        <div style={{ display: "grid", placeItems: "center", height: "100%" }}>
          <Label>Loading the next location</Label>
        </div>
      </div>
    );
  }

  /* --------------------------------------------------------------- playing */

  const gameLocation: GameLocation = {
    id: location.id,
    position: location.position,
    countryCode: location.countryCode,
    countryName: location.countryName,
    ...(location.panoId ? { panoId: location.panoId } : {}),
    ...(location.heading !== undefined ? { heading: location.heading } : {}),
  };

  const waitingOn = room.players.filter(
    (player) => player.status !== "eliminated" && player.connected && !player.hasGuessed,
  );

  return (
    <div className={styles.screen}>
      <PanoramaStage
        location={gameLocation}
        source={room.settings.source}
        rules={room.settings.movement}
      />

      <div className={styles.meta}>
        <button
          type="button"
          className={styles.exit}
          onClick={() => {
            leaveRoom();
            navigate("/");
          }}
        >
          <Icon name="chevron-left" size={14} />
          Leave
        </button>

        <span className={styles.divider} aria-hidden="true" />

        <div className={styles.metaItem}>
          <Label>Round</Label>
          <Data size="sm">
            {room.roundIndex + 1}
            {room.settings.mode === "party" ? ` / ${room.totalRounds}` : ""}
          </Data>
        </div>

        {secondsLeft !== null ? (
          <>
            <span className={styles.divider} aria-hidden="true" />
            <div className={styles.metaItem}>
              <Label>Time</Label>
              <Data size="sm" className={secondsLeft <= 15 ? styles.urgent : undefined}>
                {formatDuration(secondsLeft)}
              </Data>
            </div>
          </>
        ) : null}
      </div>

      {/* A duel is decided by health, so it gets bars across the top instead of
          a scoreboard tucked in the corner. */}
      {room.settings.mode === "duel" ? (
        <DuelBars players={room.players} selfId={playerId} />
      ) : (
        <div className={styles.board}>
          <Scoreboard
            players={room.players}
            mode={room.settings.mode}
            selfId={playerId}
            showGuessState
          />
        </div>
      )}

      {self?.hasGuessed ? (
        <div className={styles.waiting}>
          <Icon name="timer" size={15} />
          <Data size="sm" tone="dim">
            {waitingOn.length === 0
              ? "Closing the round"
              : `Waiting on ${waitingOn.map((player) => player.name).join(", ")}`}
          </Data>
        </div>
      ) : (
        <GuessPanel
          mapId={room.settings.mapId}
          guess={pin}
          onPick={setPin}
          onSubmit={commit}
          pinned={preferences.pinnedMap}
          onPinnedChange={(pinned) => setPreferences({ pinnedMap: pinned })}
        />
      )}
    </div>
  );
}

/** The shared reveal: every player's pin on one map, with the answer. */
function RoundResultView({
  answer,
  onAdvance,
  canAdvance,
  secondsLeft,
}: {
  answer: LatLng;
  onAdvance: () => void;
  canAdvance: boolean;
  secondsLeft: number | null;
}) {
  const room = useMultiplayerStore((state) => state.room);
  const playerId = useMultiplayerStore((state) => state.playerId);
  const units = useProfileStore((state) => state.preferences.units);

  const markers = useMemo<MapMarker[]>(() => {
    if (!room) return [];

    const list: MapMarker[] = [{ position: answer, kind: "answer" }];
    for (const result of room.results) {
      if (!result.position) continue;
      const player = room.players.find((candidate) => candidate.id === result.playerId);

      list.push({
        position: result.position,
        kind: "other",
        self: result.playerId === playerId,
        ...(player ? { label: player.name, mark: player.mark } : {}),
      });
    }
    return list;
  }, [answer, playerId, room]);

  const connections = useMemo<MapConnection[]>(() => {
    if (!room) return [];
    return room.results
      .filter((result) => result.position !== null)
      .map((result) => ({
        from: result.position as LatLng,
        to: answer,
        self: result.playerId === playerId,
      }));
  }, [answer, playerId, room]);

  const bounds = useMemo(
    () =>
      boundsOf(
        [answer, ...(room?.results.flatMap((r) => (r.position ? [r.position] : [])) ?? [])],
        6,
      ),
    [answer, room],
  );

  if (!room) return null;

  const mine = room.results.find((result) => result.playerId === playerId);

  return (
    <div className={styles.screen}>
      <div className={styles.results}>
        <div className={styles.resultsMap}>
          <GuessMap
            className={styles.resultsCanvas}
            markers={markers}
            connections={connections}
            fitBounds={bounds}
            readonly
          />

          {/* The health swing is the point of a duel round, so it stays on
              screen through the reveal with the damage called out. */}
          {room.settings.mode === "duel" ? (
            <DuelBars players={room.players} selfId={playerId} results={room.results} />
          ) : null}
        </div>

        <div className={styles.resultsPlate}>
          <div className={styles.resultsHead}>
            <Label rule>Round {room.roundIndex + 1}</Label>
            <span className={styles.resultsTitle}>
              {countryName(room.location?.countryCode ?? "") || "The answer"}
            </span>

            {mine ? (
              <div style={{ display: "flex", gap: "var(--space-6)" }}>
                <div>
                  <Label>Your distance</Label>
                  <Data size="base" tone={mine.score > 3000 ? "near" : "default"}>
                    {mine.timedOut || !Number.isFinite(mine.distanceKm)
                      ? "No guess"
                      : formatDistance(mine.distanceKm, units)}
                  </Data>
                </div>
                <div>
                  <Label>Your points</Label>
                  <Data size="base" tone="brass">
                    {formatPoints(mine.score)}
                  </Data>
                </div>
              </div>
            ) : null}

            <div className={styles.resultsActions}>
              {canAdvance ? (
                <Button variant="primary" size="lg" onClick={onAdvance} hint="Space">
                  Next round
                </Button>
              ) : (
                <Prose size="sm">
                  The next round starts
                  {secondsLeft === null ? " shortly" : ` in ${formatDuration(secondsLeft)}`}.
                </Prose>
              )}
            </div>
          </div>

          <Panel tone="flush" padding="none">
            <PanelHeader title="Standings" aside={`Round ${room.roundIndex + 1}`} />
            <Scoreboard
              players={room.players}
              mode={room.settings.mode}
              selfId={playerId}
              results={room.results}
            />
          </Panel>
        </div>
      </div>
    </div>
  );
}

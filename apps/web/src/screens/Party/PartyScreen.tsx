import {
  findMap,
  getMode,
  movementShorthand,
  type GameSettings,
  type RoomMode,
  type RoomSettings,
} from "@meridian/shared";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";

import {
  Button,
  Data,
  Display,
  Divider,
  Graticule,
  Icon,
  Label,
  LabelledTextInput,
  Panel,
  PanelHeader,
  Prose,
  Stat,
  TextInput,
  toast,
} from "~/components";
import { GameSetupPanel } from "~/features/game/GameSetupPanel";
import {
  selectIsHost,
  selectSelf,
  useMultiplayerStore,
} from "~/features/multiplayer/multiplayerStore";
import { Scoreboard } from "~/features/multiplayer/Scoreboard";
import { defaultSource } from "~/features/panorama/providers";
import { useProfileStore } from "~/features/profile/profileStore";

import { PartyGame } from "./PartyGame";
import styles from "./PartyScreen.module.css";

const MULTIPLAYER_MODES: readonly RoomMode[] = ["party", "duel", "royale"];

function isRoomMode(value: string | null): value is RoomMode {
  return value !== null && MULTIPLAYER_MODES.includes(value as RoomMode);
}

/**
 * Multiplayer, from the front door to the final scoreboard.
 *
 * One screen with three states: no room yet, waiting in a lobby, or playing.
 * Which one shows is decided entirely by the room state the server sends, so a
 * reconnect mid game drops the player straight back where they were.
 */
export function PartyScreen() {
  const navigate = useNavigate();
  const params = useParams<{ code?: string }>();
  const [search] = useSearchParams();

  const preferences = useProfileStore((state) => state.preferences);
  const setPreferences = useProfileStore((state) => state.setPreferences);

  const status = useMultiplayerStore((state) => state.status);
  const serverUrl = useMultiplayerStore((state) => state.serverUrl);
  const room = useMultiplayerStore((state) => state.room);
  const playerId = useMultiplayerStore((state) => state.playerId);
  const preparing = useMultiplayerStore((state) => state.preparing);
  const chat = useMultiplayerStore((state) => state.chat);
  const isHost = useMultiplayerStore(selectIsHost);
  const self = useMultiplayerStore(selectSelf);

  const connect = useMultiplayerStore((state) => state.connect);
  const createRoom = useMultiplayerStore((state) => state.createRoom);
  const joinRoom = useMultiplayerStore((state) => state.joinRoom);
  const leaveRoom = useMultiplayerStore((state) => state.leaveRoom);
  const updateSettings = useMultiplayerStore((state) => state.updateSettings);
  const startGame = useMultiplayerStore((state) => state.startGame);
  const sendChat = useMultiplayerStore((state) => state.sendChat);

  const requestedMode: RoomMode = isRoomMode(search.get("mode")) ? (search.get("mode") as RoomMode) : "party";

  const [name, setName] = useState(preferences.name);
  const [code, setCode] = useState(params.code?.toUpperCase() ?? "");
  const [chatDraft, setChatDraft] = useState("");

  const [draft, setDraft] = useState<RoomSettings>(() => ({
    mode: requestedMode,
    mapId: preferences.mapId,
    rounds: preferences.rounds,
    roundTimeSeconds: preferences.roundTimeSeconds ?? getMode(requestedMode).defaultTimeSeconds ?? 120,
    movement: preferences.movement,
    source: preferences.source === "street" ? preferences.source : defaultSource(),
  }));

  useEffect(() => {
    connect();
  }, [connect]);

  // Keep the address bar in step with the room, so the URL is shareable.
  useEffect(() => {
    if (room && params.code !== room.code) {
      navigate(`/party/${room.code}`, { replace: true });
    }
  }, [navigate, params.code, room]);

  const canSubmitName = name.trim().length >= 2;

  const handleCreate = (): void => {
    if (!canSubmitName) return;
    setPreferences({ name: name.trim() });
    createRoom(name.trim(), draft);
  };

  const handleJoin = (event: FormEvent): void => {
    event.preventDefault();
    if (!canSubmitName || code.trim().length !== 6) return;
    setPreferences({ name: name.trim() });
    joinRoom(code.trim(), name.trim());
  };

  const copyInvite = (): void => {
    if (!room) return;
    void navigator.clipboard
      .writeText(`${window.location.origin}/party/${room.code}`)
      .then(() => toast.good("Invite link copied"))
      .catch(() => toast.problem("Could not reach the clipboard"));
  };

  const setupSettings = useMemo<GameSettings>(
    () => ({
      mode: "classic",
      mapId: draft.mapId,
      rounds: draft.rounds,
      roundTimeSeconds: draft.roundTimeSeconds,
      movement: draft.movement,
      source: draft.source,
    }),
    [draft],
  );

  /* -------------------------------------------------------------- playing */

  if (room && room.phase !== "lobby") {
    return <PartyGame />;
  }

  /* ------------------------------------------------------------- shell */

  return (
    <div className={styles.screen}>
      <Graticule />

      <div className={styles.content}>
        <header className={styles.masthead}>
          <Link to="/" className={styles.back}>
            <Icon name="chevron-left" size={14} />
            Modes
          </Link>

          <span className={styles.status}>
            <span className={styles.statusDot} data-status={status} aria-hidden="true" />
            {status === "open"
              ? "Connected"
              : status === "unreachable"
                ? "No server"
                : status === "closed"
                  ? "Offline"
                  : "Connecting"}
          </span>
        </header>

        {room ? (
          <>
            <div>
              <Label rule>{getMode(room.settings.mode).name} room</Label>
              <Display size="md" as="h1" style={{ marginTop: "var(--space-3)" }}>
                Waiting for the room to fill
              </Display>
            </div>

            <div className={styles.code}>
              <div>
                <Label>Join code</Label>
                <div className={styles.codeValue}>{room.code}</div>
              </div>
              <Button variant="secondary" onClick={copyInvite}>
                <Icon name="copy" size={14} />
                Copy invite
              </Button>
            </div>

            <div className={styles.lobby}>
              <Panel>
                <PanelHeader
                  title="Players"
                  aside={`${room.players.length} / ${room.settings.mode === "duel" ? 2 : 24}`}
                />
                <Scoreboard players={room.players} mode={room.settings.mode} selfId={playerId} />

                <div className={styles.lobbyActions}>
                  {isHost ? (
                    <Button
                      variant="primary"
                      size="lg"
                      loading={preparing}
                      disabled={room.players.length < 2}
                      onClick={() => void startGame()}
                    >
                      <Icon name="play" size={15} />
                      Start the game
                    </Button>
                  ) : (
                    <Prose size="sm">Waiting for {hostName(room.players)} to start.</Prose>
                  )}

                  <Button variant="ghost" onClick={leaveRoom}>
                    Leave room
                  </Button>
                </div>

                {isHost && room.players.length < 2 ? (
                  <p className={styles.hint} style={{ marginTop: "var(--space-3)" }}>
                    {room.settings.mode === "duel"
                      ? "A duel needs exactly two players. Send the code to your opponent."
                      : "At least two players are needed. Send the code to a friend."}
                  </p>
                ) : null}

                <Divider />

                <div className={styles.chat}>
                  <Label>Room chat</Label>
                  <div className={styles.chatLog}>
                    {chat.length === 0 ? (
                      <span className={styles.chatEmpty}>Nothing said yet.</span>
                    ) : (
                      chat.map((line) => (
                        <span key={line.id} className={styles.chatLine}>
                          <span className={styles.chatName}>{line.name}</span>
                          {line.text}
                        </span>
                      ))
                    )}
                  </div>

                  <form
                    className={styles.chatForm}
                    onSubmit={(event) => {
                      event.preventDefault();
                      sendChat(chatDraft);
                      setChatDraft("");
                    }}
                  >
                    <TextInput
                      className={styles.chatInput}
                      value={chatDraft}
                      onChange={(event) => setChatDraft(event.target.value)}
                      placeholder="Say something"
                      maxLength={200}
                      aria-label="Room chat message"
                    />
                    <Button type="submit" disabled={!chatDraft.trim()}>
                      Send
                    </Button>
                  </form>
                </div>
              </Panel>

              <Panel>
                <PanelHeader title="Setup" aside={isHost ? "You control this" : "Host controls"} />

                {isHost ? (
                  <GameSetupPanel
                    settings={setupSettings}
                    onChange={(next) => {
                      const merged: RoomSettings = {
                        ...draft,
                        mapId: next.mapId,
                        rounds: next.rounds,
                        roundTimeSeconds: next.roundTimeSeconds ?? 120,
                        movement: next.movement,
                        source: next.source,
                      };
                      setDraft(merged);
                      updateSettings(merged);
                    }}
                    showRounds={room.settings.mode === "party"}
                  />
                ) : (
                  <div style={{ display: "grid", gap: "var(--space-4)" }}>
                    <Stat label="Map" value={findMap(room.settings.mapId).name} size="base" inline />
                    <Stat
                      label="Rounds"
                      value={room.settings.mode === "party" ? room.settings.rounds : "Until one left"}
                      size="base"
                      inline
                    />
                    <Stat
                      label="Time"
                      value={
                        room.settings.roundTimeSeconds === null
                          ? "Untimed"
                          : `${room.settings.roundTimeSeconds}s`
                      }
                      size="base"
                      inline
                    />
                    <Stat
                      label="Movement"
                      value={movementShorthand(room.settings.movement)}
                      size="base"
                      inline
                    />
                  </div>
                )}
              </Panel>
            </div>
          </>
        ) : (
          <>
            <div>
              <Label rule>Multiplayer</Label>
              <Display size="lg" as="h1" style={{ marginTop: "var(--space-3)" }}>
                Play against people
              </Display>
              <Prose style={{ marginTop: "var(--space-3)" }}>
                Everyone in a room gets the same locations at the same moment. Share the six
                character code and the board updates the instant anyone locks in a guess.
              </Prose>
            </div>

            {status === "connecting" || status === "reconnecting" ? (
              <Panel className={styles.waking}>
                <Prose size="sm">
                  Reaching the game server. Free hosting puts a server to sleep when nobody is
                  using it, so the first connection of the day can take up to a minute to wake it.
                </Prose>
              </Panel>
            ) : null}

            {status === "unreachable" ? (
              <Panel className={styles.offline}>
                <PanelHeader title="No game server" aside="multiplayer unavailable" />
                <Prose size="sm">
                  Nothing is answering at the address this app was built with, so rooms cannot be
                  created or joined. Single player is unaffected: Classic, Daily and Streak all run
                  entirely in your browser.
                </Prose>
                <Data size="xs" tone="dim" className={styles.offlineUrl}>
                  Tried {serverUrl}
                </Data>
                <Prose size="sm" style={{ marginTop: "var(--space-3)" }}>
                  Multiplayer needs the game server running somewhere that keeps a process alive,
                  which rules out serverless hosts. Deploy <code>apps/server</code>, then rebuild
                  this app with <code>VITE_SERVER_URL</code> set to its address.
                </Prose>
              </Panel>
            ) : null}

            <div className={styles.entrance}>
              <Panel className={styles.entranceCard}>
                <PanelHeader title="Start a room" />
                <div className={styles.fields}>
                  <LabelledTextInput
                    label="Your name"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Two characters or more"
                    maxLength={20}
                  />

                  <div>
                    <Label>Mode</Label>
                    <div style={{ display: "grid", gap: "var(--space-2)", marginTop: "var(--space-2)" }}>
                      {MULTIPLAYER_MODES.map((mode) => {
                        const definition = getMode(mode);
                        return (
                          <Button
                            key={mode}
                            variant={draft.mode === mode ? "primary" : "secondary"}
                            block
                            onClick={() => setDraft({ ...draft, mode })}
                          >
                            {definition.name}
                          </Button>
                        );
                      })}
                    </div>
                    <p className={styles.hint} style={{ marginTop: "var(--space-3)" }}>
                      {getMode(draft.mode).description}
                    </p>
                  </div>

                  <Button
                    variant="primary"
                    size="lg"
                    block
                    disabled={!canSubmitName || status === "unreachable"}
                    onClick={handleCreate}
                  >
                    Create the room
                  </Button>
                </div>
              </Panel>

              <Panel className={styles.entranceCard}>
                <PanelHeader title="Join a room" />
                <form className={styles.fields} onSubmit={handleJoin}>
                  <LabelledTextInput
                    label="Your name"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Two characters or more"
                    maxLength={20}
                  />

                  <div>
                    <Label>Room code</Label>
                    <TextInput
                      code
                      value={code}
                      onChange={(event) =>
                        setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6))
                      }
                      placeholder="ABC123"
                      maxLength={6}
                      aria-label="Room code"
                      style={{ marginTop: "var(--space-2)" }}
                    />
                  </div>

                  <Button
                    type="submit"
                    variant="secondary"
                    size="lg"
                    block
                    disabled={!canSubmitName || code.length !== 6 || status === "unreachable"}
                  >
                    Join
                  </Button>

                  <Data size="xs" tone="dim">
                    {self ? `Rejoining as ${self.name}` : "Ask the host for the code."}
                  </Data>
                </form>
              </Panel>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function hostName(players: readonly { name: string; isHost: boolean }[]): string {
  return players.find((player) => player.isHost)?.name ?? "the host";
}

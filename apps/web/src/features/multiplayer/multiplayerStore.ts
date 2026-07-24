import {
  findMap,
  type LatLng,
  type RoomLocation,
  type RoomSettings,
  type RoomState,
  type ServerEvent,
} from "@meridian/shared";
import { create } from "zustand";

import { toast } from "~/components";
import { buildRounds } from "~/features/game/locationService";
import { getProvider } from "~/features/panorama/providers";

import { GameSocket, socketUrl, type SocketStatus } from "./socket";

export interface ChatLine {
  id: number;
  name: string;
  text: string;
  at: number;
}

interface MultiplayerState {
  status: SocketStatus;
  room: RoomState | null;
  playerId: string | null;
  chat: ChatLine[];
  /** Set while the host is resolving locations for the room. */
  preparing: boolean;
  lastError: string | null;
  /** Stops the unreachable warning repeating on every retry. */
  announcedUnreachable: boolean;
  /** The address the client is trying, shown when it cannot be reached. */
  serverUrl: string;

  connect: () => void;
  disconnect: () => void;
  createRoom: (name: string, settings: RoomSettings) => void;
  joinRoom: (code: string, name: string) => void;
  leaveRoom: () => void;
  updateSettings: (settings: RoomSettings) => void;
  startGame: () => Promise<void>;
  submitGuess: (roundIndex: number, position: LatLng, elapsedMs: number) => void;
  advanceRound: () => void;
  returnToLobby: () => void;
  sendChat: (text: string) => void;
}

const STORAGE_KEY = "meridian.room";

interface StoredSeat {
  code: string;
  token: string;
}

function readStoredSeat(): StoredSeat | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSeat>;
    if (typeof parsed.code !== "string" || typeof parsed.token !== "string") return null;
    return { code: parsed.code, token: parsed.token };
  } catch {
    return null;
  }
}

function writeStoredSeat(seat: StoredSeat | null): void {
  try {
    if (seat) localStorage.setItem(STORAGE_KEY, JSON.stringify(seat));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // A browser with storage disabled simply loses reconnect ability.
  }
}

let socket: GameSocket | null = null;
let chatId = 1;

/**
 * The multiplayer client.
 *
 * Holds no game rules whatsoever. The server decides scores, damage,
 * eliminations and when a round ends; this store only reflects what it is told
 * and sends what the player did. Any logic duplicated here would be a second
 * source of truth waiting to disagree with the first.
 */
export const useMultiplayerStore = create<MultiplayerState>((set, get) => ({
  status: "closed",
  room: null,
  playerId: null,
  chat: [],
  preparing: false,
  lastError: null,
  announcedUnreachable: false,
  serverUrl: socketUrl(),

  connect: () => {
    if (socket) return;

    socket = new GameSocket({
      onStatus: (status) => {
        set({ status });

        // Say so once, rather than leaving a queued action looking like a dead
        // button. The socket keeps retrying underneath in case it comes up.
        if (status === "unreachable" && !get().announcedUnreachable) {
          set({ announcedUnreachable: true });
          toast.problem("Cannot reach the game server. Multiplayer is unavailable.");
        }
        if (status === "open") set({ announcedUnreachable: false });

        // On a fresh connection, try to reclaim a seat left behind by a reload
        // or a dropped network.
        if (status === "open" && !get().room) {
          const stored = readStoredSeat();
          if (stored) socket?.send({ type: "rejoin-room", ...stored });
        }
      },

      onMessage: (message) => {
        switch (message.type) {
          case "joined":
            writeStoredSeat({ code: message.state.code, token: message.token });
            set({ room: message.state, playerId: message.playerId, lastError: null });
            return;

          case "state":
            set({ room: message.state });
            return;

          case "event":
            handleEvent(set, message.event);
            return;

          case "left":
            writeStoredSeat(null);
            set({ room: null, playerId: null, chat: [] });
            return;

          case "error":
            // A failed rejoin is expected whenever a room has since closed, so
            // it clears the stale seat instead of shouting about it.
            if (message.code === "room-not-found" || message.code === "invalid-state") {
              writeStoredSeat(null);
            }
            set({ lastError: message.message });
            toast.problem(message.message);
            return;

          case "heartbeat":
            return;

          default:
            return;
        }
      },
    });

    socket.connect();
  },

  disconnect: () => {
    socket?.close();
    socket = null;
    set({ status: "closed", room: null, playerId: null, chat: [] });
  },

  createRoom: (name, settings) => {
    get().connect();
    socket?.send({ type: "create-room", name, settings });
  },

  joinRoom: (code, name) => {
    get().connect();
    socket?.send({ type: "join-room", code: code.toUpperCase(), name });
  },

  leaveRoom: () => {
    socket?.send({ type: "leave-room" });
    writeStoredSeat(null);
    set({ room: null, playerId: null, chat: [] });
  },

  updateSettings: (settings) => socket?.send({ type: "update-settings", settings }),

  /**
   * Resolves the room's locations, publishes them, and starts the game.
   *
   * The host does the resolving because it is the one client guaranteed to have
   * a working imagery provider. Publishing the resolved list is what guarantees
   * every player in the room lands on exactly the same spot.
   */
  startGame: async () => {
    const room = get().room;
    if (!room) return;

    set({ preparing: true });

    try {
      const map = findMap(room.settings.mapId);
      const provider = getProvider(room.settings.source);

      // Elimination modes have no fixed length, so they need a run of locations
      // rather than an exact count. Eight is the balance point: duels settle in
      // five to seven rounds once the damage multiplier starts climbing, and
      // every extra location is another coverage probe the room waits on before
      // anyone can play.
      const count = room.settings.mode === "party" ? room.settings.rounds : 8;

      const locations = await buildRounds({ map, seed: room.seed, count, provider });

      const payload: RoomLocation[] = locations.map((location) => ({
        id: location.id,
        position: location.position,
        countryCode: location.countryCode,
        countryName: location.countryName,
        ...(location.panoId ? { panoId: location.panoId } : {}),
        ...(location.heading !== undefined ? { heading: location.heading } : {}),
      }));

      socket?.send({ type: "publish-locations", locations: payload });
      socket?.send({ type: "start-game" });
    } catch {
      toast.problem("Could not load locations for this room.");
    } finally {
      set({ preparing: false });
    }
  },

  submitGuess: (roundIndex, position, elapsedMs) =>
    socket?.send({ type: "submit-guess", roundIndex, position, elapsedMs }),

  advanceRound: () => socket?.send({ type: "advance-round" }),

  returnToLobby: () => socket?.send({ type: "return-to-lobby" }),

  sendChat: (text) => {
    const trimmed = text.trim();
    if (trimmed) socket?.send({ type: "chat", text: trimmed.slice(0, 200) });
  },
}));

type SetState = (
  partial: Partial<MultiplayerState> | ((state: MultiplayerState) => Partial<MultiplayerState>),
) => void;

function handleEvent(set: SetState, event: ServerEvent): void {
  switch (event.type) {
    case "chat":
      set((state) => ({
        chat: [
          ...state.chat,
          { id: chatId++, name: event.name, text: event.text, at: event.at },
        ].slice(-60),
      }));
      return;

    case "player-joined":
      toast.show(`${event.name} joined`);
      return;

    case "player-left":
      toast.show(`${event.name} left`);
      return;

    case "player-eliminated":
      toast.show(`${event.name} is out`, "far");
      return;

    case "player-guessed":
      return;

    default:
      return;
  }
}

/** The local player's own seat in the room, if there is one. */
export function selectSelf(state: MultiplayerState) {
  if (!state.room || !state.playerId) return null;
  return state.room.players.find((player) => player.id === state.playerId) ?? null;
}

export function selectIsHost(state: MultiplayerState): boolean {
  return selectSelf(state)?.isHost ?? false;
}

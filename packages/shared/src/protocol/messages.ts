import { z } from "zod";

/**
 * The wire protocol between the web client and the multiplayer server.
 *
 * Both ends validate with these schemas, so a malformed or hostile message is
 * rejected at the boundary rather than corrupting room state. Server to client
 * traffic is snapshot based: after any state change the room broadcasts its
 * whole public state, and ephemeral things worth animating are sent alongside
 * as events. Reconciling one snapshot is far less error prone than replaying a
 * stream of deltas across reconnects.
 */

export const latLngSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export const movementRulesSchema = z.object({
  canMove: z.boolean(),
  canPan: z.boolean(),
  canZoom: z.boolean(),
});

export const roomModeSchema = z.enum(["party", "duel", "royale"]);

export const roomSettingsSchema = z.object({
  mode: roomModeSchema,
  mapId: z.string().min(1).max(64),
  rounds: z.number().int().min(1).max(20),
  roundTimeSeconds: z.number().int().min(10).max(600).nullable(),
  movement: movementRulesSchema,
  source: z.enum(["street", "mapillary", "expedition"]),
});

export const roomLocationSchema = z.object({
  id: z.string().min(1).max(64),
  position: latLngSchema,
  countryCode: z.string().max(2),
  countryName: z.string().max(64),
  panoId: z.string().max(256).optional(),
  heading: z.number().optional(),
});

export const playerStatusSchema = z.enum(["lobby", "playing", "guessed", "eliminated", "finished"]);

export const publicPlayerSchema = z.object({
  id: z.string(),
  name: z.string(),
  /** Deterministic seed for the generated player mark. No uploads, no avatars. */
  mark: z.number().int().min(0).max(11),
  isHost: z.boolean(),
  connected: z.boolean(),
  status: playerStatusSchema,
  totalScore: z.number(),
  /** Duel and royale only. */
  health: z.number().nullable(),
  /** Whether this player has locked in a guess for the current round. */
  hasGuessed: z.boolean(),
});

export const roundResultSchema = z.object({
  playerId: z.string(),
  position: latLngSchema.nullable(),
  distanceKm: z.number(),
  score: z.number(),
  elapsedMs: z.number(),
  timedOut: z.boolean(),
  /** Health lost this round in duel and royale. */
  healthDelta: z.number().nullable(),
});

export const roomPhaseSchema = z.enum([
  "lobby",
  "loading",
  "playing",
  "round-result",
  "finished",
]);

export const roomStateSchema = z.object({
  code: z.string(),
  phase: roomPhaseSchema,
  settings: roomSettingsSchema,
  players: z.array(publicPlayerSchema),
  roundIndex: z.number().int(),
  totalRounds: z.number().int(),
  /** Only present while a round is live. */
  location: roomLocationSchema.nullable(),
  /** Epoch milliseconds when the current round closes. */
  deadline: z.number().nullable(),
  /** Results for the round that just ended. */
  results: z.array(roundResultSchema),
  /** Answer for the round that just ended. */
  answer: latLngSchema.nullable(),
  seed: z.string(),
  updatedAt: z.number(),
});

// ----------------------------------------------------------- client to server

export const clientMessageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("create-room"),
    name: z.string().min(1).max(20),
    settings: roomSettingsSchema,
  }),
  z.object({
    type: z.literal("join-room"),
    code: z.string().length(6),
    name: z.string().min(1).max(20),
  }),
  z.object({
    type: z.literal("rejoin-room"),
    code: z.string().length(6),
    token: z.string().min(1).max(128),
  }),
  z.object({ type: z.literal("leave-room") }),
  z.object({
    type: z.literal("update-settings"),
    settings: roomSettingsSchema,
  }),
  /**
   * The host resolves locations with its own imagery provider and publishes
   * them, so every player in the room is dropped in exactly the same place.
   */
  z.object({
    type: z.literal("publish-locations"),
    locations: z.array(roomLocationSchema).min(1).max(20),
  }),
  z.object({ type: z.literal("start-game") }),
  z.object({
    type: z.literal("submit-guess"),
    roundIndex: z.number().int().min(0),
    position: latLngSchema,
    elapsedMs: z.number().min(0),
  }),
  z.object({ type: z.literal("advance-round") }),
  z.object({ type: z.literal("return-to-lobby") }),
  z.object({
    type: z.literal("chat"),
    text: z.string().min(1).max(200),
  }),
  z.object({ type: z.literal("heartbeat") }),
]);

export type ClientMessage = z.infer<typeof clientMessageSchema>;

// ----------------------------------------------------------- server to client

export const serverEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("player-joined"), name: z.string() }),
  z.object({ type: z.literal("player-left"), name: z.string() }),
  z.object({ type: z.literal("player-guessed"), playerId: z.string(), name: z.string() }),
  z.object({ type: z.literal("player-eliminated"), playerId: z.string(), name: z.string() }),
  z.object({ type: z.literal("chat"), name: z.string(), text: z.string(), at: z.number() }),
]);

export type ServerEvent = z.infer<typeof serverEventSchema>;

export const serverMessageSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("joined"),
    playerId: z.string(),
    /** Opaque token allowing a reconnect to reclaim this seat. */
    token: z.string(),
    state: roomStateSchema,
  }),
  z.object({ type: z.literal("state"), state: roomStateSchema }),
  z.object({ type: z.literal("event"), event: serverEventSchema }),
  z.object({ type: z.literal("left") }),
  z.object({
    type: z.literal("error"),
    code: z.enum([
      "room-not-found",
      "room-full",
      "room-in-progress",
      "not-host",
      "invalid-state",
      "name-taken",
      "rate-limited",
      "bad-message",
      "server-error",
    ]),
    message: z.string(),
  }),
  z.object({ type: z.literal("heartbeat"), at: z.number() }),
]);

export type ServerMessage = z.infer<typeof serverMessageSchema>;

export type RoomState = z.infer<typeof roomStateSchema>;
export type RoomSettings = z.infer<typeof roomSettingsSchema>;
export type RoomLocation = z.infer<typeof roomLocationSchema>;
export type PublicPlayer = z.infer<typeof publicPlayerSchema>;
export type MultiplayerRoundResult = z.infer<typeof roundResultSchema>;
export type RoomPhase = z.infer<typeof roomPhaseSchema>;
export type PlayerStatus = z.infer<typeof playerStatusSchema>;
export type RoomMode = z.infer<typeof roomModeSchema>;

/** Health both duellists start with. Also the royale elimination budget. */
export const STARTING_HEALTH = 6000;

/**
 * Damage multiplier applied per round in a duel, so a long duel cannot stall.
 * Round one costs face value, round six costs double, and so on.
 */
export function duelMultiplier(roundIndex: number): number {
  if (roundIndex < 3) return 1;
  if (roundIndex < 5) return 1.5;
  if (roundIndex < 7) return 2;
  if (roundIndex < 9) return 3;
  return 5;
}

export const MAX_PLAYERS_PER_ROOM = 24;

/**
 * Port the multiplayer server listens on unless `PORT` says otherwise.
 *
 * Shared so the client's development fallback and the server's own default
 * cannot drift apart. In development the browser talks to this port directly:
 * Vite's WebSocket proxy hangs up on forwarded upgrades, which leaves
 * multiplayer stuck "connecting" with no error anywhere the player can see.
 */
export const DEFAULT_SERVER_PORT = 8787;

import { randomUUID } from "node:crypto";

import {
  duelMultiplier,
  findMap,
  haversineDistanceKm,
  mapDiagonalFor,
  MAX_PLAYERS_PER_ROOM,
  scoreGuess,
  STARTING_HEALTH,
  type MultiplayerRoundResult,
  type PublicPlayer,
  type RoomLocation,
  type RoomSettings,
  type RoomState,
  type ServerEvent,
} from "@meridian/shared";

import { config } from "../config.js";

/** Kilometres of travel a royale player may spend before elimination. */
const ROYALE_DISTANCE_BUDGET_KM = 15_000;

/** How long the results plate stays up before the room moves on by itself. */
const RESULT_DWELL_MS = 12_000;

export type RoomOutcome =
  | { ok: true }
  | { ok: false; code: RoomErrorCode; message: string };

export type RoomErrorCode =
  | "room-full"
  | "room-in-progress"
  | "not-host"
  | "invalid-state"
  | "name-taken";

interface Seat {
  id: string;
  token: string;
  name: string;
  mark: number;
  isHost: boolean;
  connected: boolean;
  disconnectedAt: number | null;
  eliminated: boolean;
  finished: boolean;
  totalScore: number;
  /** Duel: hit points. Royale: kilometres of budget left. Party: unused. */
  health: number | null;
  guesses: Map<number, { lat: number; lng: number; elapsedMs: number; timedOut: boolean }>;
}

/**
 * How a room talks to the outside world.
 *
 * Both callbacks carry the room code so a single shared listener object can
 * serve every room, rather than each room needing one closed over its own
 * identity before that identity exists.
 */
export interface RoomListeners {
  onState(code: string, state: RoomState): void;
  onEvent(code: string, event: ServerEvent): void;
}

/**
 * One multiplayer room and its whole lifecycle.
 *
 * The room owns all authority. Clients propose actions and the room decides
 * what happened, which is what stops a modified client from awarding itself
 * points. Timers live here too, so a player who closes their laptop mid round
 * does not stall everyone else.
 */
export class Room {
  readonly code: string;
  readonly seed: string;
  readonly createdAt = Date.now();

  private settings: RoomSettings;
  private readonly seats = new Map<string, Seat>();
  private readonly listeners: RoomListeners;

  private phase: RoomState["phase"] = "lobby";
  private roundIndex = 0;
  private locations: RoomLocation[] = [];
  private roundStartedAt = 0;
  private deadline: number | null = null;
  private lastResults: MultiplayerRoundResult[] = [];
  private timer: NodeJS.Timeout | null = null;
  private markCursor = 0;

  constructor(code: string, settings: RoomSettings, listeners: RoomListeners) {
    this.code = code;
    this.seed = `meridian-room-${code}-${this.createdAt}`;
    this.settings = settings;
    this.listeners = listeners;
  }

  // ------------------------------------------------------------- membership

  join(name: string): { ok: true; seat: Seat } | { ok: false; code: RoomErrorCode; message: string } {
    if (this.seats.size >= MAX_PLAYERS_PER_ROOM) {
      return { ok: false, code: "room-full", message: "This room is full." };
    }
    if (this.phase !== "lobby") {
      return {
        ok: false,
        code: "room-in-progress",
        message: "That game has already started.",
      };
    }

    const trimmed = name.trim().slice(0, 20);
    const taken = [...this.seats.values()].some(
      (seat) => seat.name.toLowerCase() === trimmed.toLowerCase(),
    );
    if (taken) {
      return { ok: false, code: "name-taken", message: "Someone here already goes by that name." };
    }

    const seat: Seat = {
      id: randomUUID(),
      token: randomUUID(),
      name: trimmed,
      mark: this.markCursor % 12,
      isHost: this.seats.size === 0,
      connected: true,
      disconnectedAt: null,
      eliminated: false,
      finished: false,
      totalScore: 0,
      health: null,
      guesses: new Map(),
    };
    this.markCursor += 1;
    this.seats.set(seat.id, seat);

    this.emitEvent({ type: "player-joined", name: seat.name });
    this.broadcast();
    return { ok: true, seat };
  }

  /** Reclaims a seat after a dropped connection, preserving score and health. */
  rejoin(token: string): Seat | null {
    const seat = [...this.seats.values()].find((candidate) => candidate.token === token);
    if (!seat) return null;

    seat.connected = true;
    seat.disconnectedAt = null;
    this.broadcast();
    return seat;
  }

  markDisconnected(playerId: string): void {
    const seat = this.seats.get(playerId);
    if (!seat) return;

    seat.connected = false;
    seat.disconnectedAt = Date.now();

    // A room mid round should not wait on someone who has gone. If everyone
    // still present has already guessed, close the round now.
    if (this.phase === "playing" && this.allActiveHaveGuessed()) {
      this.endRound();
      return;
    }
    this.broadcast();
  }

  leave(playerId: string): void {
    const seat = this.seats.get(playerId);
    if (!seat) return;

    this.seats.delete(playerId);
    this.emitEvent({ type: "player-left", name: seat.name });

    if (seat.isHost) this.promoteNewHost();

    if (this.seats.size === 0) {
      this.clearTimer();
      this.phase = "lobby";
      return;
    }

    if (this.phase === "playing" && this.allActiveHaveGuessed()) {
      this.endRound();
      return;
    }
    this.broadcast();
  }

  /** Drops seats whose reconnect window has closed. Returns true if any went. */
  pruneStaleSeats(now: number): boolean {
    let changed = false;
    for (const seat of [...this.seats.values()]) {
      if (seat.connected || seat.disconnectedAt === null) continue;
      if (now - seat.disconnectedAt < config.reconnectGraceMs) continue;

      this.seats.delete(seat.id);
      if (seat.isHost) this.promoteNewHost();
      changed = true;
    }
    if (changed) this.broadcast();
    return changed;
  }

  private promoteNewHost(): void {
    const next = [...this.seats.values()].find((seat) => seat.connected)
      ?? [...this.seats.values()][0];
    if (next) next.isHost = true;
  }

  get playerCount(): number {
    return this.seats.size;
  }

  get connectedCount(): number {
    return [...this.seats.values()].filter((seat) => seat.connected).length;
  }

  get isEmpty(): boolean {
    return this.connectedCount === 0;
  }

  get hostId(): string | null {
    return [...this.seats.values()].find((seat) => seat.isHost)?.id ?? null;
  }

  getSeat(playerId: string): Seat | undefined {
    return this.seats.get(playerId);
  }

  // ---------------------------------------------------------------- setup

  updateSettings(playerId: string, settings: RoomSettings): RoomOutcome {
    const seat = this.seats.get(playerId);
    if (!seat?.isHost) {
      return { ok: false, code: "not-host", message: "Only the host can change the setup." };
    }
    if (this.phase !== "lobby") {
      return { ok: false, code: "invalid-state", message: "The game is already running." };
    }

    this.settings = settings;
    this.broadcast();
    return { ok: true };
  }

  /**
   * The host resolves locations against its own imagery provider and publishes
   * the list, so every player is dropped at exactly the same coordinates.
   */
  publishLocations(playerId: string, locations: RoomLocation[]): RoomOutcome {
    const seat = this.seats.get(playerId);
    if (!seat?.isHost) {
      return { ok: false, code: "not-host", message: "Only the host can load the map." };
    }
    if (this.phase !== "lobby" && this.phase !== "loading") {
      return { ok: false, code: "invalid-state", message: "The game is already running." };
    }

    this.locations = locations;
    this.broadcast();
    return { ok: true };
  }

  startGame(playerId: string): RoomOutcome {
    const seat = this.seats.get(playerId);
    if (!seat?.isHost) {
      return { ok: false, code: "not-host", message: "Only the host can start." };
    }
    if (this.phase !== "lobby" && this.phase !== "loading") {
      return { ok: false, code: "invalid-state", message: "The game is already running." };
    }
    if (this.locations.length === 0) {
      return { ok: false, code: "invalid-state", message: "No locations have loaded yet." };
    }
    if (this.settings.mode === "duel" && this.seats.size !== 2) {
      return { ok: false, code: "invalid-state", message: "A duel needs exactly two players." };
    }
    if (this.seats.size < 2) {
      return { ok: false, code: "invalid-state", message: "Multiplayer needs at least two players." };
    }

    for (const player of this.seats.values()) {
      player.totalScore = 0;
      player.eliminated = false;
      player.finished = false;
      player.guesses.clear();
      player.health = this.initialHealth();
    }

    this.roundIndex = 0;
    this.lastResults = [];
    this.beginRound();
    return { ok: true };
  }

  private initialHealth(): number | null {
    switch (this.settings.mode) {
      case "duel":
        return STARTING_HEALTH;
      case "royale":
        return ROYALE_DISTANCE_BUDGET_KM;
      default:
        return null;
    }
  }

  // ---------------------------------------------------------------- rounds

  private beginRound(): void {
    this.clearTimer();

    const location = this.locations[this.roundIndex % this.locations.length];
    if (!location) {
      this.finishGame();
      return;
    }

    this.phase = "playing";
    this.roundStartedAt = Date.now();
    this.lastResults = [];

    const limit = this.settings.roundTimeSeconds;
    this.deadline = limit === null ? null : this.roundStartedAt + limit * 1000 + config.deadlineGraceMs;

    if (this.deadline !== null) {
      this.timer = setTimeout(() => this.endRound(), this.deadline - Date.now());
    }

    this.broadcast();
  }

  submitGuess(
    playerId: string,
    roundIndex: number,
    position: { lat: number; lng: number },
    elapsedMs: number,
  ): RoomOutcome {
    const seat = this.seats.get(playerId);
    if (!seat) return { ok: false, code: "invalid-state", message: "You are not in this room." };
    if (this.phase !== "playing") {
      return { ok: false, code: "invalid-state", message: "There is no round running." };
    }
    if (roundIndex !== this.roundIndex) {
      return { ok: false, code: "invalid-state", message: "That round has already closed." };
    }
    if (seat.eliminated) {
      return { ok: false, code: "invalid-state", message: "You are out of this game." };
    }
    if (seat.guesses.has(roundIndex)) {
      return { ok: false, code: "invalid-state", message: "You have already guessed." };
    }

    // The client reports its own elapsed time for display, but the server clamps
    // it to what the clock actually allows so it cannot claim an impossible time.
    const serverElapsed = Date.now() - this.roundStartedAt;
    seat.guesses.set(roundIndex, {
      lat: position.lat,
      lng: position.lng,
      elapsedMs: Math.min(Math.max(0, elapsedMs), serverElapsed + config.deadlineGraceMs),
      timedOut: false,
    });

    this.emitEvent({ type: "player-guessed", playerId: seat.id, name: seat.name });

    if (this.allActiveHaveGuessed()) {
      this.endRound();
      return { ok: true };
    }

    this.broadcast();
    return { ok: true };
  }

  private activeSeats(): Seat[] {
    return [...this.seats.values()].filter((seat) => !seat.eliminated);
  }

  private allActiveHaveGuessed(): boolean {
    const contenders = this.activeSeats().filter((seat) => seat.connected);
    if (contenders.length === 0) return true;
    return contenders.every((seat) => seat.guesses.has(this.roundIndex));
  }

  private endRound(): void {
    if (this.phase !== "playing") return;
    this.clearTimer();

    const location = this.locations[this.roundIndex % this.locations.length];
    if (!location) {
      this.finishGame();
      return;
    }

    const map = findMap(this.settings.mapId);
    const diagonal = mapDiagonalFor(map.bounds);
    const answer = location.position;

    const results: MultiplayerRoundResult[] = this.activeSeats().map((seat) => {
      const guess = seat.guesses.get(this.roundIndex);

      if (!guess) {
        seat.guesses.set(this.roundIndex, { lat: 0, lng: 0, elapsedMs: 0, timedOut: true });
        return {
          playerId: seat.id,
          position: null,
          distanceKm: Number.POSITIVE_INFINITY,
          score: 0,
          elapsedMs: this.settings.roundTimeSeconds ? this.settings.roundTimeSeconds * 1000 : 0,
          timedOut: true,
          healthDelta: null,
        };
      }

      const position = { lat: guess.lat, lng: guess.lng };
      const { score } = scoreGuess(position, answer, diagonal);
      const distanceKm = haversineDistanceKm(position, answer);

      return {
        playerId: seat.id,
        position,
        distanceKm,
        score,
        elapsedMs: guess.elapsedMs,
        timedOut: false,
        healthDelta: null,
      };
    });

    for (const result of results) {
      const seat = this.seats.get(result.playerId);
      if (seat) seat.totalScore += result.score;
    }

    const settled = this.applyMode(results);
    this.lastResults = settled;
    this.phase = "round-result";
    this.deadline = Date.now() + RESULT_DWELL_MS;
    this.timer = setTimeout(() => this.advanceInternal(), RESULT_DWELL_MS);

    this.broadcast();
  }

  /** Applies duel damage or royale attrition, and eliminates anyone who is out. */
  private applyMode(results: MultiplayerRoundResult[]): MultiplayerRoundResult[] {
    if (this.settings.mode === "party") return results;

    if (this.settings.mode === "duel") {
      const [first, second] = results;
      if (!first || !second) return results;

      const gap = Math.abs(first.score - second.score);
      const damage = Math.round(gap * duelMultiplier(this.roundIndex));
      const loserId = first.score < second.score ? first.playerId : second.playerId;

      const settled = results.map((result) =>
        result.playerId === loserId && damage > 0
          ? { ...result, healthDelta: -damage }
          : { ...result, healthDelta: 0 },
      );

      if (damage > 0) {
        const loser = this.seats.get(loserId);
        if (loser && loser.health !== null) {
          loser.health = Math.max(0, loser.health - damage);
          if (loser.health === 0) {
            loser.eliminated = true;
            this.emitEvent({ type: "player-eliminated", playerId: loser.id, name: loser.name });
          }
        }
      }
      return settled;
    }

    // Royale: every kilometre you are off costs you budget. Timing out spends
    // a quarter of the starting budget, so going idle is never a safe play.
    return results.map((result) => {
      const seat = this.seats.get(result.playerId);
      if (!seat || seat.health === null) return result;

      const cost = result.timedOut
        ? ROYALE_DISTANCE_BUDGET_KM / 4
        : Math.min(result.distanceKm, ROYALE_DISTANCE_BUDGET_KM);

      seat.health = Math.max(0, seat.health - cost);
      if (seat.health === 0) {
        seat.eliminated = true;
        this.emitEvent({ type: "player-eliminated", playerId: seat.id, name: seat.name });
      }
      return { ...result, healthDelta: -Math.round(cost) };
    });
  }

  advanceRound(playerId: string): RoomOutcome {
    const seat = this.seats.get(playerId);
    if (!seat?.isHost) {
      return { ok: false, code: "not-host", message: "Only the host can move things along." };
    }
    if (this.phase !== "round-result") {
      return { ok: false, code: "invalid-state", message: "Nothing to advance past." };
    }
    this.advanceInternal();
    return { ok: true };
  }

  private advanceInternal(): void {
    if (this.phase !== "round-result") return;
    this.clearTimer();

    const survivors = this.activeSeats();
    const isElimination = this.settings.mode !== "party";

    if (isElimination && survivors.length <= 1) {
      this.finishGame();
      return;
    }

    this.roundIndex += 1;

    if (!isElimination && this.roundIndex >= this.settings.rounds) {
      this.finishGame();
      return;
    }
    if (this.roundIndex >= this.locations.length) {
      this.finishGame();
      return;
    }

    this.beginRound();
  }

  private finishGame(): void {
    this.clearTimer();
    this.phase = "finished";
    this.deadline = null;
    for (const seat of this.seats.values()) seat.finished = true;
    this.broadcast();
  }

  returnToLobby(playerId: string): RoomOutcome {
    const seat = this.seats.get(playerId);
    if (!seat?.isHost) {
      return { ok: false, code: "not-host", message: "Only the host can reset the room." };
    }

    this.clearTimer();
    this.phase = "lobby";
    this.roundIndex = 0;
    this.locations = [];
    this.lastResults = [];
    this.deadline = null;

    for (const player of this.seats.values()) {
      player.totalScore = 0;
      player.eliminated = false;
      player.finished = false;
      player.health = null;
      player.guesses.clear();
    }

    this.broadcast();
    return { ok: true };
  }

  chat(playerId: string, text: string): void {
    const seat = this.seats.get(playerId);
    if (!seat) return;
    this.emitEvent({ type: "chat", name: seat.name, text: text.slice(0, 200), at: Date.now() });
  }

  // ------------------------------------------------------------ projection

  toState(): RoomState {
    const location = this.phase === "playing" ? this.locations[this.roundIndex] ?? null : null;
    const answer =
      this.phase === "round-result" || this.phase === "finished"
        ? this.locations[this.roundIndex]?.position ?? null
        : null;

    return {
      code: this.code,
      phase: this.phase,
      settings: this.settings,
      players: this.toPublicPlayers(),
      roundIndex: this.roundIndex,
      totalRounds: this.settings.mode === "party" ? this.settings.rounds : this.locations.length,
      location,
      deadline: this.deadline,
      results: this.lastResults,
      answer,
      seed: this.seed,
      updatedAt: Date.now(),
    };
  }

  private toPublicPlayers(): PublicPlayer[] {
    return [...this.seats.values()]
      .map((seat) => ({
        id: seat.id,
        name: seat.name,
        mark: seat.mark,
        isHost: seat.isHost,
        connected: seat.connected,
        status: this.statusOf(seat),
        totalScore: seat.totalScore,
        health: seat.health === null ? null : Math.round(seat.health),
        hasGuessed: seat.guesses.has(this.roundIndex),
      }))
      .sort((a, b) => b.totalScore - a.totalScore || a.name.localeCompare(b.name));
  }

  private statusOf(seat: Seat): PublicPlayer["status"] {
    if (seat.eliminated) return "eliminated";
    if (this.phase === "finished") return "finished";
    if (this.phase === "lobby") return "lobby";
    if (seat.guesses.has(this.roundIndex)) return "guessed";
    return "playing";
  }

  private broadcast(): void {
    this.listeners.onState(this.code, this.toState());
  }

  private emitEvent(event: ServerEvent): void {
    this.listeners.onEvent(this.code, event);
  }

  private clearTimer(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  dispose(): void {
    this.clearTimer();
    this.seats.clear();
  }
}

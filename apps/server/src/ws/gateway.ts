import type { WebSocket } from "ws";

import {
  clientMessageSchema,
  type ClientMessage,
  type RoomState,
  type ServerEvent,
  type ServerMessage,
} from "@meridian/shared";

import { config } from "../config.js";
import type { Room, RoomOutcome } from "../rooms/Room.js";
import { RoomRegistry } from "../rooms/RoomRegistry.js";

interface Connection {
  readonly socket: WebSocket;
  playerId: string | null;
  roomCode: string | null;
  /** Sliding window rate limit state. */
  windowStart: number;
  messagesInWindow: number;
  alive: boolean;
}

/**
 * Translates sockets into room actions and room state back into socket traffic.
 *
 * The gateway knows about transport and nothing about game rules. Every rule
 * lives in `Room`, which keeps the socket layer thin enough to reason about and
 * means the room can be tested without opening a port.
 */
export class Gateway {
  private readonly registry = new RoomRegistry();
  private readonly connections = new Set<Connection>();
  private readonly byRoom = new Map<string, Set<Connection>>();

  /** One listener object serves every room; each callback names its own room. */
  private readonly listeners = {
    onState: (code: string, state: RoomState) => this.broadcast(code, { type: "state", state }),
    onEvent: (code: string, event: ServerEvent) => this.broadcast(code, { type: "event", event }),
  };

  constructor() {
    this.registry.startSweeper();
  }

  get stats(): { rooms: number; connections: number } {
    return { rooms: this.registry.size, connections: this.connections.size };
  }

  handleConnection(socket: WebSocket): void {
    const connection: Connection = {
      socket,
      playerId: null,
      roomCode: null,
      windowStart: Date.now(),
      messagesInWindow: 0,
      alive: true,
    };
    this.connections.add(connection);

    socket.on("message", (raw: unknown) => {
      this.handleMessage(connection, String(raw));
    });

    socket.on("pong", () => {
      connection.alive = true;
    });

    socket.on("close", () => this.handleClose(connection));
    socket.on("error", () => this.handleClose(connection));
  }

  private handleMessage(connection: Connection, raw: string): void {
    if (!this.withinRateLimit(connection)) {
      this.send(connection, {
        type: "error",
        code: "rate-limited",
        message: "Slow down a moment.",
      });
      return;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      this.send(connection, {
        type: "error",
        code: "bad-message",
        message: "That message was not valid JSON.",
      });
      return;
    }

    const result = clientMessageSchema.safeParse(parsed);
    if (!result.success) {
      this.send(connection, {
        type: "error",
        code: "bad-message",
        message: "That message did not match the protocol.",
      });
      return;
    }

    try {
      this.route(connection, result.data);
    } catch (error) {
      console.error("[gateway] failed to handle message", error);
      this.send(connection, {
        type: "error",
        code: "server-error",
        message: "Something broke on our side.",
      });
    }
  }

  private route(connection: Connection, message: ClientMessage): void {
    switch (message.type) {
      case "create-room": {
        const room = this.registry.create(message.settings, this.listeners);
        const outcome = room.join(message.name);
        if (!outcome.ok) {
          this.send(connection, { type: "error", code: outcome.code, message: outcome.message });
          return;
        }
        this.attach(connection, room, outcome.seat.id, outcome.seat.token);
        return;
      }

      case "join-room": {
        const room = this.registry.get(message.code);
        if (!room) {
          this.send(connection, {
            type: "error",
            code: "room-not-found",
            message: "No room with that code.",
          });
          return;
        }
        const outcome = room.join(message.name);
        if (!outcome.ok) {
          this.send(connection, { type: "error", code: outcome.code, message: outcome.message });
          return;
        }
        this.attach(connection, room, outcome.seat.id, outcome.seat.token);
        return;
      }

      case "rejoin-room": {
        const room = this.registry.get(message.code);
        if (!room) {
          this.send(connection, {
            type: "error",
            code: "room-not-found",
            message: "That room has closed.",
          });
          return;
        }
        const seat = room.rejoin(message.token);
        if (!seat) {
          this.send(connection, {
            type: "error",
            code: "invalid-state",
            message: "That seat is no longer held.",
          });
          return;
        }
        this.attach(connection, room, seat.id, seat.token);
        return;
      }

      case "leave-room": {
        this.detach(connection, { notifyRoom: true });
        this.send(connection, { type: "left" });
        return;
      }

      // Answered before any room is required. The client beats every twenty
      // five seconds from the moment it connects, including while sitting on
      // the lobby screen having joined nothing, and routing it through the
      // in-room handler answered each one with "You are not in a room" — an
      // error the client surfaces, so simply idling raised a warning a minute.
      case "heartbeat": {
        this.send(connection, { type: "heartbeat", at: Date.now() });
        return;
      }

      default:
        this.routeInRoom(connection, message);
    }
  }

  /** Actions that require the connection to already hold a seat. */
  private routeInRoom(connection: Connection, message: ClientMessage): void {
    const room = connection.roomCode ? this.registry.get(connection.roomCode) : undefined;
    const playerId = connection.playerId;

    if (!room || !playerId) {
      this.send(connection, {
        type: "error",
        code: "invalid-state",
        message: "You are not in a room.",
      });
      return;
    }

    this.registry.touch(room.code);

    switch (message.type) {
      case "update-settings":
        this.report(connection, room.updateSettings(playerId, message.settings));
        return;
      case "publish-locations":
        this.report(connection, room.publishLocations(playerId, message.locations));
        return;
      case "start-game":
        this.report(connection, room.startGame(playerId));
        return;
      case "submit-guess":
        this.report(
          connection,
          room.submitGuess(playerId, message.roundIndex, message.position, message.elapsedMs),
        );
        return;
      case "advance-round":
        this.report(connection, room.advanceRound(playerId));
        return;
      case "return-to-lobby":
        this.report(connection, room.returnToLobby(playerId));
        return;
      case "chat":
        room.chat(playerId, message.text);
        return;
      default:
        return;
    }
  }

  private report(connection: Connection, outcome: RoomOutcome): void {
    if (outcome.ok) return;
    this.send(connection, { type: "error", code: outcome.code, message: outcome.message });
  }

  private attach(connection: Connection, room: Room, playerId: string, token: string): void {
    this.detach(connection, { notifyRoom: true });

    connection.playerId = playerId;
    connection.roomCode = room.code;

    let set = this.byRoom.get(room.code);
    if (!set) {
      set = new Set();
      this.byRoom.set(room.code, set);
    }
    set.add(connection);

    this.registry.touch(room.code);
    this.send(connection, { type: "joined", playerId, token, state: room.toState() });
  }

  private detach(connection: Connection, options: { notifyRoom: boolean }): void {
    const code = connection.roomCode;
    const playerId = connection.playerId;
    if (!code || !playerId) return;

    this.byRoom.get(code)?.delete(connection);
    if (this.byRoom.get(code)?.size === 0) this.byRoom.delete(code);

    if (options.notifyRoom) {
      this.registry.get(code)?.markDisconnected(playerId);
    }

    connection.roomCode = null;
    connection.playerId = null;
  }

  private handleClose(connection: Connection): void {
    if (!this.connections.has(connection)) return;
    this.detach(connection, { notifyRoom: true });
    this.connections.delete(connection);
  }

  private broadcast(code: string, message: ServerMessage): void {
    const targets = this.byRoom.get(code);
    if (!targets) return;
    const payload = JSON.stringify(message);
    for (const connection of targets) this.write(connection, payload);
  }

  private send(connection: Connection, message: ServerMessage): void {
    this.write(connection, JSON.stringify(message));
  }

  private write(connection: Connection, payload: string): void {
    // 1 is WebSocket.OPEN. Comparing the numeric constant avoids importing the
    // ws value type into a module that only needs its shape.
    if (connection.socket.readyState !== 1) return;
    try {
      connection.socket.send(payload);
    } catch {
      this.handleClose(connection);
    }
  }

  private withinRateLimit(connection: Connection): boolean {
    const now = Date.now();
    if (now - connection.windowStart >= 1000) {
      connection.windowStart = now;
      connection.messagesInWindow = 0;
    }
    connection.messagesInWindow += 1;
    return connection.messagesInWindow <= config.messagesPerSecond;
  }

  /** Drops sockets that stopped answering pings. */
  startHeartbeat(): NodeJS.Timeout {
    const timer = setInterval(() => {
      for (const connection of [...this.connections]) {
        if (!connection.alive) {
          try {
            connection.socket.terminate();
          } catch {
            // The socket was already gone; the close handler cleans up.
          }
          this.handleClose(connection);
          continue;
        }
        connection.alive = false;
        try {
          connection.socket.ping();
        } catch {
          this.handleClose(connection);
        }
      }
    }, 30_000);
    timer.unref?.();
    return timer;
  }

  dispose(): void {
    this.registry.disposeAll();
    for (const connection of this.connections) {
      try {
        connection.socket.close();
      } catch {
        // Nothing useful to do if the socket is already closed.
      }
    }
    this.connections.clear();
    this.byRoom.clear();
  }
}

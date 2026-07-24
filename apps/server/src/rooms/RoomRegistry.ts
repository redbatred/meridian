import { createRandom, generateRoomCode, type RoomSettings } from "@meridian/shared";

import { config } from "../config.js";
import { Room, type RoomListeners } from "./Room.js";

/**
 * Every live room, keyed by its join code.
 *
 * Storage is in memory on purpose. Rooms are ephemeral by nature, and keeping
 * them out of a database means a restart costs nothing but an in flight game.
 * Everything the client needs to persist, it persists locally.
 */
export class RoomRegistry {
  private readonly rooms = new Map<string, Room>();
  private readonly lastActivity = new Map<string, number>();
  private sweeper: NodeJS.Timeout | null = null;

  create(settings: RoomSettings, listeners: RoomListeners): Room {
    const code = this.allocateCode();
    const room = new Room(code, settings, listeners);
    this.rooms.set(code, room);
    this.touch(code);
    return room;
  }

  get(code: string): Room | undefined {
    return this.rooms.get(code.toUpperCase());
  }

  touch(code: string): void {
    this.lastActivity.set(code.toUpperCase(), Date.now());
  }

  get size(): number {
    return this.rooms.size;
  }

  /** Codes are short, so retry until an unused one turns up. */
  private allocateCode(): string {
    for (let attempt = 0; attempt < 64; attempt += 1) {
      const random = createRandom(`${Date.now()}-${attempt}-${Math.random()}`);
      const code = generateRoomCode(random);
      if (!this.rooms.has(code)) return code;
    }
    throw new Error("Could not allocate a free room code");
  }

  startSweeper(): void {
    if (this.sweeper) return;
    this.sweeper = setInterval(() => this.sweep(), config.sweepIntervalMs);
    this.sweeper.unref?.();
  }

  stopSweeper(): void {
    if (!this.sweeper) return;
    clearInterval(this.sweeper);
    this.sweeper = null;
  }

  /** Drops seats past their reconnect window, then rooms nobody came back to. */
  sweep(now = Date.now()): void {
    for (const [code, room] of this.rooms) {
      room.pruneStaleSeats(now);

      if (!room.isEmpty) {
        this.touch(code);
        continue;
      }

      const idleSince = this.lastActivity.get(code) ?? room.createdAt;
      if (now - idleSince > config.emptyRoomTtlMs) {
        room.dispose();
        this.rooms.delete(code);
        this.lastActivity.delete(code);
      }
    }
  }

  disposeAll(): void {
    this.stopSweeper();
    for (const room of this.rooms.values()) room.dispose();
    this.rooms.clear();
    this.lastActivity.clear();
  }
}

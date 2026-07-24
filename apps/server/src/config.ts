function intFromEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

import { DEFAULT_SERVER_PORT } from "@meridian/shared";

export const config = {
  port: intFromEnv("PORT", DEFAULT_SERVER_PORT),
  host: process.env.HOST ?? "0.0.0.0",

  /** Origins allowed to open a socket. `*` in development only. */
  corsOrigins: (process.env.CORS_ORIGIN ?? "http://localhost:5173")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),

  /** A room with nobody connected is collected after this long. */
  emptyRoomTtlMs: intFromEnv("EMPTY_ROOM_TTL_MS", 5 * 60_000),

  /** A disconnected player keeps their seat this long before being dropped. */
  reconnectGraceMs: intFromEnv("RECONNECT_GRACE_MS", 60_000),

  /** Upper bound on messages a single socket may send per second. */
  messagesPerSecond: intFromEnv("MESSAGES_PER_SECOND", 25),

  /** How often the room registry sweeps for dead rooms. */
  sweepIntervalMs: 30_000,

  /** Grace added to every round deadline to absorb network latency. */
  deadlineGraceMs: 1_500,
} as const;

export const isProduction = process.env.NODE_ENV === "production";

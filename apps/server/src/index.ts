import cors from "@fastify/cors";
import websocket from "@fastify/websocket";
import Fastify from "fastify";
import { z } from "zod";

import { dailySeed, utcDateKey } from "@meridian/shared";

import { config, isProduction } from "./config.js";
import { DailyBoard, type DailySubmission } from "./daily/DailyBoard.js";
import { Gateway } from "./ws/gateway.js";

const dateKeySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected an ISO date such as 2026-07-23");

/**
 * Annotated with the type it must produce rather than leaning on inference.
 *
 * Zod's inferred shape is sensitive to how its own types resolve, and a install
 * that resolves them differently can quietly widen every field to optional.
 * Naming the output type here means the schema and `DailySubmission` are checked
 * against each other, and a mismatch is an error in this file rather than a
 * confusing one at the call site.
 */
const submissionSchema: z.ZodType<DailySubmission> = z.object({
  dateKey: dateKeySchema,
  name: z.string().min(1).max(20),
  score: z.number().min(0).max(25_000),
  totalDistanceKm: z.number().min(0),
  durationMs: z.number().min(0),
});

async function main(): Promise<void> {
  const app = Fastify({
    logger: isProduction
      ? true
      : { transport: { target: "pino-pretty", options: { colorize: true } } },
  });

  const gateway = new Gateway();
  const daily = new DailyBoard();

  await app.register(cors, {
    origin: config.corsOrigins.includes("*") ? true : config.corsOrigins,
  });
  await app.register(websocket, {
    options: { maxPayload: 256 * 1024 },
  });

  app.get("/api/health", async () => ({
    status: "ok",
    uptimeSeconds: Math.round(process.uptime()),
    ...gateway.stats,
  }));

  /** The seed everyone's daily challenge is generated from. */
  app.get("/api/daily", async (request) => {
    const query = z.object({ date: dateKeySchema.optional() }).safeParse(request.query);
    const dateKey = query.success && query.data.date ? query.data.date : utcDateKey();

    return {
      dateKey,
      seed: dailySeed(dateKey),
      ...daily.summary(dateKey),
    };
  });

  app.get("/api/daily/leaderboard", async (request) => {
    const query = z
      .object({
        date: dateKeySchema.optional(),
        limit: z.coerce.number().int().min(1).max(100).optional(),
      })
      .safeParse(request.query);

    const dateKey = query.success && query.data.date ? query.data.date : utcDateKey();
    const limit = query.success ? query.data.limit ?? 25 : 25;

    return { dateKey, entries: daily.top(dateKey, limit), ...daily.summary(dateKey) };
  });

  app.post("/api/daily/leaderboard", async (request, reply) => {
    const parsed = submissionSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({ error: "Invalid submission." });
    }

    const standing = daily.submit(parsed.data);
    return { standing, ...daily.summary(parsed.data.dateKey) };
  });

  app.get("/ws", { websocket: true }, (socket) => {
    gateway.handleConnection(socket);
  });

  const heartbeat = gateway.startHeartbeat();

  const shutdown = async (signal: string): Promise<void> => {
    app.log.info({ signal }, "shutting down");
    clearInterval(heartbeat);
    gateway.dispose();
    await app.close();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));

  await app.listen({ port: config.port, host: config.host });
  app.log.info(`Meridian server listening on ${config.host}:${config.port}`);
}

main().catch((error: unknown) => {
  console.error("[server] failed to start", error);
  process.exit(1);
});

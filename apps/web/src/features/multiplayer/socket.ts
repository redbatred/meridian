import {
  DEFAULT_SERVER_PORT,
  serverMessageSchema,
  type ClientMessage,
  type ServerMessage,
} from "@meridian/shared";

/**
 * `unreachable` means we have never once connected and have stopped expecting
 * to: almost always a deployment where the game server was never started, or
 * where the web app does not know its address. It is kept distinct from
 * `reconnecting`, which is a working server we have temporarily lost, because
 * the two need very different things said to the player.
 */
export type SocketStatus =
  | "closed"
  | "connecting"
  | "open"
  | "reconnecting"
  | "unreachable";

export interface SocketListeners {
  onMessage(message: ServerMessage): void;
  onStatus(status: SocketStatus): void;
}

/** Backoff schedule for reconnects, in milliseconds. */
const RETRY_DELAYS = [500, 1_000, 2_000, 4_000, 8_000, 15_000];

const HEARTBEAT_INTERVAL_MS = 25_000;

/**
 * How long to keep trying a server we have never reached before saying so.
 *
 * Measured in time rather than attempts on purpose. Free hosting tiers put an
 * idle service to sleep and take the better part of a minute to wake it, so a
 * couple of quick failures mean nothing. Ninety seconds is comfortably past
 * that wake-up while still short enough that a genuinely absent server is
 * reported rather than left spinning.
 */
const UNREACHABLE_AFTER_MS = 90_000;

export function socketUrl(): string {
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";

  const configured = import.meta.env.VITE_SERVER_URL?.trim();
  if (configured) {
    return `${configured.replace(/^http/, "ws").replace(/\/$/, "")}/ws`;
  }

  // In development the game server runs on its own port and the browser talks
  // to it directly. Vite's proxy is not used for the socket: it hangs up on
  // forwarded upgrades ("ws proxy error: socket hang up"), which leaves
  // multiplayer stuck connecting with nothing visible to explain why. Set
  // VITE_SERVER_URL if the server moved off its default port.
  if (import.meta.env.DEV) {
    return `${protocol}//${window.location.hostname}:${DEFAULT_SERVER_PORT}/ws`;
  }

  // In production the app and the server sit behind one origin.
  return `${protocol}//${window.location.host}/ws`;
}

/**
 * The connection to the multiplayer server.
 *
 * Reconnects on its own with backoff, and every inbound frame is validated
 * against the shared schema before it reaches the store. A malformed message
 * is dropped rather than being allowed to corrupt room state, which matters
 * because that state drives what players see mid game.
 */
export class GameSocket {
  private socket: WebSocket | null = null;
  private listeners: SocketListeners;
  private attempt = 0;
  private retryTimer: number | null = null;
  private heartbeatTimer: number | null = null;
  private closedByUs = false;
  /** Whether a connection has ever succeeded, which separates "lost" from "absent". */
  private everConnected = false;
  /** When we first started trying, used to time out a server that never wakes. */
  private firstAttemptAt = 0;

  /** Queued while the socket is still opening. */
  private outbox: ClientMessage[] = [];

  constructor(listeners: SocketListeners) {
    this.listeners = listeners;
  }

  connect(): void {
    if (this.socket && this.socket.readyState <= WebSocket.OPEN) return;

    this.closedByUs = false;
    if (this.firstAttemptAt === 0) this.firstAttemptAt = Date.now();
    this.listeners.onStatus(this.attempt === 0 ? "connecting" : "reconnecting");

    const socket = new WebSocket(socketUrl());
    this.socket = socket;

    socket.addEventListener("open", () => {
      this.attempt = 0;
      this.everConnected = true;
      this.listeners.onStatus("open");
      this.startHeartbeat();

      const queued = this.outbox;
      this.outbox = [];
      for (const message of queued) this.send(message);
    });

    socket.addEventListener("message", (event) => {
      let parsed: unknown;
      try {
        parsed = JSON.parse(String(event.data));
      } catch {
        return;
      }

      const result = serverMessageSchema.safeParse(parsed);
      if (!result.success) return;

      this.listeners.onMessage(result.data);
    });

    socket.addEventListener("close", () => {
      this.stopHeartbeat();
      this.socket = null;

      if (this.closedByUs) {
        this.listeners.onStatus("closed");
        return;
      }
      this.scheduleRetry();
    });

    socket.addEventListener("error", () => {
      // The close handler does the actual recovery; this only stops the error
      // from surfacing as an unhandled event.
    });
  }

  send(message: ClientMessage): void {
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(message));
      return;
    }

    // Not open yet. Hold the message rather than dropping it, so an action
    // taken during a reconnect is not silently lost.
    this.outbox.push(message);
    this.connect();
  }

  close(): void {
    this.closedByUs = true;
    this.clearRetry();
    this.stopHeartbeat();
    this.outbox = [];
    this.socket?.close();
    this.socket = null;
    this.listeners.onStatus("closed");
  }

  private scheduleRetry(): void {
    this.clearRetry();

    const delay = RETRY_DELAYS[Math.min(this.attempt, RETRY_DELAYS.length - 1)] ?? 15_000;
    this.attempt += 1;

    // Keep retrying either way, quietly, in case the server is only just coming
    // up. What changes is what the player is told while that happens.
    const givenUp =
      !this.everConnected && Date.now() - this.firstAttemptAt > UNREACHABLE_AFTER_MS;
    this.listeners.onStatus(givenUp ? "unreachable" : "reconnecting");

    this.retryTimer = window.setTimeout(() => this.connect(), delay);
  }

  private clearRetry(): void {
    if (this.retryTimer !== null) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.heartbeatTimer = window.setInterval(() => {
      this.send({ type: "heartbeat" });
    }, HEARTBEAT_INTERVAL_MS);
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer !== null) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }
}

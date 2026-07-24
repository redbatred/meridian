import {
  DEFAULT_SERVER_PORT,
  serverMessageSchema,
  type ClientMessage,
  type ServerMessage,
} from "@meridian/shared";

export type SocketStatus = "closed" | "connecting" | "open" | "reconnecting";

export interface SocketListeners {
  onMessage(message: ServerMessage): void;
  onStatus(status: SocketStatus): void;
}

/** Backoff schedule for reconnects, in milliseconds. */
const RETRY_DELAYS = [500, 1_000, 2_000, 4_000, 8_000, 15_000];

const HEARTBEAT_INTERVAL_MS = 25_000;

function socketUrl(): string {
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

  /** Queued while the socket is still opening. */
  private outbox: ClientMessage[] = [];

  constructor(listeners: SocketListeners) {
    this.listeners = listeners;
  }

  connect(): void {
    if (this.socket && this.socket.readyState <= WebSocket.OPEN) return;

    this.closedByUs = false;
    this.listeners.onStatus(this.attempt === 0 ? "connecting" : "reconnecting");

    const socket = new WebSocket(socketUrl());
    this.socket = socket;

    socket.addEventListener("open", () => {
      this.attempt = 0;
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
    this.listeners.onStatus("reconnecting");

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

import {
  formatPoints,
  STARTING_HEALTH,
  type MultiplayerRoundResult,
  type PublicPlayer,
  type RoomMode,
} from "@meridian/shared";
import clsx from "clsx";

import { Data, Icon, Meter, PlayerMark } from "~/components";

import styles from "./Scoreboard.module.css";

export interface ScoreboardProps {
  players: readonly PublicPlayer[];
  mode: RoomMode;
  selfId: string | null;
  /** Shown while a round is live, so everyone can see who is still thinking. */
  showGuessState?: boolean;
  /** Health lost this round, keyed by player, shown on the results plate. */
  results?: readonly MultiplayerRoundResult[];
}

/**
 * Who is winning.
 *
 * The same board serves the lobby, the live round and the results plate. What
 * changes is which columns carry information: points in party, health in duel
 * and royale, and a lock-in tick only while a round is running.
 */
export function Scoreboard({
  players,
  mode,
  selfId,
  showGuessState = false,
  results,
}: ScoreboardProps) {
  const maxHealth = mode === "duel" ? STARTING_HEALTH : 15_000;

  return (
    <ol className={styles.board}>
      {players.map((player, index) => {
        const result = results?.find((entry) => entry.playerId === player.id);
        const isSelf = player.id === selfId;

        return (
          <li
            key={player.id}
            className={clsx(
              styles.row,
              isSelf && styles.self,
              player.status === "eliminated" && styles.eliminated,
              !player.connected && styles.disconnected,
            )}
          >
            <span className={styles.rank}>{String(index + 1).padStart(2, "0")}</span>

            <span className={styles.identity}>
              <PlayerMark mark={player.mark} self={isSelf} muted={player.status === "eliminated"} />
              <span className={styles.name}>{player.name}</span>

              <span className={styles.tags}>
                {player.isHost ? <Icon name="crown" size={12} title="Host" /> : null}
                {player.connected ? null : <Icon name="link" size={12} title="Disconnected" />}
              </span>
            </span>

            <span className={styles.reading}>
              {result?.healthDelta ? (
                <span className={styles.delta}>{formatPoints(result.healthDelta)}</span>
              ) : null}

              {mode === "party" || player.health === null ? (
                <Data size="sm" tone={isSelf ? "brass" : "default"}>
                  {formatPoints(player.totalScore)}
                </Data>
              ) : (
                <>
                  <Meter
                    className={styles.health}
                    value={player.health / maxHealth}
                    tone={player.health / maxHealth > 0.35 ? "brass" : "far"}
                    ariaLabel={`${player.name} health`}
                  />
                  <Data size="sm" tone={isSelf ? "brass" : "default"}>
                    {formatPoints(player.health)}
                  </Data>
                </>
              )}

              {showGuessState ? (
                player.hasGuessed ? (
                  <Icon name="check" size={14} className={styles.guessed} title="Locked in" />
                ) : (
                  <Icon name="timer" size={14} className={styles.pending} title="Still guessing" />
                )
              ) : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

import {
  formatPoints,
  STARTING_HEALTH,
  type MultiplayerRoundResult,
  type PublicPlayer,
} from "@meridian/shared";
import clsx from "clsx";

import { Data, Label, PlayerMark } from "~/components";

import styles from "./DuelBars.module.css";

export interface DuelBarsProps {
  players: readonly PublicPlayer[];
  selfId: string | null;
  /** Results for the round that just ended, used to show the damage dealt. */
  results?: readonly MultiplayerRoundResult[];
}

/**
 * The health readout for a duel.
 *
 * A duel is not decided by a round count. Each round the two scores are
 * compared and whoever scored lower takes the difference off their health;
 * the match ends when someone reaches zero. That makes health the only number
 * worth watching, so it gets the top of the screen rather than a line in a
 * scoreboard.
 */
export function DuelBars({ players, selfId, results }: DuelBarsProps) {
  // Put the local player on the left, so your own bar is always where you look.
  const ordered = [...players].sort((a, b) => {
    if (a.id === selfId) return -1;
    if (b.id === selfId) return 1;
    return 0;
  });

  const [left, right] = ordered;
  if (!left || !right) return null;

  return (
    <div className={styles.bars}>
      <DuelSide player={left} selfId={selfId} results={results} />

      <div className={styles.middle}>
        <span className={styles.versus}>vs</span>
        <Label>Health</Label>
      </div>

      <DuelSide player={right} selfId={selfId} results={results} mirrored />
    </div>
  );
}

function DuelSide({
  player,
  selfId,
  results,
  mirrored = false,
}: {
  player: PublicPlayer;
  selfId: string | null;
  results?: readonly MultiplayerRoundResult[];
  mirrored?: boolean;
}) {
  const health = player.health ?? STARTING_HEALTH;
  const share = Math.max(0, Math.min(1, health / STARTING_HEALTH));
  const isSelf = player.id === selfId;

  const damage = results?.find((entry) => entry.playerId === player.id)?.healthDelta ?? 0;

  return (
    <div
      className={clsx(
        styles.side,
        mirrored && styles.right,
        isSelf && styles.self,
        player.status === "eliminated" && styles.eliminated,
      )}
    >
      <div className={styles.head}>
        <PlayerMark mark={player.mark} self={isSelf} muted={player.status === "eliminated"} />
        <span className={styles.name}>{player.name}</span>

        <span className={styles.reading}>
          <Data size="sm" tone={share > 0.35 ? "brass" : "far"}>
            {formatPoints(health)}
          </Data>
          {damage < 0 ? (
            <span key={`${player.id}-${health}`} className={styles.damage}>
              {formatPoints(damage)}
            </span>
          ) : null}
        </span>
      </div>

      <div
        className={styles.track}
        role="meter"
        aria-valuenow={Math.round(health)}
        aria-valuemin={0}
        aria-valuemax={STARTING_HEALTH}
        aria-label={`${player.name} health`}
      >
        <div
          className={clsx(styles.fill, share <= 0.35 && styles.low)}
          style={{ width: `${share * 100}%` }}
        />
      </div>
    </div>
  );
}

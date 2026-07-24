import {
  formatDuration,
  GAME_MAPS,
  MAP_GROUP_LABELS,
  MAP_GROUP_ORDER,
  MOVEMENT_PRESETS,
  movementPresetId,
  ROUND_OPTIONS,
  TIME_OPTIONS,
  type GameMap,
  type GameSettings,
  type PanoramaSource,
} from "@meridian/shared";
import { useMemo } from "react";

import { Data, Icon, Label, SegmentedControl, type SegmentedOption } from "~/components";
import {
  isSourceAvailable,
  SOURCE_DESCRIPTIONS,
  SOURCE_LABELS,
  SOURCE_ORDER,
} from "~/features/panorama/providers";

import styles from "./GameSetupPanel.module.css";

export interface GameSetupPanelProps {
  settings: GameSettings;
  onChange: (settings: GameSettings) => void;
  /** Hides controls a mode does not use. */
  showRounds?: boolean;
  showTimer?: boolean;
  disabled?: boolean;
}

/**
 * The one place a game is configured.
 *
 * Shared by the solo setup dialog and the multiplayer lobby, so a party host
 * sets up a game with exactly the same controls a solo player does and there is
 * only one implementation to keep correct.
 */
export function GameSetupPanel({
  settings,
  onChange,
  showRounds = true,
  showTimer = true,
  disabled = false,
}: GameSetupPanelProps) {
  const grouped = useMemo(() => groupMaps(GAME_MAPS), []);
  const selectedMap = GAME_MAPS.find((map) => map.id === settings.mapId);

  const sourceOptions: SegmentedOption<PanoramaSource>[] = SOURCE_ORDER.map((source) => ({
    value: source,
    label: SOURCE_LABELS[source],
    disabled: !isSourceAvailable(source),
    title: SOURCE_DESCRIPTIONS[source],
  }));

  return (
    <div className={styles.panel}>
      <section className={styles.section}>
        <Label rule>Map</Label>

        <div className={styles.maps}>
          {MAP_GROUP_ORDER.map((group) => {
            const maps = grouped[group];
            if (!maps || maps.length === 0) return null;

            return (
              <div key={group} className={styles.mapGroup}>
                <Data size="xs" tone="dim" className={styles.mapGroupLabel}>
                  {MAP_GROUP_LABELS[group]}
                </Data>
                <div className={styles.mapList}>
                  {maps.map((map) => (
                    <button
                      key={map.id}
                      type="button"
                      disabled={disabled}
                      aria-pressed={map.id === settings.mapId}
                      onClick={() => onChange({ ...settings, mapId: map.id })}
                      className={styles.mapChip}
                      data-selected={map.id === settings.mapId}
                      title={map.description}
                    >
                      {map.name}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {selectedMap ? (
          <p className={styles.mapDescription}>
            {selectedMap.description}{" "}
            <span className={styles.difficulty}>
              Difficulty: {DIFFICULTY_LABELS[selectedMap.difficulty]}
            </span>
          </p>
        ) : null}
      </section>

      {showRounds ? (
        <section className={styles.section}>
          <Label rule>Rounds</Label>
          <SegmentedControl
            label="Number of rounds"
            value={settings.rounds}
            onChange={(rounds) => onChange({ ...settings, rounds })}
            options={ROUND_OPTIONS.map((count) => ({
              value: count,
              label: String(count),
              disabled,
            }))}
          />
        </section>
      ) : null}

      {showTimer ? (
        <section className={styles.section}>
          <Label rule>Time per round</Label>
          <SegmentedControl
            label="Time limit per round"
            wrap
            value={settings.roundTimeSeconds ?? 0}
            onChange={(value) =>
              onChange({ ...settings, roundTimeSeconds: value === 0 ? null : value })
            }
            options={TIME_OPTIONS.map((seconds) => ({
              value: seconds ?? 0,
              label: seconds === null ? "None" : formatDuration(seconds),
              disabled,
            }))}
          />
        </section>
      ) : null}

      <section className={styles.section}>
        <Label rule>Movement</Label>
        <SegmentedControl
          label="Movement restrictions"
          value={movementPresetId(settings.movement)}
          onChange={(id) => {
            const preset = MOVEMENT_PRESETS.find((candidate) => candidate.id === id);
            if (preset) onChange({ ...settings, movement: preset.rules });
          }}
          options={MOVEMENT_PRESETS.map((preset) => ({
            value: preset.id,
            label: preset.shorthand,
            title: preset.name,
            disabled,
          }))}
        />
        <div className={styles.movementLegend}>
          <span className={styles.legendItem} data-on={settings.movement.canMove}>
            <Icon name="move" size={13} />
            Move
          </span>
          <span className={styles.legendItem} data-on={settings.movement.canPan}>
            <Icon name="eye" size={13} />
            Pan
          </span>
          <span className={styles.legendItem} data-on={settings.movement.canZoom}>
            <Icon name="zoom" size={13} />
            Zoom
          </span>
        </div>
      </section>

      <section className={styles.section}>
        <Label rule>Imagery</Label>
        <SegmentedControl
          label="Imagery source"
          value={settings.source}
          onChange={(source) => onChange({ ...settings, source })}
          options={sourceOptions}
        />
        <p className={styles.mapDescription}>{SOURCE_DESCRIPTIONS[settings.source]}</p>
      </section>
    </div>
  );
}

const DIFFICULTY_LABELS: Record<GameMap["difficulty"], string> = {
  gentle: "gentle",
  balanced: "balanced",
  punishing: "punishing",
};

function groupMaps(maps: readonly GameMap[]): Partial<Record<GameMap["group"], GameMap[]>> {
  const grouped: Partial<Record<GameMap["group"], GameMap[]>> = {};
  for (const map of maps) {
    (grouped[map.group] ??= []).push(map);
  }
  return grouped;
}

import {
  countryName,
  findMap,
  formatDistance,
  formatDuration,
  formatPoints,
  getMode,
  MODES,
} from "@meridian/shared";
import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import {
  Button,
  Data,
  Dialog,
  Display,
  Graticule,
  Icon,
  Label,
  Meter,
  Panel,
  PanelHeader,
  Prose,
  SegmentedControl,
  Stat,
  Switch,
} from "~/components";
import { selectCareer, useProfileStore } from "~/features/profile/profileStore";

import styles from "./StatsScreen.module.css";

/**
 * A player's record.
 *
 * The interesting number is not the total but which countries keep catching
 * them out, so the country breakdown is given as much room as the headline
 * figures and is sorted by how often a place has been misread.
 */
export function StatsScreen() {
  const navigate = useNavigate();
  const records = useProfileStore((state) => state.records);
  const history = useProfileStore((state) => state.history);
  const countryStats = useProfileStore((state) => state.countryStats);
  const bestStreak = useProfileStore((state) => state.bestStreak);
  const preferences = useProfileStore((state) => state.preferences);
  const setPreferences = useProfileStore((state) => state.setPreferences);
  const clearHistory = useProfileStore((state) => state.clearHistory);
  const career = useProfileStore(selectCareer);

  const [confirmingClear, setConfirmingClear] = useState(false);

  const countries = useMemo(
    () =>
      Object.entries(countryStats)
        .filter(([, entry]) => entry.seen >= 2)
        .map(([code, entry]) => ({
          code,
          name: countryName(code),
          rate: entry.correct / entry.seen,
          seen: entry.seen,
        }))
        .sort((a, b) => a.rate - b.rate || b.seen - a.seen)
        .slice(0, 12),
    [countryStats],
  );

  const playedModes = MODES.filter((mode) => records[mode.id]);

  return (
    <div className={styles.screen}>
      <Graticule />

      <div className={styles.content}>
        <header className={styles.masthead}>
          <Link to="/" className={styles.back}>
            <Icon name="chevron-left" size={14} />
            Modes
          </Link>
          <Data size="xs" tone="dim">
            Stored in this browser only
          </Data>
        </header>

        <div>
          <Label rule>Your record</Label>
          <Display size="lg" as="h1" style={{ marginTop: "var(--space-3)" }}>
            {career.games === 0 ? "Nothing logged yet" : `${career.games} games in`}
          </Display>
        </div>

        <div className={styles.career}>
          <Stat className={styles.careerStat} label="Games" value={career.games} />
          <Stat className={styles.careerStat} label="Rounds" value={career.rounds} />
          <Stat
            className={styles.careerStat}
            label="Best game"
            value={formatPoints(career.bestScore)}
            tone="brass"
          />
          <Stat
            className={styles.careerStat}
            label="Average round"
            value={formatPoints(career.averageScore)}
          />
          <Stat
            className={styles.careerStat}
            label="Bullseyes"
            value={career.bullseyes}
            tone={career.bullseyes > 0 ? "near" : "dim"}
          />
          <Stat
            className={styles.careerStat}
            label="Best streak"
            value={bestStreak}
            tone={bestStreak > 0 ? "brass" : "dim"}
          />
        </div>

        <div className={styles.columns}>
          <Panel>
            <PanelHeader title="By mode" aside={`${playedModes.length} played`} />
            {playedModes.length === 0 ? (
              <p className={styles.empty}>Play a game and it will show up here.</p>
            ) : (
              playedModes.map((mode) => {
                const record = records[mode.id];
                if (!record) return null;

                return (
                  <div key={mode.id} className={styles.row}>
                    <span className={styles.rowLabel}>
                      <span className={styles.rowName}>{mode.name}</span>
                      <span className={styles.rowMeta}>
                        {record.gamesPlayed} games · {record.roundsPlayed} rounds
                      </span>
                    </span>
                    <Data size="sm" tone="brass" className={styles.rowValue}>
                      {formatPoints(record.bestScore)}
                    </Data>
                  </div>
                );
              })
            )}
          </Panel>

          <Panel>
            <PanelHeader title="Hardest countries" aside="Lowest recognition first" />
            {countries.length === 0 ? (
              <p className={styles.empty}>
                Once a country has come up twice it starts appearing here.
              </p>
            ) : (
              countries.map((country) => (
                <div key={country.code} className={styles.countryRow}>
                  <span className={styles.rowLabel}>
                    <span className={styles.rowName}>{country.name}</span>
                    <span className={styles.rowMeta}>seen {country.seen} times</span>
                  </span>
                  <Meter
                    value={country.rate}
                    tone={country.rate > 0.6 ? "near" : country.rate > 0.3 ? "brass" : "far"}
                    ariaLabel={`${country.name} recognition rate`}
                  />
                  <Data size="xs" tone="dim">
                    {Math.round(country.rate * 100)}%
                  </Data>
                </div>
              ))
            )}
          </Panel>
        </div>

        <Panel>
          <PanelHeader title="Recent games" aside={`${history.length} logged`} />
          {history.length === 0 ? (
            <p className={styles.empty}>Nothing yet.</p>
          ) : (
            history.slice(0, 12).map((entry) => (
              <div key={entry.id} className={styles.row}>
                <span className={styles.rowLabel}>
                  <span className={styles.rowName}>
                    {getMode(entry.mode).name} · {findMap(entry.mapId).name}
                  </span>
                  <span className={styles.rowMeta}>
                    {entry.rounds} rounds ·{" "}
                    {Number.isFinite(entry.totalDistanceKm)
                      ? formatDistance(entry.totalDistanceKm, preferences.units)
                      : "unknown"}{" "}
                    total · {formatDuration(entry.durationMs / 1000)}
                  </span>
                </span>
                <Data size="sm" tone="brass" className={styles.rowValue}>
                  {formatPoints(entry.score)}
                </Data>
              </div>
            ))
          )}
        </Panel>

        <Panel>
          <PanelHeader title="Preferences" />
          <div className={styles.preferences}>
            <div>
              <Label>Units</Label>
              <SegmentedControl
                label="Distance units"
                className="stat-units"
                value={preferences.units}
                onChange={(units) => setPreferences({ units })}
                options={[
                  { value: "metric" as const, label: "Kilometres" },
                  { value: "imperial" as const, label: "Miles" },
                ]}
              />
            </div>

            <Switch
              checked={preferences.pinnedMap}
              onChange={(pinnedMap) => setPreferences({ pinnedMap })}
              label="Keep the guess map open"
              description="Stops the map collapsing when the pointer leaves it."
              icon={<Icon name="pin" size={14} />}
            />

            <Switch
              checked={preferences.showCoordinates}
              onChange={(showCoordinates) => setPreferences({ showCoordinates })}
              label="Show coordinates during play"
              description="Reveals where you are standing. This makes the game trivial."
              icon={<Icon name="target" size={14} />}
            />
          </div>
        </Panel>

        <div className={styles.footer}>
          <Button variant="secondary" onClick={() => setConfirmingClear(true)}>
            Clear my record
          </Button>
          <Button variant="ghost" onClick={() => navigate("/setup")}>
            Imagery setup
          </Button>
        </div>
      </div>

      <Dialog
        open={confirmingClear}
        onClose={() => setConfirmingClear(false)}
        title="Clear your record"
        description="Every game, streak and country statistic stored in this browser."
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmingClear(false)}>
              Keep it
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                clearHistory();
                setConfirmingClear(false);
              }}
            >
              Clear everything
            </Button>
          </>
        }
      >
        <Prose>
          This cannot be undone. Your preferences are kept; only the record of what you have played
          is removed.
        </Prose>
      </Dialog>
    </div>
  );
}

import { COUNTRY_OPTIONS, findMap, type LatLng } from "@meridian/shared";
import { useMemo, useState } from "react";

import { Button, Icon, TextInput } from "~/components";
import { GuessMap } from "~/features/guess-map/GuessMap";
import type { MapMarker } from "~/features/guess-map/types";

import styles from "./GuessPanel.module.css";

export interface GuessPanelProps {
  mapId: string;
  guess: LatLng | null;
  onPick: (position: LatLng) => void;
  onSubmit: () => void;
  /** Keeps the map open instead of expanding on hover. */
  pinned: boolean;
  onPinnedChange: (pinned: boolean) => void;
  disabled?: boolean;
}

/**
 * Where a round is answered.
 *
 * Collapsed it is a small chart in the corner, so the panorama keeps the
 * screen. Hovering opens it; pinning keeps it open for players who would rather
 * not rely on hover at all, which also makes it usable by touch and keyboard.
 */
export function GuessPanel({
  mapId,
  guess,
  onPick,
  onSubmit,
  pinned,
  onPinnedChange,
  disabled = false,
}: GuessPanelProps) {
  const [hovered, setHovered] = useState(false);
  const open = pinned || hovered;

  const markers = useMemo<MapMarker[]>(
    () => (guess ? [{ position: guess, kind: "guess" as const }] : []),
    [guess],
  );

  const bounds = useMemo(() => findMap(mapId).bounds, [mapId]);

  return (
    <div
      className={styles.panel}
      data-open={open}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocusCapture={() => setHovered(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node)) setHovered(false);
      }}
    >
      <div className={styles.mapFrame}>
        <GuessMap
          className={styles.map}
          onPick={onPick}
          markers={markers}
          fitBounds={bounds}
          readonly={disabled}
        />
        <span className={`${styles.corner} ${styles.cornerTL}`} aria-hidden="true" />
        <span className={`${styles.corner} ${styles.cornerTR}`} aria-hidden="true" />
        <span className={`${styles.corner} ${styles.cornerBL}`} aria-hidden="true" />
        <span className={`${styles.corner} ${styles.cornerBR}`} aria-hidden="true" />
      </div>

      <div className={styles.bar}>
        <div className={styles.tools}>
          <button
            type="button"
            className={styles.tool}
            data-active={pinned}
            onClick={() => onPinnedChange(!pinned)}
            title={pinned ? "Let the map collapse again" : "Keep the map open"}
            aria-label={pinned ? "Unpin the map" : "Pin the map open"}
            aria-pressed={pinned}
          >
            <Icon name={pinned ? "lock" : "pin"} size={15} />
          </button>
        </div>

        <Button
          variant="primary"
          block
          className={styles.action}
          disabled={disabled || !guess}
          onClick={onSubmit}
          hint="Space"
        >
          {guess ? "Lock in guess" : "Drop a pin"}
        </Button>
      </div>
    </div>
  );
}

export interface CountryPickerProps {
  selected: string | null;
  onSelect: (code: string) => void;
  onSubmit: () => void;
  disabled?: boolean;
}

/**
 * Streak mode's answer control.
 *
 * A country name is the whole answer there, so a map would be the wrong tool.
 * The filter is a plain substring match, which is what people actually type.
 */
export function CountryPicker({ selected, onSelect, onSubmit, disabled = false }: CountryPickerProps) {
  const [query, setQuery] = useState("");

  const matches = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return COUNTRY_OPTIONS;
    return COUNTRY_OPTIONS.filter((country) => country.name.toLowerCase().includes(needle));
  }, [query]);

  return (
    <div className={styles.panel} data-open="true">
      <div className={styles.countryPicker}>
        <TextInput
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search countries"
          aria-label="Search countries"
          disabled={disabled}
        />

        <div className={styles.countryList}>
          {matches.length === 0 ? (
            <p className={styles.countryEmpty}>No country matches that.</p>
          ) : (
            matches.map((country) => (
              <button
                key={country.code}
                type="button"
                disabled={disabled}
                data-selected={country.code === selected}
                className={styles.countryOption}
                onClick={() => onSelect(country.code)}
              >
                <span>{country.name}</span>
                {country.code === selected ? <Icon name="check" size={14} /> : null}
              </button>
            ))
          )}
        </div>
      </div>

      <div className={styles.bar}>
        <Button
          variant="primary"
          block
          disabled={disabled || !selected}
          onClick={onSubmit}
          hint="Space"
        >
          {selected ? "Lock in country" : "Pick a country"}
        </Button>
      </div>
    </div>
  );
}

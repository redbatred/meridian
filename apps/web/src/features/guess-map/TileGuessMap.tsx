import { greatCirclePath } from "@meridian/shared";
import L from "leaflet";
import { useEffect, useRef, useState } from "react";

import { MAP_COLORS } from "./mapTheme";
import type { GuessMapProps, MapMarker } from "./types";

import "leaflet/dist/leaflet.css";
import styles from "./TileGuessMap.module.css";

/**
 * The real guess map: roads, towns, coastlines and place names.
 *
 * Tiles come from the OpenStreetMap Foundation's standard tile server. It needs
 * no API key and no account, and its usage policy allows light use like this
 * as long as the map credits OpenStreetMap, the browser sends its normal
 * Referer, and the client does not bulk download or prefetch. A CSS filter in
 * the stylesheet mutes its colours toward the paper palette the rest of the
 * interface uses.
 *
 * Raster tiles on Leaflet rather than vector tiles on WebGL, deliberately. The
 * panorama already holds a WebGL context, and asking the browser for a second
 * heavy one makes it drop the first: the panorama logs "Context Lost" and the
 * map renders blank. Leaflet paints into ordinary DOM and image elements, so
 * the two never compete for the GPU.
 */

const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

/**
 * Failed tiles, with none loaded yet, after which the server counts as
 * unreachable and the caller swaps in the offline map.
 */
const FAILURES_BEFORE_GIVING_UP = 4;

interface TileGuessMapProps extends GuessMapProps {
  /** Called once if the tile server cannot be reached at all. */
  onTilesUnavailable?: () => void;
}

export function TileGuessMap({
  onPick,
  markers = [],
  connections = [],
  fitBounds,
  readonly = false,
  className,
  onTilesUnavailable,
}: TileGuessMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerLayerRef = useRef<L.LayerGroup | null>(null);
  const lineLayerRef = useRef<L.LayerGroup | null>(null);
  const [ready, setReady] = useState(false);

  // Read through refs so a parent re-render never rebuilds the map.
  const pickRef = useRef(onPick);
  pickRef.current = onPick;
  const readonlyRef = useRef(readonly);
  readonlyRef.current = readonly;
  const unavailableRef = useRef(onTilesUnavailable);
  unavailableRef.current = onTilesUnavailable;

  /* ----------------------------------------------------------------- setup */

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const map = L.map(container, {
      center: [25, 0],
      zoom: 2,
      minZoom: 1,
      maxZoom: 18,
      zoomControl: true,
      attributionControl: true,
      // Panning east or west runs on for ever and comes back around, the way a
      // globe does, rather than stopping at the antimeridian.
      worldCopyJump: true,
      // The panorama is the thing to study; the map should not spin or tilt.
      rotate: false,
    } as L.MapOptions);

    const tiles = L.tileLayer(TILE_URL, {
      attribution: TILE_ATTRIBUTION,
      maxZoom: 19,
      // The tile policy asks for a Referer, so make sure one is always sent.
      referrerPolicy: "strict-origin-when-cross-origin",
      // Keep the vertical edges clean rather than repeating the poles.
      noWrap: false,
    }).addTo(map);

    // A blocked or unreachable tile server leaves a blank map that still takes
    // clicks. If nothing has loaded and tiles keep failing, hand over to the
    // offline map instead.
    let loaded = 0;
    let failed = 0;
    tiles.on("tileload", () => {
      loaded += 1;
    });
    tiles.on("tileerror", () => {
      failed += 1;
      if (loaded === 0 && failed === FAILURES_BEFORE_GIVING_UP) unavailableRef.current?.();
    });

    lineLayerRef.current = L.layerGroup().addTo(map);
    markerLayerRef.current = L.layerGroup().addTo(map);

    map.on("click", (event: L.LeafletMouseEvent) => {
      if (readonlyRef.current) return;
      pickRef.current?.({ lat: event.latlng.lat, lng: event.latlng.lng });
    });

    // The guess panel grows when opened or pinned; Leaflet sizes itself once.
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(container);

    mapRef.current = map;
    setReady(true);

    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      markerLayerRef.current = null;
      lineLayerRef.current = null;
      setReady(false);
    };
  }, []);

  /* --------------------------------------------------------------- markers */

  useEffect(() => {
    const layer = markerLayerRef.current;
    if (!layer || !ready) return;

    layer.clearLayers();
    for (const marker of markers) {
      L.marker([marker.position.lat, marker.position.lng], {
        icon: markerIcon(marker),
        interactive: false,
        keyboard: false,
        ...(marker.label ? { title: marker.label } : {}),
      }).addTo(layer);
    }
  }, [markers, ready]);

  /* ----------------------------------------------------------- connections */

  useEffect(() => {
    const layer = lineLayerRef.current;
    if (!layer || !ready) return;

    layer.clearLayers();
    for (const connection of connections) {
      // Sampled along the great circle so the line follows the real shortest
      // path rather than a straight run across the projection.
      const points = greatCirclePath(connection.from, connection.to, 64).map(
        (point) => [point.lat, point.lng] as [number, number],
      );

      // A pale halo underneath keeps the line readable over land and sea alike.
      L.polyline(points, {
        color: MAP_COLORS.halo,
        weight: 5,
        opacity: 0.9,
        interactive: false,
      }).addTo(layer);

      L.polyline(points, {
        color: connection.self ? MAP_COLORS.lineSelf : MAP_COLORS.line,
        weight: connection.self ? 2 : 1.5,
        dashArray: "6 5",
        interactive: false,
      }).addTo(layer);
    }
  }, [connections, ready]);

  /* --------------------------------------------------------------- framing */

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !fitBounds) return;

    // A span of a full 360 degrees is degenerate: west and east describe the
    // same meridian. Whole-world framing is set directly instead.
    if (fitBounds.east - fitBounds.west >= 359) {
      map.setView([25, 0], 2);
      return;
    }

    map.fitBounds(
      L.latLngBounds(
        [fitBounds.south, fitBounds.west],
        [fitBounds.north, fitBounds.east],
      ),
      { padding: [36, 36], maxZoom: 14, animate: true },
    );
  }, [fitBounds, ready]);

  return (
    <div
      ref={containerRef}
      className={`${styles.map} ${className ?? ""}`}
      data-readonly={readonly}
    />
  );
}

/**
 * The pin and target, built as HTML so they inherit the interface's palette
 * instead of arriving as Leaflet's default blue teardrop.
 */
function markerIcon(marker: MapMarker): L.DivIcon {
  if (marker.kind === "answer") {
    return L.divIcon({
      className: styles.icon!,
      iconSize: [32, 32],
      iconAnchor: [16, 16],
      html: `
        <svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true">
          <circle cx="16" cy="16" r="9" fill="none"
            stroke="${MAP_COLORS.halo}" stroke-width="4"/>
          <circle cx="16" cy="16" r="9" fill="none"
            stroke="${MAP_COLORS.answer}" stroke-width="2"/>
          <circle cx="16" cy="16" r="3.5" fill="${MAP_COLORS.answer}"/>
          <path d="M16 2v5M16 25v5M2 16h5M25 16h5"
            stroke="${MAP_COLORS.answer}" stroke-width="2" stroke-linecap="round"/>
        </svg>`,
    });
  }

  const colour = marker.self === false ? MAP_COLORS.guessOther : MAP_COLORS.guess;
  return L.divIcon({
    className: styles.icon!,
    iconSize: [26, 36],
    // Anchored at the tip of the stem, which is the point being marked.
    iconAnchor: [13, 35],
    html: `
      <svg viewBox="0 0 26 36" width="26" height="36" aria-hidden="true">
        <path d="M13 35 L13 20" stroke="${MAP_COLORS.halo}" stroke-width="5" stroke-linecap="round"/>
        <path d="M13 35 L13 20" stroke="${colour}" stroke-width="2.5" stroke-linecap="round"/>
        <circle cx="13" cy="13" r="7.5" fill="${colour}"
          stroke="${MAP_COLORS.halo}" stroke-width="2.5"/>
      </svg>`,
  });
}

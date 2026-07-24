import { greatCirclePath } from "@meridian/shared";
import { useEffect, useRef, useState } from "react";

import { BASE_MAP_OPTIONS, loadGoogleMaps } from "~/lib/googleMaps";

import { MAP_COLORS } from "./mapTheme";
import type { GuessMapProps, MapConnection, MapMarker } from "./types";

/**
 * The Google guess map.
 *
 * Markers are drawn as vector symbols rather than image pins so they inherit
 * the same brass and bone the rest of the interface uses. Nothing here uses a
 * default Google marker; a red teardrop would undo the whole palette.
 */
export function GoogleGuessMap({
  onPick,
  markers = [],
  connections = [],
  fitBounds,
  readonly = false,
  className,
}: GuessMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<google.maps.Map | null>(null);
  const markersRef = useRef<google.maps.Marker[]>([]);
  const linesRef = useRef<google.maps.Polyline[]>([]);
  const clickRef = useRef<google.maps.MapsEventListener | null>(null);

  const [ready, setReady] = useState(false);

  // The click handler is read through a ref so changing it never forces the
  // map to be torn down and rebuilt.
  const pickRef = useRef(onPick);
  pickRef.current = onPick;

  const readonlyRef = useRef(readonly);
  readonlyRef.current = readonly;

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      const maps = await loadGoogleMaps();
      if (cancelled || !containerRef.current) return;

      const map = new maps.Map(containerRef.current, {
        ...BASE_MAP_OPTIONS,
        center: { lat: 15, lng: 0 },
        zoom: 2,
      });

      clickRef.current = map.addListener("click", (event: google.maps.MapMouseEvent) => {
        if (readonlyRef.current || !event.latLng) return;
        pickRef.current?.({ lat: event.latLng.lat(), lng: event.latLng.lng() });
      });

      mapRef.current = map;
      setReady(true);
    })();

    return () => {
      cancelled = true;
      clickRef.current?.remove();
      clickRef.current = null;
      mapRef.current = null;
    };
  }, []);

  /* -------------------------------------------------------------- markers */

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;

    for (const marker of markersRef.current) marker.setMap(null);
    markersRef.current = markers.map((marker) => drawMarker(map, marker));

    return () => {
      for (const marker of markersRef.current) marker.setMap(null);
      markersRef.current = [];
    };
  }, [markers, ready]);

  /* ---------------------------------------------------------- connections */

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;

    for (const line of linesRef.current) line.setMap(null);
    linesRef.current = connections.map((connection) => drawConnection(map, connection));

    return () => {
      for (const line of linesRef.current) line.setMap(null);
      linesRef.current = [];
    };
  }, [connections, ready]);

  /* -------------------------------------------------------------- framing */

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !fitBounds) return;

    map.fitBounds(
      new google.maps.LatLngBounds(
        { lat: fitBounds.south, lng: fitBounds.west },
        { lat: fitBounds.north, lng: fitBounds.east },
      ),
      64,
    );
  }, [fitBounds, ready]);

  return <div ref={containerRef} className={className} />;
}

function drawMarker(map: google.maps.Map, marker: MapMarker): google.maps.Marker {
  if (marker.kind === "answer") {
    return new google.maps.Marker({
      map,
      position: marker.position,
      zIndex: 30,
      title: marker.label ?? "The answer",
      icon: {
        path: google.maps.SymbolPath.CIRCLE,
        scale: 7,
        fillColor: MAP_COLORS.answer,
        fillOpacity: 1,
        strokeColor: MAP_COLORS.halo,
        strokeWeight: 2.5,
      },
    });
  }

  const self = marker.self !== false;

  return new google.maps.Marker({
    map,
    position: marker.position,
    zIndex: self ? 20 : 10,
    title: marker.label ?? "Your guess",
    icon: {
      // A pin drawn as a path, so it matches the offline map exactly rather
      // than arriving as a Google red teardrop.
      path: "M0 0 L0 -13 M0 -16 m-4.5 0 a4.5 4.5 0 1 0 9 0 a4.5 4.5 0 1 0 -9 0",
      strokeColor: self ? MAP_COLORS.guess : MAP_COLORS.guessOther,
      strokeWeight: 2,
      fillColor: self ? MAP_COLORS.guess : MAP_COLORS.guessOther,
      fillOpacity: 1,
      scale: 1.1,
      anchor: new google.maps.Point(0, 0),
    },
  });
}

function drawConnection(map: google.maps.Map, connection: MapConnection): google.maps.Polyline {
  return new google.maps.Polyline({
    map,
    // Sampling the great circle keeps the line correct rather than letting the
    // projection bend a straight segment into the wrong path.
    path: greatCirclePath(connection.from, connection.to, 48).map((point) => ({
      lat: point.lat,
      lng: point.lng,
    })),
    geodesic: false,
    strokeOpacity: 0,
    zIndex: 5,
    icons: [
      {
        icon: {
          path: "M 0,-1 0,1",
          strokeOpacity: connection.self ? 0.95 : 0.5,
          strokeColor: connection.self ? MAP_COLORS.lineSelf : MAP_COLORS.line,
          strokeWeight: connection.self ? 2 : 1.4,
          scale: 3,
        },
        offset: "0",
        repeat: "12px",
      },
    ],
  });
}

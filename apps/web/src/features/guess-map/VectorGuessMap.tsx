import { greatCirclePath, type LatLng } from "@meridian/shared";
import { geoEquirectangular, geoGraticule10, geoPath, type GeoProjection } from "d3-geo";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { feature } from "topojson-client";
import type { FeatureCollection, Geometry } from "geojson";
import type { Topology } from "topojson-specification";

import worldTopology from "world-atlas/countries-110m.json";

import { MAP_COLORS } from "./mapTheme";
import type { GuessMapProps, MapConnection, MapMarker } from "./types";

/**
 * The offline guess map.
 *
 * Drawn to a canvas with an equirectangular projection, which is a deliberate
 * choice: it is cylindrical, so panning and zooming are plain translations, its
 * straight parallels echo the graticule the rest of the interface is built on,
 * and it tiles horizontally, which is what lets the world wrap without a seam.
 *
 * Needs no API key, which is the entire point.
 */

const topology = worldTopology as unknown as Topology;

const world = feature(
  topology,
  topology.objects["countries"]!,
) as unknown as FeatureCollection<Geometry>;

const graticule = geoGraticule10();

/** Stable empty defaults: fresh literals would rebuild the draw every render. */
const NO_MARKERS: readonly MapMarker[] = Object.freeze([]);
const NO_CONNECTIONS: readonly MapConnection[] = Object.freeze([]);

const MIN_ZOOM = 1;
const MAX_ZOOM = 48;

interface View {
  /** Multiplier over the scale that exactly fits the world in the canvas. */
  zoom: number;
  /** Centre of the view, in degrees. */
  center: LatLng;
}

export function VectorGuessMap({
  onPick,
  markers = NO_MARKERS,
  connections = NO_CONNECTIONS,
  fitBounds,
  readonly = false,
  className,
}: GuessMapProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewRef = useRef<View>({ zoom: 1, center: { lat: 14, lng: 0 } });
  const sizeRef = useRef({ width: 0, height: 0, ratio: 1 });
  const frameRef = useRef(0);

  const dragRef = useRef({ active: false, moved: false, x: 0, y: 0, pointerId: -1 });

  // Drawing reads the latest markers through a ref, so new arrays from a parent
  // render never rebuild the draw function or retrigger effects. This is what
  // stops the canvas repainting on every unrelated state change.
  const paintRef = useRef({ markers, connections });
  paintRef.current = { markers, connections };

  const projectionFor = useCallback((): GeoProjection => {
    const { width, height } = sizeRef.current;
    const { zoom, center } = viewRef.current;

    // The scale that makes one whole world exactly span the canvas width.
    const baseScale = width / (2 * Math.PI);

    return geoEquirectangular()
      .scale(baseScale * zoom)
      .translate([width / 2, height / 2])
      .center([center.lng, center.lat]);
  }, []);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    const { width, height, ratio } = sizeRef.current;
    if (width === 0 || height === 0) return;

    context.setTransform(ratio, 0, 0, ratio, 0, 0);

    const projection = projectionFor();
    const path = geoPath(projection, context);
    const [baseX, baseY] = projection.translate();

    // One full turn of the globe, in pixels. Repeating the world at this pitch
    // is what makes panning east or west run on for ever and arrive back where
    // it started, rather than hitting an edge.
    const worldWidth = 2 * Math.PI * projection.scale();
    const copies = Math.ceil(width / worldWidth / 2) + 1;

    context.fillStyle = MAP_COLORS.ocean;
    context.fillRect(0, 0, width, height);

    const { markers: pins, connections: links } = paintRef.current;

    for (let copy = -copies; copy <= copies; copy += 1) {
      const offset = copy * worldWidth;
      projection.translate([baseX + offset, baseY]);

      context.beginPath();
      path(graticule);
      context.strokeStyle = MAP_COLORS.graticule;
      context.lineWidth = 1;
      context.stroke();

      context.beginPath();
      path(world);
      context.fillStyle = MAP_COLORS.land;
      context.fill();
      context.strokeStyle = MAP_COLORS.border;
      context.lineWidth = 0.6;
      context.stroke();

      drawConnections(context, projection, links, width);
      drawMarkers(context, projection, pins, width);
    }

    projection.translate([baseX, baseY]);
  }, [projectionFor]);

  const scheduleDraw = useCallback(() => {
    cancelAnimationFrame(frameRef.current);
    frameRef.current = requestAnimationFrame(draw);
  }, [draw]);

  /* --------------------------------------------------------------- sizing */

  useEffect(() => {
    const canvas = canvasRef.current;
    const parent = canvas?.parentElement;
    if (!canvas || !parent) return;

    const resize = (): void => {
      const width = parent.clientWidth;
      const height = parent.clientHeight;
      if (width === 0 || height === 0) return;

      const ratio = Math.min(window.devicePixelRatio, 2);
      const pixelWidth = Math.round(width * ratio);
      const pixelHeight = Math.round(height * ratio);

      // Assigning to canvas.width clears the canvas, so only do it when the
      // size genuinely changed. Reassigning on every observer callback is what
      // produced the flashing: a cleared canvas, then a repaint a frame later.
      if (canvas.width === pixelWidth && canvas.height === pixelHeight) return;

      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      sizeRef.current = { width, height, ratio };

      // Repaint in the same frame the canvas was cleared in, so a resize never
      // leaves a blank frame on screen.
      draw();
    };

    const observer = new ResizeObserver(resize);
    observer.observe(parent);
    resize();

    return () => observer.disconnect();
  }, [draw]);

  /* -------------------------------------------------- repaint on new pins */

  useEffect(() => {
    scheduleDraw();
  }, [markers, connections, scheduleDraw]);

  /* -------------------------------------------------------------- framing */

  useEffect(() => {
    if (!fitBounds) return;
    const { width, height } = sizeRef.current;
    if (width === 0 || height === 0) return;

    const spanLng = Math.max(1, fitBounds.east - fitBounds.west);
    const spanLat = Math.max(1, fitBounds.north - fitBounds.south);

    // Fit whichever axis is tighter, then back off so nothing touches the edge.
    const zoomForLng = 360 / spanLng;
    const zoomForLat = (180 / spanLat) * (height / width) * 2;

    viewRef.current = {
      zoom: clamp(Math.min(zoomForLng, zoomForLat) * 0.82, MIN_ZOOM, MAX_ZOOM),
      center: {
        lat: (fitBounds.north + fitBounds.south) / 2,
        lng: (fitBounds.east + fitBounds.west) / 2,
      },
    };
    scheduleDraw();
  }, [fitBounds, scheduleDraw]);

  /* ---------------------------------------------------------- interaction */

  const toLatLng = useCallback(
    (clientX: number, clientY: number): LatLng | null => {
      const canvas = canvasRef.current;
      if (!canvas) return null;

      const rect = canvas.getBoundingClientRect();
      const inverted = projectionFor().invert?.([clientX - rect.left, clientY - rect.top]);
      if (!inverted) return null;

      const [lng, lat] = inverted;
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
      return { lat: clamp(lat, -85, 85), lng: wrapLongitude(lng) };
    },
    [projectionFor],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const onPointerDown = (event: PointerEvent): void => {
      dragRef.current = {
        active: true,
        moved: false,
        x: event.clientX,
        y: event.clientY,
        pointerId: event.pointerId,
      };
      try {
        canvas.setPointerCapture(event.pointerId);
      } catch {
        // Capture only keeps a drag alive past the element edge; not essential.
      }
    };

    const onPointerMove = (event: PointerEvent): void => {
      const drag = dragRef.current;
      if (!drag.active || event.pointerId !== drag.pointerId) return;

      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) drag.moved = true;

      const { width } = sizeRef.current;
      const { zoom, center } = viewRef.current;
      const degreesPerPixel = 360 / (width * zoom);

      viewRef.current = {
        zoom,
        center: {
          // Latitude stops at the poles; longitude wraps for ever.
          lat: clamp(center.lat + dy * degreesPerPixel, -82, 82),
          lng: wrapLongitude(center.lng - dx * degreesPerPixel),
        },
      };

      drag.x = event.clientX;
      drag.y = event.clientY;
      scheduleDraw();
    };

    const onPointerUp = (event: PointerEvent): void => {
      const drag = dragRef.current;
      if (event.pointerId !== drag.pointerId) return;

      const wasClick = drag.active && !drag.moved;
      drag.active = false;
      drag.pointerId = -1;

      if (!wasClick || readonly || !onPick) return;

      const position = toLatLng(event.clientX, event.clientY);
      if (position) onPick(position);
    };

    const onWheel = (event: WheelEvent): void => {
      event.preventDefault();

      const before = toLatLng(event.clientX, event.clientY);
      const { zoom, center } = viewRef.current;

      viewRef.current = {
        zoom: clamp(zoom * Math.exp(-event.deltaY * 0.0016), MIN_ZOOM, MAX_ZOOM),
        center,
      };

      // Keep the point under the cursor fixed, which is what makes zooming feel
      // anchored to the map rather than to the window.
      const after = toLatLng(event.clientX, event.clientY);
      if (before && after) {
        viewRef.current = {
          zoom: viewRef.current.zoom,
          center: {
            lat: clamp(center.lat + (before.lat - after.lat), -82, 82),
            lng: wrapLongitude(center.lng + (before.lng - after.lng)),
          },
        };
      }

      scheduleDraw();
    };

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);
    canvas.addEventListener("wheel", onWheel, { passive: false });

    return () => {
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      canvas.removeEventListener("wheel", onWheel);
    };
  }, [onPick, readonly, scheduleDraw, toLatLng]);

  const cursor = useMemo(() => (readonly ? "default" : "crosshair"), [readonly]);

  return <canvas ref={canvasRef} className={className} style={{ cursor, touchAction: "none" }} />;
}

/* ---------------------------------------------------------------- drawing */

function drawConnections(
  context: CanvasRenderingContext2D,
  projection: GeoProjection,
  connections: readonly MapConnection[],
  viewportWidth: number,
): void {
  for (const connection of connections) {
    const points = greatCirclePath(connection.from, connection.to, 48)
      .map((point) => projection([point.lng, point.lat]))
      .filter((point): point is [number, number] => point !== null);

    if (points.length < 2) continue;

    context.beginPath();
    let previous = points[0]!;
    context.moveTo(previous[0], previous[1]);

    for (const point of points.slice(1)) {
      // A jump this large means the path crossed the antimeridian; lift the pen
      // rather than drawing a line straight back across the whole map.
      if (Math.abs(point[0] - previous[0]) > viewportWidth) {
        context.moveTo(point[0], point[1]);
      } else {
        context.lineTo(point[0], point[1]);
      }
      previous = point;
    }

    context.setLineDash([5, 4]);

    // A pale halo under the line keeps it legible over both land and sea.
    context.strokeStyle = MAP_COLORS.halo;
    context.lineWidth = connection.self ? 3.5 : 3;
    context.stroke();

    context.strokeStyle = connection.self ? MAP_COLORS.lineSelf : MAP_COLORS.line;
    context.lineWidth = connection.self ? 1.6 : 1.2;
    context.stroke();

    context.setLineDash([]);
  }
}

function drawMarkers(
  context: CanvasRenderingContext2D,
  projection: GeoProjection,
  markers: readonly MapMarker[],
  viewportWidth: number,
): void {
  for (const marker of markers) {
    const point = projection([marker.position.lng, marker.position.lat]);
    if (!point) continue;

    const [x, y] = point;
    // Skip copies of the world that are entirely off screen.
    if (x < -60 || x > viewportWidth + 60) continue;

    if (marker.kind === "answer") {
      // The answer is a survey target: concentric rings around a solid core.
      context.strokeStyle = MAP_COLORS.halo;
      context.lineWidth = 4;
      context.beginPath();
      context.arc(x, y, 9, 0, Math.PI * 2);
      context.stroke();

      context.strokeStyle = MAP_COLORS.answer;
      context.lineWidth = 1.8;
      context.beginPath();
      context.arc(x, y, 9, 0, Math.PI * 2);
      context.stroke();

      context.beginPath();
      context.arc(x, y, 3.5, 0, Math.PI * 2);
      context.fillStyle = MAP_COLORS.answer;
      context.fill();

      context.beginPath();
      context.moveTo(x - 15, y);
      context.lineTo(x - 11, y);
      context.moveTo(x + 11, y);
      context.lineTo(x + 15, y);
      context.moveTo(x, y - 15);
      context.lineTo(x, y - 11);
      context.moveTo(x, y + 11);
      context.lineTo(x, y + 15);
      context.stroke();
      continue;
    }

    // A guess is a pin: a stem down to the exact point it marks.
    const color = marker.self === false ? MAP_COLORS.guessOther : MAP_COLORS.guess;

    context.strokeStyle = MAP_COLORS.halo;
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x, y - 13);
    context.stroke();

    context.strokeStyle = color;
    context.fillStyle = color;
    context.lineWidth = 1.6;
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x, y - 13);
    context.stroke();

    context.beginPath();
    context.arc(x, y - 16, 4.5, 0, Math.PI * 2);
    context.strokeStyle = MAP_COLORS.halo;
    context.lineWidth = 2.5;
    context.stroke();
    context.fill();

    context.beginPath();
    context.arc(x, y, 1.6, 0, Math.PI * 2);
    context.fill();
  }
}

/* ------------------------------------------------------------------ maths */

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function wrapLongitude(lng: number): number {
  return ((((lng + 180) % 360) + 360) % 360) - 180;
}

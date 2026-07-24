import type { LatLng } from "./coordinates.js";
import { clamp, haversineDistanceKm } from "./coordinates.js";

/** An axis-aligned latitude/longitude window. Never crosses the antimeridian. */
export interface BoundingBox {
  readonly south: number;
  readonly west: number;
  readonly north: number;
  readonly east: number;
}

export const WORLD_BOUNDS: BoundingBox = {
  south: -60,
  west: -180,
  north: 78,
  east: 180,
};

export function boundsContain(bounds: BoundingBox, point: LatLng): boolean {
  return (
    point.lat >= bounds.south &&
    point.lat <= bounds.north &&
    point.lng >= bounds.west &&
    point.lng <= bounds.east
  );
}

export function boundsCenter(bounds: BoundingBox): LatLng {
  return {
    lat: (bounds.south + bounds.north) / 2,
    lng: (bounds.west + bounds.east) / 2,
  };
}

/**
 * Diagonal length of a bounding box in kilometres.
 *
 * This is the `mapSize` term in the score curve. A guess that is one tenth of
 * the map wide scores the same whether the map is the whole planet or a single
 * country, which is what makes regional games feel fair.
 */
export function boundsDiagonalKm(bounds: BoundingBox): number {
  return haversineDistanceKm(
    { lat: bounds.south, lng: bounds.west },
    { lat: bounds.north, lng: bounds.east },
  );
}

/** Grows a box by a margin in degrees, staying inside legal coordinate ranges. */
export function padBounds(bounds: BoundingBox, marginDeg: number): BoundingBox {
  return {
    south: clamp(bounds.south - marginDeg, -85, 85),
    north: clamp(bounds.north + marginDeg, -85, 85),
    west: clamp(bounds.west - marginDeg, -180, 180),
    east: clamp(bounds.east + marginDeg, -180, 180),
  };
}

/** Smallest box containing every supplied point, padded for comfortable framing. */
export function boundsOf(points: readonly LatLng[], marginDeg = 2): BoundingBox | null {
  if (points.length === 0) return null;

  let south = 90;
  let north = -90;
  let west = 180;
  let east = -180;

  for (const point of points) {
    south = Math.min(south, point.lat);
    north = Math.max(north, point.lat);
    west = Math.min(west, point.lng);
    east = Math.max(east, point.lng);
  }

  return padBounds({ south, west, north, east }, marginDeg);
}

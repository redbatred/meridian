/**
 * Spherical geometry on the WGS-84 mean sphere.
 *
 * Every distance in Meridian flows through this module so that the client,
 * the server and the tests can never disagree about how far apart two points
 * are. Scoring is derived from these numbers, so they are the one thing in the
 * game that must be exactly reproducible.
 */

/** Mean Earth radius in kilometres, per IUGG. */
export const EARTH_RADIUS_KM = 6371.0088;

/** The great-circle distance between antipodes, and the widest guess possible. */
export const EARTH_HALF_CIRCUMFERENCE_KM = Math.PI * EARTH_RADIUS_KM;

export interface LatLng {
  readonly lat: number;
  readonly lng: number;
}

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

export function toRadians(degrees: number): number {
  return degrees * DEG_TO_RAD;
}

export function toDegrees(radians: number): number {
  return radians * RAD_TO_DEG;
}

/** Clamps latitude to the poles and wraps longitude into [-180, 180). */
export function normalize(point: LatLng): LatLng {
  const lat = clamp(point.lat, -90, 90);
  let lng = point.lng;
  if (!Number.isFinite(lng)) lng = 0;
  lng = ((((lng + 180) % 360) + 360) % 360) - 180;
  return { lat, lng };
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Great-circle distance in kilometres.
 *
 * Uses the haversine formula, which stays numerically stable for the very
 * short distances that decide a 5000 point round. The naive spherical law of
 * cosines loses precision below roughly one kilometre, which is exactly the
 * range players care about most.
 */
export function haversineDistanceKm(a: LatLng, b: LatLng): number {
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);
  const deltaLat = toRadians(b.lat - a.lat);
  const deltaLng = toRadians(b.lng - a.lng);

  const sinLat = Math.sin(deltaLat / 2);
  const sinLng = Math.sin(deltaLng / 2);

  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;

  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Initial bearing in degrees from true north, travelling from `a` to `b`. */
export function initialBearingDeg(a: LatLng, b: LatLng): number {
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);
  const deltaLng = toRadians(b.lng - a.lng);

  const y = Math.sin(deltaLng) * Math.cos(lat2);
  const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(deltaLng);

  return (toDegrees(Math.atan2(y, x)) + 360) % 360;
}

/**
 * Point at `fraction` along the great circle from `a` to `b`.
 * Used to animate the arc that connects a guess to its answer.
 */
export function interpolate(a: LatLng, b: LatLng, fraction: number): LatLng {
  const lat1 = toRadians(a.lat);
  const lng1 = toRadians(a.lng);
  const lat2 = toRadians(b.lat);
  const lng2 = toRadians(b.lng);

  const angular = haversineDistanceKm(a, b) / EARTH_RADIUS_KM;
  if (angular === 0) return { lat: a.lat, lng: a.lng };

  const sinAngular = Math.sin(angular);
  const factorA = Math.sin((1 - fraction) * angular) / sinAngular;
  const factorB = Math.sin(fraction * angular) / sinAngular;

  const x = factorA * Math.cos(lat1) * Math.cos(lng1) + factorB * Math.cos(lat2) * Math.cos(lng2);
  const y = factorA * Math.cos(lat1) * Math.sin(lng1) + factorB * Math.cos(lat2) * Math.sin(lng2);
  const z = factorA * Math.sin(lat1) + factorB * Math.sin(lat2);

  return {
    lat: toDegrees(Math.atan2(z, Math.sqrt(x * x + y * y))),
    lng: toDegrees(Math.atan2(y, x)),
  };
}

/** Samples a great-circle path as `segments + 1` points, for drawing arcs. */
export function greatCirclePath(a: LatLng, b: LatLng, segments = 64): LatLng[] {
  const points: LatLng[] = [];
  for (let i = 0; i <= segments; i += 1) {
    points.push(interpolate(a, b, i / segments));
  }
  return points;
}

/** Destination reached by travelling `distanceKm` from `origin` on `bearingDeg`. */
export function destination(origin: LatLng, bearingDeg: number, distanceKm: number): LatLng {
  const angular = distanceKm / EARTH_RADIUS_KM;
  const bearing = toRadians(bearingDeg);
  const lat1 = toRadians(origin.lat);
  const lng1 = toRadians(origin.lng);

  const lat2 = Math.asin(
    Math.sin(lat1) * Math.cos(angular) + Math.cos(lat1) * Math.sin(angular) * Math.cos(bearing),
  );
  const lng2 =
    lng1 +
    Math.atan2(
      Math.sin(bearing) * Math.sin(angular) * Math.cos(lat1),
      Math.cos(angular) - Math.sin(lat1) * Math.sin(lat2),
    );

  return normalize({ lat: toDegrees(lat2), lng: toDegrees(lng2) });
}

import type { LatLng } from "./coordinates.js";

export type DistanceUnit = "metric" | "imperial";

const KM_PER_MILE = 1.609344;

/**
 * Human readable distance, tuned so the number of significant digits tracks how
 * much precision actually matters at that scale. Nobody needs three decimals on
 * a nine thousand kilometre miss, and nobody wants "0 km" on a perfect guess.
 */
export function formatDistance(km: number, unit: DistanceUnit = "metric"): string {
  if (!Number.isFinite(km) || km < 0) return "unknown";

  if (unit === "imperial") {
    const miles = km / KM_PER_MILE;
    if (miles < 0.19) return `${Math.round(miles * 5280)} ft`;
    if (miles < 10) return `${miles.toFixed(1)} mi`;
    return `${Math.round(miles).toLocaleString("en-US")} mi`;
  }

  if (km < 1) return `${Math.round(km * 1000)} m`;
  if (km < 10) return `${km.toFixed(1)} km`;
  return `${Math.round(km).toLocaleString("en-US")} km`;
}

/** Short unit label used beside bare numbers in tight layouts. */
export function distanceUnitLabel(unit: DistanceUnit): string {
  return unit === "imperial" ? "mi" : "km";
}

export function toDisplayDistance(km: number, unit: DistanceUnit): number {
  return unit === "imperial" ? km / KM_PER_MILE : km;
}

/** Decimal degrees, the notation used on the coordinate readout. */
export function formatDecimalDegrees(point: LatLng, precision = 4): string {
  return `${point.lat.toFixed(precision)}, ${point.lng.toFixed(precision)}`;
}

/** Degrees, minutes and seconds, the notation used on the results plate. */
export function formatDms(point: LatLng): string {
  return `${dmsComponent(point.lat, "N", "S")} ${dmsComponent(point.lng, "E", "W")}`;
}

function dmsComponent(value: number, positive: string, negative: string): string {
  const hemisphere = value >= 0 ? positive : negative;
  const absolute = Math.abs(value);
  const degrees = Math.floor(absolute);
  const minutesFloat = (absolute - degrees) * 60;
  const minutes = Math.floor(minutesFloat);
  const seconds = Math.round((minutesFloat - minutes) * 60);

  // Carry the rounding upward so 59.6 seconds never prints as 60.
  const carryMinutes = seconds === 60 ? minutes + 1 : minutes;
  const finalSeconds = seconds === 60 ? 0 : seconds;
  const carryDegrees = carryMinutes === 60 ? degrees + 1 : degrees;
  const finalMinutes = carryMinutes === 60 ? 0 : carryMinutes;

  return `${carryDegrees}°${String(finalMinutes).padStart(2, "0")}'${String(finalSeconds).padStart(2, "0")}"${hemisphere}`;
}

/** Compass point for a bearing, used by the heading indicator. */
export function formatBearing(degrees: number): string {
  const points = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
  const index = Math.round((((degrees % 360) + 360) % 360) / 22.5) % 16;
  return points[index] ?? "N";
}

/** Clock format for the round timer. Hours appear only when they exist. */
export function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${minutes}:${String(secs).padStart(2, "0")}`;
}

export function formatPoints(points: number): string {
  return Math.round(points).toLocaleString("en-US");
}

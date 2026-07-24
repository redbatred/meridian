/**
 * Imagery credentials.
 *
 * A key can arrive two ways: from `.env.local` at build time, or pasted into
 * the setup screen at runtime. The runtime one wins, and is kept in this
 * browser only.
 *
 * Supporting the pasted version matters more than it looks. Requiring someone
 * to create a dotfile and restart a dev server before they can see a real
 * photograph is a wall in front of the actual game, and most people will simply
 * not climb it.
 */

const MAPILLARY_KEY = "meridian.credentials.mapillary";
const GOOGLE_KEY = "meridian.credentials.google";

function read(storageKey: string, fallback: string): string {
  try {
    return localStorage.getItem(storageKey)?.trim() || fallback;
  } catch {
    // Storage can be unavailable in private modes. Fall back to build time.
    return fallback;
  }
}

function write(storageKey: string, value: string): void {
  try {
    const trimmed = value.trim();
    if (trimmed) localStorage.setItem(storageKey, trimmed);
    else localStorage.removeItem(storageKey);
  } catch {
    // Nothing to do; the value simply will not persist across reloads.
  }
}

const ENV_MAPILLARY = import.meta.env.VITE_MAPILLARY_TOKEN?.trim() ?? "";
const ENV_GOOGLE = import.meta.env.VITE_GOOGLE_MAPS_API_KEY?.trim() ?? "";

export function getMapillaryToken(): string {
  return read(MAPILLARY_KEY, ENV_MAPILLARY);
}

export function setMapillaryToken(token: string): void {
  write(MAPILLARY_KEY, token);
}

export function getGoogleMapsKey(): string {
  return read(GOOGLE_KEY, ENV_GOOGLE);
}

export function setGoogleMapsKey(key: string): void {
  write(GOOGLE_KEY, key);
}

export function hasMapillaryToken(): boolean {
  return getMapillaryToken().length > 0;
}

export function hasGoogleMapsKey(): boolean {
  return getGoogleMapsKey().length > 0;
}

export type TokenCheck = "valid" | "rejected" | "unverified";

/**
 * Small, permanently covered boxes used to check a token.
 *
 * They have to be SMALL. Mapillary answers a wide box over a dense city with an
 * HTTP 500 telling you to ask for less data, not with results, so a generous
 * bounding box fails no matter how good the token is. Two boxes are tried
 * because a single one can be briefly unavailable.
 */
const PROBE_BOXES = [
  "-0.1280,51.5070,-0.1260,51.5085",
  "2.3489,48.8548,2.3505,48.8564",
] as const;

/**
 * Checks a Mapillary token against the live API.
 *
 * A valid token answers one of these tiny boxes with HTTP 200; a wrong one
 * comes back 500. The result is advisory only: the caller stores the token
 * either way, because refusing to save on a failed probe is how a working
 * token ends up rejected.
 */
export async function verifyMapillaryToken(token: string): Promise<TokenCheck> {
  const trimmed = token.trim();
  if (!trimmed) return "rejected";

  let sawResponse = false;

  for (const bbox of PROBE_BOXES) {
    const url = new URL("https://graph.mapillary.com/images");
    url.searchParams.set("access_token", trimmed);
    url.searchParams.set("fields", "id");
    url.searchParams.set("bbox", bbox);
    url.searchParams.set("limit", "1");

    try {
      const response = await fetch(url, { headers: { Accept: "application/json" } });
      sawResponse = true;
      if (response.ok) return "valid";
    } catch {
      // Network trouble rather than a verdict on the token; try the next box.
    }
  }

  // The server answered and never accepted us, so the token is the likely
  // problem. If nothing answered at all, we simply could not tell.
  return sawResponse ? "rejected" : "unverified";
}

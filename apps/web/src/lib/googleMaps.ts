/**
 * Loading the Google Maps JavaScript API exactly once.
 *
 * The API is a global singleton that throws if injected twice, so every caller
 * shares one in flight promise. Nothing else in the app touches `window.google`
 * directly; they await `loadGoogleMaps()` and use what it hands back.
 */

import { getGoogleMapsKey } from "./credentials";

export { hasGoogleMapsKey } from "./credentials";

export class GoogleMapsLoadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GoogleMapsLoadError";
  }
}

let loadPromise: Promise<typeof google.maps> | null = null;

export function loadGoogleMaps(): Promise<typeof google.maps> {
  if (loadPromise) return loadPromise;

  const apiKey = getGoogleMapsKey();

  if (!apiKey) {
    return Promise.reject(
      new GoogleMapsLoadError(
        "No Google Maps API key is configured. Add one on the setup screen.",
      ),
    );
  }

  loadPromise = new Promise((resolve, reject) => {
    if (typeof window === "undefined") {
      reject(new GoogleMapsLoadError("Google Maps can only load in a browser."));
      return;
    }

    if (window.google?.maps?.StreetViewService) {
      resolve(window.google.maps);
      return;
    }

    const callbackName = "__meridianMapsReady";
    const script = document.createElement("script");

    const cleanup = (): void => {
      delete (window as unknown as Record<string, unknown>)[callbackName];
    };

    (window as unknown as Record<string, unknown>)[callbackName] = () => {
      cleanup();
      if (window.google?.maps) {
        resolve(window.google.maps);
      } else {
        reject(new GoogleMapsLoadError("Google Maps loaded without exposing its API."));
      }
    };

    script.src =
      `https://maps.googleapis.com/maps/api/js` +
      `?key=${encodeURIComponent(apiKey)}` +
      `&v=weekly&libraries=geometry&loading=async&callback=${callbackName}`;
    script.async = true;
    script.defer = true;

    script.addEventListener("error", () => {
      cleanup();
      loadPromise = null;
      reject(
        new GoogleMapsLoadError(
          "Could not reach Google Maps. Check the network, the key, and the referrer restrictions on it.",
        ),
      );
    });

    document.head.appendChild(script);
  });

  return loadPromise;
}

/**
 * Map styling.
 *
 * A paper chart: warm bone land, cool pale water, ink coastlines and borders.
 * The map is the one light surface in the game, so a player who has spent a
 * round reading a dark photograph can actually read the coastlines they are
 * about to bet on. Points of interest and road labels are removed, because a
 * labelled map would answer the question for them.
 *
 * Kept deliberately in step with the offline map's palette in `mapTheme.ts`,
 * so switching imagery source does not switch the look of the game.
 */
export const MAP_STYLE: google.maps.MapTypeStyle[] = [
  { elementType: "geometry", stylers: [{ color: "#f3f0e7" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#5c6068" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#f6f4ec" }, { weight: 2 }] },
  { elementType: "labels.icon", stylers: [{ visibility: "off" }] },

  {
    featureType: "administrative",
    elementType: "geometry.stroke",
    stylers: [{ color: "#b9b3a4" }],
  },
  {
    featureType: "administrative.country",
    elementType: "geometry.stroke",
    stylers: [{ color: "#8d8778" }, { weight: 1.1 }],
  },
  {
    featureType: "administrative.locality",
    elementType: "labels.text.fill",
    stylers: [{ color: "#6b6f77" }],
  },
  { featureType: "administrative.land_parcel", stylers: [{ visibility: "off" }] },
  { featureType: "administrative.neighborhood", stylers: [{ visibility: "off" }] },

  // Nothing on the map may name a place or a business. That is the answer.
  { featureType: "poi", stylers: [{ visibility: "off" }] },
  { featureType: "transit", stylers: [{ visibility: "off" }] },

  { featureType: "landscape.natural", elementType: "geometry", stylers: [{ color: "#eee9dc" }] },
  { featureType: "landscape.man_made", elementType: "geometry", stylers: [{ color: "#f0ece1" }] },

  { featureType: "road", elementType: "geometry", stylers: [{ color: "#e4dfd2" }] },
  { featureType: "road", elementType: "labels", stylers: [{ visibility: "off" }] },
  { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#dcd5c4" }] },

  { featureType: "water", elementType: "geometry", stylers: [{ color: "#c4d0d6" }] },
  { featureType: "water", elementType: "labels.text.fill", stylers: [{ color: "#7d868d" }] },
];

/**
 * Options shared by every map instance so they all behave identically.
 *
 * No longitude restriction: panning east or west has to run on for ever and
 * come back around, the way a globe does. Clamping it would put a wall in the
 * Pacific for anyone whose instinct is to scroll the wrong way.
 */
export const BASE_MAP_OPTIONS: google.maps.MapOptions = {
  disableDefaultUI: true,
  zoomControl: false,
  clickableIcons: false,
  keyboardShortcuts: false,
  gestureHandling: "greedy",
  styles: MAP_STYLE,
  backgroundColor: "#c4d0d6",
  minZoom: 2,
  maxZoom: 18,
};

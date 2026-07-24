import type { GameLocation, LocationCandidate, MovementRules } from "@meridian/shared";
import { COUNTRIES, resolveCountryName } from "@meridian/shared";

import { hasGoogleMapsKey, loadGoogleMaps } from "~/lib/googleMaps";

import type { PanoramaHandle, PanoramaProvider, Pov } from "./types";

/**
 * Google Street View.
 *
 * Coverage is the whole problem here. A random point on land has imagery maybe
 * one time in ten, so `resolve` asks Street View for the nearest panorama
 * within a radius and reports failure rather than guessing. The caller keeps
 * proposing candidates until one sticks.
 */
export class StreetViewProvider implements PanoramaProvider {
  readonly id = "street" as const;
  readonly name = "Street View";

  private service: google.maps.StreetViewService | null = null;

  isAvailable(): boolean {
    return hasGoogleMapsKey();
  }

  async resolve(candidate: LocationCandidate): Promise<GameLocation | null> {
    const service = await this.getService();

    try {
      const { data } = await service.getPanorama({
        location: candidate.position,
        radius: candidate.searchRadiusM,
        // Official imagery only. User contributed spheres are often indoors,
        // upside down, or a photograph of somebody's living room.
        source: google.maps.StreetViewSource.OUTDOOR,
        preference: google.maps.StreetViewPreference.NEAREST,
      });

      const location = data?.location;
      const position = location?.latLng;
      if (!location?.pano || !position) return null;

      const resolved = { lat: position.lat(), lng: position.lng() };
      const countryCode = extractCountryCode(location.description ?? "") || candidate.countryCode;

      return {
        id: location.pano,
        position: resolved,
        countryCode,
        countryName: resolveCountryName(countryCode) || candidate.countryName,
        panoId: location.pano,
        heading: pickHeading(data),
      };
    } catch {
      // A rejected lookup means no coverage, which is an ordinary outcome here.
      return null;
    }
  }

  async mount(
    container: HTMLElement,
    location: GameLocation,
    rules: MovementRules,
  ): Promise<PanoramaHandle> {
    const maps = await loadGoogleMaps();
    const startPov: Pov = { heading: location.heading ?? 0, pitch: 0, zoom: 0 };

    const panorama = new maps.StreetViewPanorama(container, {
      ...(location.panoId ? { pano: location.panoId } : { position: location.position }),
      pov: { heading: startPov.heading, pitch: startPov.pitch },
      zoom: startPov.zoom,
      disableDefaultUI: true,
      showRoadLabels: false,
      // Every affordance is off by default and switched on by `applyRules`, so
      // a restricted game can never briefly expose a control before locking it.
      linksControl: false,
      panControl: false,
      zoomControl: false,
      addressControl: false,
      fullscreenControl: false,
      motionTracking: false,
      motionTrackingControl: false,
      clickToGo: false,
      scrollwheel: false,
    });

    const listeners = new Set<(pov: Pov) => void>();

    const povListener = panorama.addListener("pov_changed", () => {
      const pov = readPov(panorama);
      for (const listener of listeners) listener(pov);
    });

    const handle: PanoramaHandle = {
      getPov: () => readPov(panorama),

      setPov: (next) => {
        const current = readPov(panorama);
        panorama.setPov({
          heading: next.heading ?? current.heading,
          pitch: next.pitch ?? current.pitch,
        });
        if (next.zoom !== undefined) panorama.setZoom(next.zoom);
      },

      reset: () => {
        if (location.panoId) {
          panorama.setPano(location.panoId);
        } else {
          panorama.setPosition(location.position);
        }
        panorama.setPov({ heading: startPov.heading, pitch: startPov.pitch });
        panorama.setZoom(startPov.zoom);
      },

      applyRules: (next) => {
        panorama.setOptions({
          linksControl: next.canMove,
          clickToGo: next.canMove,
          panControl: false,
          scrollwheel: next.canZoom,
          zoomControl: false,
          disableDoubleClickZoom: !next.canZoom,
        });

        // Panning has no API switch, so it is blocked at the DOM level. The
        // canvas keeps rendering; it just stops receiving drag input.
        container.style.setProperty("--pano-pointer", next.canPan ? "auto" : "none");
        container.dataset["panLocked"] = next.canPan ? "false" : "true";
      },

      onPovChanged: (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },

      // Street View draws its own on-road arrows natively when moving is
      // enabled, so the game's arrow overlay stays out of its way.
      getMoves: () => [],
      move: () => undefined,
      onMovesChanged: () => () => undefined,
      projectBearing: () => ({ x: 0, y: 0, visible: false }),

      destroy: () => {
        listeners.clear();
        povListener.remove();
        // Street View builds its own DOM inside the host, and the host is
        // created and removed per mount by the stage, so there is nothing left
        // to unpick here.
      },
    };

    handle.applyRules(rules);
    return handle;
  }

  private async getService(): Promise<google.maps.StreetViewService> {
    if (this.service) return this.service;
    const maps = await loadGoogleMaps();
    this.service = new maps.StreetViewService();
    return this.service;
  }
}

function readPov(panorama: google.maps.StreetViewPanorama): Pov {
  const pov = panorama.getPov();
  return {
    heading: pov?.heading ?? 0,
    pitch: pov?.pitch ?? 0,
    zoom: panorama.getZoom() ?? 0,
  };
}

/**
 * The heading that points along the road.
 *
 * Street View reports the links leading away from a panorama; facing down one
 * of them means a player starts looking at the road rather than at a hedge.
 */
function pickHeading(data: google.maps.StreetViewPanoramaData | null): number {
  const link = data?.links?.[0];
  if (link?.heading !== undefined && link.heading !== null) return link.heading;
  return data?.tiles?.centerHeading ?? 0;
}

/**
 * Pulls a country out of a Street View description.
 *
 * Descriptions read like "Rue de Rivoli, Paris, France". This maps the trailing
 * country name back to a code, and returns an empty string when it cannot, in
 * which case the caller keeps the sampler's own guess.
 */
function extractCountryCode(description: string): string {
  if (!description) return "";
  const tail = description.split(",").at(-1)?.trim().toLowerCase();
  if (!tail) return "";
  return COUNTRY_NAME_LOOKUP.get(tail) ?? "";
}

/** Street View's own spellings, mapped onto the shared country table. */
const COUNTRY_ALIASES: Readonly<Record<string, string>> = {
  "united states": "us",
  usa: "us",
  "united kingdom": "gb",
  uk: "gb",
  england: "gb",
  scotland: "gb",
  wales: "gb",
  "northern ireland": "gb",
  turkey: "tr",
  "south korea": "kr",
  "republic of korea": "kr",
  "czech republic": "cz",
  "the netherlands": "nl",
  macau: "mo",
  swaziland: "sz",
  reunion: "re",
};

const COUNTRY_NAME_LOOKUP: ReadonlyMap<string, string> = new Map([
  ...COUNTRIES.map((country) => [country.name.toLowerCase(), country.code] as const),
  ...Object.entries(COUNTRY_ALIASES),
]);

import type { PanoramaSource } from "@meridian/shared";

import { hasGoogleMapsKey } from "~/lib/googleMaps";

import { ExpeditionProvider } from "./expedition/ExpeditionProvider";
import { hasMapillaryToken, MapillaryProvider } from "./mapillary/MapillaryProvider";
import { StreetViewProvider } from "./StreetViewProvider";
import type { PanoramaProvider } from "./types";

const expedition = new ExpeditionProvider();

const PROVIDERS: Readonly<Record<PanoramaSource, PanoramaProvider>> = {
  street: new StreetViewProvider(),
  mapillary: new MapillaryProvider(),
  expedition,
};

export function getProvider(source: PanoramaSource): PanoramaProvider {
  const provider = PROVIDERS[source];
  // Falling back rather than failing means a saved preference for an imagery
  // source does not brick the game when its key is later removed.
  return provider.isAvailable() ? provider : expedition;
}

/**
 * The best source currently configured.
 *
 * Street View first because it is what the game is modelled on, then Mapillary
 * because it is still real photography, then the generated world, which always
 * works.
 */
export function defaultSource(): PanoramaSource {
  if (hasGoogleMapsKey()) return "street";
  if (hasMapillaryToken()) return "mapillary";
  return "expedition";
}

export function isSourceAvailable(source: PanoramaSource): boolean {
  return PROVIDERS[source].isAvailable();
}

export const SOURCE_ORDER: readonly PanoramaSource[] = ["street", "mapillary", "expedition"];

export const SOURCE_LABELS: Readonly<Record<PanoramaSource, string>> = {
  street: "Street View",
  mapillary: "Mapillary",
  expedition: "Expedition",
};

export const SOURCE_DESCRIPTIONS: Readonly<Record<PanoramaSource, string>> = {
  street: "Google Street View photography. Needs an API key with billing enabled.",
  mapillary: "Real 360 street photography, crowdsourced and free. Needs a token, but no card.",
  expedition: "A world generated from each location's coordinates. Needs nothing at all.",
};
